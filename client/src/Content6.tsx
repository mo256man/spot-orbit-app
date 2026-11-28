import { useEffect, useRef, useState } from 'react'
import { Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from 'react-konva'
import type Konva from 'konva'
import { isDrawRecord } from './DrawRecord'
import type { DrawRecord } from './DrawRecord'
import type { MapRecord } from './MapRecord'
import './Content6.css'

const ZOOM_STEP = 1.2
const MIN_ZOOM = 0.1
const MAX_ZOOM = 20

const COLORS = [
  { name: '黒', value: '#000000' },
  { name: '白', value: '#ffffff' },
  { name: '赤', value: '#e53935' },
  { name: 'オレンジ', value: '#f57c00' },
  { name: '黄', value: '#fdd835' },
  { name: '緑', value: '#2e7d32' },
  { name: '青', value: '#1565c0' },
  { name: '紫', value: '#8e24aa' },
]

type Tool = 'pan' | 'select' | 'rectangle' | 'text'
type Point = { x: number; y: number }
type Annotation = {
  id: string
  x: number
  y: number
  color: string
} & (
  | { type: 'rectangle'; width: number; height: number; filled: boolean; strokeWidth: number }
  | { type: 'text'; text: string; fontSize: number }
)
type RectangleDraft = {
  start: Point
  end: Point
  color: string
  filled: boolean
  strokeWidth: number
}
type TextEditorState = {
  id: string | null
  x: number
  y: number
  value: string
}

function rectangleBounds(start: Point, end: Point) {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  }
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

function exportDateStamp() {
  const now = new Date()
  const year = String(now.getFullYear())
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

function splitFilename(name: string) {
  const lastDot = name.lastIndexOf('.')
  if (lastDot <= 0) return { stem: name, ext: '' }
  return { stem: name.slice(0, lastDot), ext: name.slice(lastDot) }
}

function exportMimeType(extension: string) {
  const normalized = extension.toLowerCase()
  if (normalized === '.jpg' || normalized === '.jpeg') return 'image/jpeg'
  if (normalized === '.png') return 'image/png'
  if (normalized === '.webp') return 'image/webp'
  return 'image/png'
}

function toDrawRecord(annotation: Annotation, image: HTMLImageElement): DrawRecord {
  const x = clamp01(annotation.x / image.naturalWidth)
  const y = clamp01(annotation.y / image.naturalHeight)
  if (annotation.type === 'rectangle') {
    return {
      type: 'rectangle',
      x,
      y,
      width: clamp01(annotation.width / image.naturalWidth),
      height: clamp01(annotation.height / image.naturalHeight),
      color: annotation.color,
      filled: annotation.filled ? 1 : 0,
      stroke_width: annotation.strokeWidth,
      text: null,
      font_size: null,
    }
  }
  return {
    type: 'text',
    x,
    y,
    width: null,
    height: null,
    color: annotation.color,
    filled: null,
    stroke_width: null,
    text: annotation.text,
    font_size: annotation.fontSize,
  }
}

type Content6Props = {
  map: MapRecord | null
  showContent5: () => void
}

function Content6({ map, showContent5 }: Content6Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [error, setError] = useState('')
  const [view, setView] = useState({ zoom: 1, center: { x: 0, y: 0 } })
  const stageRef = useRef<Konva.Stage>(null)
  const transformerRef = useRef<Konva.Transformer>(null)
  const nextAnnotationId = useRef(1)
  const [tool, setTool] = useState<Tool>('pan')
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [color, setColor] = useState(COLORS[0].value)
  const [filled, setFilled] = useState(true)
  const [strokeWidthInput, setStrokeWidthInput] = useState('2')
  const [fontSize, setFontSize] = useState(24)
  const [draft, setDraft] = useState<RectangleDraft | null>(null)
  const [textEditor, setTextEditor] = useState<TextEditorState | null>(null)
  const textEditorDone = useRef(false)
  const [drawingMessage, setDrawingMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [hasUnsavedDrawChanges, setHasUnsavedDrawChanges] = useState(false)
  const selectedIndex = annotations.findIndex((annotation) => annotation.id === selectedId)
  const selected = selectedIndex >= 0 ? annotations[selectedIndex] : undefined
  const isFrontmost = selected !== undefined && selectedIndex === annotations.length - 1
  const isBackmost = selected !== undefined && selectedIndex === 0
  const strokeWidth = Number(strokeWidthInput)
  const isStrokeWidthValid = strokeWidthInput.trim() !== '' &&
    Number.isSafeInteger(strokeWidth) && strokeWidth >= 1

  useEffect(() => {
    const transformer = transformerRef.current
    const node = selectedId ? stageRef.current?.findOne(`#${selectedId}`) : null
    transformer?.nodes(tool === 'select' && node ? [node] : [])
  }, [selectedId, tool, annotations])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      setSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      })
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!map) return
    const mapImage = new window.Image()
    mapImage.onload = () => {
      setView({
        zoom: 1,
        center: { x: mapImage.naturalWidth / 2, y: mapImage.naturalHeight / 2 },
      })
      setImage(mapImage)
      setHasUnsavedDrawChanges(false)
    }
    mapImage.onerror = () => {
      setError(`画像「${map.image_filename}」を読み込めませんでした。ファイルの配置とサーバーの起動状態を確認してください。`)
    }
    mapImage.src = `/api/maps/images/${encodeURIComponent(map.image_filename)}`
    return () => {
      mapImage.onload = null
      mapImage.onerror = null
    }
  }, [map])

  // 画像の準備ができたら、保存済みの描画データを読み込んで再現する。
  useEffect(() => {
    if (!map || !image) return
    const controller = new AbortController()
    const loadDraws = async () => {
      try {
        const response = await fetch(`/api/maps/${map.id}/draws`, { signal: controller.signal })
        const result: unknown = await response.json()
        if (!response.ok) {
          const message =
            typeof result === 'object' && result !== null &&
            'error' in result && typeof result.error === 'string'
              ? result.error
              : `HTTP ${response.status}`
          throw new Error(message)
        }
        if (!Array.isArray(result) || !result.every(isDrawRecord)) {
          throw new Error('サーバーからの描画データが不正です。')
        }
        setAnnotations(result.map((record): Annotation => {
          const x = record.x * image.naturalWidth
          const y = record.y * image.naturalHeight
          return record.type === 'rectangle'
            ? {
                id: createAnnotationId(),
                type: 'rectangle',
                x,
                y,
                width: record.width * image.naturalWidth,
                height: record.height * image.naturalHeight,
                color: record.color,
                filled: record.filled === 1,
                strokeWidth: record.stroke_width,
              }
            : {
                id: createAnnotationId(),
                type: 'text',
                x,
                y,
                color: record.color,
                text: record.text,
                fontSize: record.font_size,
              }
        }))
        setHasUnsavedDrawChanges(false)
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('描画データの読み込みに失敗しました:', error)
        setDrawingMessage(
          `保存済みの描画データの読み込みに失敗しました。${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    void loadDraws()
    return () => controller.abort()
  }, [map, image])

  const fitScale = image && size.width > 0 && size.height > 0
    ? Math.min(size.width / image.naturalWidth, size.height / image.naturalHeight)
    : 1
  const scale = fitScale * view.zoom
  const isReady = image !== null && size.width > 0 && size.height > 0

  function updateAnnotation(id: string, update: (annotation: Annotation) => Annotation) {
    setAnnotations((current) => current.map((annotation) =>
      annotation.id === id ? update(annotation) : annotation,
    ))
    setHasUnsavedDrawChanges(true)
  }

  function createAnnotationId() {
    return `annotation-${nextAnnotationId.current++}`
  }

  // 配列の並び順が重なり順（後ろの要素ほど前面）。
  function moveSelected(position: 'front' | 'forward' | 'backward' | 'back') {
    if (!selectedId) return
    setAnnotations((current) => {
      const index = current.findIndex((annotation) => annotation.id === selectedId)
      if (index < 0) return current
      const next = [...current]
      const [item] = next.splice(index, 1)
      const target =
        position === 'front' ? next.length
        : position === 'back' ? 0
        : position === 'forward' ? Math.min(index + 1, next.length)
        : Math.max(index - 1, 0)
      next.splice(target, 0, item)
      return next
    })
    setHasUnsavedDrawChanges(true)
  }

  // 現在の描画内容で、この地図のdrawテーブルの行を全置換する。
  async function saveDraws() {
    if (!map || !image || isSaving) return
    setIsSaving(true)
    setSaveMessage('')
    setDrawingMessage('')
    try {
      const response = await fetch(`/api/maps/${map.id}/draws`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(annotations.map((annotation) => toDrawRecord(annotation, image))),
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message =
          typeof result === 'object' && result !== null &&
          'error' in result && typeof result.error === 'string'
            ? result.error
            : `HTTP ${response.status}`
        throw new Error(message)
      }
      setSaveMessage(`保存しました（${annotations.length}件）。`)
      setHasUnsavedDrawChanges(false)
    } catch (error) {
      console.error('描画内容の保存に失敗しました:', error)
      setDrawingMessage(
        `描画内容の保存に失敗しました。${error instanceof Error ? error.message : String(error)}`,
      )
    } finally {
      setIsSaving(false)
    }
  }

  function selectAnnotation(annotation: Annotation) {
    setSelectedId(annotation.id)
    setColor(annotation.color)
    if (annotation.type === 'rectangle') {
      setFilled(annotation.filled)
      setStrokeWidthInput(String(annotation.strokeWidth))
    } else {
      setFontSize(annotation.fontSize)
    }
    setDrawingMessage('')
  }

  function openTextEditor(editor: TextEditorState) {
    textEditorDone.current = false
    setTextEditor(editor)
  }

  function commitTextEditor() {
    if (!textEditor || textEditorDone.current) return
    textEditorDone.current = true
    const { id, x, y, value } = textEditor
    if (id === null) {
      if (value.trim()) {
        const newId = createAnnotationId()
        setAnnotations((current) => [...current, {
          id: newId,
          type: 'text',
          x,
          y,
          color,
          text: value,
          fontSize,
        }])
        setSelectedId(newId)
        setTool('select')
        setHasUnsavedDrawChanges(true)
      }
    } else if (value.trim()) {
      updateAnnotation(id, (annotation) =>
        annotation.type === 'text' ? { ...annotation, text: value } : annotation,
      )
    } else {
      // 空のまま確定したテキストは削除する。
      setAnnotations((current) => current.filter((annotation) => annotation.id !== id))
      if (selectedId === id) setSelectedId(null)
      setHasUnsavedDrawChanges(true)
    }
    setTextEditor(null)
  }

  function cancelTextEditor() {
    textEditorDone.current = true
    setTextEditor(null)
  }

  function resizeTextEditor(element: HTMLTextAreaElement) {
    element.style.width = '0'
    element.style.height = '0'
    element.style.width = `${element.scrollWidth + 2}px`
    element.style.height = `${element.scrollHeight}px`
  }

  function changeTool(nextTool: Tool) {
    commitTextEditor()
    setTool(nextTool)
    setSelectedId(null)
    setDraft(null)
    setDrawingMessage('')
  }

  function imagePointer(): Point | null {
    const stage = stageRef.current
    const pointer = stage?.getRelativePointerPosition()
    if (!pointer || !image) return null
    return {
      x: Math.max(0, Math.min(image.naturalWidth, pointer.x)),
      y: Math.max(0, Math.min(image.naturalHeight, pointer.y)),
    }
  }

  function finishRectangle() {
    if (!draft) return
    const bounds = rectangleBounds(draft.start, imagePointer() ?? draft.end)
    if (bounds.width * scale >= 3 && bounds.height * scale >= 3) {
      const id = createAnnotationId()
      setAnnotations((current) => [...current, {
        id,
        type: 'rectangle',
        ...bounds,
        color: draft.color,
        filled: draft.filled,
        strokeWidth: draft.strokeWidth,
      }])
      setSelectedId(id)
      setTool('select')
      setHasUnsavedDrawChanges(true)
    }
    setDraft(null)
  }

  function exportMapWithDraws() {
    if (!map || !image || hasUnsavedDrawChanges) return
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setDrawingMessage('画像のエクスポートに失敗しました。')
      return
    }

    context.drawImage(image, 0, 0)
    for (const annotation of annotations) {
      if (annotation.type === 'rectangle') {
        if (annotation.filled) {
          context.fillStyle = annotation.color
          context.fillRect(annotation.x, annotation.y, annotation.width, annotation.height)
        }
        context.strokeStyle = annotation.color
        context.lineWidth = annotation.strokeWidth
        context.strokeRect(annotation.x, annotation.y, annotation.width, annotation.height)
        continue
      }
      context.fillStyle = annotation.color
      context.font = `${annotation.fontSize}px sans-serif`
      context.textBaseline = 'top'
      const lineHeight = annotation.fontSize * 1.2
      annotation.text.split('\n').forEach((line, index) => {
        context.fillText(line, annotation.x, annotation.y + index * lineHeight)
      })
    }

    const { stem, ext } = splitFilename(map.image_filename)
    const targetExt = ext || '.png'
    const fileName = `${stem}_${exportDateStamp()}${targetExt}`
    const mimeType = exportMimeType(targetExt)
    const dataUrl = canvas.toDataURL(mimeType)
    const anchor = document.createElement('a')
    anchor.href = dataUrl
    anchor.download = fileName
    anchor.click()
  }

  function zoomAt(
    factor: number,
    point = { x: size.width / 2, y: size.height / 2 },
  ) {
    setView((current) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom * factor))
      const oldScale = fitScale * current.zoom
      const newScale = fitScale * zoom
      return {
        zoom,
        // Keep the image coordinate under the pointer fixed while zooming.
        center: {
          x: current.center.x + (point.x - size.width / 2) * (1 / oldScale - 1 / newScale),
          y: current.center.y + (point.y - size.height / 2) * (1 / oldScale - 1 / newScale),
        },
      }
    })
  }

  return (
    <div className="content6-body">
      <h2>工場地図ビューアー</h2>
      <div className="map-viewer-toolbar" role="group" aria-label="画像の拡大縮小">
        <button type="button" onClick={showContent5}>登録画像一覧に戻る</button>
        <button
          type="button"
          disabled={!isReady || view.zoom >= MAX_ZOOM}
          onClick={() => zoomAt(ZOOM_STEP)}
        >
          拡大
        </button>
        <button
          type="button"
          disabled={!isReady || view.zoom <= MIN_ZOOM}
          onClick={() => zoomAt(1 / ZOOM_STEP)}
        >
          縮小
        </button>
        <button
          type="button"
          disabled={!isReady}
          onClick={() => {
            if (!image) return
            setView({
              zoom: 1,
              center: { x: image.naturalWidth / 2, y: image.naturalHeight / 2 },
            })
          }}
        >
          デフォルト
        </button>
        <span>表示倍率：{isReady ? `${Math.round(scale * 100)}%` : '—'}</span>
      </div>
      <details className="content-collapsible">
        <summary className="content-collapsible-summary">お絵描き</summary>
        <fieldset className="map-drawing-toolbar" disabled={!isReady}>
          <div className="map-viewer-toolbar" role="group" aria-label="操作モード">
          {([
            ['pan', '地図を移動'],
            ['select', '選択・編集'],
            ['rectangle', '矩形'],
            ['text', 'テキスト'],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tool === value}
              onClick={() => changeTool(value)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              setAnnotations((current) => current.filter((annotation) => annotation.id !== selectedId))
              setSelectedId(null)
              setHasUnsavedDrawChanges(true)
            }}
          >
            選択したオブジェクトを削除
          </button>
          <button
            type="button"
            disabled={!isReady || isSaving}
            onClick={() => { void saveDraws() }}
          >
            {isSaving ? '保存中…' : '完了（保存）'}
          </button>
          <button
            type="button"
            disabled={!isReady || hasUnsavedDrawChanges || isSaving || textEditor !== null || draft !== null}
            onClick={exportMapWithDraws}
          >
            エクスポート
          </button>
          {saveMessage && <span role="status">{saveMessage}</span>}
          </div>
          <div className="map-viewer-toolbar" role="group" aria-label="重なり順">
          <span>重なり順</span>
          <button type="button" disabled={!selected || isFrontmost} onClick={() => moveSelected('front')}>
            最前面へ
          </button>
          <button type="button" disabled={!selected || isFrontmost} onClick={() => moveSelected('forward')}>
            前面へ
          </button>
          <button type="button" disabled={!selected || isBackmost} onClick={() => moveSelected('backward')}>
            背面へ
          </button>
          <button type="button" disabled={!selected || isBackmost} onClick={() => moveSelected('back')}>
            最背面へ
          </button>
          </div>
          <div className="map-viewer-toolbar">
          <div className="map-color-picker" role="group" aria-label="色">
            <span>色</span>
            {COLORS.map((item) => (
              <div
                key={item.value}
                className="map-color-swatch"
                role="button"
                tabIndex={isReady ? 0 : -1}
                aria-label={item.name}
                aria-pressed={color === item.value}
                aria-disabled={!isReady}
                title={item.name}
                style={{ backgroundColor: item.value }}
                onClick={() => {
                  if (!isReady) return
                  setColor(item.value)
                  if (selected) {
                    updateAnnotation(selected.id, (annotation) => ({ ...annotation, color: item.value }))
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    event.currentTarget.click()
                  }
                }}
              >
                {color === item.value && (
                  <span className="map-color-selected" aria-hidden="true">✓</span>
                )}
              </div>
            ))}
          </div>
          {(tool === 'rectangle' || selected?.type === 'rectangle') && (
            <>
            <label>
              矩形の描画
              <select
                value={filled ? 'fill' : 'outline'}
                onChange={(event) => {
                  const nextFilled = event.target.value === 'fill'
                  setFilled(nextFilled)
                  if (selected?.type === 'rectangle') {
                    updateAnnotation(selected.id, (annotation) =>
                      annotation.type === 'rectangle' ? { ...annotation, filled: nextFilled } : annotation,
                    )
                  }
                }}
              >
                <option value="outline">線のみ</option>
                <option value="fill">塗りつぶし</option>
              </select>
            </label>
            <label>
              線幅（px）
              <input
                className="map-stroke-width"
                type="number"
                min={1}
                step={1}
                value={strokeWidthInput}
                aria-invalid={!isStrokeWidthValid}
                onChange={(event) => {
                  const value = event.target.value
                  const nextWidth = Number(value)
                  setStrokeWidthInput(value)
                  if (value.trim() === '' || !Number.isSafeInteger(nextWidth) || nextWidth < 1) {
                    setDrawingMessage('線幅は1以上の整数で指定してください。')
                    return
                  }
                  setDrawingMessage('')
                  if (selected?.type === 'rectangle') {
                    updateAnnotation(selected.id, (annotation) =>
                      annotation.type === 'rectangle' ? { ...annotation, strokeWidth: nextWidth } : annotation,
                    )
                  }
                }}
              />
            </label>
            </>
          )}
          {(tool === 'text' || selected?.type === 'text') && (
            <label>
              フォントサイズ（画像上のpx）
              <select
                value={fontSize}
                onChange={(event) => {
                  const nextSize = Number(event.target.value)
                  setFontSize(nextSize)
                  if (selected?.type === 'text') {
                    updateAnnotation(selected.id, (annotation) =>
                      annotation.type === 'text' ? { ...annotation, fontSize: nextSize } : annotation,
                    )
                  }
                }}
              >
                {[12, 16, 24, 32, 48, 64, 96].map((value) =>
                  <option key={value} value={value}>{value}</option>,
                )}
              </select>
            </label>
          )}
          </div>
        </fieldset>
      </details>
      <p className="map-viewer-help">
        矩形：ドラッグで作成。テキスト：地図をクリックすると入力ボックスが表示され、その場で文字を入力します。
        Enterまたは枠外クリックで確定、Shift+Enterで改行、Escで取り消します。
        選択・編集：クリックで選択してドラッグで移動、テキストはダブルクリックで文字を修正できます。矩形はハンドルでサイズ変更できます。
        「完了（保存）」でDBに保存し、次に地図を開いたときに再現します。保存せずに画面を離れると変更は消えます。未保存の変更がないときは「エクスポート」で画像として出力できます。
      </p>
      {drawingMessage && <p className="map-drawing-message" role="alert">{drawingMessage}</p>}
      <p className="map-viewer-help">
        {map
          ? `${map.name}（${map.image_filename}）`
          : '登録画像一覧から表示する画像を選択してください。'}
      </p>
      <div
        className="map-viewer"
        data-tool={tool}
        ref={containerRef}
        role="region"
        aria-label="viewer"
      >
        {error && <p className="map-viewer-message" role="alert">{error}</p>}
        {map && !image && !error && <p className="map-viewer-message" role="status">画像を読み込み中…</p>}
        {isReady && (
          <Stage
            ref={stageRef}
            width={size.width}
            height={size.height}
            x={size.width / 2 - view.center.x * scale}
            y={size.height / 2 - view.center.y * scale}
            scaleX={scale}
            scaleY={scale}
            draggable={tool === 'pan'}
            onPointerDown={(event) => {
              if (!event.evt.isPrimary || event.evt.button !== 0) return
              if (tool === 'select') {
                if (event.target === event.currentTarget) setSelectedId(null)
                return
              }
              if (tool !== 'rectangle' && tool !== 'text') return
              const stage = stageRef.current
              const point = stage?.getRelativePointerPosition()
              if (
                !point || !image || point.x < 0 || point.y < 0 ||
                point.x > image.naturalWidth || point.y > image.naturalHeight
              ) return
              if (tool === 'rectangle') {
                if (!isStrokeWidthValid) {
                  setDrawingMessage('線幅は1以上の整数で指定してください。')
                  return
                }
                setDraft({ start: point, end: point, color, filled, strokeWidth })
              } else {
                // 編集中のクリックは、blurによる確定に任せて新規の入力ボックスを開かない。
                if (textEditor) return
                // クリックの既定動作によるフォーカス移動で、入力ボックスが即blurされるのを防ぐ。
                event.evt.preventDefault()
                openTextEditor({ id: null, x: point.x, y: point.y, value: '' })
              }
            }}
            onPointerMove={() => {
              if (!draft) return
              const point = imagePointer()
              if (point) setDraft({ ...draft, end: point })
            }}
            onPointerUp={finishRectangle}
            onPointerLeave={finishRectangle}
            onPointerCancel={() => setDraft(null)}
            onDragEnd={(event) => {
              if (event.target !== event.currentTarget) return
              const stage = event.currentTarget
              setView((current) => ({
                ...current,
                center: {
                  x: (size.width / 2 - stage.x()) / scale,
                  y: (size.height / 2 - stage.y()) / scale,
                },
              }))
            }}
            onWheel={(event) => {
              event.evt.preventDefault()
              if (draft) return
              if (event.evt.deltaY === 0) return
              const point = event.target.getStage()?.getPointerPosition()
              if (!point) return
              const factor = event.evt.deltaY > 0 ? 1 / ZOOM_STEP : ZOOM_STEP
              zoomAt(event.evt.ctrlKey ? 1 / factor : factor, point)
            }}
          >
            <Layer name="map-background" listening={false}>
              <KonvaImage image={image} />
            </Layer>
            <Layer name="map-annotations">
              {annotations.map((annotation) => {
                const common = {
                  id: annotation.id,
                  x: annotation.x,
                  y: annotation.y,
                  draggable: tool === 'select',
                  listening: tool === 'select',
                  onPointerDown: (event: Konva.KonvaEventObject<PointerEvent>) => {
                    event.cancelBubble = true
                    selectAnnotation(annotation)
                  },
                  onDragEnd: (event: Konva.KonvaEventObject<DragEvent>) => {
                    const node = event.target
                    updateAnnotation(annotation.id, (item) => ({ ...item, x: node.x(), y: node.y() }))
                  },
                }
                return annotation.type === 'rectangle' ? (
                  <Rect
                    key={annotation.id}
                    {...common}
                    width={annotation.width}
                    height={annotation.height}
                    fill={annotation.filled ? annotation.color : undefined}
                    stroke={annotation.color}
                    strokeWidth={annotation.strokeWidth}
                    strokeScaleEnabled={false}
                    onTransformEnd={(event) => {
                      const node = event.target
                      const width = Math.max(1, annotation.width * node.scaleX())
                      const height = Math.max(1, annotation.height * node.scaleY())
                      node.scaleX(1)
                      node.scaleY(1)
                      updateAnnotation(annotation.id, (item) => item.type === 'rectangle'
                        ? { ...item, x: node.x(), y: node.y(), width, height }
                        : item,
                      )
                    }}
                  />
                ) : (
                  <Text
                    key={annotation.id}
                    {...common}
                    text={annotation.text}
                    fontSize={annotation.fontSize}
                    fontFamily="sans-serif"
                    fill={annotation.color}
                    visible={textEditor?.id !== annotation.id}
                    onDblClick={() => openTextEditor({
                      id: annotation.id,
                      x: annotation.x,
                      y: annotation.y,
                      value: annotation.text,
                    })}
                    onDblTap={() => openTextEditor({
                      id: annotation.id,
                      x: annotation.x,
                      y: annotation.y,
                      value: annotation.text,
                    })}
                  />
                )
              })}
              {draft && (
                <Rect
                  {...rectangleBounds(draft.start, draft.end)}
                  fill={draft.filled ? draft.color : undefined}
                  stroke={draft.color}
                  strokeWidth={draft.strokeWidth}
                  strokeScaleEnabled={false}
                  listening={false}
                />
              )}
              <Transformer
                ref={transformerRef}
                rotateEnabled={false}
                flipEnabled={false}
                keepRatio={false}
                resizeEnabled={selected?.type === 'rectangle'}
                boundBoxFunc={(previous, next) =>
                  next.width < 4 || next.height < 4 ? previous : next
                }
              />
            </Layer>
          </Stage>
        )}
        {isReady && textEditor && (
          <textarea
            className="map-text-editor"
            wrap="off"
            style={{
              left: `${size.width / 2 - view.center.x * scale + textEditor.x * scale}px`,
              top: `${size.height / 2 - view.center.y * scale + textEditor.y * scale}px`,
              fontSize: `${fontSize * scale}px`,
              color,
            }}
            value={textEditor.value}
            ref={(element) => {
              if (!element) return
              resizeTextEditor(element)
              if (document.activeElement !== element) {
                // クリックの残りの処理が終わってからフォーカスする。
                window.setTimeout(() => element.focus(), 0)
              }
            }}
            onChange={(event) => {
              const { value } = event.target
              setTextEditor((current) => (current ? { ...current, value } : current))
              resizeTextEditor(event.target)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                event.currentTarget.blur()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                cancelTextEditor()
              }
            }}
            onBlur={commitTextEditor}
          />
        )}
      </div>
    </div>
  )
}

export default Content6

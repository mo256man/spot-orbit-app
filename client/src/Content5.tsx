import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import ConfirmDialog from './ConfirmDialog'
import MapMetadataDialog from './MapMetadataDialog'
import { isMapRecord } from './MapRecord'
import type { MapRecord } from './MapRecord'
import './Content5.css'

type Content5Props = {
  onMapClick: (map: MapRecord) => void
}

async function readResponse(response: Response): Promise<unknown> {
  const result: unknown = await response.json()
  if (!response.ok) {
    throw new Error(
      typeof result === 'object' && result !== null &&
      'error' in result && typeof result.error === 'string'
        ? result.error
        : `リクエストに失敗しました（HTTP ${response.status}）。`,
    )
  }
  return result
}

function Content5({ onMapClick }: Content5Props) {
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [maps, setMaps] = useState<MapRecord[]>([])
  const [isLoadingMaps, setIsLoadingMaps] = useState(true)
  const [mapsError, setMapsError] = useState('')
  const [mapsVersion, setMapsVersion] = useState(0)
  const [deletingMap, setDeletingMap] = useState<MapRecord | null>(null)
  const [isDeletingMap, setIsDeletingMap] = useState(false)
  const [editingMap, setEditingMap] = useState<MapRecord | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [isUpdatingMap, setIsUpdatingMap] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function loadMaps() {
      setIsLoadingMaps(true)
      setMapsError('')
      try {
        const result = await readResponse(await fetch('/api/maps', {
          cache: 'no-store',
          signal: controller.signal,
        }))
        if (!Array.isArray(result) || !result.every(isMapRecord)) {
          throw new Error('画像一覧の形式が不正です。')
        }
        if (!controller.signal.aborted) setMaps(result)
      } catch (error) {
        if (!controller.signal.aborted) {
          setMapsError(error instanceof Error ? error.message : '画像一覧の取得に失敗しました。')
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingMaps(false)
      }
    }
    void loadMaps()
    return () => controller.abort()
  }, [mapsVersion])

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || isUploading) return
    setError('')
    setMessage('')

    if (!name.trim()) {
      setError('名前を入力してください。')
      return
    }
    if (!/\.(png|jpe?g)$/i.test(file.name)) {
      setError('PNG・JPEG画像を選択してください。')
      return
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setError('空でない、10MiB以下の画像を選択してください。')
      return
    }

    setIsUploading(true)
    try {
      const parameters = new URLSearchParams({ filename: file.name })
      const check = await readResponse(await fetch(`/api/maps/check?${parameters}`, {
        cache: 'no-store',
      }))
      if (
        typeof check !== 'object' || check === null ||
        !('exists' in check) || typeof check.exists !== 'boolean'
      ) {
        throw new Error('同名ファイルの確認結果が不正です。')
      }

      const data = new FormData()
      data.append('filename', file.name)
      data.append('name', name.trim())
      data.append('description', description)
      data.append('image', file)
      const confirmOverwrite = () => {
        if (window.confirm(`「${file.name}」は既に存在します。画像と登録情報を上書きしますか？`)) {
          data.set('overwrite', 'true')
          return true
        }
        setMessage('アップロードをキャンセルしました。')
        return false
      }
      if (check.exists && !confirmOverwrite()) return

      const send = () => fetch('/api/maps', {
        method: 'POST',
        body: data,
      })
      let response = await send()
      if (response.status === 409 && !data.has('overwrite')) {
        if (!confirmOverwrite()) return
        response = await send()
      }

      const result = await readResponse(response)
      if (
        typeof result !== 'object' || result === null ||
        !('filename' in result) || typeof result.filename !== 'string' ||
        !('size' in result) || typeof result.size !== 'number' ||
        !('map' in result) || typeof result.map !== 'object' || result.map === null ||
        !('id' in result.map) || typeof result.map.id !== 'number'
      ) {
        throw new Error('アップロード結果の形式が不正です。')
      }
      setMessage(`「${result.filename}」をアップロードし、画像情報をDBに登録しました。`)
      setMapsVersion((version) => version + 1)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'アップロードに失敗しました。')
    } finally {
      setIsUploading(false)
    }
  }

  function startMapEdit(map: MapRecord) {
    setEditingMap(map)
    setEditName(map.name)
    setEditDescription(map.description ?? '')
  }

  async function updateMapMetadata() {
    if (!editingMap || isUpdatingMap) return
    const nextName = editName.trim()
    if (!nextName) {
      setError('名前を入力してください。')
      return
    }
    setError('')
    setMessage('')
    setIsUpdatingMap(true)
    try {
      await readResponse(await fetch(`/api/maps/${editingMap.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nextName,
          description: editDescription,
        }),
      }))
      setMessage(`「${nextName}」を修正しました。`)
      setEditingMap(null)
      setMapsVersion((version) => version + 1)
    } catch (error) {
      setError(error instanceof Error ? error.message : '修正に失敗しました。')
    } finally {
      setIsUpdatingMap(false)
    }
  }

  async function deleteMap(map: MapRecord) {
    if (isDeletingMap) return
    setError('')
    setMessage('')
    setIsDeletingMap(true)
    try {
      await readResponse(await fetch(`/api/maps/${map.id}`, { method: 'DELETE' }))
      setMessage(`「${map.name}」を削除しました。`)
      setDeletingMap(null)
      setMapsVersion((version) => version + 1)
    } catch (error) {
      setError(error instanceof Error ? error.message : '削除に失敗しました。')
    } finally {
      setIsDeletingMap(false)
    }
  }

  return (
    <div className="content5-body">
      <h2>工場地図</h2>
      <details className="content-collapsible">
        <summary className="content-collapsible-summary">地図をアップロード</summary>
        <form className="map-upload-form" onSubmit={upload} aria-busy={isUploading}>
          <label htmlFor="map-name">名前（必須）</label>
          <input
            id="map-name"
            type="text"
            value={name}
            required
            disabled={isUploading}
            onChange={(event) => setName(event.target.value)}
          />
          <label htmlFor="map-description">説明</label>
          <textarea
            id="map-description"
            rows={4}
            value={description}
            disabled={isUploading}
            onChange={(event) => setDescription(event.target.value)}
          />
          <label htmlFor="map-image">アップロードする画像</label>
          <p id="map-image-help">PNG・JPEG形式、1枚10MiB以下。同名ファイルは確認後に上書きします。</p>
          <input
            id="map-image"
            type="file"
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            aria-describedby="map-image-help"
            required
            disabled={isUploading}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null)
              setError('')
              setMessage('')
            }}
          />
          <button type="submit" disabled={!file || !name.trim() || isUploading}>
            {isUploading ? 'アップロード中…' : 'アップロード'}
          </button>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <section className="map-list" aria-labelledby="map-list-title" aria-busy={isLoadingMaps}>
        <div className="map-list-heading">
          <h3 id="map-list-title">登録画像一覧</h3>
          <button
            type="button"
            disabled={isLoadingMaps || isUploading || isDeletingMap || isUpdatingMap}
            onClick={() => setMapsVersion((version) => version + 1)}
          >
            再読み込み
          </button>
        </div>
        {isLoadingMaps && <p role="status">画像一覧を読み込み中…</p>}
        {mapsError && <p role="alert">{mapsError}</p>}
        {!isLoadingMaps && !mapsError && (
          maps.length === 0 ? <p>登録された画像はありません。</p> : (
            <div className="map-list-scroll">
              <table className="map-list-table" aria-labelledby="map-list-title">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">名前</th>
                    <th scope="col">説明</th>
                    <th scope="col">ファイル名</th>
                    <th scope="col">サイズ</th>
                    <th scope="col">登録時刻</th>
                    <th scope="col">更新時刻</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {maps.map((map) => (
                    <tr key={map.id}>
                      <td>{map.id}</td>
                      <td>{map.name}</td>
                      <td className="map-list-description">{map.description ?? '—'}</td>
                      <td>{map.image_filename}</td>
                      <td>{`${map.image_width}*${map.image_height}`}</td>
                      <td>{map.created_at}</td>
                      <td>{map.updated_at}</td>
                      <td className="map-list-actions">
                        <button type="button" onClick={() => onMapClick(map)}>地図編集</button>
                        <button
                          type="button"
                          disabled={isUpdatingMap}
                          onClick={() => startMapEdit(map)}
                        >
                          修正
                        </button>
                        <button
                          type="button"
                          disabled={isDeletingMap}
                          onClick={() => setDeletingMap(map)}
                        >
                          削除
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>
      <MapMetadataDialog
        isOpen={editingMap !== null}
        title="地図情報を修正"
        name={editName}
        description={editDescription}
        busy={isUpdatingMap}
        onNameChange={setEditName}
        onDescriptionChange={setEditDescription}
        onCancel={() => setEditingMap(null)}
        onConfirm={() => { void updateMapMetadata() }}
      />
      <ConfirmDialog
        isOpen={deletingMap !== null}
        title="画像を削除しますか？"
        message={
          deletingMap
            ? `「${deletingMap.name}」（${deletingMap.image_filename}）を削除します。`
            : ''
        }
        confirmLabel="OK"
        cancelLabel="キャンセル"
        busy={isDeletingMap}
        onCancel={() => setDeletingMap(null)}
        onConfirm={() => {
          if (!deletingMap) return
          void deleteMap(deletingMap)
        }}
      />
    </div>
  )
}

export default Content5

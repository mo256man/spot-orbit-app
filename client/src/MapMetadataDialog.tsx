import { useEffect, useId, useRef } from 'react'
import './MapMetadataDialog.css'

type MapMetadataDialogProps = {
  isOpen: boolean
  title: string
  name: string
  description: string
  busy?: boolean
  onNameChange: (name: string) => void
  onDescriptionChange: (description: string) => void
  onConfirm: () => void
  onCancel: () => void
}

function MapMetadataDialog({
  isOpen,
  title,
  name,
  description,
  busy = false,
  onNameChange,
  onDescriptionChange,
  onConfirm,
  onCancel,
}: MapMetadataDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const nameId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen && !dialog.open) {
      dialog.showModal()
      return
    }
    if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [isOpen])

  return (
    <dialog
      ref={dialogRef}
      className="map-metadata-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
      onClose={() => {
        if (isOpen && !busy) onCancel()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <label htmlFor={nameId}>名前（必須）</label>
      <input
        id={nameId}
        type="text"
        value={name}
        disabled={busy}
        onChange={(event) => onNameChange(event.target.value)}
      />
      <label htmlFor={descriptionId}>説明</label>
      <textarea
        id={descriptionId}
        rows={4}
        value={description}
        disabled={busy}
        onChange={(event) => onDescriptionChange(event.target.value)}
      />
      <div className="map-metadata-dialog-actions">
        <button type="button" disabled={busy} onClick={onCancel}>キャンセル</button>
        <button type="button" disabled={busy || !name.trim()} onClick={onConfirm}>保存</button>
      </div>
    </dialog>
  )
}

export default MapMetadataDialog

import { useEffect, useId, useRef } from 'react'
import type { ArchiveFile } from './ArchiveFile'
import './FilePreviewDialog.css'

type FilePreviewDialogProps = {
  file: ArchiveFile
  onClose: () => void
}

function FilePreviewDialog({ file, onClose }: FilePreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="file-preview-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <header className="file-preview-header">
        <h2 id={titleId}>{file.name}</h2>
        <button type="button" onClick={onClose}>閉じる</button>
      </header>
      <div className="file-preview-content">
        {file.jsonContent !== null && <pre className="file-preview-json">{file.jsonContent}</pre>}
        {file.imageUrl && (
          <img src={file.imageUrl} alt={file.name} className="file-preview-image" />
        )}
      </div>
    </dialog>
  )
}

export default FilePreviewDialog

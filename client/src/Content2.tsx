import './Content2.css'
import { useState } from 'react'
import type { Session } from './Session'
import type { ArchiveFile } from './ArchiveFile'
import FilePreviewDialog from './FilePreviewDialog'

type Content2Props = {
  session: Session | null
  files: ArchiveFile[]
  isLoading: boolean
  error: string
}

const sessionFields: (keyof Session)[] = [
  // 'start',
  'missionName',
  'startJST',
  'durationS',
  'timeMotorsOnS',
  'timeMovingS',
  'distanceTraveledM',
  'status',
  'worstSeverity',
]

function Content2({ session, files, isLoading, error }: Content2Props) {
  const [previewFile, setPreviewFile] = useState<ArchiveFile | null>(null)

  const code = `https://10.3.30.101/api/v0/run_archives/{runId}`;

  const archiveInfo = session && (
    <div className="archive-session-info-wrapper">
    <dl className="archive-session-info">
      {sessionFields.map((key) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{session[key]}</dd>
        </div>
      ))}
    </dl>
    </div>
  );

  const archiveFilesTable = (
    <div className="archive-table-scroll">
      <table className="archive-files-table">
        <thead>
          <tr>
            <th scope="col">ファイル名</th>
            <th scope="col">拡張子</th>
            <th scope="col">画像</th>
          </tr>
        </thead>
        <tbody>
          {files.map((file) => {
            const canPreview = file.jsonContent !== null || file.imageUrl !== null
            return (
              <tr
                key={file.path}
                className={canPreview ? 'archive-file-row' : undefined}
                tabIndex={canPreview ? 0 : undefined}
                onClick={canPreview ? () => setPreviewFile(file) : undefined}
                onKeyDown={(event) => {
                  if (canPreview && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault()
                    setPreviewFile(file)
                  }
                }}
              >
                <td>{file.name}</td>
                <td>{file.extension}</td>
                <td>
                  {file.imageUrl && (
                    <img
                      src={file.imageUrl}
                      alt={file.name}
                      className="archive-thumbnail"
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="content2-body">
      <div className="content-title-area">
        <div className="content-title">データ詳細（runId: {session?.runId}）</div>
        <div className="code">{code}</div>
      </div>
      {isLoading && <p role="status">アーカイブを取得・解凍中です。</p>}
      {error && <p role="alert">{error}</p>}
      {!isLoading && !error && (
        session ? (
          <>
            {archiveInfo}
            {archiveFilesTable}
            {files.length === 0 && <p>アーカイブ内にファイルはありません。</p>}
          </>
        ) : (
          <p>データ一覧からセッションを選択してください。</p>
        )
      )}
      {previewFile && (
        <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />
      )}
    </div>
  )
}

export default Content2

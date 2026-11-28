import './Content1.css'
import type { Session } from './Session'
import { useSessions } from './SessionsContext'

const excludedMissionNames = new Set([
  'maeyamaCam',
  'kotobuki3',
  'kotobuki2',
  'kotobuki1',
  'test',
])

const columns: { key: keyof Session; description: string; className?: string }[] = [
  { key: 'startJST', description: '開始日時', className: 'center' },
  { key: 'missionName', description: 'ミッション名', className:"left" },
  { key: 'durationS', description: '実行時間(秒)', className: 'right' },
  { key: 'timeMotorsOnS', description: 'モーター稼働時間', className:"right" },
  { key: 'timeMovingS', description: '実移動時間', className: 'right' },
  { key: 'distanceTraveledM', description: '移動距離(m)', className: 'right' },
  { key: 'status', description: '実行結果', className: 'center' },
  { key: 'worstSeverity', description: '最重大ログレベル', className: 'center' },
]

type Content1Props = {
  onSessionClick: (session: Session) => void
  isLoadingArchive: boolean
  archiveError: string
}

function Content1({ onSessionClick, isLoadingArchive, archiveError }: Content1Props) {
  const { sessions, isLoadingSessions: isLoading, sessionsError: error } = useSessions()
  const visibleSessions = sessions.filter(
    (session) => !excludedMissionNames.has(session.missionName),
  )

  const code = `https://10.3.30.101/api/v0/run_statistics/sessions`;

  const sessionsTable = (
    <div className="sessions-table-scroll">
      <table className="sessions-table">
        <thead>
          <tr>
            {columns.map(({ key, description }) => (
              <th key={key} scope="col" className="center small">
                <div>{key}</div>
                <div>{description}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleSessions.map((session) => (
            <tr
              key={session.runId}
              tabIndex={0}
              onClick={() => onSessionClick(session)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSessionClick(session)
                }
              }}
            >
              {columns.map(({ key }) => (
                <td className={columns.find((column) => column.key === key)?.className} key={key}>
                  {session[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="content1-body">
      <div className="content-title-area">
        <div className="content-title">SPOTデータ一覧</div>
        <div className="code">{code}</div>
      </div>
      {isLoading && <p role="status">セッション一覧を取得中です。</p>}
      {error && <p role="alert">{error}</p>}
      {isLoadingArchive && <p role="status">アーカイブを取得・解凍中です。</p>}
      {archiveError && <p role="alert">{archiveError}</p>}
      {!isLoading && !error && (
        <>
          {sessionsTable}
          {visibleSessions.length === 0 && <p>表示対象のセッションはありません。</p>}
        </>
      )}
    </div>
  )
}

export default Content1

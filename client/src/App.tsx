import { useEffect, useRef, useState } from 'react'
import './App.css'
import Content from './Content'
import Menu from './Menu'
import { Session } from './Session'
import { SessionsContext } from './SessionsContext'
import { isArchiveFile } from './ArchiveFile'
import type { ArchiveFile } from './ArchiveFile'
import { isInspectionMasters } from './InspectionMasters'
import type { InspectionMasters } from './InspectionMasters'
import { Equipment } from './Equipment'
import type { InspectionFrequency } from './Equipment'
import type { MapRecord } from './MapRecord'

type Factory = {
  factoryId: number
  factoryName: string
}

function App() {
  const [isLogin, setIsLogin] = useState(false)
  const [isApiAuthenticated, setIsApiAuthenticated] = useState(false)
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [loginMessage, setLoginMessage] = useState('')
  const [equipmentImportMessage, setEquipmentImportMessage] = useState('')
  const [showEquipmentImportMessage, setShowEquipmentImportMessage] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    const fetchImportStatus = async () => {
      try {
        const response = await fetch('/api/inspection-masters/status', {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const result: unknown = await response.json()
        if (
          typeof result !== 'object' || result === null ||
          !('loaded' in result) || typeof result.loaded !== 'boolean'
        ) {
          throw new Error('サーバーからの設備データ取込結果が不正です。')
        }
        if (!result.loaded) {
          throw new Error(
            'error' in result && typeof result.error === 'string'
              ? result.error
              : '設備データ取り込み失敗',
          )
        }
        setEquipmentImportMessage('設備データ取り込み完了')
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('設備データ取込結果の確認に失敗しました:', error)
        setEquipmentImportMessage('設備データ取り込み失敗')
      }
    }
    void fetchImportStatus()
    return () => controller.abort()
  }, [])
  const [view, setView] = useState('title')
  const [sessions, setSessions] = useState<Session[]>([])
  const [isLoadingSessions, setIsLoadingSessions] = useState(false)
  const [sessionsError, setSessionsError] = useState('')
  const [selectedSession, setSelectedSession] = useState<Session | null>(null)
  const [archiveFiles, setArchiveFiles] = useState<ArchiveFile[]>([])
  const [isLoadingArchive, setIsLoadingArchive] = useState(false)
  const [archiveError, setArchiveError] = useState('')
  const archiveRequest = useRef<AbortController | null>(null)
  const [inspectionMasters, setInspectionMasters] = useState<InspectionMasters | null>(null)
  const [isLoadingInspectionMasters, setIsLoadingInspectionMasters] = useState(false)
  const [inspectionMastersError, setInspectionMastersError] = useState('')
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null)
  const [selectedMap, setSelectedMap] = useState<MapRecord | null>(null)
  const [selectedShift, setSelectedShift] = useState<string | null>(null)
  const [selectedAssignee, setSelectedAssignee] = useState<string | null>(null)
  const [customAssigneeName, setCustomAssigneeName] = useState('')
  const [inspectionFrequency, setInspectionFrequency] = useState<InspectionFrequency>('日次')
  const [factories, setFactories] = useState<Factory[]>([])
  const [selectedFactory, setSelectedFactory] = useState<Factory | null>(null)
  const handleShiftChange = (shift: string | null) => {
    setSelectedShift(shift)
    setSelectedAssignee(null)
    setCustomAssigneeName('')
  }
  const showTitle = () => setView('title')
  const showContent1 = async () => {
    setView('content1')
    if (isLoadingSessions) return

    setSessions([])
    setSessionsError('')
    setIsLoadingSessions(true)
    try {
      const response = await fetch('/api/run_statistics/sessions')
      const sessions: unknown = await response.json()
      if (!response.ok) {
        const message =
          typeof sessions === 'object' &&
          sessions !== null &&
          'error' in sessions &&
          typeof sessions.error === 'string'
            ? sessions.error
            : `HTTP ${response.status}`
        throw new Error(message)
      }
      if (!Array.isArray(sessions)) {
        throw new Error('サーバーからのセッション一覧が不正です。')
      }
      console.log(JSON.stringify(sessions, null, 2))
      setSessions(sessions.map((session: unknown, index: number) => {
        try {
          return new Session(session)
        } catch (error) {
          console.error(
            `Session変換に失敗したレコード（${index + 1}件目）:\n${JSON.stringify(session, null, 2)}`,
          )
          throw new Error(
            `${index + 1}件目：${error instanceof Error ? error.message : String(error)}`,
            { cause: error },
          )
        }
      }))
    } catch (error) {
      const message = `セッション一覧の取得に失敗しました。${error instanceof Error ? error.message : String(error)}`
      console.error(message)
      setSessionsError(message)
    } finally {
      setIsLoadingSessions(false)
    }
  }
  const showContent2 = () => setView('content2')
  const showContent3 = async () => {
    setView('content3')
    if (isLoadingInspectionMasters) return

    setInspectionMasters(null)
    setEquipment([])
    setSelectedEquipment(null)
    setInspectionMastersError('')
    setIsLoadingInspectionMasters(true)
    try {
      const response = await fetch('/api/inspection-masters')
      const result: unknown = await response.json()
      if (!response.ok) {
        const message =
          typeof result === 'object' && result !== null &&
          'error' in result && typeof result.error === 'string'
            ? result.error
            : `HTTP ${response.status}`
        throw new Error(message)
      }
      if (!isInspectionMasters(result)) {
        throw new Error('サーバーからの設備点検マスタが不正です。')
      }
      const equipment = result.equipment.rows.map((row) => new Equipment(row))
      setEquipment(equipment)
      setInspectionMasters(result)
    } catch (error) {
      const message = `設備点検マスタの取得に失敗しました。${error instanceof Error ? error.message : String(error)}`
      console.error(message)
      setInspectionMastersError(message)
    } finally {
      setIsLoadingInspectionMasters(false)
    }
  }
  const showContent4 = () => setView('content4')
  const showContent5 = () => setView('content5')
  const showContent6 = () => setView('content6')
  const handleMapClick = (map: MapRecord) => {
    setSelectedMap(map)
    setView('content6')
  }
  const handleEquipmentClick = (equipment: Equipment) => {
    setSelectedEquipment(equipment)
    setView('content4')
  }
  const handleSessionClick = async (session: Session) => {
    archiveRequest.current?.abort()
    const controller = new AbortController()
    archiveRequest.current = controller
    const runId = session.runId
    setSelectedSession(null)
    setArchiveFiles([])
    setArchiveError('')
    setIsLoadingArchive(true)
    try {
      const response = await fetch(`/api/run_archives/${encodeURIComponent(runId)}`, {
        signal: controller.signal,
      })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message =
          typeof result === 'object' &&
          result !== null &&
          'error' in result &&
          typeof result.error === 'string'
            ? result.error
            : `HTTP ${response.status}`
        throw new Error(message)
      }
      if (
        typeof result !== 'object' ||
        result === null ||
        !('runId' in result) ||
        result.runId !== runId ||
        !('files' in result) ||
        !Array.isArray(result.files) ||
        !result.files.every(isArchiveFile)
      ) {
        throw new Error('サーバーからのファイル一覧が不正です。')
      }
      if (controller.signal.aborted) return
      console.log(`runId: ${runId}\n${JSON.stringify(result.files.map((file) => file.path), null, 2)}`)
      setSelectedSession(session)
      setArchiveFiles(result.files)
      setView('content2')
    } catch (error) {
      if (controller.signal.aborted) return
      const message = `アーカイブの取得・解凍に失敗しました（runId: ${runId}）。${error instanceof Error ? error.message : String(error)}`
      console.error(message)
      setArchiveError(message)
    } finally {
      if (archiveRequest.current === controller) {
        archiveRequest.current = null
        setIsLoadingArchive(false)
      }
    }
  }
  const login = async () => {
    if (isLoggingIn) return

    setIsLoggingIn(true)
    setLoginMessage('')
    try {
      const response = await fetch('/api/login', { method: 'POST' })
      const result: unknown = await response.json()
      if (!response.ok) {
        const message =
          typeof result === 'object' &&
          result !== null &&
          'error' in result &&
          typeof result.error === 'string'
            ? result.error
            : `HTTP ${response.status}`
        throw new Error(message)
      }
      if (
        typeof result !== 'object' ||
        result === null ||
        !('authenticated' in result) ||
        typeof result.authenticated !== 'boolean'
      ) {
        throw new Error('サーバーからの認証結果が不正です。')
      }
      if (!result.authenticated) {
        if (!('reason' in result) || result.reason !== 'token_not_configured') {
          throw new Error('サーバーからの認証結果が不正です。')
        }
        setIsApiAuthenticated(false)
        setLoginMessage('SPOT APIの認証設定がないため、SPOTデータは利用できません。')
        return
      }
      setIsApiAuthenticated(true)
      setLoginMessage('ログインに成功しました。')
    } catch (error) {
      console.error('ログインに失敗しました:', error)
      setIsApiAuthenticated(false)
      setLoginMessage(
        'SPOTサーバーが利用できません。',
      )
    } finally {
      try {
        const factoryResponse = await fetch('/api/factories')
        const factoryResult: unknown = await factoryResponse.json()
        if (!factoryResponse.ok) {
          const message =
            typeof factoryResult === 'object' &&
            factoryResult !== null &&
            'error' in factoryResult &&
            typeof factoryResult.error === 'string'
              ? factoryResult.error
              : `HTTP ${factoryResponse.status}`
          throw new Error(message)
        }
        if (
          !Array.isArray(factoryResult) ||
          !factoryResult.every((factory) =>
            typeof factory === 'object' &&
            factory !== null &&
            'factoryId' in factory &&
            typeof factory.factoryId === 'number' &&
            'factoryName' in factory &&
            typeof factory.factoryName === 'string',
          )
        ) {
          throw new Error('サーバーからの工場一覧が不正です。')
        }
        setFactories(factoryResult)
        setSelectedFactory(factoryResult[0] ?? null)
      } catch (error) {
        console.error('工場一覧の取得に失敗しました:', error)
        setFactories([])
        setSelectedFactory(null)
      }
      setIsLogin(true)
      setIsLoggingIn(false)
    }
  }
  const logOut = () => {
    archiveRequest.current?.abort()
    archiveRequest.current = null
    setSelectedSession(null)
    setArchiveFiles([])
    setIsLoadingArchive(false)
    setArchiveError('')
    setSelectedEquipment(null)
    setSelectedMap(null)
    setIsLogin(false)
    setIsApiAuthenticated(false)
    setSelectedShift(null)
    setInspectionFrequency('日次')
    setSelectedAssignee(null)
    setCustomAssigneeName('')
    setLoginMessage('')
    setFactories([])
    setSelectedFactory(null)
    setShowEquipmentImportMessage(false)
    showTitle()
  }

  return (
    <SessionsContext.Provider value={{ sessions, isLoadingSessions, sessionsError }}>
    <div className="app-layout">
      <aside className="app-menu-pane">
        <Menu
          isLogin={isLogin}
          isApiAuthenticated={isApiAuthenticated}
          isLoggingIn={isLoggingIn}
          logOut={logOut}
          showContent1={showContent1}
          showContent2={showContent2}
          showContent3={showContent3}
          showContent4={showContent4}
          showContent5={showContent5}
          showContent6={showContent6}
          login={login}
          equipmentImportMessage={equipmentImportMessage}
        />
      </aside>
      <main className="app-content-pane">
        <Content
          view={view}
          showContent3={showContent3}
          showContent5={showContent5}
          loginMessage={loginMessage || (showEquipmentImportMessage ? equipmentImportMessage : '')}
          factories={factories}
          selectedFactory={selectedFactory}
          onFactorySelect={setSelectedFactory}
          onSessionClick={handleSessionClick}
          selectedSession={selectedSession}
          archiveFiles={archiveFiles}
          isLoadingArchive={isLoadingArchive}
          archiveError={archiveError}
          inspectionMasters={inspectionMasters}
          isLoadingInspectionMasters={isLoadingInspectionMasters}
          inspectionMastersError={inspectionMastersError}
          equipment={equipment}
          selectedEquipment={selectedEquipment}
          onEquipmentClick={handleEquipmentClick}
          selectedMap={selectedMap}
          onMapClick={handleMapClick}
          selectedShift={selectedShift}
          selectedAssignee={selectedAssignee}
          customAssigneeName={customAssigneeName}
          onShiftChange={handleShiftChange}
          onAssigneeChange={setSelectedAssignee}
          onCustomAssigneeNameChange={setCustomAssigneeName}
          inspectionFrequency={inspectionFrequency}
          onInspectionFrequencyChange={setInspectionFrequency}
        />
      </main>
    </div>
    </SessionsContext.Provider>
  )
}

export default App

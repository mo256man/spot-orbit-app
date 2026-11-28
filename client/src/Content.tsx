import { lazy, Suspense } from 'react'
import Title from './Title'
import Content1 from './Content1'
import Content2 from './Content2'
import Content3 from './Content3'
import Content4 from './Content4'
import Content5 from './Content5'
import './Content.css'
import type { Session } from './Session'
import type { ArchiveFile } from './ArchiveFile'
import type { InspectionMasters } from './InspectionMasters'
import type { Equipment, InspectionFrequency } from './Equipment'
import type { MapRecord } from './MapRecord'

const Content6 = lazy(() => import('./Content6'))

type Factory = {
  factoryId: number
  factoryName: string
}

type ContentProps = {
  view: string
  showContent3: () => void
  showContent5: () => void
  loginMessage: string
  factories: Factory[]
  selectedFactory: Factory | null
  onFactorySelect: (factory: Factory) => void
  onSessionClick: (session: Session) => void
  selectedSession: Session | null
  archiveFiles: ArchiveFile[]
  isLoadingArchive: boolean
  archiveError: string
  inspectionMasters: InspectionMasters | null
  isLoadingInspectionMasters: boolean
  inspectionMastersError: string
  equipment: Equipment[]
  selectedEquipment: Equipment | null
  onEquipmentClick: (equipment: Equipment) => void
  selectedMap: MapRecord | null
  onMapClick: (map: MapRecord) => void
  selectedShift: string | null
  selectedAssignee: string | null
  customAssigneeName: string
  onShiftChange: (shift: string | null) => void
  onAssigneeChange: (name: string | null) => void
  onCustomAssigneeNameChange: (name: string) => void
  inspectionFrequency: InspectionFrequency
  onInspectionFrequencyChange: (frequency: InspectionFrequency) => void
}

function Content({
  view,
  showContent3,
  showContent5,
  loginMessage,
  factories,
  selectedFactory,
  onFactorySelect,
  onSessionClick,
  selectedSession,
  archiveFiles,
  isLoadingArchive,
  archiveError,
  inspectionMasters,
  isLoadingInspectionMasters,
  inspectionMastersError,
  equipment,
  selectedEquipment,
  onEquipmentClick,
  selectedMap,
  onMapClick,
  selectedShift,
  selectedAssignee,
  customAssigneeName,
  onShiftChange,
  onAssigneeChange,
  onCustomAssigneeNameChange,
  inspectionFrequency,
  onInspectionFrequencyChange,
}: ContentProps) {
  if (view === 'title') {
    return (
      <Title
        loginMessage={loginMessage}
        factories={factories}
        selectedFactory={selectedFactory}
        onFactorySelect={onFactorySelect}
      />
    )
  }
  if (view === 'content1') {
    return (
      <Content1
        onSessionClick={onSessionClick}
        isLoadingArchive={isLoadingArchive}
        archiveError={archiveError}
      />
    )
  }
  if (view === 'content2') {
    return (
      <Content2
        session={selectedSession}
        files={archiveFiles}
        isLoading={isLoadingArchive}
        error={archiveError}
      />
    )
  }
  if (view === 'content3') {
    return (
      <Content3
        masters={inspectionMasters}
        isLoading={isLoadingInspectionMasters}
        error={inspectionMastersError}
        equipment={equipment}
        onEquipmentClick={onEquipmentClick}
        selectedShift={selectedShift}
        selectedAssignee={selectedAssignee}
        customAssigneeName={customAssigneeName}
        onShiftChange={onShiftChange}
        onAssigneeChange={onAssigneeChange}
        onCustomAssigneeNameChange={onCustomAssigneeNameChange}
        inspectionFrequency={inspectionFrequency}
        onInspectionFrequencyChange={onInspectionFrequencyChange}
      />
    )
  }
  if (view === 'content4') {
    return (
      <Content4
        equipment={selectedEquipment}
        showContent3={showContent3}
        masters={inspectionMasters}
        selectedShift={selectedShift}
        assigneeName={selectedAssignee === 'その他' ? customAssigneeName : selectedAssignee}
        inspectionFrequency={inspectionFrequency}
      />
    )
  }

  if (view === 'content5') {
    return <Content5 onMapClick={onMapClick} />
  }
  if (view === 'content6') {
    return (
      <Suspense fallback={<p role="status">地図ビューアーを読み込み中…</p>}>
        <Content6
          key={selectedMap ? `${selectedMap.id}:${selectedMap.updated_at}` : 'unselected'}
          map={selectedMap}
          showContent5={showContent5}
        />
      </Suspense>
    )
  }

  return <div>Content</div>
}

export default Content

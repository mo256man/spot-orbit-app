import "./Content3.css"
import type { InspectionMasters } from './InspectionMasters'
import type { Equipment, InspectionFrequency } from './Equipment'


type Content3Props = {
  masters: InspectionMasters | null
  isLoading: boolean
  error: string
  equipment: Equipment[]
  onEquipmentClick: (equipment: Equipment) => void
  selectedShift: string | null
  selectedAssignee: string | null
  customAssigneeName: string
  onShiftChange: (shift: string | null) => void
  onAssigneeChange: (name: string | null) => void
  onCustomAssigneeNameChange: (name: string) => void
  inspectionFrequency: InspectionFrequency
  onInspectionFrequencyChange: (frequency: InspectionFrequency) => void
}

function Content3({
  masters,
  isLoading,
  error,
  equipment,
  onEquipmentClick,
  selectedShift,
  selectedAssignee,
  customAssigneeName,
  onShiftChange,
  onAssigneeChange,
  onCustomAssigneeNameChange,
  inspectionFrequency,
  onInspectionFrequencyChange,
}: Content3Props) {
  const equipmentColumns = ['設備No', '設備名'] as const;
  const inspectionFrequencies: InspectionFrequency[] = ['日次', '週次', '月次']
  const assigneeNames = selectedShift && masters
    ? masters.assignees.rows
      .filter((row) => row['直'] === selectedShift)
      .map((row) => String(row['氏名']))
    : []

  const assigneeSelect = (
    <div className="assigneeSelectArea">
      <div className="smallTitle">担当者選択</div>
      <div className="assignee-controls">
        <label>
          直
          <select
            className="assigneeSelectChoku"
            value={selectedShift ?? ''}
            onChange={(event) => onShiftChange(event.target.value || null)}
          >
            <option value="">選択してください</option>
            <option value="A直">A直</option>
            <option value="B直">B直</option>
          </select>
        </label>
        <label>
          氏名
          <select
            className="assigneeSelectName"
            value={selectedAssignee ?? ''}
            disabled={selectedShift === null || !masters}
            onChange={(event) => onAssigneeChange(event.target.value || null)}
          >
            <option value="">選択してください</option>
            {assigneeNames.map((name, index) => (
              <option key={index} value={name}>{name}</option>
            ))}
            {selectedShift !== null && <option value="その他">その他</option>}
          </select>
        </label>
        <label>
          氏名（自由入力）
          <input
            type="text"
            value={customAssigneeName}
            disabled={selectedAssignee !== 'その他'}
            onChange={(event) => onCustomAssigneeNameChange(event.target.value)}
          />
        </label>
      </div>
    </div>
  );

  const equipmentTable = masters && (
    <div className="equipment-table-scroll">
      <table className="equipment-table" aria-label="設備">
        <thead>
          <tr>
            {equipmentColumns.map((column) => (
              <th key={column} scope="col">{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {equipment.map((row, index) => (
            <tr
              key={index}
              tabIndex={0}
              onClick={() => onEquipmentClick(row)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onEquipmentClick(row)
                }
              }}
            >
              {equipmentColumns.map((column) => (
                <td key={column}>{row[column] == null ? '' : String(row[column])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="content3-body">
      <div className="content-title-area">
        <div className="content-title">設備一覧</div>
      </div>
      {isLoading && <p role="status">設備点検マスタを読み込んでいます…</p>}
      {error && <p role="alert">{error}</p>}
      {assigneeSelect}
      <div className="inspection-frequency" role="radiogroup" aria-label="点検内容">
        <span>点検内容：</span>
        {inspectionFrequencies.map((frequency) => (
          <label key={frequency}>
            <input
              type="radio"
              name="inspectionFrequency"
              value={frequency}
              checked={inspectionFrequency === frequency}
              onChange={() => onInspectionFrequencyChange(frequency)}
            />
            {frequency}
          </label>
        ))}
      </div>
      {equipmentTable}
    </div>
  )
}

export default Content3

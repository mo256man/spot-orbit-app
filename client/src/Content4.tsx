import { useState } from 'react'
import './Content4.css'
import type { Equipment, InspectionFrequency } from './Equipment'
import type { InspectionMasters, MasterRow } from './InspectionMasters'

type Content4Props = {
  showContent3: () => void
  equipment: Equipment | null
  masters: InspectionMasters | null
  selectedShift: string | null
  assigneeName: string | null
  inspectionFrequency: InspectionFrequency
}

function InspectionInputCell({ row }: { row: MasterRow }) {
  const [value, setValue] = useState('')
  const [badInput, setBadInput] = useState(false)
  const minimum = row['基準min']
  const maximum = row['基準max']
  const numericValue = Number(value)
  const isOk = !badInput && (
    row['入力タイプ'] === 'S'
      ? value === row['基準S']
      : row['入力タイプ'] === 'N' &&
        typeof minimum === 'number' && Number.isFinite(minimum) &&
        typeof maximum === 'number' && Number.isFinite(maximum) &&
        Number.isFinite(numericValue) &&
        numericValue >= minimum && numericValue <= maximum
  )
  const status = value === '' && !badInput ? 'pending' : isOk ? 'ok' : 'ng'
  const selectionOptions = typeof row['選択肢S'] === 'string'
    ? row['選択肢S'].split(',').map((option) => option.trim()).filter((option) => option !== '')
    : []
  const toggleSelection = () => {
    setValue((current) => selectionOptions[selectionOptions.indexOf(current) + 1] ?? '')
  }

  if (row['入力タイプ'] === 'S' && selectionOptions.length === 0) {
    return <td><span role="alert">選択肢Sが不正です。</span></td>
  }

  return (
    <td className={`inspection-input-${status}`}>
      {row['入力タイプ'] === 'S' ? (
        <div
          className="inspection-selection"
          role="button"
          tabIndex={0}
          aria-label={`点検No ${row['点検No']} の入力：${value || '未入力'}。押すと切り替わります。`}
          onClick={toggleSelection}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              toggleSelection()
            }
          }}
        >
          {value}
        </div>
      ) : row['入力タイプ'] === 'N' ? (
        <input
          className="inspection-input"
          type="number"
          step="any"
          min={typeof minimum === 'number' ? minimum : undefined}
          max={typeof maximum === 'number' ? maximum : undefined}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setBadInput(event.target.validity.badInput)
          }}
          aria-label={`点検No ${row['点検No']} の入力`}
        />
      ) : (
        <span role="alert">入力タイプが不正です。</span>
      )}
    </td>
  )
}

function Content4({
  equipment,
  masters,
  selectedShift,
  assigneeName,
  showContent3,
  inspectionFrequency,
}: Content4Props) {
  const inspectionItemColumns = ['点検No', '点検項目', '点検法', '判定基準']
  const backButton = <button type="button" onClick={showContent3}>設備一覧に戻る</button>

  if (!equipment || !masters) {
    return (
      <div className="content4-body">
        {backButton}
        <p>設備点検帳票から設備を選択してください。</p>
      </div>
    )
  }

  const inspectionNos = new Set(equipment.点検項目[inspectionFrequency])
  const inspectionItems = masters.inspectionItems.rows.filter((row) => {
    const inspectionNo = row['点検No']
    return (
      (typeof inspectionNo === 'number' ||
        (typeof inspectionNo === 'string' && inspectionNo.trim() !== '')) &&
      inspectionNos.has(String(inspectionNo).trim())
    )
  })

  const inspectionTable = (
    <div className="inspection-items-table-scroll">
      <table className="inspection-items-table" aria-label="点検項目">
        <thead>
          <tr>
            {inspectionItemColumns.map((column) => (
              <th key={column} scope="col">{column}</th>
            ))}
            <th scope="col">入力</th>
          </tr>
        </thead>
        <tbody>
          {inspectionItems.map((row, index) => (
            <tr key={`${equipment.設備No}-${inspectionFrequency}-${row['点検No']}-${index}`}>
              {inspectionItemColumns.map((column) => (
                <td key={column}>{row[column] == null ? '' : String(row[column])}</td>
              ))}
              <InspectionInputCell row={row} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="content4-body">
      <div className="content-title-area">
        {backButton}
        <div className="content-title">設備点検項目</div>
        <div className="normalFont">設備名: {equipment.設備名}</div>
        <div className="normalFont">点検内容：{inspectionFrequency}</div>
        <div className="normalFont">担当： {selectedShift ?? '未選択'}  {assigneeName === null ? '未選択' : assigneeName || '未入力'}</div>
      </div>

      {inspectionItems.length === 0 && <p>該当する点検項目はありません。</p>}
      {inspectionItems.length > 0 && inspectionTable}
    </div>
  )
}

export default Content4

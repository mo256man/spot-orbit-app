import path from 'node:path'
import ExcelJS from 'exceljs'
import type { CellValue, Worksheet } from 'exceljs'

type MasterValue = string | number | boolean | null
type MasterTable = {
  columns: string[]
  rows: Record<string, MasterValue>[]
}

function cellValue(value: CellValue): MasterValue {
  if (value === null || value === undefined) return null
  if (typeof value !== 'object') return value
  if (value instanceof Date) return value.toISOString()
  if ('richText' in value) return value.richText.map((part) => part.text).join('')
  if ('text' in value) return value.text
  if ('formula' in value || 'sharedFormula' in value) {
    if (value.result === undefined) {
      throw new Error('計算結果が保存されていない数式があります。Excelで再計算して保存してください。')
    }
    return cellValue(value.result)
  }
  throw new Error(`Excelセルにエラーがあります: ${value.error}`)
}

function readTable(worksheet: Worksheet | undefined, name: string): MasterTable {
  if (!worksheet) throw new Error(`${name}テーブルのワークシートがありません。`)
  const table = worksheet.getTable(name)
  if (!table || !('table' in table)) throw new Error(`${name}テーブルがありません。`)
  const model: unknown = table.table
  if (
    typeof model !== 'object' || model === null ||
    !('tableRef' in model) || typeof model.tableRef !== 'string' ||
    !('columns' in model) || !Array.isArray(model.columns)
  ) {
    throw new Error(`${name}テーブルの範囲が不正です。`)
  }
  const [start, end] = model.tableRef.split(':')
  if (!start || !end) throw new Error(`${name}テーブルの範囲が不正です。`)
  const first = worksheet.getCell(start)
  const last = worksheet.getCell(end)
  const columns = model.columns.map((column: unknown) => {
    if (
      typeof column !== 'object' || column === null ||
      !('name' in column) || typeof column.name !== 'string'
    ) {
      throw new Error(`${name}テーブルの列名が不正です。`)
    }
    return column.name
  })
  const rows: MasterTable['rows'] = []
  // The master tables have one header row; ExcelJS misreads an omitted headerRowCount as false.
  for (let row = Number(first.row) + 1; row <= Number(last.row) - (table.totalsRow ? 1 : 0); row++) {
    rows.push(Object.fromEntries(columns.map((column, index) => [
      column,
      cellValue(worksheet.getCell(row, Number(first.col) + index).value),
    ])))
  }
  return { columns, rows }
}

export async function readInspectionMasters(
  filename = path.resolve(import.meta.dirname, '..', '..', 'IM部設備点検.xlsx'),
) {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(filename)
  return {
    equipment: readTable(workbook.getWorksheet('設備マスタ'), '設備'),
    inspectionItems: readTable(workbook.getWorksheet('点検項目マスタ'), '点検項目'),
    assignees: readTable(workbook.getWorksheet('担当マスタ'), '担当'),
  }
}

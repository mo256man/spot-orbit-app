type MasterValue = string | number | boolean | null

export type MasterRow = Record<string, MasterValue>

type MasterTable = {
  columns: string[]
  rows: MasterRow[]
}

export type InspectionMasters = {
  equipment: MasterTable
  inspectionItems: MasterTable
  assignees: MasterTable
}

function isMasterTable(value: unknown): value is MasterTable {
  if (
    typeof value !== 'object' || value === null ||
    !('columns' in value) || !Array.isArray(value.columns) ||
    !value.columns.every((column: unknown) => typeof column === 'string') ||
    !('rows' in value) || !Array.isArray(value.rows)
  ) return false
  const columns: string[] = value.columns
  return value.rows.every((row: unknown) =>
    typeof row === 'object' && row !== null &&
    columns.every((column) => column in row) &&
    Object.values(row).every((cell: unknown) =>
      cell === null || typeof cell === 'string' ||
      typeof cell === 'number' || typeof cell === 'boolean',
    ),
  )
}

export function isInspectionMasters(value: unknown): value is InspectionMasters {
  return typeof value === 'object' && value !== null &&
    'equipment' in value && isMasterTable(value.equipment) &&
    'inspectionItems' in value && isMasterTable(value.inspectionItems) &&
    'assignees' in value && isMasterTable(value.assignees)
}

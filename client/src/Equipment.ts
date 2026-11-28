import type { MasterRow } from './InspectionMasters'

export type InspectionFrequency = '日次' | '週次' | '月次'

export class Equipment {
  readonly 設備No: string | number
  readonly 設備名: string
  readonly 点検項目: Record<InspectionFrequency, string[]>

  constructor(row: MasterRow) {
    if (
      (typeof row['設備No'] !== 'string' && typeof row['設備No'] !== 'number') ||
      typeof row['設備名'] !== 'string'
    ) {
      throw new Error('設備Noまたは設備名が不正です。')
    }

    this.設備No = row['設備No']
    this.設備名 = row['設備名']
    const parseInspectionItems = (frequency: InspectionFrequency): string[] => {
      const column = `点検項目（${frequency}）`
      const inspectionItems = row[column]
      if (inspectionItems === null || inspectionItems === '') return []
      if (
        typeof inspectionItems !== 'string' &&
        !(typeof inspectionItems === 'number' && Number.isFinite(inspectionItems))
      ) {
        throw new Error(`設備No ${this.設備No}：${column}は文字列または数値で指定してください。`)
      }
      return String(inspectionItems).split(',').map((item) => {
        const inspectionNo = item.trim()
        if (inspectionNo === '') {
          throw new Error(`設備No ${this.設備No}：${column}に空の点検Noがあります。`)
        }
        return inspectionNo
      })
    }
    this.点検項目 = {
      日次: parseInspectionItems('日次'),
      週次: parseInspectionItems('週次'),
      月次: parseInspectionItems('月次'),
    }
  }
}

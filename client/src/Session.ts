export class Session {
  readonly start: string
  readonly missionName: string
  readonly durationS: string | number | null
  readonly robotName: string | undefined
  readonly timeMotorsOnS: number
  readonly timeMovingS: number
  readonly distanceTraveledM: number
  readonly status: string
  readonly worstSeverity: string
  readonly runId: string

  constructor(value: unknown) {
    if (
      typeof value !== 'object' ||
      value === null ||
      Array.isArray(value) ||
      !('start' in value) ||
      typeof value.start !== 'string' ||
      !Number.isFinite(Date.parse(value.start)) ||
      !('missionName' in value) ||
      typeof value.missionName !== 'string' ||
      !('durationS' in value) ||
      !(
        value.durationS === null ||
        typeof value.durationS === 'string' ||
        (typeof value.durationS === 'number' && Number.isFinite(value.durationS))
      ) ||
      ('robotName' in value && typeof value.robotName !== 'string') ||
      !('timeMotorsOnS' in value) ||
      typeof value.timeMotorsOnS !== 'number' ||
      !Number.isFinite(value.timeMotorsOnS) ||
      !('timeMovingS' in value) ||
      typeof value.timeMovingS !== 'number' ||
      !Number.isFinite(value.timeMovingS) ||
      !('distanceTraveledM' in value) ||
      typeof value.distanceTraveledM !== 'number' ||
      !Number.isFinite(value.distanceTraveledM) ||
      !('status' in value) ||
      typeof value.status !== 'string' ||
      !('worstSeverity' in value) ||
      typeof value.worstSeverity !== 'string' ||
      !('runId' in value) ||
      typeof value.runId !== 'string'
    ) {
      throw new Error('サーバーからのセッションレコードが不正です。')
    }

    this.start = value.start
    this.missionName = value.missionName
    this.durationS = value.durationS
    this.robotName =
      'robotName' in value && typeof value.robotName === 'string'
        ? value.robotName
        : undefined
    this.timeMotorsOnS = value.timeMotorsOnS
    this.timeMovingS = value.timeMovingS
    this.distanceTraveledM = value.distanceTraveledM
    this.status = value.status
    this.worstSeverity = value.worstSeverity
    this.runId = value.runId
  }

  get startJST(): string {
    const jst = new Date(Date.parse(this.start) + 9 * 60 * 60 * 1000)
    return jst.toISOString().slice(0, 19).replace('T', ' ')
  }
}

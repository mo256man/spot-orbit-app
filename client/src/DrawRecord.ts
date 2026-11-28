// drawテーブルとAPIのレコード形式。座標・サイズは画像の幅・高さで0~1に正規化する。
export type DrawRecord = {
  x: number
  y: number
  color: string
} & (
  | { type: 'rectangle'; width: number; height: number; filled: 0 | 1; stroke_width: number; text: null; font_size: null }
  | { type: 'text'; width: null; height: null; filled: null; stroke_width: null; text: string; font_size: number }
)

function isNormalized(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
}

export function isDrawRecord(value: unknown): value is DrawRecord {
  if (typeof value !== 'object' || value === null) return false
  if (
    !('x' in value) || !isNormalized(value.x) ||
    !('y' in value) || !isNormalized(value.y) ||
    !('color' in value) || typeof value.color !== 'string' ||
    !('type' in value) ||
    !('width' in value) || !('height' in value) || !('filled' in value) ||
    !('stroke_width' in value) || !('text' in value) || !('font_size' in value)
  ) {
    return false
  }
  if (value.type === 'rectangle') {
    return isNormalized(value.width) && isNormalized(value.height) &&
      (value.filled === 0 || value.filled === 1) &&
      isPositiveInteger(value.stroke_width) &&
      value.text === null && value.font_size === null
  }
  if (value.type === 'text') {
    return value.width === null && value.height === null &&
      value.filled === null && value.stroke_width === null &&
      typeof value.text === 'string' && value.text.trim() !== '' &&
      isPositiveInteger(value.font_size)
  }
  return false
}

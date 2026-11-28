export type MapRecord = {
  id: number
  name: string
  description: string | null
  image_filename: string
  image_width: number
  image_height: number
  created_at: string
  updated_at: string
}

export function isMapRecord(value: unknown): value is MapRecord {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'number' &&
    'name' in value && typeof value.name === 'string' &&
    'description' in value && (value.description === null || typeof value.description === 'string') &&
    'image_filename' in value && typeof value.image_filename === 'string' &&
    'image_width' in value && typeof value.image_width === 'number' &&
    'image_height' in value && typeof value.image_height === 'number' &&
    'created_at' in value && typeof value.created_at === 'string' &&
    'updated_at' in value && typeof value.updated_at === 'string'
}

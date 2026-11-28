export type ArchiveFile = {
  path: string
  name: string
  extension: string
  imageUrl: string | null
  jsonContent: string | null
}

export function isArchiveFile(value: unknown): value is ArchiveFile {
  return (
    typeof value === 'object' &&
    value !== null &&
    'path' in value &&
    typeof value.path === 'string' &&
    'name' in value &&
    typeof value.name === 'string' &&
    'extension' in value &&
    typeof value.extension === 'string' &&
    'imageUrl' in value &&
    (value.imageUrl === null ||
      (typeof value.imageUrl === 'string' &&
        value.imageUrl.startsWith('data:image/jpeg;base64,'))) &&
    'jsonContent' in value &&
    (value.jsonContent === null || typeof value.jsonContent === 'string')
  )
}

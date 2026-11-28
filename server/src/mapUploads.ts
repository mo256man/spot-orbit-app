import { randomUUID } from 'node:crypto'
import { existsSync, linkSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import type { ErrorRequestHandler } from 'express'
import { imageSize } from 'image-size'
import multer from 'multer'

const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

type MapMetadata = {
  name: string
  description: string | null
  filename: string
  width: number
  height: number
  overwrite: boolean
}

class MapConflictError extends Error {
  constructor() {
    super('同名の画像が既に存在します。上書きしますか？')
  }
}

function isImageFilename(filename: unknown): filename is string {
  return typeof filename === 'string' &&
    filename.length <= 255 &&
    !/[<>:"/\\|?*\x00-\x1f]/.test(filename) &&
    !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(filename) &&
    /\.(png|jpe?g)$/i.test(filename)
}

function parseMapId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) && id >= 1 ? id : null
}

function persistMap(
  databasePath: string,
  destination: string,
  temporaryPath: string,
  metadata: MapMetadata,
) {
  if (!statSync(databasePath).isFile()) {
    throw new Error('spot.sqlite must be an existing database file.')
  }
  const database = new DatabaseSync(databasePath)
  const backupPath = path.join(path.dirname(destination), `.${randomUUID()}.backup`)
  let transaction = false
  let published = false
  let backedUp = false
  let committed = false
  try {
    database.exec('BEGIN IMMEDIATE')
    transaction = true
    const matches = database.prepare(
      'SELECT id FROM map WHERE image_filename = ? COLLATE NOCASE',
    ).all(metadata.filename)
    if (!metadata.overwrite && (existsSync(destination) || matches.length > 0)) {
      throw new MapConflictError()
    }
    if (matches.length > 1) {
      throw new Error('Multiple map records have the same image_filename.')
    }
    const existing = matches[0]
    let id: number | bigint
    if (existing) {
      if (typeof existing.id !== 'number') throw new Error('Invalid map record id.')
      id = existing.id
      database.prepare(`
        UPDATE map
        SET name = ?, description = ?, image_filename = ?,
            image_width = ?, image_height = ?, updated_at = datetime('now', '+9 hours')
        WHERE id = ?
      `).run(
        metadata.name, metadata.description, metadata.filename,
        metadata.width, metadata.height, id,
      )
    } else {
      const result = database.prepare(`
        INSERT INTO map (
          name, description, image_filename, image_width, image_height,
          created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, datetime('now', '+9 hours'), datetime('now', '+9 hours'))
      `).run(
        metadata.name, metadata.description, metadata.filename,
        metadata.width, metadata.height,
      )
      id = result.lastInsertRowid
    }
    const map = database.prepare(`
      SELECT id, name, description, image_filename, image_width, image_height,
             created_at, updated_at
      FROM map WHERE id = ?
    `).get(id)
    if (!map) throw new Error('The saved map record could not be read.')

    // Publish only a complete file, keeping the previous image until the DB commit.
    if (existsSync(destination)) {
      renameSync(destination, backupPath)
      backedUp = true
    }
    linkSync(temporaryPath, destination)
    published = true
    database.exec('COMMIT')
    transaction = false
    committed = true
    return map
  } catch (error) {
    const errors: unknown[] = [error]
    if (transaction) {
      try {
        database.exec('ROLLBACK')
      } catch (rollbackError) {
        errors.push(rollbackError)
      }
    }
    try {
      if (published) unlinkSync(destination)
      if (backedUp) renameSync(backupPath, destination)
    } catch (restoreError) {
      errors.push(restoreError)
    }
    if (errors.length > 1) {
      throw new AggregateError(errors, 'Map save failed; rollback or image restoration also failed.')
    }
    throw error
  } finally {
    database.close()
    if (committed && backedUp) {
      try {
        unlinkSync(backupPath)
      } catch (error) {
        console.error('Map saved, but backup image cleanup failed:', error)
      }
    }
  }
}

export function createMapUploadRouter(
  directory = path.resolve(import.meta.dirname, '..', 'map'),
  databasePath = path.resolve(import.meta.dirname, '..', 'spot.sqlite'),
) {
  const router = express.Router()
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_SIZE, files: 1, fields: 4 },
  })

  router.use((_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store')
    next()
  })

  router.get('/', (_request, response) => {
    const database = new DatabaseSync(databasePath, { readOnly: true })
    try {
      const maps = database.prepare(`
        SELECT id, name, description, image_filename, image_width, image_height,
               created_at, updated_at
        FROM map ORDER BY id DESC
      `).all()
      response.json(maps)
    } finally {
      database.close()
    }
  })

  router.get('/check', (request, response) => {
    const filename = request.query.filename
    if (!isImageFilename(filename)) {
      response.status(400).json({ error: '有効なPNG・JPEGのファイル名を指定してください。' })
      return
    }
    const database = new DatabaseSync(databasePath, { readOnly: true })
    try {
      const registered = database.prepare(
        'SELECT id FROM map WHERE image_filename = ? COLLATE NOCASE',
      ).get(filename) !== undefined
      response.json({ exists: existsSync(path.join(directory, filename)) || registered })
    } finally {
      database.close()
    }
  })

  router.post(
    '/',
    upload.single('image'),
    async (request, response) => {
      const fields: unknown = request.body
      if (
        typeof fields !== 'object' || fields === null ||
        !('filename' in fields) || !isImageFilename(fields.filename)
      ) {
        response.status(400).json({ error: '有効なPNG・JPEGのファイル名を指定してください。' })
        return
      }
      if (!('name' in fields) || typeof fields.name !== 'string' || !fields.name.trim()) {
        response.status(400).json({ error: '名前を入力してください。' })
        return
      }
      const description = 'description' in fields ? fields.description : ''
      if (typeof description !== 'string') {
        response.status(400).json({ error: '説明は文字列で入力してください。' })
        return
      }
      const filename = fields.filename
      const overwrite = 'overwrite' in fields ? fields.overwrite : undefined
      if (overwrite !== undefined && overwrite !== 'true') {
        response.status(400).json({ error: '上書き指定が不正です。' })
        return
      }

      const image = request.file?.buffer
      if (!image || image.length === 0) {
        response.status(400).json({ error: '画像ファイルを選択してください。' })
        return
      }
      const isPng = image.subarray(0, 8).equals(PNG_SIGNATURE)
      const isJpeg = image.length >= 3 &&
        image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
      const extension = path.extname(filename).toLowerCase()
      if (!(extension === '.png' ? isPng : isJpeg)) {
        response.status(415).json({ error: '拡張子と内容が一致するPNG・JPEG画像を選択してください。' })
        return
      }

      let dimensions: ReturnType<typeof imageSize>
      try {
        dimensions = imageSize(image)
      } catch (error) {
        console.warn('Invalid map image:', error)
        response.status(415).json({ error: '画像サイズを取得できません。有効なPNG・JPEG画像を選択してください。' })
        return
      }
      if (
        !Number.isSafeInteger(dimensions.width) || dimensions.width <= 0 ||
        !Number.isSafeInteger(dimensions.height) || dimensions.height <= 0
      ) {
        response.status(415).json({ error: '画像の縦横サイズが不正です。' })
        return
      }

      await mkdir(directory, { recursive: true })
      const temporaryPath = path.join(directory, `.${randomUUID()}.upload`)
      try {
        await writeFile(temporaryPath, image, { flag: 'wx' })
        const map = persistMap(databasePath, path.join(directory, filename), temporaryPath, {
          name: fields.name.trim(),
          description: description.trim() || null,
          filename,
          width: dimensions.width,
          height: dimensions.height,
          overwrite: overwrite === 'true',
        })
        response.status(201).json({ filename, size: image.length, map })
      } finally {
        try {
          await rm(temporaryPath, { force: true })
        } catch (error) {
          console.error('Map upload temporary file cleanup failed:', error)
        }
      }
    },
  )

  router.patch('/:id', express.json({ limit: '64kb' }), (request, response) => {
    const mapId = parseMapId(request.params.id)
    if (mapId === null) {
      response.status(400).json({ error: '地図IDが不正です。' })
      return
    }
    const body: unknown = request.body
    if (
      typeof body !== 'object' || body === null ||
      !('name' in body) || typeof body.name !== 'string' || !body.name.trim()
    ) {
      response.status(400).json({ error: '名前を入力してください。' })
      return
    }
    const description = 'description' in body ? body.description : ''
    if (typeof description !== 'string') {
      response.status(400).json({ error: '説明は文字列で入力してください。' })
      return
    }

    const database = new DatabaseSync(databasePath)
    try {
      const existing = database.prepare('SELECT id FROM map WHERE id = ?').get(mapId)
      if (!existing) {
        response.status(404).json({ error: '指定された地図が見つかりません。' })
        return
      }
      database.prepare(`
        UPDATE map
        SET name = ?, description = ?, updated_at = datetime('now', '+9 hours')
        WHERE id = ?
      `).run(body.name.trim(), description.trim() || null, mapId)
      const map = database.prepare(`
        SELECT id, name, description, image_filename, image_width, image_height,
               created_at, updated_at
        FROM map WHERE id = ?
      `).get(mapId)
      response.json({ map })
    } finally {
      database.close()
    }
  })

  router.delete('/:id', (request, response) => {
    const mapId = parseMapId(request.params.id)
    if (mapId === null) {
      response.status(400).json({ error: '地図IDが不正です。' })
      return
    }

    const database = new DatabaseSync(databasePath)
    const backupPath = path.join(directory, `.${randomUUID()}.backup`)
    let transaction = false
    let moved = false
    let committed = false
    let destination = ''
    try {
      database.exec('PRAGMA foreign_keys = ON')
      database.exec('BEGIN IMMEDIATE')
      transaction = true
      const map = database.prepare(
        'SELECT image_filename FROM map WHERE id = ?',
      ).get(mapId)
      if (
        typeof map !== 'object' || map === null ||
        !('image_filename' in map) || typeof map.image_filename !== 'string'
      ) {
        database.exec('ROLLBACK')
        transaction = false
        response.status(404).json({ error: '指定された地図が見つかりません。' })
        return
      }
      destination = path.join(directory, map.image_filename)
      const duplicate = database.prepare(`
        SELECT 1
        FROM map
        WHERE image_filename = ? COLLATE NOCASE AND id <> ?
        LIMIT 1
      `).get(map.image_filename, mapId) !== undefined
      if (!duplicate && existsSync(destination)) {
        renameSync(destination, backupPath)
        moved = true
      }
      database.prepare('DELETE FROM draw WHERE map_id = ?').run(mapId)
      database.prepare('DELETE FROM map WHERE id = ?').run(mapId)
      database.exec('COMMIT')
      transaction = false
      committed = true
      response.json({ deleted: true, id: mapId })
    } catch (error) {
      const errors: unknown[] = [error]
      if (transaction) {
        try {
          database.exec('ROLLBACK')
        } catch (rollbackError) {
          errors.push(rollbackError)
        }
      }
      if (moved) {
        try {
          renameSync(backupPath, destination)
        } catch (restoreError) {
          errors.push(restoreError)
        }
      }
      if (errors.length > 1) {
        throw new AggregateError(errors, 'Map delete failed; rollback or image restore also failed.')
      }
      throw error
    } finally {
      database.close()
      if (committed && moved) {
        try {
          unlinkSync(backupPath)
        } catch (error) {
          console.error('Map deleted, but backup image cleanup failed:', error)
        }
      }
    }
  })

  router.all('/', (_request, response) => {
    response.setHeader('Allow', 'GET, POST')
    response.status(405).json({ error: 'Method not allowed.' })
  })

  router.all('/:id', (_request, response) => {
    response.setHeader('Allow', 'PATCH, DELETE')
    response.status(405).json({ error: 'Method not allowed.' })
  })

  const handleUploadError: ErrorRequestHandler = (error: unknown, request, response, next) => {
    console.error('Map request failed:', error)
    if (response.headersSent) {
      next(error)
      return
    }
    if (error instanceof MapConflictError) {
      response.status(409).json({ error: error.message })
      return
    }
    if (error instanceof multer.MulterError) {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? '画像のサイズは10MiB以下にしてください。'
        : error.code === 'LIMIT_FIELD_VALUE'
          ? '名前または説明が長すぎます。'
          : '画像は1枚だけ選択し、正しい形式で送信してください。'
      response.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: message })
      return
    }
    response.status(500).json({
      error: request.method === 'GET'
        ? '画像情報の取得に失敗しました。サーバーの状態を確認してください。'
        : request.method === 'DELETE'
          ? '画像情報の削除に失敗しました。サーバーの状態を確認してください。'
          : request.method === 'PATCH'
            ? '画像情報の修正に失敗しました。サーバーの状態を確認してください。'
        : '画像の保存またはDB登録に失敗しました。サーバーの状態を確認してください。',
    })
  }
  router.use(handleUploadError)

  return router
}

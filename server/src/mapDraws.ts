import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import type { ErrorRequestHandler } from 'express'

const MAX_DRAWS = 1000
const COLOR_PATTERN = /^#[0-9a-f]{6}$/

function isNormalized(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
}

type DrawInput = {
  x: number
  y: number
  color: string
} & (
  | { type: 'rectangle'; width: number; height: number; filled: 0 | 1; stroke_width: number; text: null; font_size: null }
  | { type: 'text'; width: null; height: null; filled: null; stroke_width: null; text: string; font_size: number }
)

function isDrawInput(value: unknown): value is DrawInput {
  if (typeof value !== 'object' || value === null) return false
  if (
    !('x' in value) || !isNormalized(value.x) ||
    !('y' in value) || !isNormalized(value.y) ||
    !('color' in value) || typeof value.color !== 'string' || !COLOR_PATTERN.test(value.color) ||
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

function parseMapId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) && id >= 1 ? id : null
}

export function createMapDrawRouter(
  databasePath = path.resolve(import.meta.dirname, '..', 'spot.sqlite'),
) {
  const router = express.Router()

  router.use((_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store')
    next()
  })

  router.get('/:id/draws', (request, response) => {
    const mapId = parseMapId(request.params.id)
    if (mapId === null) {
      response.status(400).json({ error: '地図IDが不正です。' })
      return
    }
    const database = new DatabaseSync(databasePath, { readOnly: true })
    try {
      if (!database.prepare('SELECT id FROM map WHERE id = ?').get(mapId)) {
        response.status(404).json({ error: '指定された地図が見つかりません。' })
        return
      }
      const draws = database.prepare(`
        SELECT draw_id, type, x, y, width, height, color, filled, stroke_width, text, font_size
        FROM draw WHERE map_id = ? ORDER BY draw_order, draw_id
      `).all(mapId)
      response.json(draws)
    } finally {
      database.close()
    }
  })

  router.put('/:id/draws', express.json({ limit: '1mb' }), (request, response) => {
    const mapId = parseMapId(request.params.id)
    if (mapId === null) {
      response.status(400).json({ error: '地図IDが不正です。' })
      return
    }
    const draws: unknown = request.body
    if (!Array.isArray(draws) || draws.length > MAX_DRAWS || !draws.every(isDrawInput)) {
      response.status(400).json({ error: '描画データの形式が不正です。' })
      return
    }
    const database = new DatabaseSync(databasePath)
    let transaction = false
    try {
      database.exec('PRAGMA foreign_keys = ON')
      database.exec('BEGIN IMMEDIATE')
      transaction = true
      if (!database.prepare('SELECT id FROM map WHERE id = ?').get(mapId)) {
        database.exec('ROLLBACK')
        transaction = false
        response.status(404).json({ error: '指定された地図が見つかりません。' })
        return
      }
      // 地図単位の全置換で、配列の並び順をそのままdraw_orderに保存する。
      database.prepare('DELETE FROM draw WHERE map_id = ?').run(mapId)
      const insert = database.prepare(`
        INSERT INTO draw (
          map_id, draw_order, type, x, y, width, height,
          color, filled, stroke_width, text, font_size
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      draws.forEach((draw, index) => {
        insert.run(
          mapId, index, draw.type, draw.x, draw.y, draw.width, draw.height,
          draw.color, draw.filled, draw.stroke_width, draw.text, draw.font_size,
        )
      })
      database.exec('COMMIT')
      transaction = false
      response.json({ saved: draws.length })
    } catch (error) {
      if (transaction) {
        try {
          database.exec('ROLLBACK')
        } catch (rollbackError) {
          throw new AggregateError([error, rollbackError], 'Draw save failed; rollback also failed.')
        }
      }
      throw error
    } finally {
      database.close()
    }
  })

  router.all('/:id/draws', (_request, response) => {
    response.setHeader('Allow', 'GET, PUT')
    response.status(405).json({ error: 'Method not allowed.' })
  })

  const handleDrawError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    console.error('Map draw request failed:', error)
    if (response.headersSent) {
      next(error)
      return
    }
    if (
      typeof error === 'object' && error !== null &&
      'type' in error && error.type === 'entity.parse.failed'
    ) {
      response.status(400).json({ error: '描画データのJSONが不正です。' })
      return
    }
    response.status(500).json({ error: '描画データの保存または取得に失敗しました。サーバーの状態を確認してください。' })
  }
  router.use(handleDrawError)

  return router
}

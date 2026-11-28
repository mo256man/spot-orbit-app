import http from 'node:http'
import https from 'node:https'
import { networkInterfaces } from 'node:os'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Socket } from 'node:net'
import { TLSSocket } from 'node:tls'
import { DatabaseSync } from 'node:sqlite'
import { unzip } from 'fflate'
import type { Unzipped } from 'fflate'
import express from 'express'
import type { ErrorRequestHandler } from 'express'
import { readInspectionMasters } from './inspectionMasters.ts'
import { createMapDrawRouter } from './mapDraws.ts'
import { createMapUploadRouter } from './mapUploads.ts'

type AuthenticationResult = {
  connection: string
  date: string | null
}

type ApiResult = AuthenticationResult & {
  body: Buffer
}

type ArchiveFile = {
  path: string
  name: string
  extension: string
  imageUrl: string | null
  jsonContent: string | null
}

type Factory = {
  factoryId: number
  factoryName: string
}

const NO_PROXY = '10.3.30.101'
const API_URL = 'https://10.3.30.101/api/v0/api_token/authenticate'
const SESSIONS_API_URL = 'https://10.3.30.101/api/v0/run_statistics/sessions'
const RUN_ARCHIVES_API_URL = 'https://10.3.30.101/api/v0/run_archives'
function readAccessToken(): string | null {
  let secretText: string
  try {
    secretText = readFileSync(path.join(import.meta.dirname, '..', 'secret.txt'), 'utf8')
  } catch (error) {
    if (
      typeof error !== 'object' || error === null ||
      !('code' in error) || error.code !== 'ENOENT'
    ) {
      throw error
    }
    console.info('secret.txt is not configured. SPOT API access is disabled.')
    return null
  }

  let secrets: unknown
  try {
    secrets = JSON.parse(secretText)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new Error('secret.txt must contain valid JSON with quoted keys and string values.')
  }

  if (
    secrets === null ||
    typeof secrets !== 'object' ||
    Array.isArray(secrets) ||
    !('TOKEN' in secrets) ||
    typeof secrets.TOKEN !== 'string' ||
    !secrets.TOKEN.trim()
  ) {
    throw new Error('secret.txt must contain a non-empty TOKEN string.')
  }

  return secrets.TOKEN.trim()
}

const ACCESS_TOKEN = readAccessToken()
const PORT = 3001

function redactAccessToken(message: string): string {
  return ACCESS_TOKEN === null ? message : message.replaceAll(ACCESS_TOKEN, '[REDACTED]')
}

process.env.NO_PROXY = [process.env.NO_PROXY, NO_PROXY].filter(Boolean).join(',')

// Use a direct connection regardless of the global proxy configuration.
const apiAgent = new https.Agent({
  // Temporary workaround for the expired API certificate; restore verification after renewal.
  rejectUnauthorized: false,
})

function logHeader(
  prefix: string,
  name: string,
  value: string | number | readonly string[] | undefined,
): void {
  const sensitive = /^(authorization|proxy-authorization|cookie|set-cookie)$/i.test(name)
  console.log(`${prefix} ${name}: ${sensitive ? '[REDACTED]' : value}`)
}

function formatConnection(socket: Socket): string {
  return `Connected to ${socket.remoteAddress}:${socket.remotePort} from ${socket.localAddress}:${socket.localPort}`
}

function requestApi(
  url: string,
  label: string,
  accept = 'application/json',
): Promise<ApiResult> {
  return new Promise<ApiResult>((resolve, reject) => {
    if (ACCESS_TOKEN === null) {
      reject(new Error('SPOT API access is disabled because secret.txt is not configured.'))
      return
    }
    const request = https.request(url, {
      method: 'GET',
      agent: apiAgent,
      headers: {
        Accept: accept,
        Authorization: `Bearer ${ACCESS_TOKEN}`,
      },
    }, (response) => {
      const connection = formatConnection(response.socket)
      const date = response.headers.date || null
      console.log(`< HTTP/${response.httpVersion} ${response.statusCode} ${response.statusMessage}`)
      for (let index = 0; index < response.rawHeaders.length; index += 2) {
        const name = response.rawHeaders[index]
        if (name !== undefined) {
          logHeader('<', name, response.rawHeaders[index + 1])
        }
      }
      console.log('<')

      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => {
        chunks.push(chunk)
      })
      response.on('error', reject)
      response.on('end', () => {
        const statusCode = response.statusCode
        const body = Buffer.concat(chunks)
        if (label !== 'Sessions') {
          console.log(
            `${label} API response (HTTP ${statusCode}):\n${
              accept === 'application/json' ? body.toString('utf8') : `${body.length} bytes`
            }`,
          )
        }
        if (!statusCode || statusCode < 200 || statusCode >= 300) {
          reject(new Error(`${label} API returned HTTP ${statusCode}.`))
          return
        }
        resolve({ connection, date, body })
      })
    })

    console.log(`* Connecting to ${url} directly (no proxy)`)
    console.log('* WARNING: TLS certificate verification is disabled.')
    console.log(`> ${request.method} ${request.path} HTTP/1.1`)
    for (const name of request.getHeaderNames()) {
      logHeader('>', name, request.getHeader(name))
    }
    console.log('>')

    request.on('socket', (socket) => {
      function logConnection(): void {
        console.log(`* ${formatConnection(socket)}`)
        if (socket instanceof TLSSocket) {
          console.log(`* TLS protocol: ${socket.getProtocol()}`)
          console.log('* TLS cipher:', socket.getCipher())
          console.log(`* ALPN: ${socket.alpnProtocol || '(not negotiated)'}`)
          console.log(`* Certificate authorized: ${socket.authorized}`)
          if (socket.authorizationError) {
            console.log('* Certificate verification error:', socket.authorizationError)
          }
        }
      }

      if (socket.connecting) {
        socket.once('secureConnect', logConnection)
      } else {
        logConnection()
      }
    })

    const timeout = setTimeout(() => {
      const error = Object.assign(new Error(`${label} API request timed out.`), {
        code: 'ETIMEDOUT',
      })
      reject(error)
      request.destroy(error)
    }, 10000)
    request.once('close', () => clearTimeout(timeout))
    request.on('error', reject)
    request.end()
  })
}

async function authenticate(): Promise<AuthenticationResult> {
  const { connection, date } = await requestApi(API_URL, 'Authentication')
  return { connection, date }
}

async function fetchSessions(): Promise<Record<string, unknown>[]> {
  const { body } = await requestApi(SESSIONS_API_URL, 'Sessions')
  const sessions: unknown = JSON.parse(body.toString('utf8'))
  if (
    !Array.isArray(sessions) ||
    !sessions.every(
      (session: unknown) =>
        typeof session === 'object' && session !== null && !Array.isArray(session),
    )
  ) {
    throw new Error('Sessions API must return a list of objects.')
  }
  return sessions
}

function fetchFactories(
  databasePath = path.resolve(import.meta.dirname, '..', 'spot.sqlite'),
): Factory[] {
  const database = new DatabaseSync(databasePath, { readOnly: true })
  try {
    const rows = database.prepare(`
      SELECT factoryId, factoryName
      FROM factory
      ORDER BY factoryId
    `).all()
    if (!Array.isArray(rows)) {
      throw new Error('Factory query result is not an array.')
    }
    return rows.map((row) => {
      if (
        typeof row !== 'object' ||
        row === null ||
        !('factoryId' in row) ||
        typeof row.factoryId !== 'number' ||
        !('factoryName' in row) ||
        typeof row.factoryName !== 'string'
      ) {
        throw new Error('Factory row shape is invalid.')
      }
      return { factoryId: row.factoryId, factoryName: row.factoryName }
    })
  } finally {
    database.close()
  }
}

async function fetchRunArchiveFiles(runId: string): Promise<ArchiveFile[]> {
  const { body } = await requestApi(
    `${RUN_ARCHIVES_API_URL}/${encodeURIComponent(runId)}`,
    'Run archive',
    'application/zip',
  )
  const files = await new Promise<Unzipped>((resolve, reject) => {
    unzip(body, (error, files) => {
      if (error) {
        reject(error)
        return
      }
      resolve(files)
    })
  })
  return Object.entries(files)
    .filter(([archivePath]) => !archivePath.endsWith('/'))
    .map(([archivePath, data]) => {
      const name = path.posix.basename(archivePath)
      const extension = path.posix.extname(name).slice(1).toLowerCase()
      const imageUrl = extension === 'jpg' || extension === 'jpeg'
        ? `data:image/jpeg;base64,${Buffer.from(data).toString('base64')}`
        : null
      let jsonContent: string | null = null
      if (extension === 'json') {
        try {
          jsonContent = JSON.stringify(JSON.parse(Buffer.from(data).toString('utf8')), null, 2)
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error
          throw new Error(`Invalid JSON in ${archivePath}: ${error.message}`, { cause: error })
        }
      }
      return { path: archivePath, name, extension, imageUrl, jsonContent }
    })
}

let inspectionMasters: Awaited<ReturnType<typeof readInspectionMasters>> | null = null
let inspectionMastersError: string | null = null
try {
  inspectionMasters = await readInspectionMasters()
} catch (error) {
  inspectionMastersError = redactAccessToken(error instanceof Error ? error.message : String(error))
  console.error('設備データ取り込み失敗:', inspectionMastersError)
}

const app = express()
app.disable('x-powered-by')
app.use('/api/maps/images', express.static(path.resolve(import.meta.dirname, '..', 'map'), {
  index: false,
  redirect: false,
  setHeaders(response) {
    response.setHeader('Cache-Control', 'no-store')
  },
}))
app.use('/api/maps', createMapUploadRouter())
app.use('/api/maps', createMapDrawRouter())

app.use(async (request, response, next) => {
  if (request.path !== '/api' && !request.path.startsWith('/api/')) {
    next()
    return
  }

  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')

  const isLoginRequest = request.url === '/api/login'
  const isInspectionMastersRequest = request.url === '/api/inspection-masters'
  const isInspectionMastersStatusRequest = request.url === '/api/inspection-masters/status'
  const isFactoriesRequest = request.url === '/api/factories'
  const archiveMatch = request.url?.match(
    /^\/api\/run_archives\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i,
  )
  const archiveRunId = archiveMatch?.[1]
  if (
    !isLoginRequest &&
    !isInspectionMastersRequest &&
    !isInspectionMastersStatusRequest &&
    !isFactoriesRequest &&
    request.url !== '/api/run_statistics/sessions' &&
    !archiveRunId
  ) {
    response.writeHead(404)
    response.end(JSON.stringify({ error: 'Not found.' }))
    return
  }

  const method = isLoginRequest ? 'POST' : 'GET'
  if (request.method !== method) {
    response.writeHead(405, { Allow: method })
    response.end(JSON.stringify({ error: 'Method not allowed.' }))
    return
  }

  try {
    if (isLoginRequest) {
      if (ACCESS_TOKEN === null) {
        response.writeHead(200)
        response.end(JSON.stringify({ authenticated: false, reason: 'token_not_configured' }))
        return
      }
      const { connection, date } = await authenticate()
      response.writeHead(200)
      response.end(JSON.stringify({ authenticated: true, connection, date }))
    } else if (isInspectionMastersStatusRequest) {
      response.writeHead(200)
      response.end(JSON.stringify({
        loaded: inspectionMasters !== null,
        error: inspectionMastersError,
      }))
    } else if (isInspectionMastersRequest) {
      if (inspectionMasters === null) {
        response.writeHead(503)
        response.end(JSON.stringify({ error: `設備データ取り込み失敗：${inspectionMastersError}` }))
        return
      }
      response.writeHead(200)
      response.end(JSON.stringify(inspectionMasters))
    } else if (isFactoriesRequest) {
      const factories = fetchFactories()
      response.writeHead(200)
      response.end(JSON.stringify(factories))
    } else if (archiveRunId) {
      const files = await fetchRunArchiveFiles(archiveRunId)
      response.writeHead(200)
      response.end(JSON.stringify({ runId: archiveRunId, files }))
    } else {
      const sessions = await fetchSessions()
      response.writeHead(200)
      response.end(JSON.stringify(sessions))
    }
  } catch (error) {
    const isTimeout =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ETIMEDOUT'
    const message = isTimeout
      ? 'APIサーバーからの応答がタイムアウトしました。'
      : redactAccessToken(error instanceof Error ? error.message : String(error))
    const label = isLoginRequest ? 'Authentication'
      : isInspectionMastersRequest ? 'Inspection masters'
      : isFactoriesRequest ? 'Factories'
      : archiveRunId ? 'Run archive' : 'Sessions'
    console.error(`${label} request failed:`, message)
    response.writeHead(isTimeout ? 504 : 502)
    response.end(JSON.stringify({ error: message }))
  }
})

const clientDist = path.resolve(import.meta.dirname, '..', '..', 'client', 'dist')
app.use(express.static(clientDist))

app.use((_request, response) => {
  response.status(404).send('Not found. Build the client with npm run build in the client directory.')
})

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  console.error('HTTP request failed:', error)
  if (response.headersSent) {
    next(error)
    return
  }
  response.status(500).send('Internal server error.')
}
app.use(handleError)

const server = http.createServer(app)

server.on('error', (error) => {
  console.error('Server failed:', error.message)
  process.exitCode = 1
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`)
  console.log(`  Local:   http://localhost:${PORT}`)
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) {
        console.log(`  Network: http://${address.address}:${PORT}`)
      }
    }
  }
})
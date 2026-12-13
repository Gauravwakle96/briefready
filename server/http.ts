import type { IncomingMessage, ServerResponse } from 'node:http'
import { MAX_REQUEST_LENGTH } from '../src/domain/model.ts'
import { aiRequest } from '../src/domain/ai-contract.ts'
import { needsRedaction } from '../src/domain/ai-privacy.ts'
import type { AiService } from './service.ts'

interface Options {
  origin?: string
  perClient?: number
  overall?: number
  concurrent?: number
  windowMs?: number
  now?: () => number
}

function writeJson(response: ServerResponse, status: number, value: unknown, retryAfter?: number) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(retryAfter !== undefined && { 'Retry-After': retryAfter }),
  })
  response.end(JSON.stringify(value))
}

const maxBytes = MAX_REQUEST_LENGTH * 6 + 1_024

function readBody(request: IncomingMessage, signal: AbortSignal): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let bytes = 0
    const chunks: Buffer[] = []
    const stop = () => {
      request.off('data', append).off('end', complete).off('error', fail)
      signal.removeEventListener('abort', fail)
    }
    function fail() { stop(); request.resume(); reject(400) }
    function append(chunk: Buffer) {
      bytes += chunk.byteLength
      if (bytes <= maxBytes) chunks.push(chunk)
      else { stop(); request.resume(); reject(413) }
    }
    function complete() {
      stop()
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown) } catch { reject(400) }
    }
    if (signal.aborted) { fail(); return }
    request.on('data', append).once('end', complete).once('error', fail)
    signal.addEventListener('abort', fail, { once: true })
  })
}

function matchesOrigin(request: IncomingMessage, allowed?: string) {
  const origin = request.headers.origin
  if (!origin || request.headers['sec-fetch-site'] === 'cross-site') return false
  if (allowed) return origin === allowed
  try {
    const parsed = new URL(origin)
    return parsed.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)
      && parsed.host === request.headers.host && parsed.origin === origin
  } catch { return false }
}

export function createAiHandler(service: AiService, { origin, perClient = 6, overall = 24, concurrent = 2, windowMs = 60_000, now = Date.now }: Options = {}) {
  let windowStart = now(), total = 0, active = 0
  const clients = new Map<string, number>()
  return async (request: IncomingMessage, response: ServerResponse) => {
    const path = request.url?.split('?', 1)[0]
    if (path !== '/api/ai/status' && path !== '/api/ai/analyse') return false
    if (path === '/api/ai/status' && request.method === 'GET') {
      writeJson(response, 200, service.status())
      return true
    }
    if (path !== '/api/ai/analyse' || request.method !== 'POST') {
      response.setHeader('Allow', path === '/api/ai/status' ? 'GET' : 'POST')
      writeJson(response, 405, { error: 'method' })
      return true
    }
    if (!matchesOrigin(request, origin)) { writeJson(response, 403, { error: 'origin' }); return true }
    if (request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      writeJson(response, 415, { error: 'content_type' }); return true
    }
    if (Number(request.headers['content-length']) > maxBytes) { writeJson(response, 413, { error: 'request_too_large' }); return true }
    if (!service.status().providers.length) { writeJson(response, 503, { error: 'unavailable' }); return true }
    const moment = now()
    if (moment - windowStart >= windowMs) { windowStart = moment; total = 0; clients.clear() }
    const client = request.socket.remoteAddress ?? 'unknown'
    const count = clients.get(client) ?? 0
    if (total >= overall || count >= perClient || active >= concurrent) {
      const retry = active >= concurrent && total < overall && count < perClient ? 2 : Math.max(1, Math.ceil((windowStart + windowMs - moment) / 1000))
      writeJson(response, 429, { error: 'capacity' }, retry)
      return true
    }
    clients.set(client, count + 1)
    total++
    active++
    const disconnected = new AbortController()
    const onClose = () => { if (!response.writableEnded) disconnected.abort() }
    response.once('close', onClose)
    try {
      const body = await readBody(request, AbortSignal.any([disconnected.signal, AbortSignal.timeout(8_000)]))
      const parsed = aiRequest.safeParse(body)
      if (!parsed.success) { writeJson(response, 400, { error: 'input_or_consent' }); return true }
      const { text, consent } = parsed.data
      if (needsRedaction(text)) { writeJson(response, 422, { error: 'redaction' }); return true }
      const result = await service.analyse(text, consent.providers, disconnected.signal)
      if (result) writeJson(response, 200, result)
      else writeJson(response, 503, { error: 'unavailable' })
    } catch (error) {
      if (!disconnected.signal.aborted) {
        if (error === 400 || error === 413) writeJson(response, error, { error: error === 413 ? 'request_too_large' : 'invalid_json' })
        else writeJson(response, 503, { error: 'unavailable' })
      }
    } finally {
      active--
      response.off('close', onClose)
    }
    return true
  }
}

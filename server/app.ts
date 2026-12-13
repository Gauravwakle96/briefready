import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import sirv from 'sirv'
import { createAiHandler } from './http.ts'
import type { Provider } from './providers.ts'
import { createAiService } from './service.ts'

export function createBriefReadyServer(providers: Provider[], origin?: string) {
  const dist = resolve('dist-ai')
  if (!existsSync(resolve(dist, 'index.html'))) throw new Error('Run npm run build:ai before starting the server.')
  const api = createAiHandler(createAiService(providers), { origin })
  const files = sirv(dist, { etag: true, setHeaders: (res, path) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
  } })
  return createServer({ requestTimeout: 10_000, headersTimeout: 8_000, maxHeaderSize: 8192 }, (request, response) => {
    void api(request, response).then(handled => {
      if (handled) return
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD' }).end()
        return
      }
      files(request, response, () => { response.writeHead(404).end() })
    }).catch(() => {
      if (!response.headersSent) response.writeHead(500, { 'Cache-Control': 'no-store' })
      response.end()
    })
  })
}

import { createBriefReadyServer } from './app.ts'
import { configuredProviders } from './service.ts'

const port = Number(process.env.PORT || 4179)
const host = process.env.BRIEFREADY_HOST || '127.0.0.1'
const publicOrigin = process.env.BRIEFREADY_ORIGIN?.replace(/\/$/u, '')
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.')
if (publicOrigin) {
  const url = new URL(publicOrigin)
  if (url.origin !== publicOrigin || url.protocol !== 'https:') throw new Error('BRIEFREADY_ORIGIN must be an HTTPS origin without a path.')
}
if (!['127.0.0.1', 'localhost', '::1'].includes(host) && !publicOrigin) {
  throw new Error('Set an HTTPS BRIEFREADY_ORIGIN before listening outside loopback.')
}
const server = createBriefReadyServer(configuredProviders(process.env), publicOrigin)
server.listen(port, host, () => console.log('BriefReady server listening on port ' + port))

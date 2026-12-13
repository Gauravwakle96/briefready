import { aiResponse, providerStatus } from './ai-contract'
import type { ProviderStatus } from './ai-contract'
import type { Analysis } from './model'
import { mergeAi } from './ai-review'
import { needsRedaction } from './ai-privacy'

const headers = { Accept: 'application/json' }

export async function aiAvailability(signal: AbortSignal): Promise<ProviderStatus> {
  const response = await fetch('/api/ai/status', { credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    headers, signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]) })
  if (!response.ok) return { providers: [] }
  return providerStatus.parse(await response.json() as unknown)
}

export async function assist(base: Analysis, providers: ProviderStatus['providers'], signal: AbortSignal): Promise<Analysis> {
  if (needsRedaction(base.source.text)) return { ...base, ai: { state: 'fallback', reason: 'redaction' } }
  const response = await fetch('/api/ai/analyse', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: base.source.text, consent: { redacted: true, providers: providers.map(p => p.id) } }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(79_000)]),
  })
  if (!response.ok) return { ...base, ai: { state: 'fallback',
    reason: response.status === 429 ? 'capacity' : response.status === 422 ? 'redaction' : undefined } }
  const result = aiResponse.parse(await response.json() as unknown)
  if (!providers.some(p => p.id === result.provider && p.model === result.model)) return { ...base, ai: { state: 'fallback' } }
  return mergeAi(base, result)
}

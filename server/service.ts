import { setTimeout as wait } from 'node:timers/promises'
import type { AiResponse, ProviderId } from '../src/domain/ai-contract.ts'
import { createProvider, ProviderFailure } from './providers.ts'
import type { Provider } from './providers.ts'

const defaultGemini = 'gemini-3.5-flash-lite'
const defaultGroq = 'openai/gpt-oss-120b'

export function configuredProviders(env: NodeJS.ProcessEnv, transport: typeof fetch = fetch) {
  const geminiModel = env.BRIEFREADY_GEMINI_MODEL?.trim() || defaultGemini
  const groqModel = env.BRIEFREADY_GROQ_MODEL?.trim() || defaultGroq
  const models = [
    { id: 'gemini', key: env.GEMINI_API_KEY?.trim(), model: geminiModel, valid: /^gemini-[a-z0-9.-]*flash[a-z0-9.-]*$/u.test(geminiModel) },
    { id: 'groq', key: env.GROQ_API_KEY?.trim(), model: groqModel, valid: /^openai\/gpt-oss-(?:20b|120b)$/u.test(groqModel) },
  ] as const
  return models.flatMap(({ id, key, model, valid }) => {
    if (!key) return []
    if (!valid) throw new Error('Select a supported Gemini Flash or Groq GPT-OSS model.')
    return createProvider(id, key, model, transport)
  })
}

interface ServiceOptions {
  timeoutMs?: number
  retryWaitMs?: number
  maximumRetryWaitMs?: number
}

export function createAiService(providers: readonly Provider[], { timeoutMs = 18_000, retryWaitMs = 350, maximumRetryWaitMs = 2_000 }: ServiceOptions = {}) {
  return {
    status: () => ({ providers: providers.map(({ id, model }) => ({ id, model })) }),
    async analyse(text: string, allowed: ProviderId[], signal: AbortSignal): Promise<AiResponse | null> {
      for (const provider of providers) {
        if (!allowed.includes(provider.id)) continue
        for (let attempt = 0; attempt < 2; attempt++) {
          signal.throwIfAborted()
          try {
            const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
            const extraction = await provider.extract(text, deadline)
            return { provider: provider.id, model: provider.model, extraction }
          } catch (error) {
            signal.throwIfAborted()
            const retryable = error instanceof ProviderFailure ? error.transient : error instanceof TypeError
              || error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')
            const delay = Math.max(retryWaitMs, error instanceof ProviderFailure ? error.retryAfter : 0)
            if (!retryable || attempt || delay > maximumRetryWaitMs) break
            await wait(delay, undefined, { signal })
          }
        }
      }
      return null
    },
  }
}

export type AiService = ReturnType<typeof createAiService>

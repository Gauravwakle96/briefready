import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Extraction } from '../src/domain/ai-contract'
import { aiResponse } from '../src/domain/ai-contract'
import { createAiHandler } from '../server/http'
import { createProvider, parseRetryAfter, ProviderFailure } from '../server/providers'
import type { Provider } from '../server/providers'
import { configuredProviders, createAiService } from '../server/service'

const extraction: Extraction = { findings: [{
  title: 'Table cards', kind: 'deliverable', signal: 'explicit', quotes: ['Print 80 table cards.'], question: '',
}] }
const geminiBody = (data: unknown) => Response.json({
  candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'reasoning', thought: true }, { text: JSON.stringify(data) }] } }],
})
const groqBody = (data: unknown) => Response.json({
  choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }],
})
const examples = { gemini: 'gemini-3.5-flash-lite', groq: 'openai/gpt-oss-120b' } as const
const prompt = 'Print 80 table cards.'
const signal = () => new AbortController().signal

describe('provider adapters and fallback', () => {
  it('uses the documented Gemini and Groq schemas, endpoints and header credentials', async () => {
    const upstream = vi.fn<typeof fetch>().mockResolvedValueOnce(geminiBody(extraction)).mockResolvedValueOnce(groqBody(extraction))
    const both = configuredProviders({ GEMINI_API_KEY: 'gemini-fixture', GROQ_API_KEY: 'groq-fixture' }, upstream)
    for (const provider of both) expect(await provider.extract(prompt, signal())).toEqual(extraction)
    const [gemUrl, gemInit] = upstream.mock.calls[0]
    expect(gemUrl).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
    expect(new Headers(gemInit?.headers).get('x-goog-api-key')).toBe('gemini-fixture')
    const g = JSON.parse(String(gemInit?.body))
    expect(g.contents[0].parts[0].text).toBe(prompt)
    expect(g.generationConfig).toMatchObject({ responseMimeType: 'application/json', responseJsonSchema: {
      type: 'object', additionalProperties: false, required: ['findings'],
      properties: { findings: { items: { additionalProperties: false, required: ['title', 'kind', 'signal', 'quotes', 'question'] } } },
    } })
    const [groqUrl, groqInit] = upstream.mock.calls[1]
    expect(groqUrl).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(new Headers(groqInit?.headers).get('Authorization')).toBe('Bearer groq-fixture')
    const second = JSON.parse(String(groqInit?.body))
    expect(second.messages.at(-1).content).toBe(prompt)
    expect(second.response_format).toMatchObject({ type: 'json_schema', json_schema: { strict: true, schema: g.generationConfig.responseJsonSchema } })
    for (const [url, init] of upstream.mock.calls) {
      expect(String(url) + String(init?.body)).not.toContain('-fixture')
      expect(init?.redirect).toBe('error')
    }
  })

  it('supports a configurable fallback and validates model configuration', () => {
    expect(configuredProviders({}).length).toBe(0)
    expect(configuredProviders({ GROQ_API_KEY: 'unit', BRIEFREADY_GROQ_MODEL: 'openai/gpt-oss-20b' }).map(p => p.model)).toEqual(['openai/gpt-oss-20b'])
    expect(() => configuredProviders({ GEMINI_API_KEY: 'unit', BRIEFREADY_GEMINI_MODEL: 'gemini-pro' })).toThrow(/supported/)
  })

  it('retries a transient failure once before succeeding with Gemini', async () => {
    const upstream = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('private provider error', { status: 503 }))
      .mockResolvedValueOnce(geminiBody(extraction))
    const svc = createAiService(configuredProviders({ GEMINI_API_KEY: 'unit' }, upstream), { retryWaitMs: 1 })
    expect(await svc.analyse(prompt, ['gemini'], signal())).toMatchObject({ provider: 'gemini', extraction })
    expect(upstream).toHaveBeenCalledTimes(2)
  })

  it('honors Retry-After and falls back when waiting would exceed the request budget', async () => {
    const upstream = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('upstream body', { status: 429, headers: { 'Retry-After': '60' } }))
      .mockResolvedValueOnce(groqBody(extraction))
    const svc = createAiService(configuredProviders({ GEMINI_API_KEY: 'unit', GROQ_API_KEY: 'unit' }, upstream), { retryWaitMs: 1 })
    expect(await svc.analyse(prompt, ['gemini', 'groq'], signal())).toMatchObject({ provider: 'groq', extraction })
    expect(upstream).toHaveBeenCalledTimes(2)
    expect(parseRetryAfter('1.5')).toBe(1500)
    expect(parseRetryAfter('Thu, 01 Jan 1970 00:00:10 GMT', 7000)).toBe(3000)
    expect(parseRetryAfter('invalid')).toBe(0)
  })

  it('retries a timed-out request and stops after the configured bound', async () => {
    const primary = vi.fn<Provider['extract']>((_, abort) => new Promise((_, reject) => {
      abort.addEventListener('abort', () => reject(abort.reason), { once: true })
    }))
    const fallback = vi.fn<Provider['extract']>().mockResolvedValue(extraction)
    const svc = createAiService([{ id: 'gemini', model: examples.gemini, extract: primary }, { id: 'groq', model: examples.groq, extract: fallback }], {
      timeoutMs: 5, retryWaitMs: 1,
    })
    expect(await svc.analyse(prompt, ['gemini', 'groq'], signal())).toMatchObject({ provider: 'groq' })
    expect(primary).toHaveBeenCalledTimes(2)
    expect(fallback).toHaveBeenCalledTimes(1)
  })

  it('does not send the request to an unapproved provider', async () => {
    const upstream = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('forbidden', { status: 403 }))
    const svc = createAiService(configuredProviders({ GEMINI_API_KEY: 'unit', GROQ_API_KEY: 'unit' }, upstream))
    expect(await svc.analyse(prompt, ['gemini'], signal())).toBeNull()
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('accepts only complete strict output and skips malformed upstream responses', async () => {
    const upstream = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(geminiBody({ unexpected: [] }))
      .mockResolvedValueOnce(groqBody(extraction))
    const svc = createAiService(configuredProviders({ GEMINI_API_KEY: 'unit', GROQ_API_KEY: 'unit' }, upstream))
    expect(await svc.analyse(prompt, ['gemini', 'groq'], signal())).toMatchObject({ provider: 'groq' })
    expect(upstream).toHaveBeenCalledTimes(2)
  })

  it('retries a Groq generation failure reported as HTTP 400 without accepting the failed output', async () => {
    const upstream = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ error: { code: 'json_validate_failed', failed_generation: { private: prompt } } }, { status: 400 }))
      .mockResolvedValueOnce(groqBody(extraction))
    const svc = createAiService(configuredProviders({ GROQ_API_KEY: 'unit' }, upstream), { retryWaitMs: 1 })
    expect(await svc.analyse(prompt, ['groq'], signal())).toEqual({ provider: 'groq', model: examples.groq, extraction })
    expect(upstream).toHaveBeenCalledTimes(2)
  })

  it.each([
    () => Response.json({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{}' }] } }] }),
    () => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{no' }] } }] }),
    () => Response.json({ candidates: [{ finishReason: 'SAFETY' }] }),
    () => new Response('x'.repeat(650_000)),
  ])('rejects a truncated, blocked, oversized or invalid response', async make => {
    const upstream = vi.fn<typeof fetch>().mockResolvedValue(make())
    await expect(createProvider('gemini', 'unit', examples.gemini, upstream).extract(prompt, signal())).rejects.toBeInstanceOf(ProviderFailure)
  })

  it('does not run a provider after cancellation', async () => {
    const upstream = vi.fn<typeof fetch>()
    const svc = createAiService(configuredProviders({ GEMINI_API_KEY: 'unit' }, upstream))
    const cancel = new AbortController()
    cancel.abort()
    await expect(svc.analyse(prompt, ['gemini'], cancel.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(upstream).not.toHaveBeenCalled()
  })
})

describe('same-origin analysis endpoint', () => {
  const close: Array<() => Promise<void>> = []
  afterEach(async () => { await Promise.all(close.splice(0).map(dispose => dispose())) })

  async function run(options?: Parameters<typeof createAiHandler>[1]) {
    const upstream = vi.fn<typeof fetch>().mockImplementation(async () => geminiBody(extraction))
    const handler = createAiHandler(createAiService(configuredProviders({ GEMINI_API_KEY: 'unit' }, upstream)), options)
    const app = createServer((req, res) => { void handler(req, res).then(handled => { if (!handled) res.writeHead(404).end() }) })
    await new Promise<void>(resolve => { app.listen(0, '127.0.0.1', resolve) })
    close.push(() => new Promise<void>(resolve => { app.close(() => resolve()); app.closeAllConnections() }))
    const base = 'http://127.0.0.1:' + (app.address() as AddressInfo).port
    const post = (body: unknown, origin = base) => fetch(base + '/api/ai/analyse', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    return { base, post, upstream }
  }

  const body = { text: prompt, consent: { redacted: true, providers: ['gemini'] } }

  it('returns public model configuration and only processes explicitly consented text', async () => {
    const { base, post, upstream } = await run()
    const status = await fetch(base + '/api/ai/status')
    expect(status.headers.get('Cache-Control')).toBe('no-store')
    expect(await status.json()).toEqual({ providers: [{ id: 'gemini', model: examples.gemini }] })
    expect((await post({ text: prompt })).status).toBe(400)
    expect((await post(body, 'https://untrusted.example')).status).toBe(403)
    expect(upstream).not.toHaveBeenCalled()
    const result = await post(body)
    expect(result.status).toBe(200)
    expect(aiResponse.parse(await result.json()).extraction).toEqual(extraction)
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('rejects common identifiers, extra fields and oversized input before calling the provider', async () => {
    const { post, upstream } = await run()
    expect((await post({ ...body, text: 'Patient ID: ABCDEF-123' })).status).toBe(422)
    expect((await post({ ...body, text: 'Send it to contact@example.test.' })).status).toBe(422)
    expect((await post({ ...body, projectName: 'Extra field' })).status).toBe(400)
    expect((await post({ ...body, text: 'z'.repeat(20_001) })).status).toBe(400)
    expect((await post({ ...body, text: 'z'.repeat(130_000) })).status).toBe(413)
    expect(upstream).not.toHaveBeenCalled()
  })

  it('reports a bounded quota with a retry hint without making a second upstream call', async () => {
    const { post, upstream } = await run({ perClient: 1 })
    expect((await post(body)).status).toBe(200)
    const limited = await post(body)
    expect(limited.status).toBe(429)
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0)
    expect(upstream).toHaveBeenCalledTimes(1)
  })
})

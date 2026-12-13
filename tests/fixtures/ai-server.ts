import { createBriefReadyServer } from '../../server/app.ts'
import { configuredProviders } from '../../server/service.ts'

const fetchUpstream: typeof fetch = async (url, request) => {
  const gemini = String(url).includes('googleapis.com')
  const payload = JSON.parse(String(request?.body))
  const text: string = gemini ? payload.contents[0].parts[0].text : payload.messages[1].content
  if (text.includes('No provider case')) return new Response('{}', { status: 403 })
  if (gemini && text.includes('Secondary provider case')) return new Response('{}', { status: 429, headers: { 'Retry-After': '10' } })
  const extraction = JSON.stringify({ findings: [
    { title: 'Quiet hour for the gallery opening', kind: 'feature', signal: 'explicit',
      quotes: ['The gallery opening should have a quiet hour for visitors.'], question: '' },
    { title: 'Rooftop construction', kind: 'deliverable', signal: 'explicit',
      quotes: ['Build a rooftop for the exhibition.'], question: '' },
  ] })
  return Response.json(gemini ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: extraction }] } }] }
    : { choices: [{ finish_reason: 'stop', message: { content: extraction } }] })
}

const providers = configuredProviders({ GEMINI_API_KEY: 'synthetic-test-key', GROQ_API_KEY: 'synthetic-test-key' }, fetchUpstream)
createBriefReadyServer(providers).listen(4181, '127.0.0.1')

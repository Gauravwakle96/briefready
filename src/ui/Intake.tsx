import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, FlaskConical, LockKeyhole, ScanText, Settings2, Trash2 } from 'lucide-react'
import { categoryLabels, MAX_REQUEST_LENGTH } from '../domain/model'
import type { Analysis, Category, ProjectInput } from '../domain/model'
import { emptyProject, pottery, presets } from '../domain/sample'
import type { ProviderStatus } from '../domain/ai-contract'
import { Modal } from './common'
import { displayText, editDisplayedText, replaceText } from './request-text'

declare const __BRIEFREADY_AI__: boolean

export function Intake({ input, setInput, onDone, hasReview }: { input: ProjectInput; setInput: (v: ProjectInput) => void; onDone: (a: Analysis) => void; hasReview: boolean }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [pending, setPending] = useState<'clear'|'example'|'replace'|null>(null)
  const [providers, setProviders] = useState<ProviderStatus['providers']>([])
  const [availability, setAvailability] = useState<'checking'|'ready'|'unavailable'>('checking')
  const [useAi, setUseAi] = useState(false)
  const [consent, setConsent] = useState(false)
  const worker = useRef<Worker | null>(null)
  const active = useRef<AbortController | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!__BRIEFREADY_AI__) return
    const controller = new AbortController()
    void import('../domain/ai-client').then(client => client.aiAvailability(controller.signal)).then(status => {
      if (controller.signal.aborted) return
      setProviders(status.providers)
      setAvailability(status.providers.length ? 'ready' : 'unavailable')
    }).catch(() => { if (!controller.signal.aborted) setAvailability('unavailable') })
    return () => controller.abort()
  }, [])
  useEffect(() => () => { worker.current?.terminate(); active.current?.abort() }, [])

  function cancel() {
    active.current?.abort()
    active.current = null
    worker.current?.terminate()
    worker.current = null
    setBusy('')
    setConsent(false)
  }

  function run(source: ProjectInput = input) {
    const requestedAi = __BRIEFREADY_AI__ && useAi && consent && providers.length > 0
    const controller = new AbortController()
    active.current = controller
    setPending(null)
    setError('')
    setBusy('Reading your request in this browser…')
    function stop() {
      worker.current?.terminate()
      worker.current = null
      active.current = null
      setBusy('')
      setConsent(false)
    }
    async function complete(analysis: Analysis) {
      let result = analysis
      if (__BRIEFREADY_AI__ && requestedAi) {
        setBusy('Checking for more findings with the AI providers you approved…')
        try {
          const client = await import('../domain/ai-client')
          if (controller.signal.aborted) return
          result = await client.assist(analysis, providers, controller.signal)
        } catch {
          result = { ...analysis, ai: { state: 'fallback' } }
        }
      }
      if (controller.signal.aborted) return
      stop()
      onDone(result)
    }
    try {
      worker.current = new Worker(new URL('../domain/analysis.worker.ts', import.meta.url), { type: 'module' })
      worker.current.onmessage = (event: MessageEvent<{analysis?: Analysis; error?: string}>) => {
        if (controller.signal.aborted) return
        worker.current?.terminate()
        worker.current = null
        if (event.data.analysis) void complete(event.data.analysis)
        else { stop(); setError(event.data.error || 'Analysis failed. Your input is still here. Try again.') }
      }
      worker.current.onerror = () => { stop(); setError('Analysis could not finish. Your input is still here. Try again.') }
      worker.current.postMessage(source)
    } catch { stop(); setError('The local analyser could not start. Reload this page or try a current browser.') }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!input.text.trim() || input.text.length > MAX_REQUEST_LENGTH) {
      setError(!input.text.trim() ? 'Paste a client request to begin.' : 'Shorten the request to 20,000 characters or less.')
      field.current?.focus(); return
    }
    if (__BRIEFREADY_AI__ && useAi && !consent) {
      setError('Confirm that this request is redacted and approved for AI processing, or choose local analysis.')
      return
    }
    if (hasReview) setPending('replace'); else run()
  }
  function draft(v: ProjectInput) { setInput({...v}); setConsent(false); setError(''); setPending(null); field.current?.focus() }
  function loadPreset(v: ProjectInput) { setInput({...v}); setConsent(false); setError(''); if (hasReview) setPending('replace'); else run(v) }
  return <main id="main" className="shell single-page"><div className="eyebrow accent"><span className="line"/> New brief</div><h1 className="page-title">Start with the request.</h1><p className="page-intro">Paste the original message. Its exact wording stays available throughout the review.</p>
    <form className="intake-form" onSubmit={submit}><fieldset disabled={Boolean(busy)}><div className="form-meta"><label>Project name <small>Optional</small><input value={input.name} maxLength={100} placeholder="e.g. Pottery workshop" onChange={e => setInput({...input, name:e.target.value})}/></label>
      <label>Project category<select value={input.category} onChange={e => setInput({...input, category:e.target.value as Category})}>{Object.entries(categoryLabels).map(([v,label]) => <option key={v} value={v}>{label}</option>)}</select></label></div>
      <div className="presets" role="group" aria-label="Example requests"><span className="presets-label">Try a sample request</span>{presets.map(p => <button key={p.id} type="button" className="preset" onClick={() => loadPreset(p.project)}><strong>{p.label}</strong><span>{p.hint}</span></button>)}</div>
      <div className="field-top"><label htmlFor="request-text">Original client request</label><button type="button" className="text-action" onClick={() => input.text || input.name ? setPending('example') : draft(pottery)}><FlaskConical size={15}/> Load pottery example</button></div>
      <textarea ref={field} id="request-text" value={displayText(input.text)} aria-describedby="input-help input-count" aria-invalid={!!error}
        placeholder="Paste the email, chat message or project request here…"
        onChange={e=> { setInput({...input, text:editDisplayedText(input.text, e.target.value)}); setConsent(false); setError('') }}
        onPaste={e=>{
          const pasted=e.clipboardData.getData('text/plain')
          if (!pasted.includes('\r')) return
          e.preventDefault()
          const field=e.currentTarget, at=field.selectionStart, end=field.selectionEnd
          setInput({...input, text:replaceText(input.text,at,end,pasted)}); setConsent(false); setError('')
          requestAnimationFrame(()=>{ if (document.activeElement===field) field.setSelectionRange(at+displayText(pasted).length,at+displayText(pasted).length) })
        }}/>
      <div className="field-meta"><span id="input-help"><LockKeyhole size={13}/> {__BRIEFREADY_AI__ ? 'Local by default. Reload clears your work.' : 'Processed in this tab. Reload clears your work.'}</span><span id="input-count">{input.text.length.toLocaleString()} / 20,000</span></div>
      {__BRIEFREADY_AI__ && (availability === 'ready' ? <fieldset className="ai-choice">
        <legend>Analysis mode</legend>
        <label><input type="radio" name="analysis-mode" checked={!useAi} onChange={() => { setUseAi(false); setConsent(false); setError('') }}/> Local only</label>
        <label><input type="radio" name="analysis-mode" checked={useAi} onChange={() => { setUseAi(true); setError('') }}/> AI-assisted</label>
        {useAi && <div className="ai-disclosure">
          <p>The exact request in the field above will go to {providers[0].id === 'gemini' ? 'Google Gemini' : 'Groq'}
            {providers.length > 1 ? ' and may also go to Groq if Gemini fails' : ''}. Review suggestions before adding them to confirmed scope.</p>
          <p>Remove all personal, sensitive and confidential information before using AI. Choose Local only if you need to keep it in the request.</p>
          <p>AI assistance needs an internet connection. Local analysis works offline.</p>
          {providers.some(provider => provider.id === 'gemini') && <p>Google may use free-tier requests and responses to improve its products, including human review. <a href="https://ai.google.dev/gemini-api/terms#data-use-unpaid" target="_blank" rel="noreferrer">Gemini data terms</a></p>}
          {providers.some(provider => provider.id === 'groq') && <p>Groq may temporarily retain requests and responses for reliability or abuse monitoring. <a href="https://console.groq.com/docs/your-data" target="_blank" rel="noreferrer">Groq data policy</a></p>}
          <label><input type="checkbox" checked={consent} onChange={event => { setConsent(event.target.checked); setError('') }}/> This request is redacted and I have permission to send it to the listed providers.</label>
        </div>}
      </fieldset> : <p className="hint ai-availability">{availability === 'unavailable' ? 'AI is unavailable. Local analysis is ready.' : 'Checking AI availability. Local analysis is ready.'}</p>)}
      {error && <p role="alert" className="error-text">{error}</p>}
      <div className="intake-actions"><button className="button secondary" type="button" disabled={!input.text && !input.name && input.category === 'auto'} onClick={() => setPending('clear')}><Trash2 size={14}/> Clear input</button>
        <button className="button primary" type="submit">{busy ? <><Settings2 className="spin" size={15}/> Analysing…</> : <><ScanText size={16}/> Analyse request <ArrowRight size={15}/></>}</button></div></fieldset>
      {busy && <><div className="loading-block" role="status">{busy}<span/></div><button className="text-action" type="button" onClick={cancel}>Cancel analysis</button></>}</form>
      {pending && <Modal title={pending === 'clear' ? 'Clear this input?' : pending === 'example' ? 'Load the example?' : 'Replace the current review?'} close={() => setPending(null)}>
        <p>{pending === 'replace' ? 'Starting this review clears the previous brief, edits and reply history from this tab.' : 'This replaces the text in the input form.'}</p><div className="actions"><button className="button secondary" onClick={()=>setPending(null)}>Cancel</button><button className="button primary" onClick={() => pending === 'replace' ? run() : draft(pending === 'example' ? pottery : emptyProject)}>{pending === 'replace' ? 'Replace and analyse' : pending === 'example' ? 'Load example' : 'Clear input'}</button></div></Modal>}
  </main>
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Sparkles, X } from 'lucide-react'

export type TourStep = { title: string; body: string; target: string; view?: 'review'|'scope'|'questions'|'history'; panel?: 'source'|'findings'|'output' }

export const tourSteps: TourStep[] = [
  { title: 'Live scope readiness', body: 'The gauge scores confirmed versus unclear and missing decisions. Edit a To be confirmed field and watch it move.', target: '.workspace-status' },
  { title: 'Evidence you can verify', body: 'Hover any finding to jump to its exact words in the original request. Exclusions, timing and contradictions keep their quotes.', target: '.findings-panel', view: 'review', panel: 'findings' },
  { title: 'Every question names what it blocks', body: 'Client questions are ranked by impact and say which decision each one unblocks — edit the wording before you copy it.', target: '.workspace-tabs', view: 'questions' },
  { title: 'Apply a reply, then Undo', body: 'Paste a client reply, preview the change, apply it, and undo from the banner or History. Your wording is never overwritten silently.', target: '.workspace-tabs', view: 'history' },
]

function prefersReduced() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function Tour({ close, go }: { close: () => void; go: (view: 'review'|'scope'|'questions'|'history', panel?: 'source'|'findings'|'output') => void }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const step = tourSteps[i]
  const last = i === tourSteps.length - 1

  const measure = useCallback(() => {
    const node = document.querySelector(step.target)
    if (!node) { setRect(null); return }
    setRect(node.getBoundingClientRect())
  }, [step.target])

  useLayoutEffect(() => {
    if (step.view) go(step.view, step.panel)
    const node = document.querySelector(step.target)
    node?.scrollIntoView({ block: 'center', behavior: prefersReduced() ? 'auto' : 'smooth' })
    const id = requestAnimationFrame(measure)
    return () => cancelAnimationFrame(id)
  }, [i, step.target, step.view, step.panel, go, measure])

  useEffect(() => {
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close() }
      if (e.key === 'ArrowRight') { e.preventDefault(); setI(v => Math.min(v + 1, tourSteps.length - 1)) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setI(v => Math.max(v - 1, 0)) }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('scroll', onResize, true); window.removeEventListener('keydown', onKey) }
  }, [measure, close])

  useEffect(() => { card.current?.focus({ preventScroll: true }) }, [i])

  const vw = window.innerWidth, vh = window.innerHeight
  const pad = 8
  const top = rect ? Math.max(pad, rect.top - pad) : vh / 2 - 80
  const left = rect ? Math.max(pad, rect.left - pad) : vw / 2 - 160
  const width = rect ? Math.min(vw - pad * 2, rect.width + pad * 2) : 320
  const height = rect ? Math.min(vh - pad * 2, rect.height + pad * 2) : 160
  const below = rect ? rect.bottom + 190 < vh : true
  const tipTop = rect ? (below ? Math.min(vh - 188, rect.bottom + 14) : Math.max(12, rect.top - 178)) : vh / 2 - 60
  const tipLeft = Math.max(12, Math.min(vw - 372, left))

  return <div className="tour" role="dialog" aria-modal="true" aria-label="Guided tour">
    <div className="tour-spot" style={{ top, left, width, height }} aria-hidden="true"/>
    <div className="tour-card" ref={card} tabIndex={-1} style={{ top: tipTop, left: tipLeft }}>
      <div className="tour-head"><span className="tour-kicker"><Sparkles size={13}/> Guided tour {i + 1} / {tourSteps.length}</span>
        <button type="button" className="icon-button" aria-label="Close tour" onClick={close}><X size={16}/></button></div>
      <h2>{step.title}</h2>
      <p>{step.body}</p>
      <div className="tour-actions"><div className="tour-dots" aria-hidden="true">{tourSteps.map((s, n) => <span key={s.title} className={n === i ? 'on' : ''}/>)}</div>
        <div>
          <button type="button" className="button secondary small" onClick={close}>Skip</button>
          {last ? <button type="button" className="button primary small" onClick={close}>Finish</button>
            : <button type="button" className="button primary small" onClick={() => setI(v => v + 1)}>Next <ArrowRight size={13}/></button>}
        </div></div>
      <p className="tour-hint">Arrow keys move · Esc closes</p>
    </div>
  </div>
}
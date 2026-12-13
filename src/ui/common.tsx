import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BookOpenText, Check, CircleCheck, CircleHelp, CircleDashed, Copy, X } from 'lucide-react'
import { statusLabels } from '../domain/model'
import type { Citation, Source, Status } from '../domain/model'

export function Brand() {
  return <a className="brand" href="#home" aria-label="BriefReady home"><span className="brand-mark"><BookOpenText size={21} strokeWidth={1.8}/></span>BriefReady<span className="brand-dot">.</span></a>
}
export function Badge({ status }: { status: Status }) {
  const Icon = status === 'confirmed' ? CircleCheck : status === 'unclear' ? CircleHelp : CircleDashed
  return <span className={'badge ' + status}><Icon size={12}/>{statusLabels[status]}</span>
}
export function Highlight({ source, citation, onMark }: { source: Source; citation?: Citation; onMark?: () => void }) {
  if (!citation || citation.sourceId !== source.id || citation.start < 0 || citation.end > source.text.length || citation.end <= citation.start) return <>{source.text}</>
  return <>{source.text.slice(0, citation.start)}<mark key={citation.start + '-' + citation.end} className="mark-glow" onClick={onMark} title={onMark ? 'Focus this finding' : undefined}>{source.text.slice(citation.start, citation.end)}</mark>{source.text.slice(citation.end)}</>
}
export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    const prior = document.activeElement
    dialog?.showModal()
    dialog?.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true })
    return () => {
      dialog?.close()
      if (prior instanceof HTMLElement && prior.isConnected) prior.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) { const b = e.currentTarget.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close() } }}>
    <header className="dialog-head"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={close}><X size={17}/></button></header>
    {children}
  </dialog>
}
export function CopyButton({ label, value, notify }: { label: string; value: string; notify: (message: string) => void }) {
  const [fallback, setFallback] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(value)
      setCopied(true)
      notify(label.replace('Copy ', '') + ' copied to clipboard.')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1800)
    } catch { setFallback(value) }
  }
  return <><button className="button secondary small" onClick={copy} aria-label={label}>{copied ? <Check size={14}/> : <Copy size={14}/>} {copied ? 'Copied' : label}</button>
    {fallback !== null && <Modal title={label} close={() => setFallback(null)}><p>Clipboard access is unavailable. Select the text and use your device’s copy command.</p>
      <textarea aria-label="Text to copy" className="copy-fallback" readOnly value={fallback} onFocus={e => e.target.select()}/>
      <button className="button primary" onClick={() => setFallback(null)}>Done</button></Modal>}</>
}
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty-state"><strong>{title}</strong>{children && <p>{children}</p>}</div>
}

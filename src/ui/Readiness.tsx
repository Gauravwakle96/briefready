import { useEffect, useState } from 'react'
import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'
import type { Readiness } from '../domain/readiness'

// Animated but restrained readiness meter. The number counts up on mount and
// whenever the score changes (e.g. after an Apply or Undo), and the ring arc
// animates with a 240ms ease. Reduced motion is handled globally by CSS, and
// the value is always exposed as text for assistive tech.
export function ReadinessMeter({ readiness }: { readiness: Readiness }) {
  const [shown, setShown] = useState(readiness.score)
  useEffect(() => {
    let frame = 0
    const from = shown
    const to = readiness.score
    if (from === to) return
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 240)
      const eased = 1 - Math.pow(1 - t, 3)
      setShown(Math.round(from + (to - from) * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readiness.score])
  const Icon = readiness.band === 'ready' ? ShieldCheck : readiness.band === 'clarify' ? ShieldQuestion : ShieldAlert
  const radius = 18
  const circumference = 2 * Math.PI * radius
  return <div className={'readiness ' + readiness.band} role="status" aria-live="polite" aria-label={'Brief readiness ' + readiness.score + ' percent. ' + readiness.label + '. ' + readiness.detail}>
    <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
      <circle cx="23" cy="23" r={radius} className="readiness-track" fill="none" strokeWidth="4"/>
      <circle cx="23" cy="23" r={radius} className="readiness-arc" fill="none" strokeWidth="4" strokeLinecap="round"
        strokeDasharray={circumference} strokeDashoffset={circumference - (circumference * shown) / 100}
        transform="rotate(-90 23 23)"/>
    </svg>
    <div className="readiness-copy"><div className="readiness-value"><strong>{shown}%</strong><span className="readiness-band"><Icon size={12}/>{readiness.label}</span></div>
      <small>{readiness.detail}</small></div>
  </div>
}

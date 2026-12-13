import type { Review } from './review'
import { visibleDecisions } from './review'

export type ReadinessBand = 'high' | 'clarify' | 'ready'

export interface Readiness {
  score: number
  band: ReadinessBand
  label: string
  detail: string
  confirmed: number
  unclear: number
  missing: number
  total: number
}

// Deterministic 0-100 readiness score. Confirmed findings earn full credit;
// unclear findings are half-credit because the client has said something but
// the scope is not settled; missing findings earn nothing. Exclusions and
// future-phase work are already filtered by visibleDecisions, so they never
// inflate or deflate the score.
export function readiness(state: Review): Readiness {
  const all = visibleDecisions(state)
  const confirmed = all.filter(d => d.status === 'confirmed').length
  const unclear = all.filter(d => d.status === 'unclear').length
  const missing = all.filter(d => d.status === 'missing').length
  const total = all.length
  const score = total === 0 ? 0 : Math.round(((confirmed + unclear * 0.5) / total) * 100)
  const band: ReadinessBand = score >= 85 ? 'ready' : score >= 55 ? 'clarify' : 'high'
  const label = band === 'ready' ? 'Ready for sign-off' : band === 'clarify' ? 'Needs clarification' : 'High risk — do not quote yet'
  const detail = total === 0
    ? 'No reviewable findings yet.'
    : confirmed + ' confirmed · ' + unclear + ' unclear · ' + missing + ' missing'
  return { score, band, label, detail, confirmed, unclear, missing, total }
}

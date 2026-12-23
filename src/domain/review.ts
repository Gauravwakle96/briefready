import { canEnterLaunch, decisionId, usesBookingLink } from './model'
import type { Analysis, Decision, Kind, Phase, Source, Status } from './model'
import { deriveDependencies } from './dependencies'
import { timelineConflicts } from './commitments'

export interface Patch {
  id: string
  before?: Decision
  after?: Decision
}
export interface WordingPatch { id: string; before?: string; after?: string }
export interface Event {
  seq: number
  type: 'analysis' | 'edit' | 'reply' | 'undo' | 'approval' | 'restore'
  title: string
  sourceId?: string
  patches?: Patch[]
  wording?: WordingPatch[]
  undoOf?: number
  change?: { before: string; after: string }
}
export interface VersionSnapshot {
  id: string
  label: string
  createdAt: string
  decisions: Decision[]
  wording: Record<string, string>
  notes: Record<string, string>
  questionWording: Record<string, { original: string; text: string }>
  done: Record<string, boolean>
  removed: Record<string, boolean>
  sources: Source[]
}

export interface Review {
  analysis: Analysis
  sources: Source[]
  decisions: Decision[]
  wording: Record<string, string>
  notes: Record<string, string>
  questionWording: Record<string, { original: string; text: string }>
  done: Record<string, boolean>
  removed: Record<string, boolean>
  history: Event[]
  versions: VersionSnapshot[]
}

export function startReview(analysis: Analysis): Review {
  return {
    analysis, sources: [analysis.source], decisions: analysis.decisions.filter(d => !d.derived),
    wording: {}, notes: {}, questionWording: {}, done: {}, removed: {},
    history: [{ seq: 1, type: 'analysis', title: 'Reviewed the original request' }],
    versions: [],
  }
}

export function snapshot(state: Review, label: string): VersionSnapshot {
  return {
    id: 'version-' + (state.versions.length + 1) + '-' + (state.history.length + 1),
    label, createdAt: new Date().toISOString(),
    decisions: state.decisions, wording: state.wording, notes: state.notes,
    questionWording: state.questionWording, done: state.done, removed: state.removed, sources: state.sources,
  }
}

export function event(state: Review, entry: Omit<Event, 'seq'>): Event[] {
  return [...state.history, { ...entry, seq: state.history.length + 1 }]
}

export function visibleDecisions(state: Review) {
  const explicit = state.decisions.filter(d => !d.derived)
  const byId = new Map(explicit.filter(d => d.kind !== 'conditional').map(d => [decisionId(d.topic, d.phase), d]))
  const filtered = explicit.filter(d => {
    if (d.topic === 'reservation-method' || d.topic === 'reservation-url') {
      const parent = byId.get(decisionId('reservations', d.phase))
      if (!parent || parent.kind !== 'deliverable' || parent.status !== 'confirmed') return false
      if (d.topic === 'reservation-url') {
        const method = byId.get(decisionId('reservation-method', d.phase))
        return method?.status === 'confirmed' && usesBookingLink(method.value)
      }
    }
    if (d.status === 'missing' && ['ownership-menu', 'ownership-schedule'].includes(d.topic)) {
      const parent = byId.get(decisionId(d.topic.slice(10), d.phase))
      return parent && canEnterLaunch(parent)
    }
    return true
  })
  return [...filtered, ...timelineConflicts(filtered.map(d => state.wording[d.id] !== undefined ? { ...d, value: state.wording[d.id] } : d)),
    ...deriveDependencies(filtered)]
}

export const checkedValue = (state: Review, d: Decision) => state.wording[d.id] ?? d.value

export interface Correction { value: string; status: Status; kind: Kind; phase: Phase }

export function correctDecision(state: Review, id: string, values: Correction): Review {
  const original = state.decisions.find(d => d.id === id) ?? visibleDecisions(state).find(d => d.id === id)
  const value = values.value.trim()
  if (!original || !value || original.derived && original.kind === 'conflict') return state
  if (values.status === original.status && values.kind === original.kind && values.phase === original.phase
      && checkedValue(state, original) === value) return state
  const decision: Decision = { ...original, status: ['conflict', 'conditional', 'coverage'].includes(values.kind) ? 'unclear' : values.status,
    kind: values.kind, phase: values.phase, derived: undefined, aiSuggestion: undefined, alternatives: undefined,
    authorProvided: true, explanation: 'The reviewer corrected this finding. Its original evidence is preserved.' }
  return {
    ...state, wording: { ...state.wording, [id]: value },
    decisions: applyPatches(state.decisions, [{ id, after: decision }], 'after'),
    history: event(state, {
      type: 'edit', title: 'Corrected ' + original.label,
      change: {
        before: [original.status, original.kind, original.phase, checkedValue(state, original)].join(' · '),
        after: [decision.status, decision.kind, decision.phase, value].join(' · '),
      },
    }),
  }
}

export function editLine(state: Review, id: string, text: string): Review {
  const d = state.decisions.find(item => item.id === id)
  const value = text.trim()
  if (!d || !value || value === checkedValue(state, d)) return state
  return { ...state, wording: { ...state.wording, [id]: value },
    history: event(state, { type: 'edit', title: 'Edited ' + d.label, change: { before: checkedValue(state, d), after: value } }) }
}

export function editNote(state: Review, section: string, text: string): Review {
  const value = text.trim()
  if ((state.notes[section] ?? '') === value) return state
  return { ...state, notes: { ...state.notes, [section]: value },
    history: event(state, { type: 'edit', title: 'Edited note in ' + section, change: { before: state.notes[section] ?? '', after: value } }) }
}

export function editQuestion(state: Review, id: string, original: string, wording: string): Review {
  const text = wording.trim()
  if (!text) return state
  const overrides = { ...state.questionWording }
  if (text === original) {
    if (!overrides[id]) return state
    delete overrides[id]
  } else {
    if (overrides[id]?.original === original && overrides[id].text === text) return state
    overrides[id] = { original, text }
  }
  return { ...state, questionWording: overrides, history: event(state, {
    type: 'edit', title: 'Edited a client question', change: { before: state.questionWording[id]?.text ?? original, after: text },
  }) }
}

export function addManual(state: Review, text: string): Review {
  const value = text.trim()
  if (!value) return state
  const id = 'manual-' + (state.history.length + 1)
  const d: Decision = { id, topic: id, value, label: value, kind: 'deliverable', status: 'confirmed',
    phase: 'launch', citations: [], authorProvided: true, explanation: 'Added by the reviewer to the brief and checklist.' }
  return { ...state, decisions: [...state.decisions, d], history: event(state, {
    type: 'edit', title: 'Added a reviewer checklist item', change: { before: '', after: value },
  }) }
}

export function setChecklistFlag(state: Review, id: string, flag: 'done' | 'removed', value: boolean): Review {
  const d = state.decisions.find(item => item.id === id)
  if (!d || !canEnterLaunch(d) || Boolean(state[flag][id]) === value) return state
  const verb = flag === 'done' ? (value ? 'Completed ' : 'Reopened ') : (value ? 'Removed from checklist: ' : 'Restored to checklist: ')
  return { ...state, [flag]: { ...state[flag], [id]: value },
    history: event(state, { type: 'edit', title: verb + d.label }) }
}

export function applyPatches(decisions: Decision[], patches: Patch[], direction: 'after' | 'before') {
  const changed = new Map(patches.map(patch => [patch.id, patch[direction]]))
  const next = decisions.flatMap(d => changed.has(d.id) ? changed.get(d.id) ?? [] : d)
  const present = new Set(decisions.map(d => d.id))
  for (const p of patches) {
    const d = p[direction]
    if (d && !present.has(d.id)) next.push(d)
  }
  return next
}

export function putWording(wording: Review['wording'], changes: WordingPatch[], direction: 'after' | 'before') {
  const next = { ...wording }
  for (const change of changes) {
    const value = change[direction]
    if (value === undefined) delete next[change.id]
    else next[change.id] = value
  }
  return next
}

export function canUndo(state: Review, action: Event) {
  return action.type === 'reply'
    && !state.history.some(h => h.undoOf === action.seq)
    && (action.patches ?? []).every(p => state.decisions.find(d => d.id === p.id) === p.after)
    && (action.wording ?? []).every(p => state.wording[p.id] === p.after)
}
export function undoReply(state: Review, seq: number): Review {
  const action = state.history.find(h => h.seq === seq)
  if (!action || !canUndo(state, action)) return state
  return { ...state, decisions: applyPatches(state.decisions, action.patches ?? [], 'before'),
    wording: putWording(state.wording, action.wording ?? [], 'before'),
    history: event(state, { type: 'undo', undoOf: seq, title: 'Undid ' + action.title }) }
}

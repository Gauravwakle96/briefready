import { analyse } from './analyse'
import { canEnterLaunch, citationLocation, citationText, concise, decisionId, MAX_REQUEST_LENGTH } from './model'
import type { Citation, Decision, Phase, Source } from './model'
import { dependencyGaps } from './dependencies'
import { applyPatches, checkedValue, event, snapshot, visibleDecisions } from './review'
import type { Patch, Review, VersionSnapshot } from './review'

export type ChangeCategory = 'added' | 'removed' | 'modified' | 'clarified' | 'contradictory'
export type ImpactLevel = 'Low' | 'Medium' | 'High' | 'Unknown'
export type ImpactArea = 'Timeline' | 'Budget' | 'Dependencies' | 'Ownership' | 'Technical complexity' | 'Scope and effort'
export type ChangeDecision = 'pending' | 'accepted' | 'rejected' | 'clarify'

export interface ChangeImpact {
  area: ImpactArea
  level: ImpactLevel
  note: string
}

export interface ChangeQuote {
  sourceId: string
  start: number
  end: number
  text: string
  location?: string
}

export interface ProposedChange {
  id: string
  category: ChangeCategory
  topic: string
  decisionId: string
  label: string
  phase: Phase
  before?: string
  after?: string
  beforeQuote?: string
  quote?: ChangeQuote
  explanation: string
  impacts: ChangeImpact[]
  decision: ChangeDecision
  proposed?: Decision
  remove?: boolean
}

export interface ChangeSet {
  id: string
  revision: number
  createdAt: string
  source: Source
  changes: ProposedChange[]
  unchanged: number
  summary: string
}

const categoryLabels: Record<ChangeCategory, string> = {
  added: 'Added',
  removed: 'Removed',
  modified: 'Modified',
  clarified: 'Clarified',
  contradictory: 'Contradictory',
}

export const changeCategoryLabels = categoryLabels

const impactLabels: Record<ImpactArea, string> = {
  Timeline: 'Timeline', Budget: 'Budget', Dependencies: 'Dependencies',
  Ownership: 'Ownership', 'Technical complexity': 'Technical complexity', 'Scope and effort': 'Scope and effort',
}
export const impactAreaLabels = impactLabels

function isTimeline(topic: string) {
  return topic === 'launch-date' || topic === 'project-deadline' || topic === 'release-date'
    || topic.endsWith('-date') || topic.startsWith('timeline-')
}

function quoteFor(citation: Citation | undefined, source: Source): ChangeQuote | undefined {
  if (!citation) return undefined
  const text = citationText(citation, [source])
  if (text === undefined) return undefined
  return { ...citation, text, location: citationLocation(citation, [source]) }
}

function impactsFor(decision: Decision, category: ChangeCategory, before?: Decision): ChangeImpact[] {
  const impacts: ChangeImpact[] = []
  const topic = decision.topic
  if (topic.startsWith('budget')) {
    impacts.push({ area: 'Budget', level: category === 'removed' ? 'Low' : 'Medium', note: 'The approved budget line changes. Confirm the amount and what it covers.' })
  }
  if (isTimeline(topic)) {
    impacts.push({ area: 'Timeline', level: 'High', note: 'The delivery schedule depends on this date or window.' })
  }
  if (topic.startsWith('ownership-')) {
    impacts.push({ area: 'Ownership', level: 'High', note: 'A change of owner affects handoff and waiting time.' })
  }
  const gaps = dependencyGaps.filter(gap => gap.parents.includes(topic))
  if (gaps.length) {
    impacts.push({ area: 'Dependencies', level: 'Medium', note: 'Related open dependencies: ' + gaps.map(gap => gap.label).join(', ') + '.' })
  }
  if (decision.kind === 'exclusion' || decision.phase !== 'launch') {
    impacts.push({ area: 'Scope and effort', level: 'Low', note: 'This work sits outside the launch scope.' })
  }
  if (category === 'removed') {
    impacts.push({ area: 'Scope and effort', level: 'Low', note: 'Approved work leaves the scope, so effort and price may reduce.' })
  } else if (category === 'added' || decision.kind === 'deliverable' || decision.kind === 'feature') {
    impacts.push({ area: 'Technical complexity', level: category === 'added' ? 'Medium' : 'Medium', note: 'This add or change needs build and test time before delivery.' })
  } else if (category === 'modified' || category === 'clarified') {
    impacts.push({ area: 'Scope and effort', level: 'Medium', note: 'The agreed wording changes, so the estimate and handoff may change.' })
  }
  if (category === 'contradictory' || decision.kind === 'conflict' || decision.status === 'unclear') {
    impacts.push({ area: 'Scope and effort', level: 'High', note: 'The new message conflicts with or leaves open the approved decision. Resolve it before quoting.' })
  }
  if (before && before.kind === 'exclusion' && decision.kind !== 'exclusion') {
    impacts.push({ area: 'Scope and effort', level: 'High', note: 'Work that was excluded now enters scope.' })
  }
  if (!impacts.length || category === 'added' || category === 'modified') {
    impacts.push({ area: 'Timeline', level: 'Unknown', note: 'Impact requires clarification.' })
  }
  return impacts.filter((item, index, all) => all.findIndex(other => other.area === item.area) === index)
}

function newSourceId(state: Review) {
  const used = new Set(state.sources.map(source => source.id))
  let n = state.history.length + 1
  while (used.has('change-' + n)) n++
  return 'change-' + n
}

function tokens(text: string) {
  return text.toLowerCase().split(/[^a-z0-9]+/u).map(word => word.replace(/s$/u, '')).filter(word => word.length >= 3)
}

// Generic words that appear in many labels and requests. They must never
// identify a requirement on their own, or "remove the page" could delete an
// unrelated approved item.
const genericRemovalWords = new Set([
  'the', 'and', 'for', 'our', 'with', 'new', 'add', 'build', 'make', 'create', 'show', 'display',
  'provide', 'support', 'include', 'website', 'site', 'page', 'pages', 'web', 'form', 'item', 'items',
  'work', 'launch', 'date', 'project', 'final', 'content', 'text', 'owner', 'budget', 'timeline',
  'cost', 'scope', 'need', 'want', 'remove', 'drop', 'delete', 'skip', 'cut', 'longer',
  'online', 'design', 'layout', 'plan', 'checklist', 'brief', 'deliverable',
])

function topicKeywords(topic: string) {
  return tokens(topic).filter(word => !genericRemovalWords.has(word))
}

function removalTargets(raw: string, state: Review) {
  const targets: { decision: Decision; phrase: string; start: number; end: number }[] = []
  const pattern = /\b(?:remove|drop|delete|cut|skip|no longer (?:need|want|require)|do not need|don['’]t need)\b([^.!?\n;]+)/giu
  for (const match of raw.matchAll(pattern)) {
    const phrase = match[0]
    const words = new Set(tokens(phrase))
    for (const decision of visibleDecisions(state)) {
      if (!canEnterLaunch(decision) || decision.derived) continue
      const keywords = topicKeywords(decision.topic)
      if (!keywords.length) continue
      // Every meaningful topic word must be present. For example, "doctor
      // profiles" needs both "doctor" and "profile" in the removal phrase.
      const matched = keywords.every(word => words.has(word))
      if (!matched) continue
      if (targets.some(target => target.decision.id === decision.id)) continue
      targets.push({ decision, phrase, start: match.index, end: match.index + phrase.length })
    }
  }
  return targets
}

/**
 * Compares the approved brief in the current review with a new client message.
 * It never mutates the review: the result is a set of proposed changes that a
 * reviewer can accept, reject or send back for clarification.
 */
export function compareMessage(state: Review, raw: string): ChangeSet {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Paste the new client message first.')
  if (raw.length > MAX_REQUEST_LENGTH) throw new Error('Keep the new message within 20,000 characters.')
  if (!state || !Array.isArray(state.decisions) || !Array.isArray(state.sources)
    || !state.wording || typeof state.wording !== 'object') {
    throw new Error('The new message could not be compared. The review state is incomplete.')
  }
  try {
    return compareUnsafe(state, raw)
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message.startsWith('The new message could not') || message.startsWith('The analysis did not')) throw error
    throw new Error('The new message could not be compared. Check its wording and try again.')
  }
}

function compareUnsafe(state: Review, raw: string): ChangeSet {
  let analysis: ReturnType<typeof analyse>
  try {
    analysis = analyse({ name: '', category: 'auto', text: raw })
  } catch {
    throw new Error('The new message could not be compared. Check its wording and try again.')
  }
  if (!analysis || !Array.isArray(analysis.decisions) || !analysis.source) {
    throw new Error('The analysis did not return usable results. Check the message and try again.')
  }
  const source: Source = { id: newSourceId(state), type: 'reply', text: raw }
  const current = new Map<string, Decision>()
  for (const decision of visibleDecisions(state)) {
    if (decision.derived || decision.kind === 'conditional') continue
    current.set(decisionId(decision.topic, decision.phase), decision)
  }
  const changes: ProposedChange[] = []
  const consumed = new Set<string>()
  let unchanged = 0
  let nextId = state.history.length + 1

  const push = (change: Omit<ProposedChange, 'id'>) => {
    changes.push({ ...change, id: 'change-' + (nextId++) })
  }

  function remapped(decision: Decision): Decision {
    const citations = decision.citations.map(c => c.sourceId === 'request' ? { ...c, sourceId: source.id } : c)
    return { ...decision, citations, derived: undefined, aiSuggestion: undefined }
  }

  for (const rawDecision of analysis.decisions) {
    if (rawDecision.derived) continue
    // Missing items without a quote are gaps the analyser adds for every
    // request. A short follow-up message does not restate the whole brief.
    if (rawDecision.status === 'missing' && !rawDecision.citations.length) continue
    if (!rawDecision.citations.length) continue
    const key = decisionId(rawDecision.topic, rawDecision.phase)
    const decision = remapped(rawDecision)
    const quote = quoteFor(decision.citations[0], source)
    const existing = current.get(key)
    if (existing) consumed.add(key)

    if (!existing) {
      const ambiguous = decision.status === 'unclear' && decision.kind !== 'conflict'
      push({
        category: 'added', topic: decision.topic, decisionId: decision.id, label: decision.label, phase: decision.phase,
        after: decision.value, quote,
        explanation: ambiguous
          ? 'The new message adds this item with unclear wording. Clarify the scope before it enters the approved brief.'
          : 'The new message adds this requirement, which is not in the approved brief.',
        impacts: impactsFor(decision, 'added'), decision: 'pending', proposed: decision,
      })
      continue
    }

    const beforeValue = checkedValue(state, existing)
    const beforeQuote = existing.citations.map(c => citationText(c, state.sources)).find(Boolean)
    if (decision.kind === 'conflict') {
      const after = decision.alternatives?.length ? decision.alternatives.join(' / ') : decision.value
      push({
        category: 'contradictory', topic: decision.topic, decisionId: existing.id, label: existing.label, phase: existing.phase,
        before: beforeValue, after, beforeQuote, quote,
        explanation: 'The new message gives competing instructions for this decision. The approved brief stays unchanged until the reviewer resolves it.',
        impacts: impactsFor(decision, 'contradictory', existing), decision: 'pending',
        proposed: { ...existing, kind: 'conflict', status: 'unclear', value: after, alternatives: decision.alternatives,
          citations: [...existing.citations, ...decision.citations], explanation: 'The client message gives competing instructions. Resolve which one applies.' },
      })
      continue
    }
    const removedByExclusion = existing.status === 'confirmed' && canEnterLaunch(existing)
      && (decision.kind === 'exclusion') && existing.kind !== 'exclusion'
    if (removedByExclusion) {
      push({
        category: 'removed', topic: existing.topic, decisionId: existing.id, label: existing.label, phase: existing.phase,
        before: beforeValue, after: decision.value, beforeQuote, quote,
        explanation: 'The new message excludes this approved launch work.',
        impacts: impactsFor(decision, 'removed', existing), decision: 'pending', remove: true,
        proposed: { ...existing, kind: 'exclusion', status: 'confirmed', value: existing.label + ' removed',
          citations: [...existing.citations, ...decision.citations], explanation: 'The client removed this requirement in a later message.' },
      })
      continue
    }
    const same = existing.status === decision.status && existing.kind === decision.kind && beforeValue === decision.value
    if (same) { unchanged++; continue }
    const clarified = existing.status !== 'confirmed' && decision.status === 'confirmed'
    const category: ChangeCategory = clarified ? 'clarified'
      : decision.status === 'unclear' && existing.status === 'confirmed' ? 'contradictory' : 'modified'
    const after = decision.value
    push({
      category, topic: decision.topic, decisionId: existing.id, label: existing.label, phase: decision.phase,
      before: beforeValue, after, beforeQuote, quote,
      explanation: clarified
        ? 'The new message answers an open decision in the approved brief.'
        : category === 'contradictory'
          ? 'The new message makes a previously confirmed decision unclear. Review the wording before applying it.'
          : 'The new message changes an approved requirement.',
      impacts: impactsFor(decision, category, existing), decision: 'pending',
      proposed: {
        ...existing, ...decision,
        citations: [...existing.citations, ...decision.citations].filter((c, index, all) => all.findIndex(o => o.sourceId === c.sourceId && o.start === c.start && o.end === c.end) === index),
        authorProvided: false, derived: undefined, aiSuggestion: undefined,
      },
    })
  }

  for (const target of removalTargets(raw, state)) {
    if (changes.some(change => change.decisionId === target.decision.id && change.category === 'removed')) continue
    const citation: Citation = { sourceId: source.id, start: target.start, end: target.end }
    const afterDecision: Decision = {
      ...target.decision, kind: 'exclusion', status: 'confirmed', value: target.decision.label + ' removed',
      citations: [...target.decision.citations, citation], explanation: 'The client removed this requirement in a later message.',
    }
    push({
      category: 'removed', topic: target.decision.topic, decisionId: target.decision.id, label: target.decision.label,
      phase: target.decision.phase, before: checkedValue(state, target.decision), after: concise(target.phrase),
      beforeQuote: target.decision.citations.map(c => citationText(c, state.sources)).find(Boolean),
      quote: quoteFor(citation, source),
      explanation: 'The new message asks to remove this approved requirement.',
      impacts: impactsFor(afterDecision, 'removed', target.decision), decision: 'pending', remove: true, proposed: afterDecision,
    })
    consumed.add(decisionId(target.decision.topic, target.decision.phase))
  }

  const counts = changes.reduce<Record<ChangeCategory, number>>((acc, change) => {
    acc[change.category]++
    return acc
  }, { added: 0, removed: 0, modified: 0, clarified: 0, contradictory: 0 })
  const summary = changes.length
    ? changes.length + (changes.length === 1 ? ' change' : ' changes') + ' found: '
      + (Object.keys(counts) as ChangeCategory[]).filter(key => counts[key]).map(key => counts[key] + ' ' + categoryLabels[key].toLowerCase()).join(', ')
      + '.'
    : 'No differences found against the approved brief.'
  return { id: 'changes-' + (state.history.length + 1), revision: state.history.length, createdAt: new Date().toISOString(), source, changes, unchanged, summary }
}

export function decideChange(set: ChangeSet, changeId: string, decision: ChangeDecision): ChangeSet {
  return { ...set, changes: set.changes.map(change => change.id === changeId ? { ...change, decision } : change) }
}

export function acceptedCount(set: ChangeSet) {
  return set.changes.filter(change => change.decision === 'accepted').length
}

export function canApplyChanges(state: Review, set: ChangeSet) {
  return set.revision === state.history.length && acceptedCount(set) > 0
}

/**
 * Applies only the accepted changes. The previous approved brief is saved as a
 * version snapshot first, so the update can always be rolled back.
 */
export function applyChanges(state: Review, set: ChangeSet): Review {
  if (!canApplyChanges(state, set)) return state
  const accepted = set.changes.filter(change => change.decision === 'accepted')
  const before = snapshot(state, 'Approved version ' + (state.versions.length + 1))
  const patches: Patch[] = []
  const wording = { ...state.wording }
  for (const change of accepted) {
    const existing = state.decisions.find(d => d.id === change.decisionId)
    const after = change.proposed
    if (!after) continue
    if (existing) patches.push({ id: existing.id, before: existing, after })
    else patches.push({ id: after.id, after })
    delete wording[after.id]
  }
  const decisions = applyPatches(state.decisions, patches, 'after')
  const titles = accepted.map(change => change.label).slice(0, 3).join(', ') + (accepted.length > 3 ? '…' : '')
  return {
    ...state,
    decisions,
    wording,
    sources: [...state.sources, set.source],
    versions: [...state.versions, before],
    history: event(state, {
      type: 'approval', title: 'Approved ' + accepted.length + (accepted.length === 1 ? ' client change: ' : ' client changes: ') + titles,
      sourceId: set.source.id, patches,
    }),
  }
}

export function restoreVersion(state: Review, versionId: string): Review {
  const version = state.versions.find(item => item.id === versionId)
  if (!version) return state
  const current = snapshot(state, 'Version before restoring ' + version.label)
  return {
    ...state,
    decisions: version.decisions,
    wording: version.wording,
    notes: version.notes,
    questionWording: version.questionWording,
    done: version.done,
    removed: version.removed,
    sources: version.sources,
    versions: [...state.versions, current],
    history: event(state, { type: 'restore', title: 'Restored ' + version.label }),
  }
}

export function versionSummary(version: VersionSnapshot) {
  const launch = version.decisions.filter(decision => canEnterLaunch(decision)).length
  return launch + (launch === 1 ? ' launch item' : ' launch items')
}

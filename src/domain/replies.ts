import { analyse } from './analyse'
import { canEnterLaunch, concise, decisionId, MAX_REPLY_LENGTH, PENDING } from './model'
import type { Citation, Decision, Source } from './model'
import { applyPatches, checkedValue, event, putWording, visibleDecisions } from './review'
import type { Patch, Review, WordingPatch } from './review'
import { readBudget, readPaymentTiming, readTimeline } from './commitments'
import { conditionalText, extractUrls, phaseOf } from './text'

export interface ReplyPreview {
  revision: number
  decisionId: string
  source: Source
  patches: Patch[]
  before: string
  after: string
  gaps: string[]
  manualIds: string[]
  conflict: boolean
  unchanged?: true
  reason: string
}
const uncertain = /\b(?:tbd|unsure|not sure|not certain|not decided|undecided|perhaps|not yet|probably|either|or|don't know|don’t know|hopefully|can't confirm|cannot confirm)\b/iu
const negative = /\b(?:no|never|without|not|don['’]t|won['’]t|exclude|skip|instead of)\b/iu

export function previewReply(state: Review, id: string, raw: string): ReplyPreview {
  const target = visibleDecisions(state).find(d => d.id === id)
  if (!target) throw new Error('Select a current finding to record its reply.')
  if (!raw.trim()) throw new Error('Paste the client’s reply first.')
  if (raw.length > MAX_REPLY_LENGTH) throw new Error('Keep the reply within 2,000 characters.')
  const source: Source = { id: 'reply-' + (state.history.length + 1), text: raw, type: 'reply' }
  const preview: ReplyPreview = {
    revision: state.history.length, decisionId: id, source, patches: [], before: checkedValue(state, target),
    after: '', gaps: [], manualIds: [], conflict: target.kind === 'conflict', reason: '',
  }
  const trimmed = raw.trim()
  const start = raw.indexOf(trimmed)
  const ref = { sourceId: source.id, start, end: start + trimmed.length }
  const leaveOpen = (message: string) => {
    preview.reason = message
    preview.gaps = [target.label + ' — ' + PENDING]
    return preview
  }
  const decisions = analyse({ name: '', category: 'auto', text: raw }).decisions
  const onTopic = decisions.filter(d => d.topic === target.topic && d.citations.length)
  if (onTopic.some(d => d.kind === 'conflict')) return leaveOpen('The reply repeats conflicting instructions. Ask which instruction applies.')
  if (onTopic.length && !onTopic.some(d => d.phase === target.phase) && phaseOf(raw)) {
    return leaveOpen('The reply refers to another phase. Clarify the phase before changing this decision.')
  }
  const explicit = onTopic.find(d => d.status === 'confirmed' && d.phase === target.phase)
  const explicitText = explicit?.citations.map(c => raw.slice(c.start, c.end)).join(' ') ?? ''
  if ((!explicit || ['reservation-method', 'reservation-url'].includes(target.topic))
      && (conditionalText(trimmed) || uncertain.test(trimmed) || trimmed.endsWith('?'))) {
    return leaveOpen('The reply is tentative or gives alternatives. Ask the client for one definite answer.')
  }
  const find = (topic: string) => state.decisions.find(d => d.topic === topic && d.phase === target.phase && d.kind !== 'conditional')
  const update = (d: Decision, value: string, kind = d.kind, refs: Citation[] = [ref]) => {
    const previous = state.decisions.find(item => item.id === d.id)
    const after: Decision = { ...d, value, kind, status: 'confirmed', condition: undefined, authorProvided: false,
      aiSuggestion: undefined, alternatives: undefined, derived: undefined,
      citations: [...d.citations, ...refs], explanation: 'Confirmed by the client reply. Earlier evidence is retained.' }
    preview.patches.push({ id: d.id, before: previous, after })
    if (state.wording[d.id] !== undefined) preview.manualIds.push(d.id)
  }
  const replyCitations = explicit?.citations.map(c => ({ ...c, sourceId: source.id }))
  if (target.topic === 'reservation-method') {
    const reservations = find('reservations')
    if (!reservations || !canEnterLaunch(reservations)) return leaveOpen('The reservation outcome still needs review.')
    const urls = extractUrls(trimmed)
    const link = /\b(?:booking|reservation|scheduling)\s+(?:link|url)|\bCalendly\b/iu.test(trimmed)
    const form = /\b(?:booking|reservation|custom|on[- ]site)\s+form\b/iu.test(trimmed)
    const contact = /\b(?:by|via|through|use)\s+(?:our\s+)?(?:e-?mail|phone|WhatsApp|direct contact)|\b(?:call us|contact us directly|email us)\b/iu.test(trimmed)
    if (negative.test(trimmed) || [link, form, contact].filter(Boolean).length !== 1 || urls.length > 1)
      return leaveOpen('The reply does not select one clear reservation method.')
    if (form && /\b(?:external|hosted|embed|third[- ]party)\b/iu.test(trimmed))
      return leaveOpen('Confirm how the externally hosted form should be connected to the site.')
    const existing = /\b(?:our|existing)\s+(?:(?:existing|current)\s+)?(?:booking|reservation|scheduling)\s+(?:link|url)\b/iu.test(trimmed)
    const method = link ? (existing ? 'Existing booking link' : 'Booking link') : form ? 'Booking form on the site' : 'Contact the client directly'
    const value = link ? (existing ? 'Add the client’s existing booking link' : 'Add a booking link') : form ? 'Add a booking form on the site' : 'Let visitors contact the client directly to reserve'
    preview.before = checkedValue(state, reservations)
    preview.after = value
    update(target, method, 'choice')
    update(reservations, value, 'deliverable')
    const urlDecision = find('reservation-url')
    if (link) {
      const url: Decision = urlDecision ?? { id: decisionId('reservation-url', target.phase), topic: 'reservation-url',
        label: 'Booking URL', value: PENDING, kind: 'choice', status: 'missing', phase: target.phase, citations: [],
        explanation: 'The reservation method is confirmed. The actual booking address is still needed.' }
      if (urls.length) update(url, urls[0], 'choice')
      else if (!urlDecision) preview.patches.push({ id: url.id, after: url })
      if (!urls.length && url.status !== 'confirmed') preview.gaps.push('Booking URL — ' + PENDING)
    }
  } else if (target.topic === 'reservation-url') {
    const urls = extractUrls(trimmed)
    if (negative.test(trimmed) || urls.length !== 1) return leaveOpen('Ask for one complete booking address, including https://.')
    update(target, urls[0], 'choice')
  } else if (explicit && !target.topic.startsWith('ownership-')) {
    update(target, explicit.value, explicit.kind, replyCitations)
  } else if (target.topic === 'payment-timing') {
    const stage = /^(?:only\s+)?(?:during |at |after |once |before |in person\b|up[ -]?front\b)/iu.test(trimmed)
      ? readPaymentTiming('Payment is due ' + trimmed, false) : undefined
    if (!stage || stage.status !== 'confirmed') return leaveOpen('Specify the single step when customers should pay.')
    update(target, stage.value, 'choice')
  } else if (target.topic.endsWith('-date') || target.topic === 'project-deadline') {
    const dateOnly = /^\d|^(?:[A-Z][a-z]+\s+\d|within\s+\d|in\s+\d)/u.test(trimmed)
    const timing = dateOnly ? readTimeline(trimmed, false, true) : undefined
    if (!timing || timing.status !== 'confirmed') return leaveOpen('The reply needs a single date or window for this milestone.')
    update(target, timing.value, 'timing')
  } else if (target.topic.startsWith('budget')) {
    const budget = /^[$£€₹\d]|^(?:USD|INR|EUR|GBP|CAD|AUD)\s/iu.test(trimmed) ? readBudget(trimmed, false, true) : undefined
    if (!budget || budget.status !== 'confirmed') return leaveOpen('The reply needs one budget or an agreed spending range.')
    update(target, budget.value, 'budget')
  } else if (target.topic.startsWith('ownership-')) {
    const owner = explicit?.kind === 'client' || explicit?.kind === 'developer' ? explicit.kind :
      /^(?:we will|our team|the client|i will)[.! ]*$/iu.test(trimmed) ? 'client' :
      /^(?:you will|your team|the developer|the development team)[.! ]*$/iu.test(trimmed) ? 'developer' : undefined
    if (!owner || negative.test(explicitText || trimmed)) return leaveOpen('The reply needs to identify who will take responsibility.')
    const subject = target.topic.slice(10).replace('copy', 'page copy').replace('schedule', 'schedule text')
    update(target, explicit?.value ?? (owner === 'client' ? 'Client' : 'Developer') + ' will provide the ' + subject, owner, replyCitations)
  } else if (target.kind === 'acceptance' && /\b(?:sign off|approve|done|passes?|pass|when|after)\b/iu.test(trimmed) && trimmed.split(/\s+/u).length >= 5) {
    update(target, concise(trimmed), 'acceptance')
  } else {
    return leaveOpen('The reply does not settle this finding automatically. Clarify it or use Correct finding for a reviewer decision.')
  }
  const proposed = preview.patches.find(p => p.id === id)?.after
  if (!preview.after) preview.after = proposed?.value ?? ''
  if (target.status === 'confirmed' && proposed && target.value === proposed.value && target.kind === proposed.kind
      && preview.patches.every(p => p.before?.value === p.after?.value && p.before?.kind === p.after?.kind)) {
    preview.patches = []
    preview.unchanged = true
    preview.reason = 'This reply matches the decision already recorded.'
    return preview
  }
  if (target.status === 'confirmed' && proposed && (target.value !== proposed.value || target.kind !== proposed.kind)) preview.conflict = true
  const projected = { ...state, decisions: applyPatches(state.decisions, preview.patches, 'after') }
  for (const d of visibleDecisions(projected).filter(d => d.status !== 'confirmed' && d.id !== target.id)) {
    const gap = d.label + ' — ' + PENDING
    if (!preview.gaps.includes(gap)) preview.gaps.push(gap)
  }
  preview.reason = preview.conflict ? 'The reply changes previously recorded instructions. Review the earlier quote before applying.' : 'The client gave a specific answer to this decision.'
  return preview
}

export function applyReply(state: Review, preview: ReplyPreview, choice: 'keep' | 'replace' | undefined, acceptConflict = false): Review {
  if (preview.revision !== state.history.length || !preview.patches.length
      || preview.patches.some(p => state.decisions.find(d => d.id === p.id) !== p.before)
      || preview.manualIds.length && !choice || preview.conflict && !acceptConflict) return state
  const wording: WordingPatch[] = preview.patches.map(({ id }) => ({
    id, before: state.wording[id], after: choice === 'replace' ? undefined : state.wording[id],
  }))
  const title = visibleDecisions(state).find(d => d.id === preview.decisionId)?.label ?? 'client decision'
  return { ...state, sources: [...state.sources, preview.source], decisions: applyPatches(state.decisions, preview.patches, 'after'),
    wording: putWording(state.wording, wording, 'after'), history: event(state, {
      type: 'reply', title: 'Applied reply for ' + title, sourceId: preview.source.id, patches: preview.patches, wording,
    }) }
}

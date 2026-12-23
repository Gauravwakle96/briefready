import { analyse } from './analyse'
import evaluationData from './evaluation-cases.json'
import { canEnterLaunch, citationLocation, citationText, statusLabels } from './model'
import type { Citation, Decision, Source } from './model'
import { origin } from './output'
import { questions } from './questions'
import { checkedValue, visibleDecisions } from './review'
import type { Review } from './review'

export type EvidenceStatus = 'supported' | 'partial' | 'unsupported' | 'conflicting' | 'missing'

export const evidenceLabels: Record<EvidenceStatus, string> = {
  supported: 'Supported',
  partial: 'Partially supported',
  unsupported: 'Unsupported',
  conflicting: 'Conflicting',
  missing: 'Missing evidence',
}

export interface CitationCheck {
  sourceId: string
  start: number
  end: number
  quote: string
  location?: string
  valid: boolean
  reason: string
}

export interface FindingVerification {
  id: string
  topic: string
  label: string
  value: string
  status: Decision['status']
  kind: Decision['kind']
  phase: Decision['phase']
  origin: string
  evidence: EvidenceStatus
  reasons: string[]
  checks: string[]
  citations: CitationCheck[]
}

export interface AuditSummary {
  total: number
  supported: number
  partial: number
  unsupported: number
  conflicting: number
  missing: number
  openBlockers: number
}

export interface AuditReport {
  items: FindingVerification[]
  summary: AuditSummary
}

const stopWords = new Set([
  'the', 'and', 'for', 'with', 'from', 'will', 'that', 'this', 'have', 'into', 'your', 'our', 'not',
  'are', 'was', 'all', 'any', 'within', 'their', 'they', 'should', 'must', 'one', 'two', 'page', 'pages',
  'website', 'site', 'web', 'provide', 'build', 'make', 'create', 'include', 'add', 'show', 'display', 'support',
])

function tokens(text: string) {
  return text.toLowerCase().split(/[^a-z0-9]+/u)
    .map(word => word.replace(/s$/u, ''))
    .filter(word => word.length >= 3 && !stopWords.has(word))
}

/** Validates one citation against the sources in the review. */
export function checkCitation(citation: Citation, sources: readonly Source[]): CitationCheck {
  const base = { sourceId: citation.sourceId, start: citation.start, end: citation.end }
  const source = sources.find(item => item.id === citation.sourceId)
  if (!source) return { ...base, quote: '', valid: false, reason: 'Source document does not exist.' }
  if (!Number.isInteger(citation.start) || !Number.isInteger(citation.end)
    || citation.start < 0 || citation.end <= citation.start || citation.end > source.text.length) {
    return { ...base, quote: '', valid: false, reason: 'Offset is outside the source text.' }
  }
  const quote = citationText(citation, sources)
  if (!quote) return { ...base, quote: '', valid: false, reason: 'Citation could not be sliced from the source.' }
  return { ...base, quote, location: citationLocation(citation, sources), valid: true, reason: 'Quote matches the source text at the recorded offset.' }
}

/**
 * Deterministic evidence review of one finding. It checks: does the source
 * exist, is the offset valid, is the quote enough to support this wording, and
 * does the finding conflict with another instruction. A quote that exists is
 * not treated as proof of the interpretation.
 */
export function verifyFinding(state: Review, decision: Decision): FindingVerification {
  const value = checkedValue(state, decision)
  const tag = origin(state, decision)
  const citations = decision.citations.map(citation => checkCitation(citation, state.sources))
  const reasons: string[] = []
  const checks: string[] = []
  let evidence: EvidenceStatus

  if (decision.kind === 'conflict') {
    evidence = 'conflicting'
    reasons.push('The request gives opposing instructions for this decision.')
    if (citations.length < 2) reasons.push('Both sides of the conflict are not quoted.')
  } else if (decision.authorProvided || state.wording[decision.id] !== undefined) {
    evidence = 'partial'
    reasons.push('Reviewer wording or a manual item: this text is not a direct client quotation.')
  } else if (!decision.citations.length) {
    evidence = 'missing'
    reasons.push(decision.status === 'missing' || decision.derived
      ? 'Open decision: no client quote settles this item yet.'
      : 'No citation is attached to this finding.')
  } else if (!citations.some(citation => citation.valid)) {
    evidence = 'unsupported'
    reasons.push('No citation matches the source text and offset.')
  } else {
    const valid = citations.filter(citation => citation.valid)
    const quoteWords = new Set(tokens(valid.map(citation => citation.quote).join(' ')))
    const findingWords = tokens([decision.label, value, decision.topic.replace(/-/gu, ' ')].join(' '))
    const overlap = findingWords.filter(word => quoteWords.has(word))
    checks.push('Quote exists in the source and its offset is valid.')
    checks.push('Quote/finding word overlap: ' + overlap.length + ' of ' + findingWords.length + (overlap.length ? ' (' + [...new Set(overlap)].slice(0, 6).join(', ') + ')' : '') + '.')
    if (overlap.length === 0) {
      evidence = 'unsupported'
      reasons.push('The quote exists, but its wording does not support this finding. A reviewer must check the interpretation.')
    } else if (citations.some(citation => !citation.valid)) {
      evidence = 'partial'
      reasons.push('Some citations for this finding are invalid or out of range.')
    } else if (decision.status === 'unclear') {
      evidence = 'partial'
      reasons.push('The quote is real, but the wording is still unclear and needs a client answer.')
    } else if (decision.aiSuggestion) {
      evidence = 'partial'
      reasons.push('AI suggestion: the citation matches the request, but the reviewer must confirm the meaning.')
    } else {
      evidence = 'supported'
      reasons.push('The quote exists and supports the stated wording.')
    }
  }
  if (decision.aiSuggestion && !reasons.some(reason => reason.startsWith('AI suggestion'))) {
    reasons.push('AI suggestion: review the cited request before relying on it.')
  }
  if (decision.status === 'missing' && evidence !== 'missing') reasons.push('This decision is still missing a client answer.')
  return {
    id: decision.id, topic: decision.topic, label: decision.label, value, status: decision.status, kind: decision.kind,
    phase: decision.phase, origin: tag, evidence, reasons, checks, citations,
  }
}

export function auditFindings(state: Review): AuditReport {
  const decisions = visibleDecisions(state)
  const items = decisions.map(decision => verifyFinding(state, decision))
  const count = (status: EvidenceStatus) => items.filter(item => item.evidence === status).length
  return {
    items,
    summary: {
      total: items.length,
      supported: count('supported'),
      partial: count('partial'),
      unsupported: count('unsupported'),
      conflicting: count('conflicting'),
      missing: count('missing'),
      openBlockers: decisions.filter(decision => decision.status !== 'confirmed').length,
    },
  }
}

export interface EvaluationCase {
  id: string
  request: string
  launch: string[]
  excluded: string[]
  conflicts: string[]
  firstBlockers: string[]
}

export interface EvaluationCaseResult {
  id: string
  request: string
  expected: { launch: string[]; excluded: string[]; conflicts: string[]; firstBlockers: string[] }
  actual: { launch: string[]; excluded: string[]; conflicts: string[]; topThree: string[] }
  missing: string[]
  unsupported: string[]
  missingExclusions: string[]
  missingConflicts: string[]
  blockerFound: boolean
  citations: { total: number; exact: number; invalid: number }
  pass: boolean
  explanation: string
}

export interface EvaluationSummary {
  executedAt: string
  cases: number
  passed: number
  failed: number
  invalidCitations: number
  unsupportedLaunch: number
  blockersInTopThree: number
  results: EvaluationCaseResult[]
}

/**
 * Pure evaluation runner used by the in-app TrustGuard panel. It mirrors
 * scripts/evaluate.mjs and calculates every number from the cases it runs.
 */
export function evaluateCases(cases: readonly EvaluationCase[]): EvaluationSummary {
  const results: EvaluationCaseResult[] = cases.map(row => {
    const data = analyse({ name: '', category: 'auto', text: row.request })
    const launch = data.decisions.filter(canEnterLaunch).map(decision => decision.topic)
    const excluded = data.decisions.filter(decision => decision.kind === 'exclusion' && decision.phase === 'launch').map(decision => decision.topic)
    const conflicts = data.decisions.filter(decision => decision.kind === 'conflict' && decision.phase === 'launch').map(decision => decision.topic)
    const topThree = questions(data.decisions).map(question => data.decisions.find(decision => decision.id === question.decisionId)?.topic ?? '')
    const missing = row.launch.filter(topic => !launch.includes(topic))
    const unsupported = launch.filter(topic => !row.launch.includes(topic))
    const missingExclusions = row.excluded.filter(topic => !excluded.includes(topic))
    const missingConflicts = row.conflicts.filter(topic => !conflicts.includes(topic))
    const blockerFound = row.firstBlockers.some(topic => topThree.includes(topic))
    let total = 0
    let exact = 0
    for (const decision of data.decisions) for (const citation of decision.citations) {
      total++
      const quote = citationText(citation, [data.source])
      if (citation.sourceId === 'request' && quote && row.request.slice(citation.start, citation.end) === quote) exact++
    }
    const invalid = total - exact
    const pass = !missing.length && !unsupported.length && !missingExclusions.length && !missingConflicts.length && blockerFound
    const problems: string[] = []
    if (missing.length) problems.push('Missing launch items: ' + missing.join(', '))
    if (unsupported.length) problems.push('Unexpected launch items: ' + unsupported.join(', '))
    if (missingExclusions.length) problems.push('Missing exclusions: ' + missingExclusions.join(', '))
    if (missingConflicts.length) problems.push('Missing conflicts: ' + missingConflicts.join(', '))
    if (!blockerFound) problems.push('No expected first blocker in the top three questions.')
    return {
      id: row.id, request: row.request,
      expected: { launch: row.launch, excluded: row.excluded, conflicts: row.conflicts, firstBlockers: row.firstBlockers },
      actual: { launch, excluded, conflicts, topThree },
      missing, unsupported, missingExclusions, missingConflicts, blockerFound,
      citations: { total, exact, invalid }, pass,
      explanation: pass ? 'All expected launch items, exclusions, conflicts and blocker checks matched.' : problems.join(' '),
    }
  })
  return {
    executedAt: new Date().toISOString(),
    cases: results.length,
    passed: results.filter(result => result.pass).length,
    failed: results.filter(result => !result.pass).length,
    invalidCitations: results.reduce((sum, result) => sum + result.citations.invalid, 0),
    unsupportedLaunch: results.reduce((sum, result) => sum + result.unsupported.length, 0),
    blockersInTopThree: results.filter(result => result.blockerFound).length,
    results,
  }
}

export function runBrowserEvaluation(): EvaluationSummary {
  return evaluateCases(evaluationData as EvaluationCase[])
}

export interface AuditExport {
  project: { name: string; category: string; generatedAt: string; app: string; version: string }
  evaluation: EvaluationSummary
  findings: {
    id: string; topic: string; label: string; value: string; status: string; kind: string; phase: string
    origin: string; evidence: EvidenceStatus; evidenceLabel: string; reasons: string[]; checks: string[]
    citations: CitationCheck[]
  }[]
  evidence: CitationCheck[]
  decisions: {
    id: string; topic: string; label: string; value: string; originalValue: string; status: string; kind: string
    phase: string; authorEdited: boolean; checklistDone: boolean; removed: boolean; evidence: EvidenceStatus
  }[]
  unresolved_blockers: { id: string; topic: string; label: string; status: string; question: string }[]
  history_entries: number
  saved_versions: number
}

/** Builds the JSON export for TrustGuard. It contains only this review's data. */
export function buildAuditExport(state: Review, evaluation: EvaluationSummary = runBrowserEvaluation()): AuditExport {
  const report = auditFindings(state)
  const byId = new Map(report.items.map(item => [item.id, item]))
  const decisions = visibleDecisions(state)
  return {
    project: {
      name: state.analysis.input.name.trim() || 'Untitled project',
      category: state.analysis.category,
      generatedAt: new Date().toISOString(),
      app: 'BriefReady',
      version: '0.1.0',
    },
    evaluation: {
      ...evaluation,
      results: evaluation.results.map(result => ({ ...result, request: result.request })),
    },
    findings: report.items.map(item => ({
      id: item.id, topic: item.topic, label: item.label, value: item.value, status: item.status, kind: item.kind,
      phase: item.phase, origin: item.origin, evidence: item.evidence, evidenceLabel: evidenceLabels[item.evidence],
      reasons: item.reasons, checks: item.checks, citations: item.citations,
    })),
    evidence: report.items.flatMap(item => item.citations.map(citation => citation)),
    decisions: decisions.map(decision => ({
      id: decision.id, topic: decision.topic, label: decision.label, value: checkedValue(state, decision),
      originalValue: decision.value, status: decision.status, kind: decision.kind, phase: decision.phase,
      authorEdited: state.wording[decision.id] !== undefined, checklistDone: Boolean(state.done[decision.id]),
      removed: Boolean(state.removed[decision.id]), evidence: byId.get(decision.id)?.evidence ?? 'missing',
    })),
    unresolved_blockers: decisions.filter(decision => decision.status !== 'confirmed').map(decision => ({
      id: decision.id, topic: decision.topic, label: decision.label, status: decision.status,
      question: questions([decision])[0]?.text ?? '',
    })),
    history_entries: state.history.length,
    saved_versions: state.versions.length,
  }
}

export function auditStatusLabel(status: Decision['status']) {
  return statusLabels[status]
}

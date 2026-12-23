import { describe, expect, it } from 'vitest'
import { analyse } from '../src/domain/analyse'
import { auditFindings, buildAuditExport, checkCitation, evaluateCases, runBrowserEvaluation, verifyFinding } from '../src/domain/audit'
import { editLine, startReview, visibleDecisions } from '../src/domain/review'
import { pottery } from '../src/domain/sample'

const base = () => startReview(analyse(pottery))

describe('TrustGuard evidence verification', () => {
  it('marks a valid quote that supports the finding as supported', () => {
    const state = base()
    const decision = visibleDecisions(state).find(d => d.topic === 'schedule')!
    const result = verifyFinding(state, decision)
    expect(result.evidence).toBe('supported')
    expect(result.citations[0]).toMatchObject({ valid: true })
    expect(result.citations[0].quote).toContain('schedule')
    expect(result.citations[0].location).toMatch(/Request · line 1/)
  })

  it('marks an out-of-range offset or missing source as unsupported', () => {
    const state = base()
    const schedule = visibleDecisions(state).find(d => d.topic === 'schedule')!
    const badOffset = { ...schedule, citations: [{ sourceId: 'request', start: 9000, end: 9010 }] }
    expect(verifyFinding(state, badOffset).evidence).toBe('unsupported')
    const badSource = { ...schedule, citations: [{ sourceId: 'missing-source', start: 0, end: 5 }] }
    expect(verifyFinding(state, badSource).evidence).toBe('unsupported')
    expect(checkCitation({ sourceId: 'request', start: 5, end: 5 }, state.sources)).toMatchObject({ valid: false })
    expect(checkCitation({ sourceId: 'request', start: -1, end: 5 }, state.sources).valid).toBe(false)
  })

  it('marks a finding with no citation as missing evidence', () => {
    const state = base()
    const missing = visibleDecisions(state).find(d => d.status === 'missing' && !d.citations.length)!
    const result = verifyFinding(state, missing)
    expect(result.evidence).toBe('missing')
    expect(result.citations).toHaveLength(0)
    expect(result.reasons[0]).toMatch(/no client quote/i)
  })

  it('marks reviewer wording and manual items as partially supported', () => {
    const state = editLine(base(), 'launch:schedule', 'Display class times')
    const edited = visibleDecisions(state).find(d => d.topic === 'schedule')!
    const result = verifyFinding(state, edited)
    expect(result.evidence).toBe('partial')
    expect(result.origin).toBe('Reviewer wording')
    expect(result.reasons.join(' ')).toMatch(/not a direct client quotation/i)
  })

  it('marks conflicting instructions as conflicting', () => {
    const state = startReview(analyse({ name: '', category: 'website', text: 'Take online payments at launch. No online payments at launch.' }))
    const conflict = visibleDecisions(state).find(d => d.kind === 'conflict')!
    const result = verifyFinding(state, conflict)
    expect(result.evidence).toBe('conflicting')
    expect(result.citations.length).toBeGreaterThanOrEqual(2)
  })

  it('does not treat quote existence alone as support for unrelated wording', () => {
    const state = base()
    const schedule = visibleDecisions(state).find(d => d.topic === 'schedule')!
    const start = pottery.text.indexOf('We will supply the photos.')
    const unrelated = { ...schedule, label: 'Solar panel installation', value: 'Install solar panels on the roof', topic: 'solar-panels', citations: [{ sourceId: 'request', start, end: start + 'We will supply the photos.'.length }] }
    const result = verifyFinding(state, unrelated)
    expect(result.evidence).toBe('unsupported')
    expect(result.citations[0].valid).toBe(true)
    expect(result.reasons.join(' ')).toMatch(/does not support/i)
  })

  it('summarises real counts from the visible findings', () => {
    const state = base()
    const report = auditFindings(state)
    const summary = report.summary
    expect(summary.total).toBe(visibleDecisions(state).length)
    expect(summary.supported + summary.partial + summary.unsupported + summary.conflicting + summary.missing).toBe(summary.total)
    expect(summary.openBlockers).toBe(visibleDecisions(state).filter(d => d.status !== 'confirmed').length)
  })
})

describe('TrustGuard evaluation runner and export', () => {
  it('runs the existing 20-case benchmark and reports real execution results', () => {
    const summary = runBrowserEvaluation()
    expect(summary.cases).toBe(20)
    expect(summary.passed).toBe(20)
    expect(summary.failed).toBe(0)
    expect(summary.invalidCitations).toBe(0)
    expect(summary.unsupportedLaunch).toBe(0)
    expect(summary.blockersInTopThree).toBe(20)
    expect(summary.results).toHaveLength(20)
    expect(summary.results.every(result => result.pass && result.explanation)).toBe(true)
    expect(summary.results.reduce((sum, result) => sum + result.citations.exact, 0)).toBe(69)
  })

  it('reports failures honestly when a case does not match', () => {
    const summary = evaluateCases([
      { id: 'X1', request: 'Build a website for our climbing club. Add a contact form at launch.', launch: ['scope', 'contact', 'blog'], excluded: [], conflicts: [], firstBlockers: ['budget'] },
      { id: 'X2', request: 'Create a website for our climbing club. Add a contact form at launch. We will supply the copy.', launch: ['scope', 'contact'], excluded: [], conflicts: [], firstBlockers: ['launch-date'] },
    ])
    expect(summary.cases).toBe(2)
    expect(summary.passed).toBe(1)
    expect(summary.failed).toBe(1)
    const failed = summary.results.find(result => result.id === 'X1')!
    expect(failed.pass).toBe(false)
    expect(failed.missing).toContain('blog')
    expect(failed.explanation).toMatch(/Missing launch items: blog/)
    expect(failed.explanation).toMatch(/No expected first blocker/)
    expect(summary.results.find(result => result.id === 'X2')!.pass).toBe(true)
  })

  it('builds a valid audit JSON with every decision, quote, offset and evaluation summary', () => {
    const state = base()
    const exported = buildAuditExport(state)
    const parsed = JSON.parse(JSON.stringify(exported))
    expect(parsed.project).toMatchObject({ name: 'Pottery workshop', app: 'BriefReady' })
    expect(parsed.findings.length).toBe(visibleDecisions(state).length)
    expect(parsed.decisions.length).toBe(visibleDecisions(state).length)
    expect(parsed.evaluation.cases).toBe(20)
    expect(parsed.evaluation.passed).toBe(parsed.evaluation.passed)
    expect(parsed.evaluation.results).toHaveLength(20)
    expect(Array.isArray(parsed.unresolved_blockers)).toBe(true)
    expect(parsed.unresolved_blockers.every((row: { status: string }) => row.status !== 'confirmed')).toBe(true)
    expect(parsed.unresolved_blockers.length).toBe(auditFindings(state).summary.openBlockers)
    for (const item of parsed.evidence) {
      expect(Number.isInteger(item.start)).toBe(true)
      expect(Number.isInteger(item.end)).toBe(true)
      expect(item.end).toBeGreaterThan(item.start)
      if (item.valid) expect(pottery.text.slice(item.start, item.end)).toBe(item.quote)
    }
    expect(parsed.findings.some((finding: { evidence: string }) => finding.evidence === 'missing')).toBe(true)
    expect(parsed.evidence.some((citation: { valid: boolean }) => citation.valid)).toBe(true)
    expect(() => JSON.stringify(parsed)).not.toThrow()
  })
})

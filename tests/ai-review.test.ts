import { describe, expect, it } from 'vitest'
import { analyse } from '../src/domain/analyse'
import { aiResponse, extractionSchema } from '../src/domain/ai-contract'
import type { Candidate } from '../src/domain/ai-contract'
import { mergeAi } from '../src/domain/ai-review'
import { citationLocation, citationText, canEnterLaunch } from '../src/domain/model'
import { correctDecision, startReview } from '../src/domain/review'
import { exportBrief, exportChecklist, reviewedQuestions } from '../src/domain/output'

const analyseText = (text: string) => analyse({ name: '', category: 'auto', text })
const suggestion = (quotes: string[], fields: Partial<Candidate> = {}): Candidate => ({
  title: 'Quiet hour', kind: 'feature', signal: 'explicit', quotes, question: '', ...fields,
})
const response = (findings: Candidate[]) => ({ provider: 'gemini' as const, model: 'gemini-3.5-flash-lite', extraction: { findings } })

describe('AI evidence validation and review', () => {
  it('verifies exact Unicode source locations and keeps model findings out of the checklist until reviewed', () => {
    const quote = 'The opening should have a quiet hour for visitors.'
    const text = '🖼️ Gallery planning.\r\n' + quote
    const base = analyseText(text)
    const a = mergeAi(base, response([suggestion([quote])]))
    const d = a.decisions.find(d => d.aiSuggestion)!
    expect(a.source.text).toBe(text)
    expect(d).toMatchObject({ status: 'unclear', kind: 'feature', citations: [{ sourceId: 'request', start: text.indexOf(quote), end: text.length }] })
    expect(citationText(d.citations[0], [a.source])).toBe(quote)
    expect(citationLocation(d.citations[0], [a.source])).toBe('Request · line 2, column 1')
    expect(exportChecklist(startReview(a))).not.toContain('quiet hour')
    const state = correctDecision(startReview(a), d.id, { value: 'Schedule a quiet hour for visitors', status: 'confirmed', kind: 'feature', phase: 'launch' })
    expect(exportChecklist(state)).toContain('Schedule a quiet hour for visitors [reviewer wording]')
    expect(exportBrief(state)).toContain(quote)
  })

  it.each([
    ['The opening should have a quiet hour.', 'The opening should have a silent hour.'],
    ['A quiet hour starts at noon. A quiet hour starts at noon.', 'A quiet hour starts at noon.'],
    ['This is hardcore planning for the quiet hour.', 'core planning for the quiet hour'],
    ['The quiet hour lasts 60 minutes.', 'The Quiet hour lasts 60 minutes.'],
  ])('rejects inexact, ambiguous or partial-word evidence in %s', (text, quote) => {
    const base = analyseText(text)
    const a = mergeAi(base, response([suggestion([quote])]))
    expect(a.decisions).toEqual(base.decisions)
    expect(a.ai).toMatchObject({ rejected: 1, suggestions: 0 })
  })

  it('rejects a made-up deliverable even when it points to an unrelated real quote', () => {
    const quote = 'The opening should have a quiet hour.'
    const a = mergeAi(analyseText(quote), response([suggestion([quote], { title: 'Rooftop construction' })]))
    expect(a.ai).toMatchObject({ rejected: 1, suggestions: 0 })
  })

  it('deduplicates repeated suggestions and preserves previously confirmed findings', () => {
    const quote = 'The opening should have a quiet hour.'
    const base = analyseText('Build a website. ' + quote)
    const finding = suggestion([quote])
    const a = mergeAi(base, response([finding, finding]))
    expect(a.decisions.filter(canEnterLaunch)).toEqual(base.decisions.filter(canEnterLaunch))
    expect(a.decisions.filter(d => d.aiSuggestion)).toHaveLength(1)
  })

  it('checks negation even if the proposed fragment leaves it out', () => {
    const quote = 'a quiet hour is required'
    const a = mergeAi(analyseText('No ' + quote + ' during the opening.'), response([suggestion([quote])]))
    const d = a.decisions.find(d => d.aiSuggestion)!
    expect(d).toMatchObject({ kind: 'exclusion', status: 'unclear' })
    expect(citationText(d.citations[0], [a.source])).toBe('No a quiet hour is required during the opening.')
  })

  it('preserves a condition and future heading instead of promoting a quoted fragment', () => {
    const text = 'Phase two:\r\nA quiet hour should happen only if the venue approves it.'
    const a = mergeAi(analyseText(text), response([suggestion(['A quiet hour should happen'])]))
    const d = a.decisions.find(d => d.aiSuggestion)!
    expect(d).toMatchObject({ kind: 'conditional', status: 'unclear', phase: 'phase-two' })
    expect(d.citations.map(c => citationText(c, [a.source]))).toContain('Phase two:')
  })

  it('rejects a contradiction that compares different phases', () => {
    const now = 'Launch with a quiet hour.', later = 'Remove the quiet hour in phase two.'
    const a = mergeAi(analyseText(now + ' ' + later), response([suggestion([now, later], { signal: 'contradictory' })]))
    expect(a.ai).toMatchObject({ rejected: 1, suggestions: 0 })
  })

  it('rejects an alleged conflict between two unrelated source statements', () => {
    const a = 'The quiet hour should be silent.', b = 'Print tickets on uncoated paper.'
    const merged = mergeAi(analyseText(a + ' ' + b), response([suggestion([a, b], { signal: 'contradictory' })]))
    expect(merged.ai).toMatchObject({ rejected: 1, suggestions: 0 })
  })

  it('recognises a section-level exclusion and cites the heading', () => {
    const a = mergeAi(analyseText('Out of scope:\r\nA tactile map for each attendee.'), response([suggestion(['A tactile map for each attendee.'], {
      title: 'Tactile map', kind: 'deliverable',
    })]))
    const d = a.decisions.find(d => d.aiSuggestion)
    expect(d).toMatchObject({ kind: 'exclusion', status: 'unclear' })
    expect(d?.citations.map(c => citationText(c, [a.source]))).toEqual(['A tactile map for each attendee.', 'Out of scope:'])
  })

  it('links exact evidence in a request written without spaces between words', () => {
    const quote = '參觀者需要觸覺地圖。'
    const a = mergeAi(analyseText('規劃展覽導覽。' + quote), response([suggestion([quote], { title: '觸覺地圖' })]))
    const d = a.decisions.find(d => d.aiSuggestion)
    expect(d?.citations.map(c => citationText(c, [a.source]))).toEqual([quote])
  })

  it('keeps two same-phase statements for a possible conflict and one reviewable question', () => {
    const a = 'The quiet hour should be silent.', b = 'The quiet hour must have live music.'
    const analysis = mergeAi(analyseText(a + ' ' + b), response([suggestion([a, b], {
      signal: 'contradictory', question: 'Will the quiet hour be silent or have live music?',
    })]))
    const d = analysis.decisions.find(d => d.aiSuggestion)!
    expect(d).toMatchObject({ kind: 'conflict', status: 'unclear' })
    expect(d.citations.map(c => citationText(c, [analysis.source]))).toEqual([a, b])
    expect(reviewedQuestions(startReview(analysis)).some(q => q.text === 'Will the quiet hour be silent or have live music?')).toBe(true)
  })

  it('keeps missing information as a question supported by context', () => {
    const quote = 'The opening should have a quiet hour for visitors.'
    const a = mergeAi(analyseText(quote), response([suggestion([quote], {
      title: 'Quiet hour start time', kind: 'timing', signal: 'missing', question: 'When should the quiet hour start?',
    })]))
    expect(a.decisions.find(d => d.aiSuggestion)).toMatchObject({ status: 'missing', kind: 'timing' })
    expect(exportBrief(startReview(a))).toContain('Quiet hour start time — To be confirmed')
  })

  it('rejects extra object properties, arbitrary kinds and scored output', () => {
    expect(extractionSchema.safeParse({ findings: [{ ...suggestion(['Valid exact phrase']), confidence: 99 }] }).success).toBe(false)
    expect(extractionSchema.safeParse({ findings: [{ ...suggestion(['Valid exact phrase']), kind: 'confirmed' }] }).success).toBe(false)
    expect(extractionSchema.safeParse({ findings: [{ ...suggestion(['Valid exact phrase']), quotes: [] }] }).success).toBe(false)
    expect(aiResponse.safeParse({ ...response([]), provider: 'unknown' }).success).toBe(false)
  })
})

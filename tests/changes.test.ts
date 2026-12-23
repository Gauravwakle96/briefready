import { describe, expect, it } from 'vitest'
import { analyse } from '../src/domain/analyse'
import { applyChanges, compareMessage, decideChange, restoreVersion } from '../src/domain/changes'
import { exportBrief, exportChecklist, exportQuestions } from '../src/domain/output'
import { startReview, visibleDecisions } from '../src/domain/review'
import { pottery } from '../src/domain/sample'

function base(text = 'Build a website with a contact form. Launch by 12 April 2027.') {
  return startReview(analyse({ name: 'Clinic site', category: 'website', text }))
}

function acceptAll(state: ReturnType<typeof base>, raw: string) {
  let set = compareMessage(state, raw)
  for (const change of set.changes) set = decideChange(set, change.id, 'accepted')
  return { set, next: applyChanges(state, set) }
}

describe('ScopeGuard client change management', () => {
  it('detects an added requirement with its quote and impact', () => {
    const state = base()
    const set = compareMessage(state, 'Please add a photo gallery.')
    const added = set.changes.find(change => change.category === 'added' && change.topic === 'gallery')
    expect(added).toBeTruthy()
    expect(added!.quote?.text).toContain('photo gallery')
    expect(added!.after).toContain('gallery')
    expect(added!.impacts.length).toBeGreaterThan(0)
    expect(set.source.type).toBe('reply')
    expect(exportBrief(state)).not.toContain('gallery')
  })

  it('detects a removed requirement from an exclusion or a removal phrase', () => {
    const state = base()
    const exclusion = compareMessage(state, 'No contact form at launch.')
    expect(exclusion.changes.find(change => change.topic === 'contact')).toMatchObject({ category: 'removed', remove: true })
    const phrase = compareMessage(base('Build a website with a contact form and a photo gallery. Launch by 12 April 2027.'), 'We no longer need the contact form.')
    const removed = phrase.changes.find(change => change.category === 'removed')
    expect(removed).toBeTruthy()
    expect(removed!.decisionId).toBe('launch:contact')
  })

  it('never removes an approved item from a generic word or an unrelated phrase', () => {
    const state = base('Build a website with a contact form. Launch by 12 April 2027.')
    for (const message of ['Remove the page.', 'Remove the website footer.', 'Drop the form.', 'Remove the date.']) {
      const set = compareMessage(state, message)
      expect(set.changes.filter(change => change.category === 'removed')).toHaveLength(0)
    }
    const multi = startReview(analyse({ name: '', category: 'other', text: 'Develop a healthcare app with doctor profiles and an admin dashboard.' }))
    expect(compareMessage(multi, 'Remove the doctor.').changes.filter(change => change.category === 'removed')).toHaveLength(0)
    expect(compareMessage(multi, 'Remove the doctor profiles.').changes.some(change => change.category === 'removed' && change.topic === 'doctor-profiles')).toBe(true)
  })

  it('throws a clear error and never crashes on faulty compare inputs', () => {
    const state = base()
    expect(() => compareMessage(state, undefined as unknown as string)).toThrow(/Paste/)
    expect(() => compareMessage(state, 42 as unknown as string)).toThrow(/Paste/)
    for (const text of ['???', '!!!\n\n...', '\u0000\u0001\u0002', '🙂🙂🙂', 'Launch by 99 Zzz 99999.', 'a'.repeat(20000)]) {
      expect(() => compareMessage(state, text)).not.toThrow()
    }
    const broken = { ...state, wording: null as unknown as Record<string, string> }
    expect(() => compareMessage(broken, 'Please add a photo gallery.')).toThrow(/could not be compared|usable results/)
  })

  it('detects a modified requirement', () => {
    const state = base()
    const set = compareMessage(state, 'Launch by 20 April 2027.')
    const change = set.changes.find(item => item.topic === 'launch-date')
    expect(change).toMatchObject({ category: 'modified' })
    expect(change!.before).toContain('12 April 2027')
    expect(change!.after).toContain('20 April 2027')
    expect(change!.impacts.some(impact => impact.area === 'Timeline')).toBe(true)
  })

  it('detects a clarified open decision', () => {
    const state = startReview(analyse({ name: '', category: 'website', text: 'Build a modern website quickly.' }))
    const set = compareMessage(state, 'Launch by 12 April 2027. We will supply the page copy.')
    expect(set.changes.some(change => change.topic === 'launch-date' && change.category === 'clarified')).toBe(true)
    expect(set.changes.some(change => change.topic === 'ownership-copy' && change.category === 'clarified')).toBe(true)
  })

  it('flags contradictory new instructions as a conflict and keeps the brief until resolved', () => {
    const state = base()
    const set = compareMessage(state, 'Launch by 12 May 2027. Launch by 18 May 2027.')
    const change = set.changes.find(item => item.category === 'contradictory')
    expect(change).toBeTruthy()
    expect(change!.impacts.some(impact => impact.level === 'High')).toBe(true)
  })

  it('marks ambiguous new wording for clarification instead of applying it', () => {
    const state = base()
    const set = compareMessage(state, 'Maybe add a mobile app for patients.')
    const change = set.changes.find(item => item.topic === 'application' || item.after?.toLowerCase().includes('app'))
    expect(change).toBeTruthy()
    expect(change!.explanation).toMatch(/clarif|unclear/i)
  })

  it('handles empty, oversized and identical messages safely', () => {
    const state = base()
    expect(() => compareMessage(state, '  ')).toThrow(/Paste/)
    expect(() => compareMessage(state, 'x'.repeat(20001))).toThrow(/20,000/)
    const same = compareMessage(state, 'Build a website with a contact form. Launch by 12 April 2027.')
    expect(same.changes).toHaveLength(0)
    expect(same.unchanged).toBeGreaterThan(0)
  })

  it('keeps a repeated requirement unchanged instead of adding it twice', () => {
    const state = base()
    const set = compareMessage(state, 'Add a contact form.')
    expect(set.changes.filter(change => change.topic === 'contact')).toHaveLength(0)
  })

  it('detects multiple changes in one message', () => {
    const state = base('Build a website with a contact form. Launch by 12 April 2027.')
    const set = compareMessage(state, 'Please add a photo gallery and add online payments at launch. Launch by 20 April 2027.')
    expect(set.changes.some(change => change.topic === 'gallery' && change.category === 'added')).toBe(true)
    expect(set.changes.some(change => change.topic === 'payments' && change.category === 'added')).toBe(true)
    expect(set.changes.some(change => change.topic === 'launch-date' && change.category === 'modified')).toBe(true)
  })

  it('applies only accepted changes and saves the previous approved version', () => {
    const state = base()
    const original = exportBrief(state)
    let set = compareMessage(state, 'Please add a photo gallery. Launch by 20 April 2027.')
    const gallery = set.changes.find(change => change.topic === 'gallery')!
    const date = set.changes.find(change => change.topic === 'launch-date')!
    set = decideChange(set, gallery.id, 'accepted')
    set = decideChange(set, date.id, 'rejected')
    const next = applyChanges(state, set)
    expect(exportBrief(next)).toContain('gallery')
    expect(exportBrief(next)).toContain('12 April 2027')
    expect(exportBrief(next)).not.toContain('20 April 2027')
    expect(exportChecklist(next)).toContain('gallery')
    expect(next.versions).toHaveLength(1)
    expect(next.versions[0].decisions).toEqual(state.decisions)
    expect(next.sources.some(source => source.type === 'reply')).toBe(true)
    expect(next.history.at(-1)?.type).toBe('approval')
    expect(original).toBe(exportBrief(state))
  })

  it('applies nothing when no change is accepted or for a stale comparison', () => {
    const state = base()
    let set = compareMessage(state, 'Please add a photo gallery.')
    expect(applyChanges(state, set)).toBe(state)
    set = decideChange(set, set.changes[0].id, 'accepted')
    const edited = { ...state, history: state.history.concat({ seq: 99, type: 'edit' as const, title: 'Late edit' }) }
    expect(applyChanges(edited, set)).toBe(edited)
  })

  it('removes an accepted exclusion from the checklist and records it as an exclusion', () => {
    const state = base('Build a website with a contact form. Launch by 12 April 2027.')
    const { next } = acceptAll(state, 'No contact form at launch.')
    expect(exportChecklist(next)).not.toContain('contact form')
    expect(exportBrief(next)).toMatch(/Exclusions/)
    expect(next.decisions.find(decision => decision.topic === 'contact')).toMatchObject({ kind: 'exclusion', status: 'confirmed' })
  })

  it('clarifying an accepted reply updates the brief and removes the open question', () => {
    const state = startReview(analyse(pottery))
    const { next } = acceptAll(state, 'Use our existing booking link.')
    expect(exportChecklist(next)).toContain('existing booking link')
    expect(exportQuestions(next)).not.toMatch(/How should visitors/)
  })

  it('corrects a release date through an accepted change and keeps the version rollback exact', () => {
    const state = base('Build a website with a contact form. Launch by 12 May 2027.')
    const { next } = acceptAll(state, 'Launch by 18 May 2027.')
    expect(exportBrief(next)).toContain('18 May 2027')
    const version = next.versions[0]
    const restored = restoreVersion(next, version.id)
    expect(exportBrief(restored)).toBe(exportBrief(state))
    expect(exportChecklist(restored)).toBe(exportChecklist(state))
    expect(restored.versions).toHaveLength(2)
    expect(restored.history.at(-1)?.type).toBe('restore')
  })

  it('only exposes decisions from the approved brief and never mutates it during comparison', () => {
    const state = base()
    const before = JSON.stringify(state)
    compareMessage(state, 'Please add a photo gallery and launch by 20 April 2027.')
    expect(JSON.stringify(state)).toBe(before)
    expect(visibleDecisions(state).some(decision => decision.topic === 'gallery')).toBe(false)
  })
})

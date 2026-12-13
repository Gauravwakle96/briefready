import { describe, expect, it } from 'vitest'
import { analyse } from '../src/domain/analyse'
import { canEnterLaunch, citationText } from '../src/domain/model'
import { checklist, exportBrief, exportChecklist } from '../src/domain/output'
import { applyReply, previewReply } from '../src/domain/replies'
import { startReview, undoReply, visibleDecisions } from '../src/domain/review'
import { questionFor } from '../src/domain/questions'
import { mediconnect } from './fixtures/mediconnect'

const read = (text = mediconnect) => analyse({ name: 'MediConnect', category: 'auto', text })
const decision = (text: string, topic: string) => read(text).decisions.find(d => d.topic === topic && d.phase === 'launch')

describe('MediConnect payment repro and synthetic healthcare brief', () => {
  it('keeps both payment instructions, both dates and all budget figures visible', () => {
    const a = read()
    const find = (topic: string) => a.decisions.find(d => d.topic === topic)!
    const payment = find('payment-timing')
    expect(a.source.text).toBe(mediconnect)
    expect(payment).toMatchObject({ kind: 'conflict', status: 'unclear' })
    expect(payment.citations.map(c => citationText(c, [a.source]))).toEqual([
      'Payment should happen after appointment confirmation.',
      'Customers should pay immediately during booking.',
    ])
    expect(questionFor(payment).text).toBe('Should customers pay during booking or only after the appointment is confirmed?')
    expect(find('budget')).toMatchObject({ kind: 'conflict', status: 'unclear' })
    for (const amount of ['₹80,000', '₹1,20,000', '₹95,000']) expect(find('budget').value).toContain(amount)
    expect(find('launch-date')).toMatchObject({ kind: 'conflict', alternatives: ['15 May 2027', '30 May 2027'] })
  })

  it('keeps individual actionable launch items, roles, explicit owners and open dependencies', () => {
    const a = read(), state = startReview(a)
    expect(checklist(state).map(d => d.value)).toEqual(expect.arrayContaining([
      'Deliver a healthcare app', 'Provide the patient portal', 'Provide the doctor portal',
      'Provide the admin dashboard', 'Support appointment booking', 'Support SMS reminders',
      'Support patient records', 'Accept online payments',
    ]))
    expect(exportChecklist(state)).not.toMatch(/prescribing|video|Stripe/)
    for (const role of ['role-patient', 'role-doctor', 'role-administrator']) expect(a.decisions.find(d => d.topic === role)).toMatchObject({ kind: 'role' })
    expect(a.decisions.find(d => d.topic === 'ownership-branding')).toMatchObject({ kind: 'client', status: 'confirmed' })
    expect(a.decisions.find(d => d.topic === 'ownership-hosting')).toMatchObject({ kind: 'developer', status: 'confirmed' })
    for (const gap of ['payment-gateway', 'hosting-provider', 'sms-provider', 'data-retention', 'acceptance']) {
      expect(visibleDecisions(state).find(d => d.topic === gap)).toMatchObject({ status: 'missing', citations: [] })
    }
    expect(a.decisions.filter(d => d.topic === 'video-consultations').map(d => [d.phase, d.kind])).toEqual([['launch', 'exclusion'], ['phase-two', 'feature']])
    expect(a.decisions.find(d => d.topic === 'prescriptions')?.kind).toBe('conditional')
    const brief = exportBrief(state)
    for (const section of ['Overview', 'Objectives', 'Deliverables', 'Features', 'User roles', 'Technical constraints', 'Timeline', 'Budget', 'Client responsibilities', 'Developer responsibilities', 'Dependencies', 'Exclusions', 'Future phases', 'Open decisions']) {
      expect(brief).toContain('\n' + section + '\n')
    }
    expect(brief).toContain('The clinic will provide brand assets')
    expect(brief).toContain('Hosting depends on the clinic approving the deployment environment')
  })

  it('applies an explicit payment resolution to that decision only and restores the conflict on undo', () => {
    const state = startReview(read())
    const preview = previewReply(state, 'launch:payment-timing', 'Customers should pay after their appointment is confirmed.')
    expect(preview).toMatchObject({ conflict: true, after: 'After appointment confirmation' })
    expect(applyReply(state, preview, undefined)).toBe(state)
    const next = applyReply(state, preview, undefined, true)
    expect(next.sources).toHaveLength(2)
    expect(next.decisions.find(d => d.topic === 'payment-timing')).toMatchObject({ kind: 'choice', status: 'confirmed' })
    expect(next.decisions.find(d => d.topic === 'launch-date')).toBe(state.decisions.find(d => d.topic === 'launch-date'))
    expect(next.decisions.find(d => d.topic === 'budget')).toBe(state.decisions.find(d => d.topic === 'budget'))
    const restored = undoReply(next, next.history.at(-1)!.seq)
    expect(exportBrief(restored)).toBe(exportBrief(state))
  })

  it('resolves a missing provider even after another reply and does not create a payment requirement on its own', () => {
    const state = startReview(read())
    const first = applyReply(state, previewReply(state, 'launch:sms-provider', 'Use Twilio for SMS.'), undefined)
    const second = applyReply(first, previewReply(first, 'launch:payment-gateway', 'Use Stripe.'), undefined)
    expect(visibleDecisions(second).find(d => d.topic === 'payment-gateway')).toMatchObject({ status: 'confirmed', value: 'Stripe' })
    expect(visibleDecisions(second).find(d => d.topic === 'sms-provider')).toMatchObject({ status: 'confirmed', value: 'Twilio' })
    expect(decision('We use Stripe already.','payments')?.status).not.toBe('confirmed')
  })

  it('does not label a stated budget range as a contradiction, and keeps separate operating costs', () => {
    const text = 'Project budget: between ₹80,000 and ₹1,20,000. Hosting budget: ₹2,000 per month.'
    expect(decision(text, 'budget')).toMatchObject({ kind: 'budget', status: 'confirmed', value: expect.stringContaining('₹1,20,000') })
    expect(decision(text, 'budget-hosting')).toMatchObject({ kind: 'budget', status: 'confirmed' })
  })

  it('keeps equivalent amounts together regardless of currency wording', () => {
    const result = decision('Budget is ₹80,000. Overall budget is INR 80000.', 'budget')
    expect(result).toMatchObject({ kind: 'budget', status: 'confirmed' })
    expect(result?.citations).toHaveLength(2)
  })

  it('shows multiple dates on one line and identifies an out-of-order launch', () => {
    expect(decision('Launch on 15 May 2027 or 30 May 2027.', 'launch-date')).toMatchObject({
      status: 'unclear', alternatives: ['15 May 2027', '30 May 2027'],
    })
    const a = read('Launch by 18 May 2027. Prototype due by 29 May 2027.')
    expect(a.decisions.find(d => d.topic === 'timeline-order-launch-date')).toMatchObject({ kind: 'conflict', citations: expect.any(Array) })
    expect(a.decisions.find(d => d.topic === 'prototype-date')?.value).toBe('29 May 2027')
  })

  it('keeps a budget and deadline quoted separately when they share a sentence', () => {
    const text = 'Launch by 15 May 2027, budget is ₹1.5 lakh.'
    expect(decision(text, 'launch-date')?.value).toBe('15 May 2027')
    expect(decision(text, 'budget')?.value).toBe('budget is ₹1.5 lakh')
    const equivalent = decision('Budget is ₹1.5 lakh. Project budget is INR 150000.', 'budget')
    expect(equivalent).toMatchObject({ status: 'confirmed', kind: 'budget' })
    expect(equivalent?.citations).toHaveLength(2)
  })

  it('recalculates milestone conflicts when a client answer is applied or undone', () => {
    const state = startReview(read('Launch by 18 May 2027. Prototype due by 29 May 2027.'))
    const conflict = 'timeline-order-launch-date'
    expect(visibleDecisions(state).some(d => d.topic === conflict)).toBe(true)
    const preview = previewReply(state, 'launch:launch-date', 'Launch on 10 June 2027.')
    const updated = applyReply(state, preview, undefined, true)
    expect(visibleDecisions(updated).some(d => d.topic === conflict)).toBe(false)
    expect(visibleDecisions(undoReply(updated, updated.history.at(-1)!.seq)).some(d => d.topic === conflict)).toBe(true)
  })

  it('keeps tentative budgets and target dates open', () => {
    expect(decision('The proposed budget is ₹95,000.', 'budget')).toMatchObject({ status: 'unclear' })
    expect(decision('Target launch is 15 May 2027.', 'launch-date')).toMatchObject({ status: 'unclear' })
  })

  it('treats in-person charges as a detail without inventing an online integration', () => {
    const a = read('Customers should pay in person at the clinic.')
    expect(a.decisions.some(canEnterLaunch)).toBe(false)
    expect(a.decisions.find(d => d.topic === 'payment-timing')).toMatchObject({ status: 'confirmed', value: 'In person' })
    expect(decision('Use Stripe for the payment gateway.', 'payments')).toBeUndefined()
    expect(decision('Use Stripe for the payment gateway.', 'payment-gateway')).toMatchObject({ status: 'confirmed', value: 'Stripe' })
  })

  it('preserves an explicit excluded list, optional work and a physical work site', () => {
    const a = read('Inspect the construction site.\r\nOut of scope:\r\n- Patient records\r\nOptional:\r\n- SMS reminders')
    expect(a.category).toBe('other')
    expect(a.decisions.find(d => d.topic === 'records')).toMatchObject({ kind: 'exclusion' })
    expect(a.decisions.find(d => d.topic === 'sms')).toMatchObject({ kind: 'conditional', status: 'unclear' })
    expect(a.decisions.filter(canEnterLaunch).map(d => d.value)).toEqual(['Inspect the construction site'])
  })

  it('treats an instruction and explicit exclusion of the same unfamiliar work as a contradiction', () => {
    const a = read('Publish a printed field guide. Exclude the printed field guide at launch.')
    expect(a.decisions.find(d => d.topic === 'requested-printed-field-guide')).toMatchObject({ kind: 'conflict', status: 'unclear' })
    expect(a.decisions.some(canEnterLaunch)).toBe(false)
  })

  it.each([
    ['a restaurant service', 'Prepare a laminated allergen menu. Print 80 table cards.'],
    ['a training program', 'Deliver six safety workshops. Produce a printed workbook.'],
    ['a physical site', 'Install three weather stations. Inspect the foundation.'],
    ['an unfamiliar discipline', 'Construct an eelgrass monitoring frame. Publish the transect results.'],
  ])('works without a software template for %s', (_, text) => {
    const a = read(text)
    const confirmed = a.decisions.filter(canEnterLaunch)
    expect(confirmed).toHaveLength(2)
    for (const d of confirmed) expect(d.citations.length).toBeGreaterThan(0)
    expect(a.decisions.some(d => d.topic === 'hosting-provider' || d.topic === 'ownership-copy')).toBe(false)
  })
})

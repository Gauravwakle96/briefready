import { concise, decisionId } from './model'
import type { Decision, FindingDraft } from './model'
import { budgetPattern, conditionalText, preciseDatePattern, vagueTimingPattern } from './text'

const monetary = /\b(?:budget|cost cap|price cap|spending (?:cap|limit)|maximum spend|funding|project cost|development cost|hosting (?:cost|fee)|monthly (?:cost|fee)|(?:can|will) spend|we (?:have|can pay))\b/iu
const open = /\b(?:tbd|open|flexible|decide|undecided|unsure|to be (?:decided|confirmed))\b/iu
const unknown = /\b(?:maybe|possibly|perhaps|around|approximately|roughly|not yet|proposed|estimated|target|about)\b/iu
const jointOptions = /\b(?:or|either|versus|vs\.?|alternatively)\b/iu
const moneyAmount = /\d+(?:[,.]\d+)*(?:\s*(?:lakhs?|lacs?|crores?|millions?|thousands?|[km])\b)?/giu
const currency = /₹|\$|€|£|\b(?:INR|USD|EUR|GBP|CAD|AUD|Rs\.?|rupees?|dollars?|euros?|pounds?)\b/iu

function amountKey(value: string, fallbackCurrency = '') {
  const unit = currency.exec(value)?.[0].toLowerCase() ?? fallbackCurrency
  const code = ({ '₹': 'inr', rs: 'inr', 'rs.': 'inr', rupee: 'inr', rupees: 'inr', '$': 'usd',
    dollar: 'usd', dollars: 'usd', '€': 'eur', euros: 'eur', euro: 'eur', '£': 'gbp', pound: 'gbp', pounds: 'gbp' } as Record<string, string>)[unit] ?? unit
  const quantity = value.match(/\d[\d,.]*/u)?.[0].replace(/,/gu, '')
  const suffix = value.match(/\d\s*(lakhs?|lacs?|crores?|millions?|thousands?|[km])\b/iu)?.[1] ?? ''
  const scale = /^(?:lakh|lac)/iu.test(suffix) ? 100_000 : /^crore/iu.test(suffix) ? 10_000_000
    : /^(?:m|millions?)$/iu.test(suffix) ? 1_000_000 : /^(?:k|thousands?)$/iu.test(suffix) ? 1_000 : 1
  return code + ':' + (Number(quantity) * scale)
}

export function readBudget(text: string, isQuestion: boolean, inBudgetSection = false): FindingDraft | undefined {
  if (!inBudgetSection && !monetary.test(text)) return undefined
  if (!inBudgetSection && !/\b(?:budget|cost|cap|limit|spend|funding|price)\b/iu.test(text)
    && /\b(?:patients?|customers?|(?:per|for each) (?:appointment|visit|booking))\b/iu.test(text)) return undefined
  const topic = /\b(?:hosting|infrastructure|cloud)\b/iu.test(text) && !/\b(?:total|project|overall|development)\b/iu.test(text)
    ? 'budget-hosting' : /\b(?:per month|monthly|recurring|per year|annually|annual|operating|running costs?)\b/iu.test(text)
      && !/\b(?:total|overall)\b/iu.test(text) ? 'budget-operating' : 'budget'
  const label = topic === 'budget-hosting' ? 'Hosting budget' : topic === 'budget-operating' ? 'Operating budget' : 'Budget'
  const condition = conditionalText(text)
  const values = [...text.matchAll(new RegExp(budgetPattern.source, 'giu'))]
  const amounts = values.map(v => concise(v[0]))
  const candidates = [...text.matchAll(moneyAmount)]
    .filter(m => !/^(?:\s*(?:days?|weeks?|months?|years?|users?|pages?|appointments?|%|\/\d|-\d{2}-\d{2}))/iu.test(text.slice(m.index + m[0].length))
      && !/\b(?:phase|version|stage|v)\s*$/iu.test(text.slice(Math.max(0, m.index - 12), m.index)))
  if (!amounts.length || candidates.length > amounts.length && /\b(?:between|from|and|or|to|versus|vs)\b|\d\s*[–—-]\s*\d/iu.test(text)) {
    const sharedCurrency = currency.exec(text)?.[0]
    amounts.splice(0, amounts.length, ...candidates.map(m => concise(values.find(v => v.index <= m.index && v.index + v[0].length >= m.index + m[0].length)?.[0]
      ?? (sharedCurrency ? sharedCurrency + ' ' : '') + m[0])))
  }
  if (!amounts.length) {
    if (!open.test(text) && !/^\s*(?:[\p{L}\s]+ )?budget\s*:/iu.test(text)) return undefined
    return { topic, label, value: concise(text), kind: 'budget', status: 'unclear', explanation: 'The request mentions a budget without an agreed amount or limit.' }
  }
  const keys = amounts.map(v => amountKey(v, currency.exec(amounts[0])?.[0].toLowerCase()))
  const distinct = new Set(keys).size
  const range = distinct === 2 && !jointOptions.test(text) && (
    /\bbetween\b.{0,80}\band\b|\bfrom\b.{0,80}\bto\b/iu.test(text)
    || /(?:\d(?:[kKmM])?)\s*(?:-|–|—|\bto\b)\s*[$€£₹\d]/iu.test(text))
  const mixedComponents = distinct > 1 && /\b(?:includes?|including|plus|excluding|of which|allocated to|per month|per year)\b/iu.test(text)
  const status = distinct > 1 && !range || condition || isQuestion || open.test(text) || unknown.test(text)
    || /\b(?:no (?:fixed |agreed )?budget|not (?:an? |the )?(?:agreed |final )?(?:budget|cap|limit)|cannot (?:commit|pay))\b/iu.test(text) ? 'unclear' : 'confirmed'
  return {
    topic, label, value: concise(text), kind: condition ? 'conditional' : 'budget', status, condition,
    comparison: [...new Set(keys)].sort().join('|'),
    alternatives: distinct > 1 && !range && !mixedComponents ? [...new Set(amounts)] : undefined,
    explanation: status === 'unclear'
      ? mixedComponents ? 'The request includes multiple budget components. Confirm the project total and which costs it covers.'
        : distinct > 1 ? 'The request gives multiple amounts without one governing budget. Confirm the amount or range to use.'
          : 'The stated amount depends on an open decision or condition.'
      : undefined,
  }
}

const afterConfirmation = /\b(?:after|once|following|when|upon)\s+(?:(?:the|an?|their|your)\s+)?(?:(?:appointment|doctor|booking)\s+)?confirmation\b|\b(?:after|once|when)\s+(?:(?:the|an?|their|your)\s+)?(?:appointment|booking)\s+(?:(?:is|has been|gets?)\s+)?confirmed\b/iu
const atBooking = /\b(?:during|at|upon|on|when|while|as part of)\s+(?:(?:the|appointment|they are|patients are)\s+)?(?:booking|book(?:s|ing)?\b)|\b(?:up[ -]?front|at checkout)\b/iu
const inPerson = /\b(?:in[ -]person|at (?:the )?clinic|at reception|in cash|cash only)\b/iu
const payment = /\b(?:pay(?:s|ing)?|payments?|charg(?:e|es|ing)|collect (?:the )?(?:fee|balance))\b/iu

export function readPaymentTiming(text: string, isQuestion: boolean): FindingDraft | undefined {
  if (!payment.test(text) || /\brefund (?:is|should|must|will|within)\b/iu.test(text)) return undefined
  const stages: string[] = []
  if (afterConfirmation.test(text)) stages.push('After appointment confirmation')
  if (atBooking.test(text)) stages.push('During booking')
  if (/\bbefore\s+(?:(?:the|appointment|doctor|booking)\s+){0,2}confirmation\b/iu.test(text)) stages.push('Before appointment confirmation')
  if (/\b(?:before (?:an? |the )?(?:appointment|consultation)|in advance of (?:the )?(?:appointment|consultation))\b/iu.test(text)) stages.push('Before the appointment')
  if (/\b(?:after|following)\s+(?:(?:the|an?|their|your)\s+)?(?:appointment|consultation)(?!\s+(?:confirmation|is confirmed|is booked|has been confirmed|gets confirmed))\b/iu.test(text)) stages.push('After the appointment')
  if (/\b(?:during|at)\s+(?:(?:the|an?)\s+)?(?:appointment|consultation)(?!\s+(?:confirmation|booking))\b/iu.test(text)) stages.push('At the appointment')
  if (inPerson.test(text) && !stages.length) stages.push('In person')
  if (!stages.length) return undefined
  const deposit = /\b(?:deposit|advance payment)\b/iu.test(text)
  const balance = /\b(?:remaining (?:balance|payment)|balance due|collect (?:the )?balance)\b/iu.test(text)
  if (deposit && balance) return undefined
  const condition = conditionalText(text.replace(afterConfirmation, 'after confirmation'))
  const negated = /\b(?:no payments?|do(?:es)? not pay|never pay|no charge|cannot pay|can['’]t pay|without payment)\b/iu.test(text)
  const topic = deposit ? 'payment-deposit-timing' : balance ? 'payment-balance-timing' : 'payment-timing'
  const label = deposit ? 'Deposit timing' : balance ? 'Balance payment timing' : 'Payment timing'
  const hasOptions = stages.length > 1
  const conflict = hasOptions && !isQuestion && !jointOptions.test(text) && !condition
  const status = isQuestion || hasOptions || negated || condition || unknown.test(text) ? 'unclear' : 'confirmed'
  return {
    topic, label, value: status === 'confirmed' ? stages[0] : concise(text),
    kind: conflict ? 'conflict' : condition ? 'conditional' : 'choice',
    status, condition, comparison: status === 'confirmed' ? stages[0] : undefined,
    alternatives: hasOptions ? stages : undefined,
    explanation: conflict ? 'The request gives two incompatible stages for the same payment. The payment workflow stays unresolved.' :
      status === 'unclear' ? 'The wording leaves when this payment is collected open.' : 'The client specified when this payment should be collected.',
  }
}

export const paymentIsInPerson = (text: string) => inPerson.test(text) && !/\bonline\b/iu.test(text)

const timelineLabels = {
  'prototype-date': 'Prototype deadline', 'pilot-date': 'Pilot deadline', 'beta-date': 'Beta deadline', 'design-date': 'Design handoff',
  'testing-date': 'Testing deadline', 'release-date': 'Production release', 'launch-date': 'Launch date', 'project-deadline': 'Project delivery deadline',
} as const
export type Milestone = keyof typeof timelineLabels

function timelineTopic(text: string): Milestone | undefined {
  if (/\bprototype\b/iu.test(text)) return 'prototype-date'
  if (/\bpilot\b/iu.test(text)) return 'pilot-date'
  if (/\bbeta\b/iu.test(text)) return 'beta-date'
  if (/\b(?:design handoff|wireframes?|design approval)\b/iu.test(text)) return 'design-date'
  if (/\b(?:testing complete|qa complete|uat complete|testing deadline|uat deadline|acceptance testing)\b/iu.test(text)) return 'testing-date'
  if (/\b(?:production release|deploy to production|production go.live|full (?:product|release|launch)|public release)\b/iu.test(text)) return 'release-date'
  if (/\b(?:launch|go[ -]live|mvp|launch date)\b/iu.test(text)) return 'launch-date'
  if (/\b(?:deadline|timeline|due|delivery|deliver(?:ed)?|finish(?:ed)?|ship|ready|complete(?:d)?)\b/iu.test(text) || /^by\s/iu.test(text)) {
    return /\b(?:deadline|timeline)\s*(?::|is)|^by\s/iu.test(text) ? 'launch-date' : 'project-deadline'
  }
}

const timelineExtra = /\b(?:within|in|under)\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:business\s+)?(?:days?|weeks?|months?)|\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:business\s+)?(?:days?|weeks?|months?)\s+(?:after|from)\s+(?:kick[ -]?off|contract signing|approval|the start)\b|\b(?:end of|early|mid|late|first week of)\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+\d{4})?|\bQ[1-4](?:\s+\d{4})?\b/giu
const milestoneTiming = /\b(?:by|on|in|within|before|after|from|target|due|deadline|ready|deliver|finish|scheduled|timeline|complete|expected)\b|(?:deadline|timeline|launch|prototype|mvp|release|beta|pilot)\s*[:–—]/iu
const relativeDate = /\b(?:next|this|tomorrow|today|within|in\s+\d|business|after|from|days?|weeks?|months?|end of|early|mid|late|Q[1-4])\b/iu

function dateSpans(text: string) {
  const candidates = [...text.matchAll(new RegExp(preciseDatePattern.source, 'giu')), ...text.matchAll(timelineExtra)]
    .sort((a, b) => a.index - b.index || b[0].length - a[0].length)
  const accepted: RegExpExecArray[] = []
  for (const match of candidates) {
    const previous = accepted.at(-1)
    if (!previous || match.index >= previous.index + previous[0].length) accepted.push(match)
  }
  return accepted
}

function numericAmbiguity(date: string) {
  const short = /^(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?$/u.exec(date)
  if (!short) return false
  const [first, second] = short.slice(1).map(Number)
  return first !== second && first <= 12 && second <= 12
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function absoluteDate(date: string) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(date)
  let year: number, month: number, day: number
  if (iso) {
    [year, month, day] = iso.slice(1).map(Number)
  } else {
    const words = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})$/iu.exec(date)
    const reversed = /^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/iu.exec(date)
    if (!words && !reversed) return undefined
    year = Number((words ?? reversed)?.[3])
    day = Number(words?.[1] ?? reversed?.[2])
    const monthWord = (words?.[2] ?? reversed?.[1])?.slice(0, 3).toLowerCase()
    month = months.findIndex(m => m.toLowerCase() === monthWord) + 1
  }
  const candidate = new Date(Date.UTC(year, month - 1, day))
  return candidate.getUTCFullYear() === year && candidate.getUTCMonth() + 1 === month && candidate.getUTCDate() === day ? candidate.valueOf() : undefined
}

export function readTimeline(text: string, isQuestion: boolean, allowBareDate = false): FindingDraft | undefined {
  const topic = timelineTopic(text) ?? (allowBareDate ? 'launch-date' : undefined)
  if (!topic) return undefined
  const values = dateSpans(text).map(d => d[0])
  const vague = vagueTimingPattern.exec(text)?.[0]
  if (!values.length && !vague || !allowBareDate && !milestoneTiming.test(text) && !vague) return undefined
  // A delivery date for an asset or a consult is not the project deadline.
  if (/\b(?:appointment|consultation|invoice|photos?|copy|brand assets?)\b/iu.test(text)
    && !/\b(?:launch|mvp|go live|prototype|project (?:delivery|deadline)|release)\b/iu.test(text) && !allowBareDate) return undefined
  const keys = values.map(value => absoluteDate(value)?.toString() ?? value.toLowerCase())
  const distinct = new Set(keys).size
  const window = distinct === 2 && !jointOptions.test(text) && /\bbetween\b.{0,100}\band\b|\bfrom\b.{0,100}\bto\b|\b\d+\s*[–—]\s*\d+\b/iu.test(text)
  const date = values[0]
  const relative = values.some(value => relativeDate.test(value)) && !/\bafter (?:the )?(?:kick[ -]?off|contract signing|approval|the start)\b/iu.test(text)
  const condition = conditionalText(text)
  const negated = /\b(?:not (?:on|by|before|after)|no fixed date|cannot|can['’]t|do not)\b/iu.test(text)
  const invalid = values.some(v => (/\b\d{4}\b/u.test(v) && /[A-Za-z]|^\d{4}-/u.test(v) && !relativeDate.test(v)) && absoluteDate(v) === undefined)
  const status = date && (!relative || /\b(?:in|within)\s+\d+\s+(?:business\s+)?(?:days?|weeks?|months?)\b/iu.test(date)) && !invalid &&
    !condition && !isQuestion && !negated && !values.some(numericAmbiguity) && (distinct === 1 || window)
    && !/\b(?:maybe|preferably|tentative(?:ly)?|target(?:ed|ing)?|aim(?:ing)?|estimated|ideally|hope|hoping)\b/iu.test(text)
    ? 'confirmed' : 'unclear'
  return {
    topic, label: timelineLabels[topic],
    value: window ? values.join(' to ') : distinct > 1 ? values.join(' / ') : date ?? vague ?? concise(text),
    kind: condition ? 'conditional' : 'timing', status, condition,
    comparison: date ? [...new Set(keys)].sort().join('|') : undefined,
    alternatives: distinct > 1 && !window ? [...new Set(values)] : undefined,
    explanation: status !== 'unclear' ? 'The request states this delivery date or window. Its feasibility still needs to be agreed.'
      : distinct > 1 ? 'The request gives more than one date for this milestone. Confirm which one governs.'
        : values.some(numericAmbiguity) || invalid ? 'The date could be read more than one way or is invalid. Ask for a written date with year.'
          : 'The wording leaves the delivery date, reference day or commitment open.',
  }
}

export const deliveryMilestones = ['launch-date', 'release-date', 'project-deadline']
const preliminaryMilestones = ['prototype-date', 'design-date', 'testing-date', 'beta-date', 'pilot-date']

export function timelineConflicts(decisions: readonly Decision[]) {
  const dates = decisions.flatMap(d => {
    const date = d.status === 'confirmed' && d.kind === 'timing' && d.phase === 'launch' ? absoluteDate(d.value) : undefined
    return date === undefined ? [] : [{ d, date }]
  })
  return dates.filter(({ d }) => deliveryMilestones.includes(d.topic)).flatMap(({ d, date }): Decision[] => {
    const earlier = dates.filter(item => preliminaryMilestones.includes(item.d.topic) && item.date > date).map(item => item.d)
    if (!earlier.length) return []
    const topic = 'timeline-order-' + d.topic
    const related = [d, ...earlier]
    return [{
      id: decisionId(topic), topic, label: 'Potential milestone conflict', status: 'unclear', kind: 'conflict',
      phase: 'launch', value: related.map(item => item.label + ': ' + item.value).join(' / '),
      explanation: 'The delivery date comes before another stated project milestone. Check the related dates, then update the individual milestone that changed.',
      citations: related.flatMap(item => item.citations), relatedTopics: related.map(item => item.topic), derived: true,
    }]
  })
}

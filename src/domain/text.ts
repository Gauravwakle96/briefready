import type { Citation, Phase, Source } from './model'

export interface Clause {
  text: string
  start: number
  end: number
}

const abbreviations = new Set(['e.g', 'i.e', 'mr', 'mrs', 'ms', 'dr', 'p.m', 'a.m', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec'])

export function clauses(text: string): Clause[] {
  const parts: Clause[] = []
  let start = 0
  const add = (end: number) => {
    const draft = text.slice(start, end)
    const leading = /^\s*(?:(?:[-*•]\s+)|(?:\d{1,2}[.)]\s+))?/u.exec(draft)?.[0].length ?? 0
    const trailing = draft.trimEnd().length
    if (trailing > leading) parts.push({ text: draft.slice(leading, trailing), start: start + leading, end: start + trailing })
    start = end
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '\n' || char === '\r' || /[;；。！？]/u.test(char)) {
      add(i + 1)
      continue
    }
    if ((char !== '.' && char !== '?' && char !== '!') || (text[i + 1] && !/\s/u.test(text[i + 1]))) continue
    if (char === '.') {
      const word = (/[a-z.]{1,6}$/iu.exec(text.slice(Math.max(start, i - 8), i))?.[0] ?? '').toLowerCase()
      if (abbreviations.has(word)) continue
    }
    add(i + 1)
  }
  add(text.length)
  // Independent instructions may share a sentence. Match on the source and
  // retain offsets so a contrast can show both sides as distinct quotations.
  return parts.flatMap(part => {
    const boundaries = /(?:,\s*|\s+)(?:(?:but|however|whereas|and then)\s+|and\s+(?=(?:add|build|show|include|exclude|skip|omit|use|implement|integrate|launch|go live|we (?:will|can)|you (?:will|can)|(?:the )?(?:client|developer|clinic|hospital|development team|vendor) (?:will|must|should)|(?:patients|customers|doctors|admins) (?:can|must|should|will|pay)|do not|don['’]t|no)\b))|,\s*(?=(?:add|build|show|include|exclude|skip|omit|no|(?:project |overall )?budget\b|(?:target )?launch (?:on|by|in)|go live\b|prototype (?:by|due)|(?:customers|patients) (?:must|should|will) pay)\b)/giu
    const children: Clause[] = []
    let from = 0
    const save = (to: number) => {
      const raw = part.text.slice(from, to)
      const value = raw.trim()
      if (value) {
        const offset = part.start + from + raw.indexOf(value)
        children.push({ text: value, start: offset, end: offset + value.length })
      }
    }
    // A leading condition can govern everything following its comma.
    if (/^(?:if|unless|provided|only if|subject to|once)\b/iu.test(part.text)) return [part]
    for (const match of part.text.matchAll(boundaries)) {
      save(match.index)
      from = match.index + match[0].length
    }
    save(part.text.length)
    return children
  })
}

export function citation(source: Source, clause: Clause): Citation {
  return {
    sourceId: source.id,
    start: clause.start,
    end: clause.end,
  }
}

export function phaseOf(text: string): Phase | undefined {
  if (/\b(?:phase|version|stage|v)\s*[-:]?\s*(?:3|three)\b/iu.test(text)) return 'phase-three'
  if (/\b(?:phase|version|stage|v)\s*[-:]?\s*(?:2|two)\b/iu.test(text)) return 'phase-two'
  if (/\b(?:after (?:the )?(?:launch|mvp|first release)|post[- ]launch|later on|later phase|next phase|future (?:phase|release|version)|(?:add|consider|explore|include|introduce|build|implement)\b[^,.!?]{0,120}\blater\b|later[.!?]?$)/iu.test(text)) return 'later'
  if (/\b(?:launch|initial(?:ly| release)?|first (?:phase|version|release)|mvp|(?:phase|version|stage|v)\s*[-:]?\s*(?:1|one))\b/iu.test(text)) return 'launch'
  return undefined
}

export function phaseHeading(text: string) {
  return /^(?:for\s+)?(?:launch|mvp|initial release|later|(?:later|future|next) phase|(?:phase|version|stage)\s*(?:1|2|3|one|two|three))\s*:?\s*$/iu.test(text)
    ? phaseOf(text.replace(/:$/u, '')) : undefined
}

export function scopeHeading(text: string) {
  const heading = text.slice(0, text.indexOf(':') + 1).trim()
  if (/^(?:explicit )?(?:exclusions|out of scope|excluded(?: (?:work|features|at launch))?|not included)(?: (?:at|for) launch)?\s*:/iu.test(heading)) return 'exclusion'
  if (/^(?:optional(?: (?:work|features))?|conditional(?: (?:work|features))?|nice to have|stretch goals)\s*:/iu.test(heading)) return 'conditional'
}

export function conditionalText(text: string) {
  const condition = /\b(?:only if|if|unless|provided (?:that)?|subject to|pending|depending on|once)\b/iu.exec(text)
  if (condition) return text.slice(condition.index).trim()
  const tentative = /\b(?:maybe|might|may want|possibly|optional|consider(?:ing)?|nice to have|could (?:add|include|use)|we(?:'|’)re thinking about)\b/iu.exec(text)
  return tentative ? text.slice(tentative.index).trim() : undefined
}

export const preciseDatePattern = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{4})?)|(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)|(?:in|within)\s+\d+\s+(?:business\s+)?(?:days?|weeks?|months?)|(?:this|next)\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|week|month)|(?:end of (?:the|this|next)\s+(?:week|month))|tomorrow|today)\b/iu
export const vagueTimingPattern = /\b(?:a\.?s\.?a\.?p\.?|as soon as possible|soon|quickly|urgently|when possible|before long|tbd|to be (?:decided|confirmed)|flexible|no rush)\b/iu
const moneyQuantity = String.raw`\d+(?:[,.]\d+)*(?:\s*(?:lakhs?|lacs?|crores?|millions?|thousands?|[km])\b)?`
const currencyCode = 'USD|INR|EUR|GBP|CAD|AUD'
export const budgetPattern = new RegExp(`(?:[$€£₹]|\\b(?:${currencyCode})\\b|\\bRs\\.?)\\s*${moneyQuantity}|\\b${moneyQuantity}\\s*(?:${currencyCode}|dollars?|rupees?|euros?|pounds?)\\b`, 'iu')

export function extractUrls(text: string) {
  return [...text.matchAll(/https?:\/\/[^\s<>"')\]]+/giu)]
    .map(match => match[0].replace(/[.,;!?]+$/u, ''))
}

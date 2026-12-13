import { concise } from './model'
import type { FindingDraft } from './model'
import { conditionalText } from './text'

export const negation = /\b(?:no|never|without|exclude|skip|omit|out of scope|cannot|can[’']t|not (?:needed?|required|included|part of|allowed)|(?:do|does|did|will|should|must|would|can)\s+not|don[’']t|doesn[’']t|won[’']t|isn[’']t|aren[’']t)\b/iu
export const uncertainWording = /\b(?:not yet (?:confirmed|selected|decided)|haven[’']t decided|not sure|undecided|decide whether|need to decide|whether to|to be (?:confirmed|decided)|tbd)\b/iu
export const excludedAfter = /^(?:\s+|:\s*)(?:(?:is|are|should be|must be|will be)\s+)?(?:out of scope|excluded|not (?:needed|required|included|allowed))\b/iu

export function slug(text: string) {
  return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join('-').slice(0, 120) ?? ''
}

const ownerAction = /\b(?<actor>our (?:team|clinic|company|organisation|organization)|(?:the )?(?:client(?: team)?|clinic|hospital|customer team|development team|developers?|agency|vendor|implementation team)|your team|we|i|you)(?:(?:\s+(?<mode>will|can|shall|must|should|is responsible for|are responsible for|is to|are to|are going to)\s+)|[’']ll\s+|\s+(?=(?:provides|supplies|handles|owns|creates|writes|manages|maintains|hosts|sets up)\b))(?<action>not\s+)?(?<verb>supply|supplies|send|provide|provides|write|writes|share|prepare|create|creates|produce|deliver|upload|handle|handles|take care of|own|owns|manage|manages|deploy|host|hosts|set up|sets up|implement|build|integrate|develop|design|configure|maintain|maintains|migrate|test|train|review|approve|purchase|obtain|cover|pay for|arrange)\s+(?<object>[\s\S]+)$/iu
const ownerPassive = /^(?<object>.+?)\s+(?:will be|must be|shall be|is to be|are to be)\s+(?<verb>supplied|provided|sent|written|prepared|approved|created|managed|hosted|maintained|configured|handled|deployed|delivered|purchased)\s+by\s+(?<actor>(?:the )?(?:client|clinic|hospital|developers?|development team|agency|vendor)|us|you|our team|your team)\b/iu
const clientActor = /^(?:we|i|us|our \w+|(?:the )?(?:client(?: team)?|clinic|hospital|customer team))$/iu
const asset = /\b(?<photos>photos?|images?)\b|\b(?<copy>(?:page |site |website |final )?copy|written content|text)\b|\b(?<schedule>schedule(?: text)?)\b|\b(?<menu>menu(?: text)?)\b|\b(?<branding>branding|brand assets?|brand guidelines?)\b|\b(?<logos>logos?)\b|\b(?<hosting>hosting|cloud infrastructure)\b|\b(?<credentials>credentials|access keys|account access)\b|\b(?<productData>product data)\b/iu
const ownerLabels: Record<string, string> = {
  copy: 'Page copy', photos: 'Photos', schedule: 'Schedule text', menu: 'Menu content', hosting: 'Hosting setup',
  branding: 'Brand assets', logos: 'Logo files', credentials: 'Account access', productData: 'Product data',
}
const sentenceCase = (v: string) => v.charAt(0).toUpperCase() + v.slice(1)

export function readOwnership(text: string, uncertain: boolean) {
  const match = ownerAction.exec(text)?.groups ?? ownerPassive.exec(text)?.groups
  if (!match || negation.test(text.slice(0, text.toLowerCase().indexOf(match.actor.toLowerCase())))) return []
  const condition = conditionalText(text)
  const kind = clientActor.test(match.actor) ? 'client' : 'developer'
  const fragments = match.object.split(/,(?!\s*\d)|\s+(?:and|as well as)\s+(?=(?:the |a |an |final |all |our |your )?[\p{L}])/iu)
  const seen = new Set<string>()
  const findings: FindingDraft[] = []
  for (const fragment of fragments) {
    const value = concise(fragment.replace(/\s+(?:by|before|no later than|only if|if|unless)\s.+$/iu, ''))
    if (!value || /^(?:it|them|this|that)$/iu.test(value)) continue
    const groups = asset.exec(value)?.groups
    const concept = (groups && Object.keys(groups).find(key => groups[key] !== undefined)) ?? slug(value.replace(/^(?:the|a|an|our|your|all)\s+/iu, ''))
    if (!concept || seen.has(concept)) continue
    seen.add(concept)
    findings.push({
      topic: 'ownership-' + concept, label: ownerLabels[concept] ?? sentenceCase(value),
      value: concise(text), kind: condition ? 'conditional' : kind,
      status: uncertain || condition || match.action || /^(?:can|should)$/iu.test(match.mode ?? '') ? 'unclear' : 'confirmed',
      condition, explanation: match.action ? 'This party is explicitly declining ownership. Confirm who will take responsibility.' :
        'The request identifies ' + match.actor + ' in connection with this responsibility.',
    })
  }
  return findings
}

const detailRules = [
  { topic: 'payment-gateway', label: 'Payment gateway', keys: /^(?:online )?(?:payment (?:gateway|provider|processor)|gateway|processor)$/iu, known: /\b(?:Stripe|Razorpay|PayPal|Square|Adyen|Braintree|PayU|Cashfree)\b/iu },
  { topic: 'sms-provider', label: 'SMS provider', keys: /^(?:SMS|text messaging) (?:provider|gateway|service)$/iu, known: /\b(?:Twilio|Vonage|MessageBird|Plivo|Textlocal|SNS)\b/iu },
  { topic: 'hosting-provider', label: 'Hosting provider', keys: /^(?:hosting(?: provider| platform| environment)?|cloud (?:provider|platform)|deployment target)$/iu, known: /\b(?:AWS|Amazon Web Services|Azure|Google Cloud|GCP|Vercel|Netlify|Cloudflare Pages|DigitalOcean|Heroku|Firebase|on[ -]premises?)\b/iu },
] as const

export function readImplementation(text: string, uncertain: boolean): FindingDraft[] {
  const findings: FindingDraft[] = []
  const condition = conditionalText(text)
  const negated = negation.test(text)
  const alternatives = /\b(?:or|versus|either|undecided|unknown|tbd|to be (?:decided|confirmed))\b/iu.test(text)
  const assignment = /^([^:–—]{2,40})\s*[:–—]\s*(\S[\s\S]*)$/u.exec(text)
  const unresolved = uncertain || !!condition || negated || alternatives
  const read = (topic: string, label: string, name: string, kind: 'choice' | 'constraint' = 'choice') => {
    findings.push({
      topic, label, value: concise(name), kind: condition ? 'conditional' : kind, condition,
      status: unresolved || /^(?:unknown|pending|none|n\/a|not selected)$/iu.test(concise(name)) ? 'unclear' : 'confirmed',
      explanation: unresolved ? 'The provider or policy still needs an explicit decision.' : undefined,
      comparison: slug(name),
    })
  }
  for (const rule of detailRules) {
    if (assignment && rule.keys.test(assignment[1].trim())) {
      read(rule.topic, rule.label, assignment[2])
      continue
    }
    const match = rule.known.exec(text)
    if (!match) continue
    const selects = /\b(?:use|integrate(?: with)?|via|host(?:ed)? on|deploy(?:ed)? to|provider (?:is|will be)|on)\b/iu.test(text)
    const contextual = rule.topic !== 'sms-provider' || /\bSMS|text messages?|reminders?\b/iu.test(text)
      || /^\s*(?:use|integrate(?: with)?)\s+(?:Twilio|Vonage|MessageBird|Plivo|Textlocal)\b/iu.test(text) && !/\b(?:voice|calls?|video|WhatsApp)\b/iu.test(text)
    if (selects && contextual) read(rule.topic, rule.label, match[0])
  }
  const retention = /\b(?:retain|keep|store|delete|purge|erase|archiv(?:e|ing))\b.{0,115}\b(?:\d+\s+(?:calendar\s+)?(?:days?|weeks?|months?|years?)|indefinitely)\b|\b(?:retention(?: period| policy)?)\s*(?::|is|of|will be)\s*(?:\d+\s+(?:days?|weeks?|months?|years?)|indefinitely)/iu
  if (retention.test(text) && /\b(?:data|records?|files?|logs?|retention|backups?|documents?)\b/iu.test(text)) read('data-retention', 'Data retention', text, 'constraint')
  return findings
}

const userRoles = /\b(?:user |access )?roles?\s*[:–—]\s*([^.!?;]+)|^\s*(?:for|users include|supported users are)\s+([^.!?;]+)$/iu
const roleActor = /^(?:the\s+)?([\p{L}][\p{L}\s'-]{0,38}?)\s+(?:can|must be able to|should be able to|must|will be able to|may)\s+(?:book|view|access|manage|cancel|reschedule|approve|upload|download|edit|sign in|log in|register|search|create|schedule|receive|pay)\b/iu

export function readRoles(text: string, uncertain: boolean): FindingDraft[] {
  const list = userRoles.exec(text)
  const actor = roleActor.exec(text)
  const names = list ? (list[1] ?? list[2]).split(/,|\s+and\s+|\s*\/\s*/iu) : actor ? [actor[1]] : []
  const findings: FindingDraft[] = []
  for (const candidate of names) {
    const name = concise(candidate).replace(/^(?:the|an?)\s+/iu, '')
    if (!name || !slug(name) || name.length > 55 || /^(?:(our|your) (?:team|client)|we|i|you|it|they)$/iu.test(name)) continue
    if (list?.[2] && !/\b(?:users?|patients?|customers?|clients?|students?|staff|members?|admins?|operators?|teachers?|contractors?|editors?|doctors?|vendors?|managers?|nurses?|visitors?|tenants?|inspectors?)$/iu.test(name)) continue
    const comparison = slug(name).replace(/(?:ies|s)$/u, match => match === 'ies' ? 'y' : '')
    findings.push({ topic: 'role-' + comparison, label: sentenceCase(name), value: name, kind: 'role',
      status: uncertain || conditionalText(text) ? 'unclear' : 'confirmed', comparison })
  }
  return findings
}

const project = /\b(?:(?:mobile|healthcare|native|web|desktop|cross-platform|full-stack|booking|patient|internal|Android|iOS)\s+){0,3}(?:app(?:lication)?|platform|portal|API|dashboard|online store|website|web site|portfolio|microsite|landing page)\b/iu
const namedProject = /^(?:project|initiative|product|overview)\s*[:–—]\s*(\S.+)$/iu

export function projectTitle(text: string) {
  const name = namedProject.exec(text)
  if (name) return { label: 'Project overview', value: concise(name[1]) }
  const match = project.exec(text)
  if (!match || /\b(?:website|web site|portfolio|microsite|landing page|online store)\b/iu.test(match[0])) return undefined
  if (!/\b(?:build|create|develop|design|launch|need|want|deliver|implement)\b/iu.test(text.slice(0, match.index))) return undefined
  if (/\b(?:admin|patient|doctor|staff|vendor|customer|user)\s+(?:dashboard|portal)\b/iu.test(text) && !/\b(?:app(?:lication)?|platform|system)\b/iu.test(text)) return undefined
  const detail = text.search(/\b(?:with|including|that (?:lets|allows|supports))\b/iu)
  return { label: 'Project overview', value: concise(detail === -1 ? text : text.slice(0, detail)) }
}

const instruction = /^(?:(?:please|the project must|the team should|we (?:need to|want to))\s+)?(?<verb>deliver|produce|prepare|create|build|design|install|construct|organize|organise|arrange|print|supply|provide|add|include|develop|implement|integrate|set up|make|host|run|conduct|publish|paint|renovate|prepare|inspect|replace|train|set|enable|support|configure|migrate|import|export)\s+(?<object>[\s\S]{3,})$/iu
const capability = /^(?:(?:the|our)\s+)?[\p{L}][\p{L}\s'-]{0,38}\s+(?:can|must be able to|should be able to|will be able to)\s+(?<object>(?:view|access|manage|cancel|reschedule|approve|upload|download|edit|sign in|log in|register|search|create|schedule|receive|pay)\s+[\s\S]{2,})$/iu
const deniedInstruction = /^(?:please\s+)?(?:(?:we|you|the team)\s+)?(?:do not|don['’]t|must not|should not|will not|never|no need to)\s+/iu

export function readOpenInstruction(text: string, isQuestion: boolean, isExisting: boolean): FindingDraft | undefined {
  if (isExisting) return undefined
  const condition = conditionalText(text)
  const gatedAction = condition && /^(?:if|only if|unless|once|subject to)\b/iu.test(text) ? text.indexOf(',') + 1 : 0
  const wording = gatedAction ? text.slice(gatedAction).trimStart() : text
  const denied = deniedInstruction.exec(wording)
  const exclusion = /^(?:please\s+)?(?:exclude|omit|skip|leave out)\s+(?<object>.+)$/iu.exec(wording)?.groups
  const match = exclusion ?? instruction.exec(denied ? wording.slice(denied[0].length) : wording)?.groups ?? capability.exec(wording)?.groups
  if (!match || /\b(?:whatever|something|things|stuff|all of it)\b/iu.test(match.object)
    || /^(?:it|this|that|them|those|everything)(?:\s|[.!?]|$)/iu.test(match.object)) return undefined
  if (/^(?:add|include|provide|set|enable|support)$/iu.test(match.verb ?? '') && !denied) return undefined
  const object = concise(match.object.split(/\s+(?:only if|if|unless|later|after launch|at launch|in phase|by \d)\b/iu, 1)[0])
  const topicKey = slug(object.replace(/^(?:the|a|an|our|your)\s+/iu, ''))
  if (!topicKey) return undefined
  const excluded = Boolean(denied || exclusion)
  const ambiguous = isQuestion || !excluded && negation.test(text)
  return {
    topic: 'requested-' + topicKey, label: sentenceCase(object.length > 78 ? object.slice(0, 75).trimEnd() + '…' : object),
    value: concise(text), status: ambiguous || condition ? 'unclear' : 'confirmed',
    kind: condition ? 'conditional' : ambiguous ? 'coverage' : excluded ? 'exclusion' : match.verb ? 'deliverable' : 'feature',
    condition, explanation: condition ? 'The stated work depends on a condition.' : excluded ? 'The request explicitly excludes this action.'
      : ambiguous ? 'Review whether this is meant as launch work before including it.' : 'The request states this action directly.',
  }
}

export function coverageTitle(text: string) {
  const topic = concise(text).replace(/^(?:please |we (?:need|want|would like) (?:to )?|[a-z]+: )/iu, '')
  const words = topic.split(/\s+/u)
  return 'Clarify “' + words.slice(0, 9).join(' ') + (words.length > 9 ? '…' : '') + '”'
}

import { concise, decisionId, MAX_REQUEST_LENGTH, PENDING, usesBookingLink } from './model'
import type { Analysis, Category, Citation, Decision, FindingDraft, Kind, Phase, ProjectInput, Source, Status } from './model'
import { legacyLaunchTopics, pageCount, pageList, pageListNames, pageLiteral, requestVerb, vagueWords, websiteNoun, workPatterns } from './catalog'
import { paymentIsInPerson, readBudget, readPaymentTiming, readTimeline, timelineConflicts } from './commitments'
import { deriveDependencies } from './dependencies'
import { coverageTitle, excludedAfter, negation, projectTitle, readImplementation, readOpenInstruction, readOwnership, readRoles, uncertainWording } from './project-rules'
import { citation, clauses, conditionalText, extractUrls, phaseHeading, phaseOf, preciseDatePattern, scopeHeading, vagueTimingPattern } from './text'
import type { Clause } from './text'

const website = /\b(?:landing page|one[- ]page (?:site|website)|website|web site|microsite|portfolio|online store|site)\b/iu
const launchTiming = /\b(?:go live|launch|deadline|due|ship|ready|deliver(?:ed|y)?|complete(?:d)?|finish(?:ed)?)\b/iu
const assertion = /\b(?:already (?:has|have|use|includes?|supports?)|currently (?:has|have|use|supports?|includes?)|for inspiration|similar to|for reference|(?:for )?example|instead of|rather than)\b/iu
const quotedExample = /\b(?:reference|inspiration|example)\b/iu

function webReference(text: string) {
  const hit = website.exec(text)
  if (!hit || hit[0].toLowerCase() !== 'site') return hit
  if (/\b(?:construction|building|job|work|on[- ]site|venue|inspection)\b/iu.test(text)
    || /^(?:inspect|visit|survey|prepare|clear|excavate)\b/iu.test(text.trim())) return null
  return /\b(?:build|make|create|design|develop|launch|need|want|your|online|web)\b/iu.test(text) ? hit : null
}

function groupCategory(input: ProjectInput): Category {
  if (input.category !== 'auto') return input.category
  if (/\bportfolio\b/iu.test(input.text)) return 'portfolio'
  if (/\b(?:landing page|one[- ]page website|one[- ]page site)\b/iu.test(input.text)) return 'landing'
  if (/\b(?:small business|business site|company website)\b/iu.test(input.text)) return 'business'
  return clauses(input.text).some(({ text }) => websiteNoun.test(text) && webReference(text)) ? 'website' : 'other'
}

function scopeAt(text: string, start: number, end: number, inherited: Phase) {
  const before = text.slice(0, start)
  const timingStart = before.lastIndexOf(':')
  const openPhase = timingStart >= 0 ? phaseOf(before.slice(0, timingStart)) : undefined
  const local = text.slice(timingStart >= 0 ? timingStart + 1 : 0)
  const relative = start - (timingStart + 1)
  const boundaries = [...local.matchAll(/,|\b(?:but|however|whereas|instead|and then)\b/giu)]
  const left = boundaries.filter(boundary => boundary.index < relative).pop()
  const right = boundaries.find(m => m.index >= relative + end - start)
  const segment = local.slice(left ? left.index + left[0].length : 0, right?.index)
  const offset = relative - (left ? left.index + left[0].length : 0)
  const segmentPrefix = segment.slice(0, Math.max(0, offset))
  const prefix = left && left[0] === ',' && !requestVerb.test(segmentPrefix)
    ? local.slice(0, relative) : segmentPrefix
  const suffix = segment.slice(Math.max(0, offset + end - start))
  const negated = scopeHeading(text) === 'exclusion' || !/\bnot only\b/iu.test(prefix)
    && (negation.test(prefix) || excludedAfter.test(suffix))
  const governingCondition = /^(?:if|only if|unless|provided|subject to|once)\b/iu.test(local.trim()) ? conditionalText(local) : undefined
  return { phase: phaseOf(segment) ?? openPhase ?? inherited, negated, condition: conditionalText(segment) ?? governingCondition, segment }
}

function unsureAboutUse(text: string) {
  return /^(?:(?:would|could|can|should|do|does|is|are|what|which|how|whether)\b)/iu.test(text.trim())
    || /\?\s*$/u.test(text) || uncertainWording.test(text)
}

function knownMeaning(text: string) {
  return requestVerb.test(text)
    || negation.test(text)
    || /\b(?:required|required features|requirements|out of scope|must[- ]have)\b/iu.test(text)
    || !/\b(?:a|an|the|this|it|your|is|are|was|we|they)\b/iu.test(text) && concise(text).split(/\s+/u).length <= 6
}

function sortedDecisions(decisions: Decision[]) {
  return decisions.sort((a, b) => (a.citations[0]?.start ?? Infinity) - (b.citations[0]?.start ?? Infinity))
}

export function analyse(input: ProjectInput): Analysis {
  if (!input.text.trim()) throw new Error('Paste a client request to begin.')
  if (input.text.length > MAX_REQUEST_LENGTH) throw new Error('Shorten the request to 20,000 characters or less.')
  const source: Source = { id: 'request', type: 'request', text: input.text }
  const decisions = new Map<string, Decision>()
  const comparisons = new Map<string, string>()
  const category = groupCategory(input)
  let inherited: Phase = 'launch'
  let headingEvidence: Citation | undefined
  let boundary: ReturnType<typeof scopeHeading>
  let boundaryEvidence: Citation | undefined
  let section: 'budget' | 'timeline' | undefined
  let hasSite = false
  let hasWordedObjective = false

  function record({ comparison, ...mark }: FindingDraft, clause?: Clause, phase: Phase = inherited) {
    const directive = clause && (scopeHeading(clause.text) ?? boundary)
    if (directive && ['deliverable', 'feature', 'choice', 'constraint', 'coverage', 'exclusion'].includes(mark.kind)) {
      const conditional = directive === 'conditional'
      mark.kind = directive
      mark.condition = conditional ? mark.condition ?? 'The request lists this under optional or conditional work.' : undefined
      mark.status = conditional ? 'unclear' : 'confirmed'
      mark.explanation = conditional ? 'The request treats this work as optional or conditional.' : 'The request explicitly places this work out of scope.'
    }
    const baseId = decisionId(mark.topic, phase)
    let id = mark.kind === 'conditional' && mark.condition
      ? baseId + ':if:' + concise(mark.condition).toLowerCase() : baseId
    const evidence = clause ? citation(source, clause) : null
    const explanation = mark.explanation ?? (mark.status === 'confirmed'
      ? 'The client states this directly in the request.'
      : 'The wording leaves a decision open.')
    const spans = evidence ? [evidence] : []
    if (evidence && headingEvidence && phase === inherited && clause && !phaseOf(clause.text)) spans.push(headingEvidence)
    if (evidence && directive && boundaryEvidence && clause && !scopeHeading(clause.text)) spans.push(boundaryEvidence)
    const next: Decision = { ...mark, id, phase, explanation, citations: spans }
    let original = decisions.get(id)
    const key = comparison ?? concise(next.value).toLowerCase()
    if (original && ['objective', 'acceptance'].includes(next.kind) && comparisons.get(id) !== key) {
      id += ':' + key
      next.id = id
      original = decisions.get(id)
    }
    if (!original) {
      decisions.set(id, next)
      if (comparison || next.status === 'confirmed') comparisons.set(id, key)
      return
    }
    const sameCitation = !evidence || original.citations.some(ref => ref.start === evidence.start && ref.end === evidence.end && ref.sourceId === evidence.sourceId)
    if (sameCitation && original.status === next.status && original.kind === next.kind && original.value === next.value) return
    const citations = [...original.citations, ...spans.filter(s => !original.citations.some(c => c.sourceId === s.sourceId && c.start === s.start && c.end === s.end))]
    const opposites = (original.kind === 'exclusion') !== (next.kind === 'exclusion')
      && original.status === 'confirmed' && next.status === 'confirmed'
    const exclusiveValues = ['timing', 'budget', 'choice'].includes(next.kind)
      || ['scope', 'platform'].includes(next.topic) || next.topic.startsWith('ownership-') && original.kind !== next.kind
    const mismatch = exclusiveValues && original.status === 'confirmed' && next.status === 'confirmed'
      && comparisons.get(id) !== key
    const possibleClash = exclusiveValues && (original.kind === 'timing' || original.kind === 'budget')
      && (next.kind === 'timing' || next.kind === 'budget') && Boolean(comparison && comparisons.get(id) && comparisons.get(id) !== key)
    if (original.kind === 'conflict' || next.kind === 'conflict' || opposites || mismatch || possibleClash) {
      const alternatives = [...new Set([...(original.alternatives ?? [original.value]), ...(next.alternatives ?? [next.value])])].slice(0, 8)
      decisions.set(id, {
        ...original, kind: 'conflict', status: 'unclear', value: alternatives.join(' / '), alternatives,
        citations, explanation: 'The request gives competing instructions for this decision. Confirm which applies before committing to it.',
      })
    } else if (next.status === 'confirmed' && original.status !== 'confirmed') {
      decisions.set(id, next)
      comparisons.set(id, key)
    } else {
      decisions.set(id, { ...original, citations })
    }
  }

  function needs(topic: string, label: string, explanation: string, kind: Kind = 'choice') {
    if (![...decisions.values()].some(d => d.topic === topic && d.phase === 'launch')) {
      record({ topic, label, kind, value: PENDING, status: 'missing', explanation }, undefined, 'launch')
    }
  }

  for (const clause of clauses(input.text)) {
    const text = clause.text
    const heading = phaseHeading(text)
    if (heading) {
      inherited = heading
      headingEvidence = citation(source, clause)
      boundary = undefined
      boundaryEvidence = undefined
      section = undefined
      continue
    }
    const sectionHeading = /^(?:(?:project |overall )?(budget)|(?:project )?(timeline|deadlines?|milestones?))\s*:\s*$/iu.exec(text)
    if (sectionHeading) {
      section = sectionHeading[1] ? 'budget' : 'timeline'
      boundary = undefined
      boundaryEvidence = undefined
      continue
    }
    if (/^[\p{L}][\p{L} /-]{1,34}:\s*$/u.test(text)) {
      section = undefined
      boundary = scopeHeading(text)
      boundaryEvidence = boundary ? citation(source, clause) : undefined
      continue
    }
    let recognized = false
    const phase = phaseOf(text) ?? inherited
    const uncertain = unsureAboutUse(text)
    const condition = conditionalText(text)
    const titleMatch = webReference(text)
    const totalPages = pageCount.exec(text)
    const isRequest = Boolean(boundary || scopeHeading(text)) || knownMeaning(text)
    const inventory = /^\s*we use\b[^.!?]+\balready\b/iu.test(text)
      || /^(?:we (?:already )?have (?!to\b)|(?:our|their|the) (?:existing|current|previous|old) (?:web)?site (?:has|includes?|offers?|supports?))\b/iu.test(text)
        && !/\b(?:add|build|integrate|want|need|use|keep|retain|reuse|migrate|include it)\b/iu.test(text)
    const mentionsExisting = assertion.test(text) || inventory
    const owners = readOwnership(text, uncertain)
    const ownerTopics = new Set(owners.map(owner => owner.topic))
    const date = preciseDatePattern.exec(text)?.[0]
    const vagueTiming = vagueTimingPattern.exec(text)?.[0]
    const timingOnly = vagueTiming && concise(text).toLowerCase() === concise(vagueTiming).toLowerCase()
    const timingContext = launchTiming.test(text) || /\b(?:like|want|need|have)\s+(?:it|this)\b/iu.test(text)
      || !owners.length && (titleMatch && isRequest && !mentionsExisting || timingOnly || /^by\s/iu.test(text))

    const paymentTiming = readPaymentTiming(text, uncertain)
    const budget = readBudget(text, uncertain, section === 'budget' && /^\s*(?:[$€£₹]|\d|\b(?:USD|INR|EUR|GBP|CAD|AUD|Rs)\b)/iu.test(text))
    const timeline = !budget && !paymentTiming && (!owners.length || /\b(?:go live|launch|mvp|project deadline)\b/iu.test(text))
      ? readTimeline(text, uncertain, Boolean(timingContext && !owners.length && (timingOnly || titleMatch || /\b(?:like|want|need|have)\s+(?:it|this)\b/iu.test(text))) || section === 'timeline')
      : undefined
    const details = inventory ? [] : readImplementation(text, uncertain)
    const overview = !mentionsExisting && !negation.test(text) ? projectTitle(text) : undefined
    for (const finding of [...owners, ...readRoles(text, uncertain), ...details, budget, timeline, paymentTiming]) {
      if (finding) { record(finding, clause, phase); recognized = true }
    }
    if (overview) {
      record({ ...overview, topic: 'project-overview', kind: 'overview', status: condition || uncertain ? 'unclear' : 'confirmed' }, clause, phase)
      recognized = true
    }
    const objective = /\b(?:objective|aim|goal|purpose)\s*(?::|is|will be)|\bto (?:showcase|attract|promote|sell|present|inform|help|generate)\b/iu.exec(text)
    if (objective && !condition && !uncertain && !negation.test(text) && !mentionsExisting) {
      record({ topic: 'objective', label: 'Project objective', value: concise(text.slice(objective.index)), kind: 'objective', status: 'confirmed' }, clause, phase)
      hasWordedObjective = true
      recognized = true
    }
    if (/\b(?:definition of done|acceptance criteria|consider(?:ed)? (?:done|complete) (?:if|when|once)|done when|complete when|signed off when)\b/iu.test(text)) {
      record({ topic: 'acceptance', label: 'Definition of done', value: concise(text), kind: 'acceptance', status: uncertain ? 'unclear' : 'confirmed' }, clause, phase)
      recognized = true
    }
    const dependency = /\b(?:depends? on|is blocked by|blocked until|is a prerequisite|requires? access to)\b/iu.exec(text)
    if (dependency) {
      const subject = concise(text.slice(0, dependency.index))
      record({ topic: 'dependency-' + clause.start, label: subject ? 'Dependency for ' + subject.slice(0, 80) : 'Required dependency',
        value: concise(text), kind: 'dependency', status: uncertain ? 'unclear' : 'confirmed' }, clause, phase)
      recognized = true
    }
    if (/^(?:(?:project |known )?risks?\s*[:–—]|(?:a |one )?(?:potential |known )?risk is\b)/iu.test(text)) {
      record({ topic: 'risk-' + clause.start, label: 'Project risk', value: concise(text),
        kind: 'risk', status: uncertain ? 'unclear' : 'confirmed' }, clause, phase)
      recognized = true
    }

    if ((titleMatch || totalPages) && isRequest && !mentionsExisting) {
      const match = totalPages ?? titleMatch
      if (match) {
        const part = scopeAt(text, match.index, match.index + match[0].length, inherited)
        const count = totalPages?.[1].toLowerCase()
        const noun = titleMatch?.[0].toLowerCase() ?? 'website'
        const forWhat = /\b(?:website|site|portfolio|store|landing page)\s+for\s+(?:our |a |the |an )?([\p{L}\d][\p{L}\d &’'/-]{1,42}?)(?=[.,!?;:]|\s+(?:with|which|that|and|by|to)\b|$)/iu.exec(text)?.[1]?.trim()
        const product = count ? count + '-page website' : noun
        const article = /^(?:online|eight|8)/iu.test(product) ? 'an ' : 'a '
        const value = part.negated ? 'Exclude ' + product : 'Build ' + article + product + (forWhat ? ' for ' + forWhat : '')
        record({
          topic: 'scope', label: 'Website scope', value,
          kind: part.condition ? 'conditional' : part.negated ? 'exclusion' : 'deliverable',
          status: uncertain || part.condition ? 'unclear' : 'confirmed', condition: part.condition,
        }, clause, part.phase)
        if (!part.negated && !part.condition && !uncertain && part.phase === 'launch') hasSite = true
        recognized = true
      }
    }

    const namedPages = [...text.matchAll(pageLiteral)].map(match => ({ name: match[1], index: match.index, length: match[0].length }))
    const pages = pageList.exec(text)
    if (pages) {
      const offset = text.indexOf(pages[1], pages.index)
      for (const match of pages[1].matchAll(pageListNames)) namedPages.push({ name: match[1], index: offset + match.index, length: match[0].length })
    }
    for (const page of namedPages) {
      if (mentionsExisting || (!isRequest && !pages)) continue
      const name = page.name[0].toUpperCase() + page.name.slice(1).toLowerCase()
      const part = scopeAt(text, page.index, page.index + page.length, inherited)
      record({
        topic: 'page-' + name.toLowerCase().replace(/\s+/gu, '-'), label: name + ' page', value: (part.negated ? 'Exclude the ' : 'Build the ') + name + ' page',
        kind: part.condition ? 'conditional' : part.negated ? 'exclusion' : 'deliverable',
        status: uncertain || part.condition ? 'unclear' : 'confirmed', condition: part.condition,
      }, clause, part.phase)
      recognized = true
    }

    for (const spec of workPatterns) {
      if (overview && /^\s*(?:project|initiative|product|overview)\s*[:–—]/iu.test(text)) break
      if (spec.topic === 'schedule' && (ownerTopics.has('ownership-schedule') || timingContext && date)) continue
      if (spec.topic === 'menu' && ownerTopics.has('ownership-menu')) continue
      if (spec.topic === 'payments' && (budget || paymentIsInPerson(text)
        || paymentTiming && !/\b(?:online|accept|integrate|card)\b/iu.test(text)
        || details.some(item => item.topic === 'payment-gateway')
          && !/\b(?:online payments?|card payments?|payment (?:integration|processing)|pay online)\b/iu.test(text)
        || /\b(?:refunds?|receipts?|payment confirmation|payment fail(?:s|ure))\b/iu.test(text)
          && !/\b(?:accept|collect|integrate|enable|support)\b[^.!?]{0,36}\b(?:online|card) payments?\b/iu.test(text))) continue
      if (spec.topic === 'sms' && details.some(item => item.topic === 'sms-provider') && !/\b(?:reminders?|notifications?|receive|send)\b/iu.test(text)) continue
      if (['records', 'document-storage', 'audit-logs'].includes(spec.topic) && details.some(item => item.topic === 'data-retention')) continue
      if (spec.topic === 'blog' && namedPages.some(p => /^blog$/iu.test(p.name))) continue
      if (spec.topic === 'faq' && namedPages.some(p => /^faq$/iu.test(p.name))) continue
      for (const hit of text.matchAll(spec.find)) {
        if (spec.topic === 'gallery' && /^galler(?:y|ies)$/iu.test(hit[0])
          && /^\s+(?:opening|exhibition|event)\b/iu.test(text.slice(hit.index + hit[0].length))) continue
        if (spec.topic === 'video' && /^\s+(?:consultations?|calls?|appointments?|visits?)\b/iu.test(text.slice(hit.index + hit[0].length))) continue
        const part = scopeAt(text, hit.index, hit.index + hit[0].length, inherited)
        if (inventory || (!isRequest || mentionsExisting) && !part.negated && !part.condition && !knownMeaning(part.segment)) continue
        if (mentionsExisting && !part.negated && assertion.test(part.segment) && (quotedExample.test(part.segment) || !/\b(?:add|build|integrate|use|need|include|should|want|must)\b/iu.test(part.segment))) continue
        const excluded = (part.negated || boundary === 'exclusion') && !uncertain
        const asksQuestion = uncertain || /\b(?:whether|how|which)\s+to\b/iu.test(part.segment) || !excluded && /\b(?:or|versus)\b/iu.test(part.segment) && ['platform', 'reservations', 'payments'].includes(spec.topic)
        const reservationPhrase = concise(hit[0]).toLowerCase()
        const workValue = typeof spec.value === 'function' ? spec.value(hit[0]) : spec.value
        const reservationValue = /^(?:reserve|book)\s/u.test(reservationPhrase) ? 'Provide a way to ' + reservationPhrase
          : /^reservations?$/u.test(reservationPhrase) ? 'Support reservations'
          : /\b(?:tables?|appointments?|tickets?|slots?)\b/iu.test(reservationPhrase) ? 'Support ' + reservationPhrase : workValue
        const value = excluded ? spec.label + ' excluded' : spec.kind === 'constraint' || !spec.value ? concise(text)
          : spec.topic === 'reservations' ? reservationValue : workValue
        const workCondition = spec.topic === 'payment-failure' && !/^(?:only if|maybe|might)\b/iu.test(part.condition ?? '') ? undefined : part.condition
        const status: Status = workCondition || asksQuestion ? 'unclear' : 'confirmed'
        record({
          topic: spec.topic, label: spec.label, value,
          kind: workCondition ? 'conditional' : excluded ? 'exclusion' : spec.kind ?? 'deliverable',
          status, condition: workCondition,
          explanation: workCondition ? 'This item depends on an unresolved condition or is described as optional.' :
            excluded ? 'The client explicitly excluded this work for this phase.' :
            asksQuestion ? 'The wording asks a question or describes options. Confirm which one applies.' : undefined,
        }, clause, part.phase)
        recognized = true

        if (spec.topic === 'reservations' && status === 'confirmed' && !excluded && boundary !== 'conditional' && scopeHeading(text) !== 'conditional') {
          const specifiedLink = /\b(?:use|link to|add|embed|existing|our)\b[^,.!?]{0,70}\bbooking link\b|\bbooking link\b[^,.!?]{0,110}https?:/iu.test(part.segment)
          const specifiedForm = /\b(?:build|add|create|include|use|provide)\b[^,.!?]{0,55}\b(?:on[- ]site |custom |in[- ]site )?booking form\b/iu.test(part.segment)
          const url = extractUrls(text)[0]
          if (specifiedLink || specifiedForm) {
            record({
              topic: 'reservation-method', label: 'Reservation method', kind: 'choice', status: 'confirmed',
              value: specifiedLink ? (/\b(?:our|existing)\s+(?:existing\s+)?booking link\b/iu.test(part.segment) ? 'Existing booking link' : 'Booking link') : 'Booking form on the site',
            }, clause, part.phase)
            if (specifiedLink && url) record({ topic: 'reservation-url', label: 'Booking URL', kind: 'choice', status: 'confirmed', value: url }, clause, part.phase)
          }
        }
      }
    }

    if (phase === 'launch' && /\b(?:need|want|include|add|deliver|require)\s+(?:the )?(?:content|copy|photos|images)\b/iu.test(text) && !owners.length && !negation.test(text) && !uncertain) {
      record({ topic: 'content', label: 'Website content', value: concise(text), kind: condition ? 'conditional' : 'deliverable', condition, status: condition ? 'unclear' : 'confirmed' }, clause, phase)
      recognized = true
    }
    for (const match of text.matchAll(vagueWords)) {
      if (!isRequest || /^(?:already|currently|our existing)\b/iu.test(text)) continue
      const word = match[0].toLowerCase()
      record({
        topic: 'vague-' + word.replace(/\s+/gu, '-'), label: 'Meaning of “' + word + '”', value: match[0],
        kind: 'choice', status: 'unclear', explanation: 'This description does not define a measurable requirement or a review criterion.',
      }, { text: match[0], start: clause.start + match.index, end: clause.start + match.index + match[0].length }, phase)
      // A design adjective by itself leaves the rest of the clause for review.
    }

    if (!recognized) {
      const textValue = concise(text)
      const instruction = readOpenInstruction(text, uncertain, mentionsExisting)
      if (instruction) record(instruction, clause, phase)
      else if (textValue) record({
        topic: 'coverage-' + clause.start, label: coverageTitle(textValue), value: textValue,
        kind: 'coverage', status: 'unclear', explanation: 'This wording could not be classified reliably. Ask the client what action or decision it represents.',
      }, clause, phase)
    }
  }

  boundary = undefined
  boundaryEvidence = undefined
  headingEvidence = undefined
  for (const decision of [...decisions.values()]) {
    if (decision.phase !== 'launch' || decision.status !== 'confirmed') continue
    if (decision.topic === 'reservations' && decision.kind === 'deliverable') {
      const first = decision.citations[0]
      if (!decisions.has(decisionId('reservation-method')) && first) record({
        topic: 'reservation-method', label: 'Reservation method', kind: 'choice', status: 'unclear',
        value: 'A way to reserve was requested',
        explanation: 'The client asked for reservations. The implementation method changes the scope of work.',
      }, { text: source.text.slice(first.start, first.end), start: first.start, end: first.end }, 'launch')
      const method = decisions.get(decisionId('reservation-method'))
      if (method?.status === 'confirmed') {
        if (usesBookingLink(method.value)) {
          needs('reservation-url', 'Booking URL', 'The client chose a link and did not supply its address.')
          decision.value = method.value === 'Existing booking link' ? 'Add the client’s existing booking link' : 'Add a booking link'
        } else if (method.value === 'Booking form on the site') decision.value = 'Add a booking form on the site'
      }
    }
    if (decision.topic === 'schedule' && decision.kind === 'deliverable') needs('ownership-schedule', 'Schedule content owner', 'The request says to show the schedule and leaves its content owner open.')
    if (decision.topic === 'menu' && decision.kind === 'deliverable') needs('ownership-menu', 'Menu content owner', 'The source of final menu content affects the handoff.')
  }

  if (decisions.get(decisionId('scope'))?.kind !== 'deliverable') hasSite = false
  const hasProjectSignal = hasSite || category !== 'other' || [...decisions.values()].some(value => ['deliverable', 'feature', 'overview', 'objective'].includes(value.kind))
  if (!hasSite && category !== 'other') needs('scope', 'Website scope', 'The project needs a clear list of launch deliverables.')
  if (hasProjectSignal || hasWordedObjective) {
    if (!['release-date', 'project-deadline'].some(topic => decisions.has(decisionId(topic)))) needs('launch-date', 'Launch date', 'An exact date is needed to plan the work.', 'timing')
    const hasRelevantOwner = [...decisions.values()].some(d => d.phase === 'launch' && ['ownership-copy', 'ownership-schedule', 'ownership-menu'].includes(d.topic))
    if (!hasRelevantOwner && (category !== 'other' || !decisions.has(decisionId('project-overview')) && [...decisions.values()].some(d => legacyLaunchTopics.has(d.topic)))) {
      needs('ownership-copy', 'Page copy owner', 'The request does not assign responsibility for final page copy.')
    } else if (category === 'other' && ![...decisions.values()].some(d => d.topic.startsWith('ownership-')) && !decisions.has(decisionId('ownership-copy'))) {
      needs('ownership-inputs', 'Project responsibilities', 'The request leaves responsibilities for inputs, access and approvals open.')
    }
    needs('acceptance', 'Definition of done', 'The request leaves how the client will sign off open.', 'acceptance')
  } else {
    needs('scope', 'Launch deliverables', 'State the concrete outcome and deliverables so the project can be scoped.')
  }
  const parsed = [...decisions.values()]
  return { input, source, category, decisions: sortedDecisions([...parsed, ...timelineConflicts(parsed), ...deriveDependencies(parsed)]) }
}

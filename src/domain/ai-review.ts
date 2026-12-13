import type { AiResponse, Candidate } from './ai-contract'
import { concise, decisionId, phaseLabels } from './model'
import type { Analysis, Citation, Decision, Phase, Source } from './model'
import { excludedAfter, negation, slug } from './project-rules'
import { clauses, conditionalText, phaseHeading, phaseOf, scopeHeading } from './text'

const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u
const meaningful = (value: string) => (value.match(/[\p{L}\p{N}]+/gu) ?? []).length >= 2 || unspaced.test(value)
const word = /[\p{L}\p{N}]/u

function locate(source: Source, quote: string): Citation | undefined {
  if (!meaningful(quote)) return undefined
  const start = source.text.indexOf(quote)
  // A repeated fragment has no uniquely supported location. The model should
  // quote enough surrounding words to identify the intended occurrence.
  if (start < 0 || source.text.indexOf(quote, start + 1) >= 0) return undefined
  const end = start + quote.length
  if (!unspaced.test(quote) && (word.test(quote[0]) && word.test(source.text[start - 1] ?? '')
    || word.test(quote.at(-1) ?? '') && word.test(source.text[end] ?? ''))) return undefined
  return { sourceId: source.id, start, end }
}

const contains = (outer: Citation, inner: Citation) => outer.start <= inner.start && outer.end >= inner.end
const overlaps = (a: Citation, b: Citation) => a.sourceId === b.sourceId && a.start < b.end && b.start < a.end
const titleWords = new Set(['a', 'an', 'the', 'for', 'of', 'and', 'to', 'with', 'setup', 'add', 'build', 'provide', 'support', 'requirement', 'feature', 'work', 'scope'])

function terms(input: string) {
  return new Set(input.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)
    ?.filter(w => !titleWords.has(w)).map(w => /^(?:payments?|pay|paid|paying)$/u.test(w) ? 'pay' : w.replace(/s$/u, '')))
}

function sameSubject(a: string, b: string) {
  const left = terms(a), right = terms(b)
  return left.size > 0 && left.size === right.size && [...left].every(t => right.has(t))
}

export function mergeAi(base: Analysis, response: AiResponse): Analysis {
  let rejected = 0
  const extra: Decision[] = []
  const all = [...base.decisions]
  const { source } = base
  let heading: Citation | undefined
  let boundaryHeading: Citation | undefined
  let boundary: ReturnType<typeof scopeHeading>
  let phase: Phase = 'launch'
  const context = clauses(source.text).map(clause => {
    const span = { sourceId: source.id, start: clause.start, end: clause.end }
    const localPhase = phaseOf(clause.text)
    const phaseLabel = phaseHeading(clause.text)
    if (phaseLabel) {
      heading = span
      phase = phaseLabel
      boundary = undefined
      boundaryHeading = undefined
    }
    const directive = scopeHeading(clause.text)
    if (/^[\p{L}][\p{L} /-]{1,34}:\s*$/u.test(clause.text)) {
      boundary = directive
      boundaryHeading = directive ? span : undefined
    }
    return { span, text: clause.text, phase: localPhase ?? phase, heading: localPhase ? undefined : heading,
      boundary: directive ?? boundary, boundaryHeading: directive ? undefined : boundaryHeading }
  })
  const seen = new Set<string>()

  for (const candidate of response.extraction.findings) {
    const refs = candidate.quotes.map(quote => locate(source, quote))
    if (refs.some(ref => !ref)) { rejected++; continue }
    const evidence = refs.filter((ref): ref is Citation => Boolean(ref))
    const matches = evidence.map(ref => context.find(part => contains(part.span, ref)))
    const primary = matches[0]
    if (!primary || matches.some(part => !part)) { rejected++; continue }
    const contextual = matches.filter((part): part is NonNullable<typeof part> => Boolean(part))
    const uniqueClause = new Set(contextual.map(part => part.span.start))
    if (candidate.signal === 'contradictory') {
      const subject = terms(candidate.title)
      const relatedEvidence = contextual.every(part => [...terms(part.text)].some(word => subject.has(word)))
      if (uniqueClause.size < 2 || !relatedEvidence || contextual.some(part => part.phase !== primary.phase)) { rejected++; continue }
    }
    // Use the full clause if the quoted fragment leaves out a clause qualifier.
    const flags = contextual.map(part => ({
      excluded: part.boundary === 'exclusion' || !/\bnot only\b/iu.test(part.text) && (negation.test(part.text) || excludedAfter.test(part.text)),
      condition: conditionalText(part.text) ?? (part.boundary === 'conditional' ? 'The request lists this under optional or conditional work.' : undefined),
    }))
    if (candidate.signal !== 'contradictory' && new Set(contextual.map(part => part.phase)).size > 1) {
      rejected++; continue
    }
    const workable = ['deliverable', 'feature', 'choice', 'constraint', 'dependency'].includes(candidate.kind)
    const condition = workable ? flags.find(flag => flag.condition)?.condition : undefined
    const excluded = workable && flags.some(flag => flag.excluded)
    const declared = candidate.signal
    if (declared === 'future' && primary.phase === 'launch') { rejected++; continue }
    if (declared === 'excluded' && !excluded) { rejected++; continue }
    if (declared === 'conditional' && !condition) { rejected++; continue }
    const signal: Candidate['signal'] = declared === 'contradictory' || declared === 'missing' ? declared
      : condition ? 'conditional' : excluded ? 'excluded' : primary.phase !== 'launch' ? 'future' : declared
    if (signal === 'explicit' || signal === 'conditional' || signal === 'excluded' || signal === 'future') {
      const evidenceWords = terms(candidate.quotes.join(' '))
      const headline = [...terms(candidate.title)]
      const supported = headline.filter(word => evidenceWords.has(word)
        || unspaced.test(word) && [...evidenceWords].some(text => text.includes(word)))
      if (!supported.length || supported.length * 2 < headline.length) { rejected++; continue }
    }
    const topic = 'ai-' + slug(candidate.title)
    if (topic === 'ai-') { rejected++; continue }
    const spans = [...new Map(contextual.flatMap(part => [part.span, part.heading, part.boundaryHeading])
      .filter((ref): ref is Citation => Boolean(ref)).map(ref => [ref.start + ':' + ref.end, ref])).values()]
    const key = [primary.phase, topic, signal, ...spans.map(span => span.start + ':' + span.end).sort()].join('|')
    const alreadySupported = all.some(d => d.phase === primary.phase && sameSubject(candidate.title, d.label)
      && (signal === 'missing' ? d.status === 'missing' || d.status === 'confirmed'
        : d.kind !== 'coverage' && d.citations.some(c => spans.some(s => overlaps(c, s)))
          && (signal === 'contradictory' ? d.kind === 'conflict'
            : signal === 'excluded' ? d.kind === 'exclusion'
              : signal === 'conditional' ? d.kind === 'conditional'
                : d.kind === candidate.kind || d.kind === 'deliverable' && candidate.kind === 'feature')))
    if (seen.has(key) || alreadySupported || extra.some(d => d.phase === primary.phase && d.topic === topic
      && d.aiSuggestion?.signal === signal && d.citations.every(c => spans.some(s => c.start === s.start && c.end === s.end)))) continue
    seen.add(key)
    const kind = signal === 'contradictory' ? 'conflict' : signal === 'conditional' ? 'conditional'
      : signal === 'excluded' ? 'exclusion' : candidate.kind
    const description = signal === 'contradictory' ? 'The model flagged these statements as a possible contradiction.'
      : signal === 'missing' ? 'The model suggested this open decision in connection with the cited wording.'
        : signal === 'excluded' ? 'The cited wording contains an exclusion. Check which work it applies to.'
          : signal === 'conditional' ? 'The cited wording contains a condition. Check when this work applies.'
            : signal === 'future' ? 'The cited wording points to ' + phaseLabels[primary.phase].toLowerCase() + '.'
              : 'The model identified this requirement from the cited wording.'
    extra.push({
      id: decisionId(topic, primary.phase) + ':' + primary.span.start + ':' + signal + ':' + (evidence[1]?.start ?? evidence[0].start),
      topic, label: candidate.title, value: concise(primary.text), status: signal === 'missing' ? 'missing' : 'unclear', kind, phase: primary.phase,
      citations: spans, explanation: description + ' Verify the interpretation before using it as confirmed scope.',
      condition, aiSuggestion: { signal, question: candidate.question.endsWith('?') ? candidate.question : '' },
    })
  }

  return { ...base, decisions: [...base.decisions, ...extra],
    ai: { state: 'assisted', provider: response.provider, model: response.model, rejected, suggestions: extra.length } }
}

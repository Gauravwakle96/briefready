import { canEnterLaunch, citationLocation, citationText, kindLabels, PENDING, phaseLabels } from './model'
import type { Decision } from './model'
import { checkedValue, visibleDecisions } from './review'
import type { Review } from './review'
import { questions } from './questions'

export const sections = ['Overview', 'Objectives', 'Deliverables', 'Features', 'User roles', 'Technical constraints', 'Timeline', 'Budget',
  'Client responsibilities', 'Developer responsibilities', 'Dependencies', 'Risks', 'Exclusions', 'Future phases', 'Confirmed decisions', 'Open decisions', 'Definition of done'] as const
export type Section = typeof sections[number]

export function sectionFor(d: Decision): Section {
  if (d.status !== 'confirmed') return 'Open decisions'
  if (d.phase !== 'launch') return 'Future phases'
  if (d.kind === 'deliverable') return d.topic === 'scope' || d.topic.startsWith('page-') || d.topic.startsWith('requested-')
    || d.topic.startsWith('ai-') || ['application', 'api', 'admin-dashboard', 'patient-portal', 'doctor-portal', 'hosting'].includes(d.topic)
    || d.authorProvided && !d.citations.length ? 'Deliverables' : 'Features'
  const types: Partial<Record<Decision['kind'], Section>> = {
    overview: 'Overview', objective: 'Objectives', feature: 'Features', constraint: 'Technical constraints', timing: 'Timeline', budget: 'Budget',
    client: 'Client responsibilities', developer: 'Developer responsibilities', exclusion: 'Exclusions', acceptance: 'Definition of done', choice: 'Confirmed decisions',
    role: 'User roles', dependency: 'Dependencies', risk: 'Risks',
  }
  return types[d.kind] ?? 'Open decisions'
}

export function lineText(state: Review, d: Decision) {
  if (d.status !== 'confirmed') return d.label + ' — ' + PENDING
    + (d.phase !== 'launch' ? ' (' + phaseLabels[d.phase] + ')' : '')
    + (d.alternatives?.length ? ' · ' + d.alternatives.join(' / ') : '')
    + (state.wording[d.id] ? ' (' + state.wording[d.id] + ')' : '')
  const phase = d.phase === 'launch' ? '' : phaseLabels[d.phase] + ' · '
  return phase + checkedValue(state, d)
}

export function sectionDecisions(state: Review, section: Section) {
  const decisions = visibleDecisions(state)
  if (section === 'Overview') return decisions.filter(d => sectionFor(d) === 'Overview' || d.topic === 'scope' && canEnterLaunch(d))
  return decisions.filter(d => sectionFor(d) === section)
}
export function checklist(state: Review) {
  return visibleDecisions(state).filter(d => canEnterLaunch(d) && !state.removed[d.id])
}
export function origin(state: Review, d: Decision) {
  if (state.wording[d.id] !== undefined || d.authorProvided) return 'Reviewer wording'
  if (d.citations.some(c => c.sourceId !== 'request')) return 'Client reply'
  if (d.aiSuggestion) return 'AI suggestion'
  return d.citations.length ? 'Original request' : 'Open decision'
}

export function exportBrief(state: Review) {
  const references = new Map<string, number>()
  const evidence: string[] = []
  const blocks = sections.map(section => {
    const lines = sectionDecisions(state, section).map(d => {
      const value = lineText(state, d)
      const tag = origin(state, d)
      const refs = d.citations.flatMap(c => {
        const quote = citationText(c, state.sources)
        if (!quote) return []
        const key = c.sourceId + ':' + c.start + ':' + c.end
        let number = references.get(key)
        if (number === undefined) {
          number = references.size + 1
          references.set(key, number)
          evidence.push('[' + number + '] ' + citationLocation(c, state.sources) + ' — “' + quote + '”')
        }
        return '[' + number + ']'
      })
      const attribution = tag === 'Reviewer wording' ? ' [reviewer wording]' : tag === 'AI suggestion' ? ' [AI suggestion]' : ''
      return '- ' + value + attribution + (refs.length ? ' ' + refs.join(' ') : '')
    })
    if (state.notes[section]) lines.push('- ' + state.notes[section] + ' [reviewer note]')
    return section + '\n' + (lines.join('\n') || PENDING)
  })
  if (evidence.length) blocks.push('Source evidence\n' + evidence.join('\n'))
  return (state.analysis.input.name.trim() || 'Untitled project') + ' · Project brief\n\n' + blocks.join('\n\n')
}
export function exportChecklist(state: Review) {
  return checklist(state).map(d => (state.done[d.id] ? '[x] ' : '[ ] ') + checkedValue(state, d)
    + (origin(state, d) === 'Reviewer wording' ? ' [reviewer wording]' : '')).join('\n') || 'No confirmed launch deliverables.'
}
export type QuestionFormat = 'plain' | 'email' | 'chat'
export function exportQuestions(state: Review, format: QuestionFormat = 'plain') {
  const list = reviewedQuestions(state)
  if (!list.length) return 'No open client questions.'
  const numbered = list.map((q, i) => (i + 1) + '. ' + q.text).join(String.fromCharCode(10))
  if (format === 'chat') return 'Hi! Quick check before we scope this out:' + (String.fromCharCode(10) + String.fromCharCode(10)) + list.map((q, i) => (i + 1) + ') ' + q.text).join(String.fromCharCode(10)) + String.fromCharCode(10) + 'Thanks!'
  if (format === 'email') return 'Hi,' + (String.fromCharCode(10) + String.fromCharCode(10)) + 'Before we confirm the project scope and quote, could you clarify:' + (String.fromCharCode(10) + String.fromCharCode(10)) + numbered + String.fromCharCode(10) + String.fromCharCode(10) + 'Best regards'
  return numbered
}
export function reviewedQuestions(state: Review) {
  return questions(visibleDecisions(state)).map(q => {
    const edit = state.questionWording[q.id]
    const edited = edit?.original === q.text
    return { ...q, original: q.text, text: edited ? edit.text : q.text, edited }
  })
}

export function related(state: Review, d: Decision) {
  return visibleDecisions(state).filter(other => other.id !== d.id && (other.topic === d.topic
    || d.relatedTopics?.includes(other.topic) || other.relatedTopics?.includes(d.topic)
    || d.citations.some(c => other.citations.some(o => o.sourceId === c.sourceId && o.start === c.start && o.end === c.end))
    || (d.topic.startsWith('reservation') && other.topic.startsWith('reservation'))))
}

export function typeLabel(d: Decision) {
  return d.phase !== 'launch' ? phaseLabels[d.phase] + ' · ' + kindLabels[d.kind] : kindLabels[d.kind]
}

import { decisionPriority } from './catalog'
import { phaseLabels } from './model'
import type { Decision, Impact, Question } from './model'
import { dependencyGaps } from './dependencies'

const blockers: Record<string, [string, string, Impact]> = {
  'reservation-method': ['How should visitors reserve: an existing booking link, direct contact, or a form on the site?', 'A link and a custom booking flow require different implementation and estimates.', 'Scope and effort'],
  'reservation-url': ['What is the exact URL for the booking link?', 'The address is needed to connect and test the reservation action.', 'Scope and effort'],
  'launch-date': ['What date or delivery window should we plan the launch around?', 'The launch target determines scheduling and review time.', 'Schedule'],
  'scope': ['Which deliverables or outcomes are required for the first release or handoff?', 'The agreed scope determines what the team can quote.', 'Scope and effort'],
  'acceptance': ['What will you check before signing off on the finished project?', 'Agreed acceptance criteria give the team a clear handover point.', 'Ownership'],
  'budget': ['What budget range or spending limit should the estimate respect?', 'The available budget affects which implementation is feasible.', 'Scope and effort'],
  'payment-timing': ['At which step should customers pay?', 'Payment timing determines how booking and payment confirmation fit together.', 'Scope and effort'],
}

export function questionFor(d: Decision): Question {
  let item = blockers[d.topic]
  const gap = dependencyGaps.find(candidate => candidate.topic === d.topic)
  if (d.topic === 'payment-timing' && d.alternatives?.includes('After appointment confirmation') && d.alternatives.includes('During booking')) {
    item = ['Should customers pay during booking or only after the appointment is confirmed?', 'The booking and payment flow cannot be finalized until the payment step is agreed.', 'Scope and effort']
  } else if (d.kind === 'conflict') {
    const timing = d.topic.endsWith('-date') || d.topic.startsWith('timeline-') || d.topic === 'project-deadline'
    const budget = d.topic.startsWith('budget')
    item = [
      timing ? 'Which dates or windows should govern ' + d.label.toLowerCase() + '?'
        : budget ? 'Which amount or range should govern the ' + d.label.toLowerCase() + '?'
          : 'Which instruction should we follow for ' + d.label.toLowerCase() + ' in ' + phaseLabels[d.phase].toLowerCase() + '?',
      timing ? 'The competing dates affect when work and handoff must happen.'
        : budget ? 'The competing figures cannot be used as a single estimate limit.'
          : 'The instructions disagree. Choosing one changes what goes into the estimate.',
      timing ? 'Schedule' : 'Scope and effort',
    ]
  }
  else if (d.kind === 'conditional') item = ['Is ' + d.label.toLowerCase() + ' approved, and for which phase?', 'The team needs a commitment before including conditional work in the estimate.', 'Scope and effort']
  else if (d.topic === 'ownership-inputs') item = ['Who will provide the required inputs, access and approvals?', 'Named owners keep delivery and handoff from being blocked.', 'Ownership']
  else if (d.topic.startsWith('ownership-')) {
    const content = d.topic.slice(10).replace('copy', 'page copy').replace('schedule', 'final schedule text').replace('menu', 'final menu')
    item = ['Who will provide the ' + content + '?', 'Assigning an owner prevents a content delay at handoff.', 'Ownership']
  } else if (d.topic.startsWith('vague-')) item = ['What would “' + d.value + '” look like to you in the finished work?', 'A concrete example gives the reviewer a shared design criterion.', 'Preference']
  else if (d.kind === 'coverage') item = ['What deliverable or decision should we take from “' + d.value + '”?', 'This wording needs a human interpretation before it can affect the estimate.', 'Scope and effort']
  else if (gap) item = [gap.question, gap.reason, 'Scope and effort']
  else if (d.kind === 'timing' && !item) item = ['What date or delivery window should we use for ' + d.label.toLowerCase() + '?', 'A single agreed date or window is needed to plan the work.', 'Schedule']
  if (d.aiSuggestion?.question) item = [d.aiSuggestion.question, 'Review the cited request before using this AI-suggested question.', 'Scope and effort']
  item ??= ['What should we agree on for ' + d.label.toLowerCase() + '?', 'Resolving this decision clarifies the work to include.', 'Scope and effort']
  const text = d.kind === 'conditional' && d.condition ? item[0] + ' The request says “' + d.condition + '”.' : item[0]
  return { id: 'q-' + d.id, decisionId: d.id, text, reason: item[1], impact: item[2] }
}

export function questions(decisions: Decision[]): Question[] {
  const rank = (d: Decision) => d.phase !== 'launch' ? 60 : d.kind === 'conflict' ? 0
    : d.kind === 'coverage' ? 23 : d.derived ? (['hosting-provider', 'payment-gateway', 'sms-provider', 'data-retention'].includes(d.topic) ? 13 : 24)
      : decisionPriority(d.topic, d.phase)
  const seen = new Set<string>()
  return decisions.filter(d => d.status !== 'confirmed').sort((a, b) => rank(a) - rank(b))
    .map(questionFor).filter(q => {
      if (seen.has(q.text)) return false
      seen.add(q.text)
      return true
    }).slice(0, 3)
}

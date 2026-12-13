import { decisionId, PENDING } from './model'
import type { Decision } from './model'

interface Gap {
  topic: string
  label: string
  parents: string[]
  reason: string
  question: string
}

export const dependencyGaps: readonly Gap[] = [
  { topic: 'payment-gateway', label: 'Payment gateway', parents: ['payments'], reason: 'The gateway affects checkout integration, credentials and testing.', question: 'Which payment gateway should be used, and who will own the merchant account?' },
  { topic: 'payment-confirmation', label: 'Payment confirmation', parents: ['payments'], reason: 'A confirmed payment needs a defined outcome before the workflow can be tested.', question: 'What should happen when a payment succeeds?' },
  { topic: 'refund-policy', label: 'Refund policy', parents: ['payments'], reason: 'Cancellation and refund rules affect payment handling and support.', question: 'Who can request a refund, on what terms, and who processes it?' },
  { topic: 'payment-failure', label: 'Payment failure handling', parents: ['payments'], reason: 'Failure behaviour determines what the user sees and whether a booking stays reserved.', question: 'What should happen if payment fails or expires?' },
  { topic: 'sms-provider', label: 'SMS provider', parents: ['sms'], reason: 'The sender account, delivery capabilities and recurring costs affect the messaging setup.', question: 'Which SMS provider and sender account should be used?' },
  { topic: 'hosting-provider', label: 'Hosting provider', parents: ['hosting', 'ownership-hosting', 'api', 'patient-portal', 'doctor-portal'], reason: 'The hosting environment affects deployment, monitoring and who maintains it.', question: 'Where will the application be hosted, and who will manage that environment?' },
  { topic: 'data-retention', label: 'Data retention', parents: ['records', 'document-storage', 'audit-logs'], reason: 'Retention and deletion rules determine how stored information will be managed after launch.', question: 'How long should each type of record be kept, and when must it be deleted?' },
  { topic: 'video-provider', label: 'Video delivery method', parents: ['video-consultations'], reason: 'Using an existing service and building a custom call workflow have different integration and support needs.', question: 'Should video sessions use an existing service or run inside the product?' },
]

export function deriveDependencies(decisions: Decision[]) {
  const active = new Set(decisions.filter(d => d.phase === 'launch' && d.status === 'confirmed'
    && ['feature', 'deliverable', 'client', 'developer', 'constraint'].includes(d.kind)).map(d => d.topic))
  const explicit = new Set(decisions.filter(d => d.phase === 'launch').map(d => d.topic))
  return dependencyGaps.filter(gap => gap.parents.some(p => active.has(p)) && !explicit.has(gap.topic))
    .map((gap): Decision => ({
      id: decisionId(gap.topic), topic: gap.topic, label: gap.label, value: PENDING,
      status: 'missing', kind: 'dependency', phase: 'launch', citations: [], explanation: gap.reason, derived: true,
      relatedTopics: gap.parents.filter(p => active.has(p)),
    }))
}

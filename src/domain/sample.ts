import type { ProjectInput } from './model'

export const pottery: ProjectInput = {
  name: 'Pottery workshop',
  category: 'landing',
  text: 'Build a one-page website for our pottery workshop. Include the schedule and a way to reserve a seat. We will supply the photos. No online payments at launch. We would like it soon.',
}
export const emptyProject: ProjectInput = { name: '', category: 'auto', text: '' }

// One-click presets for judges and first-run users. Each is a short, realistic
// client message that exercises a different part of the audit pipeline.
export const vague: ProjectInput = {
  name: 'Vague website request',
  category: 'auto',
  text: 'Build a modern website quickly.',
}

export const complex: ProjectInput = {
  name: 'MediConnect healthcare app',
  category: 'other',
  text: [
    'Project: MediConnect healthcare app.',
    'Develop a healthcare app.',
    'Our goal is to reduce the time patients spend arranging appointments.',
    'User roles: Patients, doctors and administrators.',
    'Include a patient portal, a doctor portal, an admin dashboard, appointment booking, SMS reminders and patient records.',
    'Require role-based access and encryption at rest.',
    'Integrate online payments.',
    'Payment should happen after appointment confirmation.',
    'Customers should pay immediately during booking.',
    'Project budget is ₹80,000 or ₹1,20,000.',
    'The overall budget is ₹95,000.',
    'Launch on 15 May 2027.',
    'Launch on 30 May 2027.',
    'The clinic will provide brand assets.',
    'The development team will set up hosting.',
    'Hosting depends on the clinic approving the deployment environment.',
    'No video consultations at launch.',
    'Add video consultations in phase two.',
    'Add e-prescribing only if the clinic approves it.',
  ].join(' '),
}

export const contradictory: ProjectInput = {
  name: 'Rush launch request',
  category: 'business',
  text: 'We need our new restaurant site live ASAP. Launch has to be before the festival, and also after the festival. Use the menus and photos we will send later. Someone should write the copy but we are not sure who. Payments are out for now, though we may want them at launch. Keep it simple and modern.',
}

export interface Preset { id: string; label: string; hint: string; project: ProjectInput }
export const presets: Preset[] = [
  { id: 'vague', label: 'Vague request', hint: '“Build a modern website quickly”', project: vague },
  { id: 'complex', label: 'Complex spec', hint: 'MediConnect healthcare brief', project: complex },
  { id: 'contradictory', label: 'Contradictory / rush', hint: 'Conflicting launch dates and ASAP wording', project: contradictory },
]

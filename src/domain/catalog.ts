import type { Kind, Phase } from './model'

export interface WorkPattern {
  topic: string
  label: string
  value: string | ((match: string) => string)
  find: RegExp
  kind?: Kind
}

const action = (verb: string) => (match: string) => verb + ' ' + match

export const workPatterns: readonly WorkPattern[] = [
  { topic: 'payments', label: 'Online payments', value: 'Accept online payments', find: /\b(?:online payments?|payment (?:processing|gateway|integration|checkout)|payments?|card payments?|Stripe|PayPal|Razorpay|take card|pay online)\b/giu },
  { topic: 'reservations', label: 'Reservations', value: 'Provide a way to reserve a seat', find: /\b(?:reserv(?:e|ing)\s+(?:a |their |your )?(?:seats?|spots?|tables?)|reservations?|book(?:ing)? (?:appointments?|tickets?|seats?|spots?|slots?)|booking (?:link|system|form|widget|page|engine)|appointment booking|sign[- ]?ups? for (?:slots|sessions))\b/giu },
  { topic: 'schedule', label: 'Schedule', value: 'Display the schedule', find: /\b(?:(?:class|workshop|event|session|opening|weekly) schedule|schedule|timetable|calendar of (?:events|sessions|classes))\b/giu },
  { topic: 'contact', label: 'Contact form', value: 'Add a contact form', find: /\b(?:contact|enquir(?:y|ies)|inquir(?:y|ies)|lead|quote request)\s+forms?\b/giu },
  { topic: 'newsletter', label: 'Newsletter sign-up', value: 'Add a newsletter sign-up', find: /\b(?:newsletter|mailing list|email subscription|subscribe form|mailchimp (?:form|signup)|email capture)\b/giu },
  { topic: 'gallery', label: 'Gallery', value: 'Show a gallery of images', find: /\b(?:photo gallery|image gallery|galler(?:y|ies)|project showcase)\b/giu },
  { topic: 'blog', label: 'Blog', value: 'Add a blog', find: /\b(?:blog|news (?:page|section)|articles? section)\b/giu },
  { topic: 'catalog', label: 'Product catalog', value: 'Display a product catalog', find: /\b(?:product catalog(?:ue)?|product listings?|product grid|product pages?)\b/giu },
  { topic: 'cart', label: 'Shopping cart', value: 'Provide a shopping cart', find: /\b(?:shopping cart|add to cart|basket)\b/giu },
  { topic: 'accounts', label: 'User accounts', value: 'Support user accounts', find: /\b(?:user accounts?|user registration|sign[- ]?in|log[- ]?in|customer accounts?|member log[- ]?in)\b/giu },
  { topic: 'map', label: 'Location map', value: 'Show a location map', find: /\b(?:google map(?:s)?|location map|interactive map|embedded map|map)\b/giu },
  { topic: 'menu', label: 'Menu', value: 'Display the menu', find: /\b(?:food menu|restaurant menu|service menu|menu page|menu)\b/giu },
  { topic: 'testimonials', label: 'Testimonials', value: 'Display testimonials', find: /\b(?:customer reviews?|testimonials?|client quotes?)\b/giu },
  { topic: 'analytics', label: 'Analytics', value: 'Set up the requested analytics', find: /\b(?:google analytics|tracking (?:script|pixel)|analytics)\b/giu },
  { topic: 'search', label: 'Site search', value: 'Add site search', find: /\b(?:search bar|site search|sitewide search|searchable directory|product search)\b/giu },
  { topic: 'filters', label: 'Filters', value: 'Add filters', find: /\b(?:filter(?:ing|s) (?:by|for|options)|filterable|category filters|filters for)\b/giu },
  { topic: 'faq', label: 'Frequently asked questions', value: 'Add a FAQ section', find: /\b(?:faqs?|frequently asked questions)\b/giu },
  { topic: 'download', label: 'Download', value: 'Provide the requested download', find: /\b(?:downloadable (?:pdf|brochure|menu|report)|download (?:link|button)|pdf download)\b/giu },
  { topic: 'video', label: 'Video', value: 'Include the requested video', find: /\b(?:embed(?:ded)? (?:a )?(?:video|youtube)|intro video|video player|video section|video)\b/giu },
  { topic: 'mobile', label: 'Responsive layout', value: 'Support mobile and desktop layouts', find: /\b(?:mobile[- ]friendly|responsive (?:layout|design|website|site)|(?:work|look good) on (?:mobile|phones)|responsive)\b/giu, kind: 'constraint' },
  { topic: 'accessibility', label: 'Accessibility', value: 'Meet the stated accessibility requirement', find: /\b(?:WCAG(?:\s+[0-9.]+(?:\s+(?:AA|AAA))?)?|keyboard (?:navigation|accessible)|screen reader support|accessible website)\b/giu, kind: 'constraint' },
  { topic: 'platform', label: 'Platform', value: 'Use the requested platform', find: /\b(?:WordPress|Webflow|Shopify|Squarespace|Wix|React|Next\.js|Astro|Hugo|Framer|existing CMS)\b/giu, kind: 'constraint' },
  { topic: 'languages', label: 'Languages', value: 'Support the requested languages', find: /\b(?:multi[- ]?lingual|two languages|language switcher|available in (?:english|hindi|spanish|french|marathi))\b/giu, kind: 'constraint' },
  { topic: 'application', label: 'Application', value: action('Deliver a'), find: /\b(?:(?:native|cross-platform|mobile|web|desktop|Android|iOS|healthcare)\s+){1,3}app(?:lication)?\b/giu },
  { topic: 'api', label: 'API', value: action('Provide'), find: /\b(?:REST(?:ful)? API|GraphQL API|public API|backend API|API endpoints?)\b/giu },
  { topic: 'admin-dashboard', label: 'Admin dashboard', value: action('Provide the'), find: /\b(?:admin(?:istrator)? (?:dashboard|panel|portal)|back[ -]office dashboard)\b/giu },
  { topic: 'patient-portal', label: 'Patient portal', value: action('Provide the'), find: /\b(?:patient (?:portal|dashboard|app))\b/giu },
  { topic: 'doctor-portal', label: 'Doctor portal', value: action('Provide the'), find: /\b(?:(?:doctor|clinician|provider) (?:portal|dashboard|app))\b/giu },
  { topic: 'doctor-profiles', label: 'Doctor profiles', value: action('Provide'), find: /\b(?:(?:doctor|clinician|practitioner|provider) (?:profiles?|directory|listings?))\b/giu, kind: 'feature' },
  { topic: 'availability', label: 'Availability management', value: '', find: /\b(?:(?:doctor|provider|practitioner) (?:availability|time slots?)|(?:manage|view|update|set) (?:available )?time slots?)\b/giu, kind: 'feature' },
  { topic: 'records', label: 'Patient or medical records', value: action('Support'), find: /\b(?:(?:patient|medical|health|clinical) records?|EHR|EMR|medical history)\b/giu, kind: 'feature' },
  { topic: 'document-storage', label: 'Document storage', value: '', find: /\b(?:document storage|file storage|(?:upload|store|access) (?:lab reports?|documents?|files?))\b/giu, kind: 'feature' },
  { topic: 'audit-logs', label: 'Audit logs', value: action('Provide'), find: /\b(?:audit logs?|audit trail)\b/giu, kind: 'feature' },
  { topic: 'prescriptions', label: 'Prescriptions', value: action('Support'), find: /\b(?:prescriptions?|e[- ]prescribing)\b/giu, kind: 'feature' },
  { topic: 'sms', label: 'SMS messaging', value: action('Support'), find: /\b(?:SMS(?: (?:reminders?|notifications?|alerts?|messages?|messaging))?|text message reminders?)\b/giu, kind: 'feature' },
  { topic: 'notifications', label: 'Notifications', value: action('Support'), find: /\b(?:push notifications?|e-?mail (?:alerts?|notifications?|reminders?))\b/giu, kind: 'feature' },
  { topic: 'video-consultations', label: 'Video consultations', value: action('Support'), find: /\b(?:video (?:consultations?|calls?|appointments?|visits?)|tele(?:medicine|health) consultations?)\b/giu, kind: 'feature' },
  { topic: 'reporting', label: 'Reporting', value: action('Provide'), find: /\b(?:reports? dashboard|reporting|export(?:able)? reports?)\b/giu, kind: 'feature' },
  { topic: 'appointment-changes', label: 'Appointment changes', value: '', find: /\b(?:(?:cancel|reschedule) (?:their |an? |the )?(?:appointments?|bookings?)|appointment (?:cancellation|rescheduling))\b/giu, kind: 'feature' },
  { topic: 'hosting', label: 'Hosting and deployment', value: '', find: /\b(?:(?:set up|manage|provide|configure|handle) (?:the )?hosting|deploy(?:ment)? to production)\b/giu },
  { topic: 'security', label: 'Security requirements', value: '', find: /\b(?:HIPAA|GDPR|DPDP|SOC 2|end[- ]to[- ]end encryption|encrypt(?:ed|ion)? at rest|encrypt(?:ed|ion)? in transit|role[- ]based (?:access|permissions)|two[- ]factor authentication|MFA|access controls?)\b/giu, kind: 'constraint' },
  { topic: 'refund-policy', label: 'Refund policy', value: '', find: /\b(?:refund policy|refunds? (?:must|will|within|for|are|only)|(?:issue|process|support) refunds)\b/giu, kind: 'choice' },
  { topic: 'payment-failure', label: 'Payment failure handling', value: '', find: /\b(?:if (?:a |the )?payment fails|failed (?:card )?payments?\s+(?:show|must|should|are|will|can)|(?:show|release|retry|cancel)\b[^.!?]{0,55}\b(?:if|after|when) (?:a |the )?payment fails)\b/giu, kind: 'choice' },
  { topic: 'payment-confirmation', label: 'Payment confirmation', value: '', find: /\b(?:(?:send|display|email|issue|show|give) (?:a |the )?(?:payment confirmation|(?:payment )?receipt))\b/giu, kind: 'choice' },
]

const countWords = 'one|two|three|four|five|six|seven|eight|nine|ten|single'
export const pageCount = new RegExp('\\b(\\d{1,2}|' + countWords + ')[ -]+pages?\\b', 'iu')
export const pageLiteral = /\b(home|about(?: us)?|services?|contact(?: us)?|pricing|portfolio|projects?|shop|team|features|testimonials|faq|blog|careers|events|privacy policy|terms(?: of service)?)\s+pages?\b/giu
export const pageList = /\bpages?\s*(?::|including|are|for)\s+([^\n.!?;]+)/iu
export const pageListNames = /\b(home|about(?: us)?|services?|contact(?: us)?|pricing|portfolio|projects?|shop|team|features|testimonials|faq|blog|careers|events|privacy policy|terms(?: of service)?)\b/giu
export const requestVerb = /\b(?:build|make|create|design|develop|launch|need|want|deliver|provide|show|display|include|add|have|support|integrate|enable|accept|take|collect|use|require|ensure|put|embed|include|offer|let|give|list|publish|wish|using|ship|should|must|will)\b/iu
export const websiteNoun = /\b(?:web\s?site|(?:landing|web|home) page|microsite|portfolio|online store|site)\b/iu
export const legacyLaunchTopics = new Set(workPatterns.slice(0, workPatterns.findIndex(spec => spec.topic === 'application'))
  .filter(spec => !spec.kind).map(spec => spec.topic))
export const vagueWords = /\b(?:modern|simple|professional|user[- ]friendly|fast|affordable|complete|easy to use|clean|sleek|premium|intuitive|high[- ]quality|quick|scalable|robust)\b/giu

export function decisionPriority(topic: string, phase: Phase): number {
  if (phase !== 'launch') return 36
  if (topic === 'reservation-method') return 1
  if (topic === 'reservation-url') return 6
  if (topic === 'launch-date') return 10
  if (topic.startsWith('ownership-')) return 20
  if (topic.startsWith('vague-')) return 28
  if (topic === 'acceptance') return 25
  return 5
}

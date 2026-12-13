import * as z from 'zod'
import { MAX_REQUEST_LENGTH } from './model.ts'

export const providerId = z.enum(['gemini', 'groq'])
export type ProviderId = z.infer<typeof providerId>
const modelName = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,99}$/)
const provider = z.strictObject({ id: providerId, model: modelName })
export const providerStatus = z.strictObject({ providers: z.array(provider).max(2) })
export type ProviderStatus = z.infer<typeof providerStatus>
export const aiRequest = z.strictObject({
  text: z.string().max(MAX_REQUEST_LENGTH).refine(value => Boolean(value.trim())),
  consent: z.strictObject({ redacted: z.literal(true), providers: z.array(providerId).min(1).max(2) }),
})

export const candidateKind = z.enum(['overview', 'objective', 'deliverable', 'feature', 'constraint', 'role', 'client', 'developer', 'timing', 'budget', 'choice', 'dependency', 'acceptance', 'risk'])
export const candidateSignal = z.enum(['explicit', 'ambiguous', 'contradictory', 'conditional', 'future', 'excluded', 'missing'])

export const candidateSchema = z.strictObject({
  title: z.string().trim().min(2).max(100),
  kind: candidateKind,
  signal: candidateSignal,
  quotes: z.array(z.string().min(5).max(800)).min(1).max(4),
  question: z.string().trim().max(300),
})
export const extractionSchema = z.strictObject({ findings: z.array(candidateSchema).max(80) })
export type Extraction = z.infer<typeof extractionSchema>
export type Candidate = z.infer<typeof candidateSchema>
export const aiResponse = z.strictObject({ provider: providerId, model: modelName, extraction: extractionSchema })
export type AiResponse = z.infer<typeof aiResponse>

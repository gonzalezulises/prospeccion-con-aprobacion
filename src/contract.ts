import { z } from 'zod'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const prospectSchema = z.object({
  id: z.string(),
  company: z.string().min(1),
  vehicles: z.number().int().positive(),
  contact: z.object({ name: z.string().min(1), role: z.string(), email: z.email(), decides: z.enum(['sí', 'influye', 'no']) }),
  relation: z.enum(['referido', 'evento', 'ninguna']),
  /** Lo único que un mensaje puede afirmar sobre la empresa. */
  facts: z.array(z.object({ id: z.string().regex(/^h\d+$/), text: z.string().min(1), source: z.string().min(1), date: day })).min(1),
  lastContact: day.nullable(),
  optOut: z.boolean(),
})
export type Prospect = z.infer<typeof prospectSchema>

/** `phrases` son las frases que la empresa ya aprobó sobre sí misma: se usan tal cual. */
export const campaignSchema = z.object({
  sender: z.string(),
  subject: z.string(),
  phrases: z.array(z.string().min(1)).min(1),
  prospects: z.array(prospectSchema).min(1),
})
export type Campaign = z.infer<typeof campaignSchema>
export const draftsSchema = z.record(z.string(), z.string())
export type Drafts = z.infer<typeof draftsSchema>

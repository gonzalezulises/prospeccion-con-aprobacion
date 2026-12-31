import type { Campaign, Drafts, Prospect } from './contract.ts'

const DAY = 86_400_000
export const FRESH_DAYS = 180
export const REST_DAYS = 30
export const DAILY_LIMIT = 3
export const MAX_WORDS = 90
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

export const FACTORS = {
  tamaño: 'Tamaño de la flota',
  señal: 'Noticia reciente',
  cargo: 'Cargo del contacto',
  relación: 'Relación previa',
} as const
export type Factor = keyof typeof FACTORS
/** Nombre de cada peso, de 0 a 3. */
export const LEVELS = ['No cuenta', 'Poco', 'Normal', 'Mucho']
export type Weights = Record<Factor, number>
export const factorIds = Object.keys(FACTORS) as Factor[]

/** Cada criterio va de 0 a 1 y se explica solo: el puntaje no sale de un modelo. */
export function rate(p: Prospect, today: string): Record<Factor, { value: number; why: string }> {
  const newest = p.facts.map((f) => f.date).sort().at(-1)!
  const age = daysBetween(newest, today)
  return {
    tamaño: { value: p.vehicles < 5 ? 0.3 : p.vehicles <= 40 ? 1 : 0.5, why: `${p.vehicles} vehículos` },
    señal: { value: age <= 30 ? 1 : age <= 90 ? 0.6 : 0.2, why: `Hace ${age} días` },
    cargo: { value: { sí: 1, influye: 0.6, no: 0.2 }[p.contact.decides], why: p.contact.role },
    relación: { value: { referido: 1, evento: 0.6, ninguna: 0 }[p.relation], why: { referido: 'Viene recomendado', evento: 'Coincidieron en un evento', ninguna: 'Sin contacto previo' }[p.relation] },
  }
}
export function score(p: Prospect, weights: Weights, today: string): number {
  const rated = rate(p, today)
  const sum = factorIds.reduce((s, f) => s + weights[f], 0)
  return sum ? Math.round((factorIds.reduce((s, f) => s + rated[f].value * weights[f], 0) / sum) * 100) : 0
}

export const plain = (text: string) => text.replace(/\s*\[h\d+\]/g, '')
export const sentences = (text: string) => text.split(/\n+|(?<=[.?!])\s+/).map((s) => s.trim()).filter(Boolean)
const cites = (text: string) => [...text.matchAll(/\[(h\d+)\]/g)].map((m) => m[1]!)
const figures = (text: string): string[] => text.match(/\d+(?:[.,]\d+)*/g) ?? []

/**
 * Lo que hay que corregir en el mensaje. Comprueba citas, cifras y antigüedad, no el significado:
 * si una frase dice lo mismo que su dato lo decide la persona que aprueba.
 */
export function review(text: string, p: Prospect, campaign: Campaign, today: string): string[] {
  const found: string[] = []
  const [greeting, ...body] = sentences(text)
  if (greeting !== `Hola, ${p.contact.name.split(' ')[0]}:`) found.push(`El saludo debe ser «Hola, ${p.contact.name.split(' ')[0]}:»`)
  for (const sentence of body) {
    if (campaign.phrases.includes(sentence)) continue
    const marks = cites(sentence)
    const facts = marks.map((id) => p.facts.find((f) => f.id === id))
    if (!marks.length) found.push(`Sin respaldo: «${sentence}»`)
    else if (facts.some((f) => !f)) found.push(`Cita un dato que no existe: «${plain(sentence)}»`)
    else {
      const wrong = figures(plain(sentence)).filter((n) => !facts.some((f) => figures(f!.text).includes(n)))
      if (wrong.length) found.push(`El dato citado no dice «${wrong.join('», «')}»`)
      for (const f of facts) if (daysBetween(f!.date, today) > FRESH_DAYS) found.push(`El dato ${f!.id} es de hace ${daysBetween(f!.date, today)} días y el máximo es ${FRESH_DAYS}: cita otro o quita la frase`)
    }
  }
  if (!body.includes(campaign.phrases.at(-1)!)) found.push('Falta la frase para dejar de recibir mensajes')
  const words = plain(text).split(/\s+/).length
  if (words > MAX_WORDS) found.push(`Tiene ${words} palabras y el máximo es ${MAX_WORDS}`)
  return found
}

/** Motivos para no escribirle hoy, sin importar el mensaje. */
export function stop(p: Prospect, today: string): string | null {
  if (p.optOut) return 'Pidió no recibir mensajes'
  if (p.lastContact && daysBetween(p.lastContact, today) < REST_DAYS)
    return `Se le escribió hace ${daysBetween(p.lastContact, today)} días; hay que esperar ${REST_DAYS}`
  return null
}

export type Approval = { by: string; text: string }
export type State = { campaign: Campaign; drafts: Drafts; approvals: Record<string, Approval>; today: string }

/** Una aprobación vale solo para el texto exacto que se leyó. */
export const isApproved = (s: State, id: string) => s.approvals[id]?.text === s.drafts[id] && s.approvals[id] !== undefined
export const approvedIds = (s: State) => s.campaign.prospects.map((p) => p.id).filter((id) => isApproved(s, id))

export function approve(s: State, id: string, by: string): State {
  const p = s.campaign.prospects.find((x) => x.id === id)
  const text = s.drafts[id]
  if (!p || !text) throw new Error('No hay mensaje para aprobar')
  const reason = stop(p, s.today)
  if (reason) throw new Error(reason)
  if (review(text, p, s.campaign, s.today).length) throw new Error('El mensaje tiene correcciones pendientes')
  if (!isApproved(s, id) && approvedIds(s).length >= DAILY_LIMIT) throw new Error(`Ya hay ${DAILY_LIMIT} mensajes aprobados hoy`)
  return { ...s, approvals: { ...s.approvals, [id]: { by, text } } }
}
export const edit = (s: State, id: string, text: string): State => ({ ...s, drafts: { ...s.drafts, [id]: text } })
export function withdraw(s: State, id: string): State {
  const { [id]: _, ...approvals } = s.approvals
  return { ...s, approvals }
}

/** Lo aprobado, listo para otra herramienta. Este programa no envía correos. */
export const outbox = (s: State) =>
  approvedIds(s).map((id) => {
    const p = s.campaign.prospects.find((x) => x.id === id)!
    return {
      para: p.contact.email,
      asunto: s.campaign.subject,
      mensaje: plain(s.drafts[id]!),
      aprobó: s.approvals[id]!.by,
      datos: p.facts.filter((f) => cites(s.drafts[id]!).includes(f.id)),
    }
  })

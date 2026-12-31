import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { campaignSchema, draftsSchema } from '../src/contract.ts'
import { approve, approvedIds, edit, isApproved, outbox, review, score, stop, withdraw, type State } from '../src/engine.ts'

const read = (f: string) => JSON.parse(readFileSync(`ejemplos/${f}.json`, 'utf8'))
const campaign = campaignSchema.parse(read('campana'))
const today = '2026-12-15'
const begin: State = { campaign, drafts: draftsSchema.parse(read('borradores')), approvals: {}, today }
const find = (id: string) => campaign.prospects.find((p) => p.id === id)!
const problems = (id: string, text = begin.drafts[id]!) => review(text, find(id), campaign, today)
const equal = { tamaño: 1, señal: 1, cargo: 1, relación: 1 }

test('los borradores de ejemplo tienen los errores que deben tener', () => {
  assert.deepEqual(Object.fromEntries(campaign.prospects.map((p) => [p.id, problems(p.id)])), {
    'valle-azul': [], 'trigal-sur': [], 'casa-tilo': [], 'fuente-norte': [],
    'nueve-lunas': ['El dato citado no dice «12»'],
    'punto-cardinal': ['Sin respaldo: «Seguro ya tienen retrasos y clientes molestos.»'],
    'monte-claro': ['El dato h1 es de hace 427 días y el máximo es 180: cita otro o quita la frase'],
  })
})

test('una frase aprobada retocada deja de estar aprobada', () => {
  assert.equal(problems('fuente-norte', begin.drafts['fuente-norte']!.replace('sin cambiar', 'gratis y sin cambiar')).length, 1)
})

test('se detecta otro nombre, una cita inventada y la baja que falta', () => {
  const text = begin.drafts['fuente-norte']!
  assert.match(problems('fuente-norte', text.replace('Lorena', 'Marisol'))[0]!, /saludo/)
  assert.match(problems('fuente-norte', text.replace('[h1]', '[h7]'))[0]!, /no existe/)
  assert.deepEqual(problems('fuente-norte', text.replace(campaign.phrases.at(-1)!, '')), ['Falta la frase para dejar de recibir mensajes'])
})

test('el código no juzga el significado: esa revisión es de la persona', () => {
  const text = begin.drafts['nueve-lunas']!.replace(/Nueve Lunas ofrece.*\[h1\]/, 'Nueve Lunas cerró sus tiendas [h1]')
  assert.deepEqual(problems('nueve-lunas', text), [])
})

test('la baja y la espera mandan sobre un mensaje correcto', () => {
  assert.match(stop(find('trigal-sur'), today)!, /no recibir/)
  assert.throws(() => approve(begin, 'trigal-sur', 'S'), /no recibir/)
  assert.match(stop(find('casa-tilo'), today)!, /hace 12 días/)
  assert.equal(stop(find('casa-tilo'), '2027-01-02'), null)
})

test('editar un mensaje aprobado anula la aprobación', () => {
  const s = approve(begin, 'valle-azul', 'S')
  assert.ok(isApproved(s, 'valle-azul'))
  const changed = edit(s, 'valle-azul', s.drafts['valle-azul']!.replace('segunda', 'nueva'))
  assert.deepEqual(approvedIds(changed), [])
  assert.deepEqual(outbox(changed), [])
})

test('hay un máximo de tres aprobaciones por día y retirar una libera el cupo', () => {
  let s = edit(begin, 'nueve-lunas', begin.drafts['nueve-lunas']!.replace('12', '9'))
  s = edit(s, 'punto-cardinal', s.drafts['punto-cardinal']!.replace(' Seguro ya tienen retrasos y clientes molestos.', ''))
  for (const id of ['valle-azul', 'fuente-norte', 'nueve-lunas']) s = approve(s, id, 'S')
  assert.throws(() => approve(s, 'punto-cardinal', 'S'), /Ya hay 3/)
  assert.equal(approvedIds(approve(withdraw(s, 'valle-azul'), 'punto-cardinal', 'S')).length, 3)
})

test('lo que sale no lleva marcas y conserva sus fuentes', () => {
  const [mail] = outbox(approve(begin, 'valle-azul', 'Sofía'))
  assert.doesNotMatch(mail!.mensaje, /\[h/)
  assert.match(mail!.mensaje, /zona este\. También buscan 4 conductores para reparto\./)
  assert.equal(mail!.datos.length, 2)
})

test('el puntaje sigue a los pesos y sin pesos es cero', () => {
  assert.equal(score(find('nueve-lunas'), equal, today), 100)
  const only = { tamaño: 0, señal: 0, cargo: 0, relación: 1 }
  assert.equal(score(find('fuente-norte'), only, today), 0)
  assert.equal(score(find('fuente-norte'), { ...only, relación: 0 }, today), 0)
})

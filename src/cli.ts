/** Uso: node src/cli.ts campaña.json [borradores.json]. Redacta un borrador por contacto; no envía nada. */
import { readFile, writeFile } from 'node:fs/promises'
import { draft } from './claude.ts'
import { campaignSchema, type Drafts } from './contract.ts'
import { review, stop } from './engine.ts'

const [input, output = 'borradores.json'] = process.argv.slice(2)
if (!input) {
  console.error('Uso: node src/cli.ts campaña.json [borradores.json]')
  process.exit(2)
}
const campaign = campaignSchema.parse(JSON.parse(await readFile(input, 'utf8')))
const today = new Date().toISOString().slice(0, 10)
const drafts: Drafts = {}
for (const p of campaign.prospects) {
  const reason = stop(p, today)
  if (reason) {
    console.log(`${p.company}: sin borrador. ${reason}`)
    continue
  }
  drafts[p.id] = await draft(p, campaign)
  const found = review(drafts[p.id]!, p, campaign, today)
  console.log(`${p.company}: ${found.length ? found.join('; ') : 'listo para revisar'}`)
}
await writeFile(output, JSON.stringify({ campaign, drafts }, null, 2), { flag: 'wx' })
console.log(`\nGuardado en ${output}. Ábrelo en la página para revisar y aprobar.`)

import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import { z } from 'zod'
import exampleDrafts from '../ejemplos/borradores.json'
import exampleCampaign from '../ejemplos/campana.json'
import { campaignSchema, draftsSchema, type Drafts } from './contract.ts'
import { Detail } from './Detail.tsx'
import { approve, approvedIds, DAILY_LIMIT, edit, factorIds, FACTORS, isApproved, LEVELS, outbox, review, score, stop, withdraw, type State, type Weights } from './engine.ts'

const EQUAL: Weights = { tamaño: 2, señal: 2, cargo: 2, relación: 2 }
const fileSchema = z.object({ campaign: campaignSchema, drafts: draftsSchema })
const example: State = { campaign: campaignSchema.parse(exampleCampaign), drafts: exampleDrafts, approvals: {}, today: '2026-12-15' }

export function App() {
  const [state, setState] = useState(example)
  const [weights, setWeights] = useState(EQUAL)
  const [picked, setPicked] = useState(() => new URLSearchParams(location.search).get('empresa'))
  const [said, setSaid] = useState('')
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  /** Correcciones a medio escribir: se conservan al pasar a otra empresa. */
  const [unsaved, setUnsaved] = useState<Drafts>({})
  const note = useRef<HTMLParagraphElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const rows = useRef<HTMLOListElement>(null)
  /** El botón pulsado puede desaparecer: el foco va a la empresa abierta o, si se ve la lista, a su fila. */
  const focus = (id?: string) =>
    requestAnimationFrame(() => {
      const target = title.current?.offsetParent ? title.current : [...(rows.current?.querySelectorAll('button') ?? [])].find((b, i) => (id ? b.dataset.id === id : i === 0))
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    })
  useEffect(() => {
    const sync = () => {
      setPicked(new URLSearchParams(location.search).get('empresa'))
      setSaid('')
      focus()
    }
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])

  const { campaign, today } = state
  const own = campaign !== example.campaign
  const ranking = campaign.prospects.map((p) => ({ p, points: score(p, weights, today) })).sort((a, b) => b.points - a.points || a.p.company.localeCompare(b.p.company))
  const chosen = campaign.prospects.find((p) => p.id === picked)
  const shown = chosen ?? ranking[0]!.p
  const approved = approvedIds(state)

  const go = (id: string | null, from?: string) => {
    history.pushState(null, '', `${location.pathname}${id ? `?empresa=${encodeURIComponent(id)}` : ''}`)
    setPicked(id)
    setSaid('')
    focus(from)
    if (matchMedia('(max-width: 860px)').matches) requestAnimationFrame(() => scrollTo(0, 0))
  }
  const update = (next: State, message: string) => {
    // Sin elección previa, la empresa mostrada depende del orden; aquí se fija para que no cambie.
    if (!chosen) {
      history.replaceState(null, '', `${location.pathname}?empresa=${encodeURIComponent(shown.id)}`)
      setPicked(shown.id)
    }
    setState(next)
    setSaid(message)
    requestAnimationFrame(() => note.current?.focus())
  }
  const status = (id: string) => {
    const p = campaign.prospects.find((x) => x.id === id)!
    const reason = stop(p, today)
    if (reason) return { text: reason, tone: 'off' }
    if (unsaved[id] !== undefined) return { text: 'Corrección sin guardar', tone: 'flag' }
    if (isApproved(state, id)) return { text: 'Aprobado', tone: 'ok' }
    if (!state.drafts[id]) return { text: 'Sin borrador', tone: 'off' }
    const n = review(state.drafts[id], p, campaign, today).length
    return n ? { text: n === 1 ? '1 corrección pendiente' : `${n} correcciones pendientes`, tone: 'flag' } : { text: 'Listo para revisar', tone: '' }
  }
  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    try {
      const file = fileSchema.parse(JSON.parse(await input.files![0]!.text()))
      setUnsaved({})
      setState({ ...file, approvals: {}, today: new Date().toISOString().slice(0, 10) })
      go(null)
      setNotice({ ok: true, text: `Campaña abierta: ${file.campaign.prospects.length} empresas.` })
    } catch {
      setNotice({ ok: false, text: 'Ese archivo no tiene el formato de una campaña con borradores.' })
    }
    input.value = ''
  }
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(outbox(state), null, 2)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: 'aprobados.json' }).click()
    setTimeout(() => URL.revokeObjectURL(url))
  }

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div>
            <h1>Prospección con aprobación humana</h1>
            <p>La IA redacta y cada dato cita su fuente. Tú, como {campaign.sender}, comparas, corriges y apruebas. {!own && 'Empresas ficticias.'}</p>
          </div>
          <fieldset>
            <legend>Qué pesa más al ordenar</legend>
            {factorIds.map((f) => (
              <label key={f}>
                <span>{FACTORS[f]}</span>
                <output>{LEVELS[weights[f]]}</output>
                <input
                  type="range" min={0} max={3} step={1} value={weights[f]} aria-valuetext={LEVELS[weights[f]]}
                  style={{ '--p': `${(weights[f] / 3) * 100}%` } as CSSProperties}
                  onChange={(e) => setWeights({ ...weights, [f]: Number(e.target.value) })}
                />
              </label>
            ))}
            {factorIds.every((f) => !weights[f]) && <p role="status">Ningún criterio cuenta: todas quedan en 0 y en orden alfabético.</p>}
          </fieldset>
        </div>
      </header>

      <main className={`wrap ${chosen ? 'one' : ''}`}>
        <div className="board">
          <section className="ranking" aria-labelledby="orden">
            <h2 id="orden">Empresas por puntaje</h2>
            <ol ref={rows}>
              {ranking.map(({ p, points }) => {
                const s = status(p.id)
                return (
                  <li key={p.id}>
                    <button type="button" data-id={p.id} aria-current={p === shown || undefined} onClick={() => go(p.id)}>
                      <strong>{points}</strong>
                      <span>
                        <b>{p.company}</b>
                        <span className={`state ${s.tone}`}>{s.text}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
          <Detail
            key={shown.id}
            p={shown}
            state={state}
            points={score(shown, weights, today)}
            weights={weights}
            title={title}
            note={note}
            draft={unsaved[shown.id] ?? null}
            onDraft={(text) => setUnsaved(({ [shown.id]: _, ...rest }) => (text === null ? rest : { ...rest, [shown.id]: text }))}
            said={said}
            onBack={() => go(null, shown.id)}
            onEdit={(text) => update(edit(state, shown.id, text), 'Mensaje guardado.')}
            onApprove={() => update(approve(state, shown.id, campaign.sender), 'Mensaje aprobado.')}
            onWithdraw={() => update(withdraw(state, shown.id), 'Aprobación retirada.')}
          />
        </div>

        <section className="outbox" aria-labelledby="salida">
          <strong aria-hidden="true">{approved.length}</strong>
          <div>
            <h2 id="salida">
              <span className="sr">{approved.length} </span>de {DAILY_LIMIT} mensajes aprobados hoy
            </h2>
            <p>El programa no envía correos: entrega los aprobados en un archivo, con su texto final, quién aprobó y sus fuentes.</p>
          </div>
          <div className="acts">
            <button type="button" className="primary" disabled={!approved.length} onClick={save}>Descargar los aprobados</button>
            <label className="ghost">
              Abrir otra campaña
              <input type="file" accept="application/json,.json" className="sr" onChange={openFile} />
            </label>
          </div>
          {notice && <p role={notice.ok ? 'status' : 'alert'} className={notice.ok ? 'ok' : 'flag'}>{notice.text}</p>}
        </section>
      </main>

      <footer className="wrap foot">
        <p>
          Demo de <a href="https://gonzalezulises.github.io/">Ulises González</a> ·{' '}
          <a href="https://github.com/gonzalezulises/prospeccion-con-aprobacion">Código en GitHub</a>
        </p>
        <p>En la demo, los borradores están escritos de antemano; el programa completo los redacta con Claude. Los archivos que abras no salen del navegador.</p>
      </footer>
    </>
  )
}

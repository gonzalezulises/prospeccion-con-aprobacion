import { type MouseEvent, type RefObject } from 'react'
import type { Prospect } from './contract.ts'
import { approvedIds, DAILY_LIMIT, factorIds, FACTORS, isApproved, LEVELS, plain, rate, review, sentences, stop, type State, type Weights } from './engine.ts'

/** El segundo clic de un doble clic caería en el botón que acaba de aparecer en el mismo lugar. */
const once = (event: MouseEvent) => {
  if (event.detail < 2) return
  event.preventDefault()
  event.stopPropagation()
}

type Props = {
  p: Prospect
  state: State
  points: number
  weights: Weights
  note: RefObject<HTMLParagraphElement | null>
  draft: string | null
  onDraft: (text: string | null) => void
  title: RefObject<HTMLHeadingElement | null>
  said: string
  onBack: () => void
  onEdit: (text: string) => void
  onApprove: () => void
  onWithdraw: () => void
}
const day = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export function Detail({ p, state, points, weights, title, note, said, draft, onDraft, onBack, onEdit, onApprove, onWithdraw }: Props) {
  const { campaign, today } = state
  const text = state.drafts[p.id]
  const editing = draft !== null
  const reason = stop(p, today)
  const approved = isApproved(state, p.id)
  const problems = text === undefined || reason ? [] : review(draft ?? text, p, campaign, today)
  const full = !approved && approvedIds(state).length >= DAILY_LIMIT
  const rated = rate(p, today)

  return (
    <article className="detail">
      <button type="button" className="ghost back" onClick={onBack}>Volver a las empresas</button>
      <header>
        <div>
          <h2 ref={title} tabIndex={-1}>{p.company}</h2>
          <p className="sub">{p.contact.name}, {p.contact.role}</p>
        </div>
        <p className="points"><strong>{points}</strong> <span>de 100</span></p>
      </header>

      <ul className="factors" aria-label="De dónde sale el puntaje">
        {factorIds.map((f) => (
          <li key={f} className={weights[f] ? '' : 'muted'}>
            <span>{FACTORS[f]}</span>
            <i aria-hidden="true"><i style={{ width: `${rated[f].value * 100}%` }} /></i>
            <b>{rated[f].why}</b>
            <span>Peso: {LEVELS[weights[f]]!.toLowerCase()}</span>
          </li>
        ))}
      </ul>

      <section>
        <h3>Datos que se pueden citar</h3>
        <ul className="facts">
          {p.facts.map((f) => (
            <li key={f.id}>
              <span className="mark">{f.id}</span>
              <div>
                {f.text}
                <span className="sub">{f.source}, {day(f.date)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3>Mensaje</h3>
        {reason && <p className="halt">{reason}.</p>}
        {text === undefined ? (
          <p className="sub">No se redactó un borrador para esta empresa.</p>
        ) : editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              onDraft(null)
              if (draft !== text) onEdit(draft)
              else title.current?.focus({ preventScroll: true })
            }}
          >
            <label>
              Cada dato lleva su cita, como [h1]; lo demás son frases aprobadas
              <textarea autoFocus rows={13} value={draft} onChange={(e) => onDraft(e.target.value)} />
            </label>
            <details>
              <summary>Frases aprobadas</summary>
              <ul>{campaign.phrases.map((f) => <li key={f}>{f}</li>)}</ul>
            </details>
            <Problems list={problems} />
            <div className="acts">
              <button className="primary">Guardar</button>
              <button
                type="button" className="ghost"
                onClick={() => {
                  onDraft(null)
                  requestAnimationFrame(() => title.current?.focus({ preventScroll: true }))
                }}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <>
            <Letter text={text} p={p} state={state} />
            <p role="status" tabIndex={-1} ref={note} className="ok said">{said}</p>
            {!reason && !approved && <Problems list={problems} />}
            {!reason && (
              <div className="acts" onClickCapture={once}>
                {approved ? (
                  <button key="retirar" type="button" className="ghost" onClick={onWithdraw}>Retirar la aprobación</button>
                ) : (
                  problems.length === 0 && <button key="aprobar" type="button" className="primary" disabled={full} onClick={onApprove}>Aprobar</button>
                )}
                <button key="corregir" type="button" className={problems.length ? 'primary' : 'ghost'} onClick={() => onDraft(text)}>Corregir</button>
              </div>
            )}
            {!reason && full && <p className="sub">Ya hay {DAILY_LIMIT} mensajes aprobados hoy. Retira uno o sigue mañana.</p>}
            {approved && <p className="sub">Aprobado por {state.approvals[p.id]!.by}. Si cambias el texto, hay que aprobarlo de nuevo.</p>}
          </>
        )}
      </section>
    </article>
  )
}

const Problems = ({ list }: { list: string[] }) => (
  <div role="status">
    {list.length ? <ul className="problems">{list.map((x) => <li key={x}>{x}</li>)}</ul> : <p><b className="ok">Citas, cifras y fechas en orden.</b> Falta tu lectura: comprueba que cada frase diga lo mismo que su dato.</p>}
  </div>
)

function Letter({ text, p, state }: { text: string; p: Prospect; state: State }) {
  return (
    <div className="letter">
      <p className="sub">Asunto: {state.campaign.subject}</p>
      {text.split(/\n+/).filter(Boolean).map((paragraph, i) => (
        <p key={i}>
          {sentences(paragraph).map((s, k) => {
            const marks = [...s.matchAll(/\[(h\d+)\]/g)].map((m) => m[1]!)
            const wrong = i > 0 && !state.campaign.phrases.includes(s) && review(`Hola, ${p.contact.name.split(' ')[0]}:\n${s}\n${state.campaign.phrases.at(-1)}`, p, state.campaign, state.today).length > 0
            return (
              <span key={k}>
                <span className={wrong ? 'wrong' : marks.length ? 'cited' : ''}>{plain(s)}</span>
                {marks.map((m) => <span className="mark" key={m}>{m}</span>)}{' '}
              </span>
            )
          })}
        </p>
      ))}
    </div>
  )
}

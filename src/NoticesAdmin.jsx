import { useEffect, useState } from 'react'
import { fetchNotices, publishNotice, repeatNotice, turnOffNotice } from './api'

/* LOS AVISOS, DESDE EL PANEL. Angel escribe un título y un texto, y le sale una vez a cada
 * cuenta al abrir la app (ver Notice.jsx y, en el backend, notices.js).
 *
 * TRES COSAS QUE HAY QUE SOSTENER:
 *
 *  · PUBLICAR PIDE CONFIRMACIÓN, y dice a cuánta gente le va a salir. Es un cartel encima
 *    de la app de todos: un toque de más no puede mandarlo. Lo mismo «mostrar de nuevo».
 *  · HAY UNO A LA VEZ. Publicar otro reemplaza al que está saliendo, y la confirmación lo
 *    dice antes de hacerlo.
 *  · LOS TECHOS SON LOS DEL SERVIDOR (80 y 600). Están repetidos acá sólo para que el campo
 *    no deje escribir de más; el que decide es el servidor, que contesta con el motivo.
 *
 * Viaja con el panel (lo importa Dashboard.jsx): lo ve una sola cuenta. */
const TITLE_MAX = 80
const BODY_MAX = 600

export default function NoticesAdmin({ accounts, onSessionExpired }) {
  const [notices, setNotices] = useState(null) // null = todavía no llegaron
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [confirming, setConfirming] = useState(null) // 'publish' | 'repeat' | null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)

  const run = (promise, after) => {
    setBusy(true)
    setError(null)
    setDone(null)
    promise
      .then((d) => { setNotices(d.notices); after?.() })
      .catch((e) => (e?.sessionExpired ? onSessionExpired?.() : setError(e.message)))
      .finally(() => { setBusy(false); setConfirming(null) })
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run(fetchNotices()) }, [])

  const active = notices?.find((n) => n.active) ?? null
  const earlier = (notices ?? []).filter((n) => !n.active).slice(0, 3)
  const ready = title.trim() !== '' && body.trim() !== ''

  return (
    <div className="notices">
      {notices === null && !error && <p className="nothing">Buscando…</p>}

      {notices && !active && <p className="notices-state">Ahora no está saliendo ningún aviso.</p>}
      {active && (
        <div className="notices-now">
          <p className="notices-state">
            <b>Saliendo ahora</b> · lo cerraron {active.seen} de {active.audience}
          </p>
          <p className="notices-title">{active.title}</p>
          <p className="notices-text">{active.body}</p>
          {confirming === 'repeat' ? (
            <div className="notices-confirm">
              <p>Le vuelve a salir a todas las cuentas, también a las que ya lo cerraron.</p>
              <button type="button" className="notices-go" disabled={busy}
                      onClick={() => run(repeatNotice(active.id), () => setDone('Publicado de nuevo.'))}>
                Sí, mostrarlo de nuevo
              </button>
              <button type="button" className="notices-other" onClick={() => setConfirming(null)}>Mejor no</button>
            </div>
          ) : (
            <div className="notices-actions">
              <button type="button" className="notices-other" disabled={busy} onClick={() => setConfirming('repeat')}>
                Mostrar de nuevo a todos
              </button>
              <button type="button" className="notices-other" disabled={busy}
                      onClick={() => run(turnOffNotice(active.id), () => setDone('Apagado: ya no le sale a nadie.'))}>
                Apagar
              </button>
            </div>
          )}
        </div>
      )}

      <form className="notices-form" onSubmit={(e) => { e.preventDefault(); if (ready) setConfirming('publish') }}>
        <label>
          <span>Título</span>
          <input type="text" value={title} maxLength={TITLE_MAX} placeholder="Ej.: Se viene el Mercado"
                 onChange={(e) => { setTitle(e.target.value); setConfirming(null) }} />
        </label>
        <label>
          <span>Texto <i>{body.length} de {BODY_MAX}</i></span>
          <textarea value={body} maxLength={BODY_MAX} rows={4}
                    onChange={(e) => { setBody(e.target.value); setConfirming(null) }} />
        </label>
        {confirming === 'publish' ? (
          <div className="notices-confirm">
            <p>
              Le va a salir una vez a cada una de las {accounts} cuentas, al abrir la app
              {active ? ', y reemplaza al que está saliendo ahora.' : '.'}
            </p>
            <button type="button" className="notices-go" disabled={busy}
                    onClick={() => run(publishNotice({ title, body }), () => { setTitle(''); setBody(''); setDone('Publicado.') })}>
              Sí, publicar
            </button>
            <button type="button" className="notices-other" onClick={() => setConfirming(null)}>Mejor no</button>
          </div>
        ) : (
          <button type="submit" className="notices-go" disabled={!ready || busy}>Publicar aviso</button>
        )}
      </form>

      {/* Siempre en el DOM: una región viva tiene que estar puesta ANTES de lo que hay que leer. */}
      <p className="notices-result" role="status">{error ? '' : done ?? ''}</p>
      {error && <p className="notices-error" role="alert">{error}</p>}

      {earlier.length > 0 && (
        <ul className="notices-earlier">
          {earlier.map((n) => (
            <li key={n.id}>
              <span>{n.title} <i>· lo cerraron {n.seen} de {n.audience}</i></span>
              <button type="button" className="notices-other"
                      onClick={() => { setTitle(n.title); setBody(n.body); setConfirming(null) }}>
                Usar de nuevo
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

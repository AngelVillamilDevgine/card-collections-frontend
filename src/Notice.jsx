import { useEffect, useRef } from 'react'
import { trapFocus, useCloseOnEscape } from './dialog'

/* EL AVISO: un cartel que Angel le manda a todos y que cada cuenta ve una sola vez.
 *
 * Es un diálogo más —Escape, Atrás, el foco adentro— con una diferencia: CERRARLO ES
 * HABERLO VISTO, se cierre como se cierre. Por eso no tiene «Cancelar»: no hay nada que
 * cancelar, y un segundo botón obligaría a decidir cuál de los dos lo marca como leído.
 *
 * El texto llega como texto y se dibuja como texto: los renglones se parten en párrafos y
 * nada se interpreta como HTML. Va en el bundle principal, no aparte: sale al abrir la app,
 * y un cartel que espera una descarga llega tarde o no llega. */
export default function NoticeDialog({ notice, onClose }) {
  const box = useRef(null)
  const prevFocus = useRef(document.activeElement)
  useCloseOnEscape(onClose)
  useEffect(() => trapFocus(box.current, prevFocus.current), [])
  const paragraphs = notice.body.split('\n').map((line) => line.trim()).filter(Boolean)
  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog notice" role="dialog" aria-modal="true" aria-labelledby="notice-title"
           ref={box} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <h3 id="notice-title">{notice.title}</h3>
        {paragraphs.map((text, i) => <p key={i}>{text}</p>)}
        <p className="exits">
          <button data-use="app.notice.close" className="primary" onClick={onClose} autoFocus>Entendido</button>
        </p>
      </div>
    </div>
  )
}

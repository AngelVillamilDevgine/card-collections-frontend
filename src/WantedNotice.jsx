import { useEffect, useRef } from 'react'
import { trapFocus, useCloseOnEscape } from './dialog'
import { formatPrice } from './money'

/* «SE VENDE UNA CARTA QUE TE FALTA» (2026-12-14). Angel: «estaría bueno que de alguna forma el
 * market te avise cuando alguna carta que te falta se está vendiendo, te moleste».
 *
 * Es el cartel que sale al abrir la app, UNA VEZ POR CADA TANDA de publicaciones nuevas: las
 * cartas en venta que a esta persona le faltan, de expansiones que está juntando (la regla está
 * en `wantedOnSale`, en `collections.js`). Lo que ya vio no vuelve a salir, en ningún aparato:
 * mientras sigan en venta quedan en el número del botón «Mercado» y en su pestaña «Me faltan».
 *
 * Es un diálogo más —Escape, Atrás, el foco adentro— y, como el aviso de Angel (`Notice.jsx`),
 * CERRARLO ES HABERLO VISTO, se cierre como se cierre. Los dos botones lo cierran: uno lleva
 * al Mercado y el otro no.
 *
 * `fresh` son las nuevas; `total`, todas las que hay en venta y le faltan. Se listan hasta
 * cinco: el cartel avisa, y la lista entera está a un toque. Va en el bundle principal, por lo
 * mismo que el aviso: sale al abrir la app y no puede esperar una descarga. */
const SHOWN = 5

export default function WantedDialog({ fresh, total, onSee, onClose }) {
  const box = useRef(null)
  const prevFocus = useRef(document.activeElement)
  useCloseOnEscape(onClose)
  useEffect(() => trapFocus(box.current, prevFocus.current), [])
  const one = fresh.length === 1
  /* Con seis o más, cuatro renglones y «y N más»: un «y 1 más» ocuparía el renglón de esa una. */
  const shown = fresh.length > SHOWN ? fresh.slice(0, SHOWN - 1) : fresh
  const more = fresh.length - shown.length
  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog notice wanted" role="dialog" aria-modal="true" aria-labelledby="wanted-title"
           ref={box} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <h3 id="wanted-title">{one ? 'Se vende una carta que te falta' : `Se venden ${fresh.length} cartas que te faltan`}</h3>
        <ul className="wanted-list">
          {shown.map((card) => (
            <li key={card.id}>
              <span className="wanted-card">
                <b>{card.name}</b>
                <span>{card.expansion}</span>
              </span>
              <span className="wanted-price">{formatPrice(card.price)}</span>
            </li>
          ))}
          {more > 0 && <li className="wanted-more">y {more} más</li>}
        </ul>
        {total > fresh.length && (
          <p className="wanted-total">Con las que ya habías visto, son {total} en el Mercado.</p>
        )}
        <p className="exits">
          <button data-use="app.wanted.see" className="primary" onClick={onSee} autoFocus>
            {one ? 'Verla en el Mercado' : 'Verlas en el Mercado'}
          </button>
          <button data-use="app.wanted.later" className="cancel" onClick={onClose}>Ahora no</button>
        </p>
      </div>
    </div>
  )
}

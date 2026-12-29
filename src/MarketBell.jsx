import { Icon } from './Sidebar'
import { MarketIcon } from './MarketIcon'
import { usePopover } from './popover'
import { agoText, wantedPhrase } from './market-badge'
import { formatPrice } from './money'
import { tileOn } from './color'

/* LA CAMPANA DE LA BARRA DE ARRIBA (2026-12-14). Angel: «el template de casablanca tiene el icon
 * de notificaciones y la estética, podrías adaptarlo acá para que esté siempre disponible cada
 * publicación que tiene un faltante».
 *
 * Es la campana de esa plantilla, MEDIDA en el navegador: un ícono de 40 px con el dibujo de 24
 * y un globo de 20 con la cuenta; y un desplegable de 375 px con su título, una raya y un
 * renglón de 72 por aviso —un cuadrito teñido de 36, el título en 14 y un detalle en 12—. Los
 * colores son los nuestros: el globo va en el acento (el de «Te falta») y no en el rojo de
 * allá, que acá quiere decir que algo anda mal.
 *
 * QUÉ LISTA: cada publicación de una carta que a esta persona le falta, de una expansión que
 * está juntando. Es el MISMO cruce del número del botón «Mercado», del check «Me faltan» y de
 * la caja que recibe al entrar al Mercado (`wantedOnSale`; lo arma la app y llega en `items`).
 *
 * COMO EN LA PLANTILLA, NO HAY NADA QUE MARCAR COMO LEÍDO: un renglón existe mientras esa carta
 * siga en venta y siga faltando, y se va solo cuando se vende o cuando la persona la marca en
 * su álbum. El globo es cuántas son AHORA. (Hasta el 2026-12-29 abrirla daba por visto el
 * cartel que salía al abrir la app; ese cartel se fue, y con él el «ya lo vi».)
 *
 * Un renglón lleva a SU publicación y «Ver todas», al Mercado con «Me faltan» puesto. Sin nada que
 * avisar la campana sigue ahí, sin globo, y dice qué va a aparecer.
 *
 * El cuadrito de cada renglón lleva el color de la banda de su expansión, hecho vidrio igual
 * que las bandas (`surface` y `tintBoost` son los del tema, los mismos de la app). Lo arma
 * `tileOn` (color.js), que además lo despega del desplegable: en el tema oscuro, el de una
 * expansión de color muy oscuro se perdía en el fondo.
 *
 * El desplegable es el mismo mecanismo que el de la cuenta (`popover.js`). Va en el bundle
 * principal: la dibujan las tres barras. */
const WIDTH = 375

export default function MarketBell({ items, surface, tintBoost = 1, onOpenListing, onSeeAll }) {
  const { place, open, setOpen, button, popover, pick, onBlur } = usePopover({ width: WIDTH })
  const label = `Avisos. ${wantedPhrase(items.length)}`
  const now = Date.now() / 1000
  const tile = (color) => (color ? tileOn(color, 0.16 * tintBoost, surface) : undefined)
  return (
    <div className="bell-menu" onBlur={onBlur}>
      {/* `title` y `aria-label` dicen lo mismo, como en los otros íconos de la barra. El globo
          no se lee aparte: la cuenta ya está en el rótulo. */}
      <button data-use="bar.bell" type="button" className="topbar-icon bell-button" ref={button}
              aria-label={label} title={label} aria-expanded={open} aria-controls="bell-popover"
              onClick={() => setOpen(!open)}>
        <Icon name="bell" size={24} />
        {items.length > 0 && <b className="bell-badge" aria-hidden="true">{items.length > 99 ? '99+' : items.length}</b>}
      </button>
      {open && (
        <div className="bell-popover" id="bell-popover" role="group" aria-label="Cartas que te faltan, en venta" ref={popover} tabIndex={-1}
             style={{ top: place.top, right: place.right, maxHeight: Math.min(520, place.room) }}>
          <p className="bell-title">Cartas que te faltan, en venta</p>
          {items.length === 0 ? (
            <p className="bell-empty">
              <b>Nada por ahora</b>
              <span>Cuando se venda una carta que te falta, de una expansión que estás juntando, aparece acá.</span>
            </p>
          ) : (
            <>
              <ul className="bell-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <button data-use="bar.bell.item" type="button" className="bell-item" onClick={pick(() => onOpenListing(item.id))}>
                      <span className="bell-tile" style={tile(item.color)} aria-hidden="true"><MarketIcon size={18} /></span>
                      <span className="bell-text">
                        <b>{item.name}</b>
                        <span>{[item.expansion, agoText(item.at, now)].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="bell-price">{formatPrice(item.price)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <button data-use="bar.bell.all" type="button" className="bell-all" onClick={pick(onSeeAll)}>Ver todas en el Mercado</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

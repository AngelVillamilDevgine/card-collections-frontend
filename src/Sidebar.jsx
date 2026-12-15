import { useEffect, useRef } from 'react'
import { trapFocus, useCloseOnEscape } from './dialog'
import { MarketIcon } from './MarketIcon'
import { marketLabel, marketCount } from './market-badge'

/* LA BARRA LATERAL ES LA NAVEGACIÓN: «Inicio», «Mercado», «Panel» (sólo el admin) y, aparte,
 * «Colecciones».
 *
 * De escritorio para arriba (1024 px) está siempre a la vista, a la izquierda. Abajo de eso
 * es un cajón que abre el botón de la barra de arriba, y se cierra con Escape, con Atrás,
 * tocando el telón o eligiendo algo. El visual sale de UKO: fondo blanco, el logo arriba,
 * secciones en versalitas, ítems redondeados con ícono y el activo como píldora teñida.
 *
 * LO DE LA CUENTA NO VA ACÁ desde el 2026-12-09. Angel: «la navbar superior está muy diferente
 * al UKO, ahí se podía cambiar claro oscuro, había un coso a la derecha de perfil con el botón
 * de cerrar sesión (…) y encima en la navbar principal no tiene el Inicio, o sea que es
 * difícil volver al anotador». «Mi perfil», «Cerrar sesión» y el tema se mudaron a la barra
 * de arriba (`AccountActions`), que es donde están en esa plantilla; tenerlos en los dos
 * lados era decir todo dos veces en la misma pantalla. Y entró «Inicio»: con el Mercado o el
 * Panel abiertos, la única vuelta a las cartas era el «Volver» de cada pantalla.
 *
 * «Colecciones» abre el diálogo que elige cuáles se ven en el selector. */

const ICONS = {
  home: (
    <>
      <path d="M3.5 11.5L12 4l8.5 7.5" />
      <path d="M5.5 10v9.5h13V10" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </>
  ),
  panel: (
    <>
      <path d="M5 20v-7M12 20V5M19 20v-10" />
    </>
  ),
  logout: (
    <>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
      <path d="M16 8l4 4-4 4M20 12H9" />
    </>
  ),
  collections: (
    <>
      <rect x="3" y="7" width="13" height="14" rx="2.2" />
      <path d="M8 3h10a3 3 0 0 1 3 3v11" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
    </>
  ),
  moon: (
    <>
      <path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z" />
    </>
  ),
  /* La campana de la barra de arriba (`MarketBell.jsx`). */
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  /* Las dos pantallas de adentro del Panel: el dibujo de su puerta y el de su título. */
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  buttons: (
    <>
      <path d="M14 4.1 12 6" />
      <path d="m5.1 8-2.9-.8" />
      <path d="m6 12-1.9 2" />
      <path d="M7.2 2.2 8 5.1" />
      <path d="M9.04 9.69a.5.5 0 0 1 .65-.65l11 4.5a.5.5 0 0 1-.07.95l-4.35 1.04a1 1 0 0 0-.74.74l-1.04 4.35a.5.5 0 0 1-.95.07z" />
    </>
  ),
}

/* Los comparte la barra de arriba (`AccountActions`): el mismo dibujo en los dos lados. */
export function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  )
}

/* EL DIBUJO DE UNA PANTALLA, UNO SOLO PARA DONDE SE LA OFRECE Y PARA SU TÍTULO (2026-12-10).
   Angel: «estaría bueno que el mismo ícono que tiene una sección en la navbar, por ejemplo el
   kiosquito en Mercado, esté también a la izquierda del título». Para que sea EL MISMO y no uno
   parecido, los dos lados piden el dibujo acá y por nombre: este menú (`home`, `market`,
   `panel`), las puertas del Panel (`users`, `buttons`) y el encabezado (`PageHead`, que recibe
   ese nombre en `icon`). El del Mercado vive en su archivo porque lo usa también la barra de
   abajo del teléfono. */
export function SectionIcon({ section, size = 20 }) {
  return section === 'market' ? <MarketIcon size={size} /> : <Icon name={section} size={size} />
}

/* QUIÉN ES LA CUENTA: el círculo con las iniciales y, al lado, el nombre con el mail debajo.
   Es UNA pieza para el desplegable de la barra de arriba y para el pie de esta barra lateral:
   con dos, el mismo usuario se dibujaba distinto en cada lado. Sin nombre cargado en «Mi
   perfil» va el mail solo, en el renglón del nombre. */
export function AccountWho({ username, name, initials }) {
  return (
    <>
      <span className="account-avatar" aria-hidden="true">{initials}</span>
      <span className="account-id">
        {name && <span className="account-name">{name}</span>}
        <span className={name ? 'account-mail' : 'account-name'}>{username}</span>
      </span>
    </>
  )
}

/* El número del botón del Mercado y cómo se dice en voz alta salen de `market-badge.js`, que
   comparte con el atajo de la barra de abajo del teléfono. */
export default function Sidebar({ open, onClose, returnFocusTo, username, name, initials, isAdmin, homeActive, onHome, panelActive, panelAlert, panelLabel, onPanel, onCollections, marketEnabled, marketActive, marketPending = 0, marketWanted = 0, onMarket }) {
  const box = useRef(null)
  useCloseOnEscape(() => { if (open) onClose() })
  // En el cajón (teléfono) el foco queda adentro mientras está abierto; en escritorio `open` nunca se prende.
  useEffect(() => (open ? trapFocus(box.current, returnFocusTo.current) : undefined), [open, returnFocusTo])

  return (
    <>
      <div className={`sidebar-scrim${open ? ' open' : ''}`} onClick={onClose} aria-hidden="true" />
      <nav className={`sidebar${open ? ' open' : ''}`} aria-label="Menú principal" ref={box}>
        {/* EL LOGO VA ACÁ, como en UKO: de escritorio para arriba la barra de arriba no lo
            lleva, y en el cajón es la misma pieza. Decorativo: el nombre de la página lo dice
            su `h1`. */}
        <div className="sidebar-brand">
          <img src="./logo.png" alt="" width="660" height="168" />
          <button data-use="menu.close" type="button" className="sidebar-close" aria-label="Cerrar el menú" onClick={onClose}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <ul className="sidebar-list">
          {/* «INICIO» son las cartas: lo que hay cuando no está abierto ni el Mercado ni el Panel. */}
          <li>
            <button data-use="menu.home" type="button"
                    className={`sidebar-item${homeActive ? ' active' : ''}`}
                    aria-current={homeActive ? 'page' : undefined}
                    onClick={onHome}>
              <SectionIcon section="home" /><span>Inicio</span>
            </button>
          </li>
          {/* EL MERCADO. Abierto a todos desde el 2026-12-02, con la etiqueta «Beta». Al admin, si
              hay publicaciones esperando su revisión, la etiqueta pasa a ser ese NÚMERO: es lo
              que le avisa sin tener que entrar a mirar. Si el servidor no manda `market` —así
              estuvo mientras se construía— el botón queda apagado con «Pronto». */}
          <li>
            <button data-use="menu.market" type="button"
                    className={`sidebar-item${marketActive ? ' active' : ''}`}
                    aria-current={marketActive ? 'page' : undefined}
                    aria-label={marketLabel(marketEnabled, marketPending, marketWanted)}
                    disabled={!marketEnabled} onClick={onMarket}>
              <SectionIcon section="market" /><span>Mercado</span>
              {!marketEnabled ? <em className="sidebar-soon">Pronto</em>
                : marketCount(marketPending, marketWanted) > 0 ? <em className="sidebar-soon sidebar-count">{marketCount(marketPending, marketWanted)}</em>
                  : <em className="sidebar-soon sidebar-beta">Beta</em>}
            </button>
          </li>
          {isAdmin && (
            <li>
              <button data-use="menu.panel" type="button"
                      className={`sidebar-item${panelActive ? ' active' : ''}${panelAlert ? ' has-alert' : ''}`}
                      aria-label={panelLabel} aria-current={panelActive ? 'page' : undefined}
                      onClick={onPanel}>
                <SectionIcon section="panel" /><span>Panel</span>
              </button>
            </li>
          )}
        </ul>

        {/* Aparte de las pantallas: no lleva a ningún lado, abre el diálogo que elige cuáles
            colecciones se ven en el selector. */}
        <p className="sidebar-label">Ajustes</p>
        <ul className="sidebar-list">
          <li>
            <button data-use="menu.collections" type="button" className="sidebar-item" onClick={onCollections}>
              <Icon name="collections" /><span>Colecciones</span>
            </button>
          </li>
        </ul>

        <div className="sidebar-user">
          <AccountWho username={username} name={name} initials={initials} />
        </div>
      </nav>
    </>
  )
}

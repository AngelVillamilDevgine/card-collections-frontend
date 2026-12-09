import { useEffect, useRef } from 'react'
import { trapFocus, useCloseOnEscape } from './dialog'
import { MarketIcon } from './MarketIcon'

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
}

/* Los comparte la barra de arriba (`AccountActions`): el mismo dibujo en los dos lados. */
export function Icon({ name }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  )
}

/* Cómo se dice el botón del Mercado en voz alta. Lo comparten la barra lateral y el atajo de
   la barra de abajo del teléfono, para que no digan cosas distintas. */
export const marketLabel = (enabled, pending = 0) =>
  !enabled ? 'Mercado, todavía no está disponible'
    : pending > 0 ? `Mercado, en beta. ${pending === 1 ? 'Una publicación espera' : `${pending} publicaciones esperan`} tu revisión`
      : 'Mercado, en beta'

export default function Sidebar({ open, onClose, returnFocusTo, username, isAdmin, homeActive, onHome, panelActive, panelAlert, panelLabel, onPanel, onCollections, marketEnabled, marketActive, marketPending = 0, onMarket }) {
  const box = useRef(null)
  useCloseOnEscape(() => { if (open) onClose() })
  // En el cajón (teléfono) el foco queda adentro mientras está abierto; en escritorio `open` nunca se prende.
  useEffect(() => (open ? trapFocus(box.current, returnFocusTo.current) : undefined), [open, returnFocusTo])

  return (
    <>
      <div className={`sidebar-scrim${open ? ' open' : ''}`} onClick={onClose} aria-hidden="true" />
      <nav className={`sidebar${open ? ' open' : ''}`} aria-label="Menú principal" ref={box}>
        {/* EL LOGO VA ACÁ, como en UKO: de escritorio para arriba la barra de arriba ya no lo
            lleva (ahí va el selector de álbum), y en el cajón es la misma pieza. Decorativo:
            el nombre de la página lo dice el `h1` de la barra de arriba. */}
        <div className="sidebar-brand">
          <img src="./logo.png" alt="" width="660" height="168" />
          <button type="button" className="sidebar-close" aria-label="Cerrar el menú" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <ul className="sidebar-list">
          {/* «INICIO» son las cartas: lo que hay cuando no está abierto ni el Mercado ni el Panel. */}
          <li>
            <button type="button"
                    className={`sidebar-item${homeActive ? ' active' : ''}`}
                    aria-current={homeActive ? 'page' : undefined}
                    onClick={onHome}>
              <Icon name="home" /><span>Inicio</span>
            </button>
          </li>
          {/* EL MERCADO. Abierto a todos desde el 2026-12-02, con la etiqueta «Beta». Al admin, si
              hay publicaciones esperando su revisión, la etiqueta pasa a ser ese NÚMERO: es lo
              que le avisa sin tener que entrar a mirar. Si el servidor no manda `market` —así
              estuvo mientras se construía— el botón queda apagado con «Pronto». */}
          <li>
            <button type="button"
                    className={`sidebar-item${marketActive ? ' active' : ''}`}
                    aria-current={marketActive ? 'page' : undefined}
                    aria-label={marketLabel(marketEnabled, marketPending)}
                    disabled={!marketEnabled} onClick={onMarket}>
              <MarketIcon /><span>Mercado</span>
              {!marketEnabled ? <em className="sidebar-soon">Pronto</em>
                : marketPending > 0 ? <em className="sidebar-soon sidebar-count">{marketPending}</em>
                  : <em className="sidebar-soon sidebar-beta">Beta</em>}
            </button>
          </li>
          {isAdmin && (
            <li>
              <button type="button"
                      className={`sidebar-item${panelActive ? ' active' : ''}${panelAlert ? ' has-alert' : ''}`}
                      aria-label={panelLabel} aria-current={panelActive ? 'page' : undefined}
                      onClick={onPanel}>
                <Icon name="panel" /><span>Panel</span>
              </button>
            </li>
          )}
        </ul>

        {/* Aparte de las pantallas: no lleva a ningún lado, abre el diálogo que elige cuáles
            colecciones se ven en el selector. */}
        <p className="sidebar-label">Ajustes</p>
        <ul className="sidebar-list">
          <li>
            <button type="button" className="sidebar-item" onClick={onCollections}>
              <Icon name="collections" /><span>Colecciones</span>
            </button>
          </li>
        </ul>

        <div className="sidebar-user">
          <span className="sidebar-avatar" aria-hidden="true">{(username ?? '?').slice(0, 1).toUpperCase()}</span>
          <span className="sidebar-username">{username}</span>
        </div>
      </nav>
    </>
  )
}

import { AccountWho, Icon } from './Sidebar'
import { usePopover } from './popover'

/* LO DE LA CUENTA, A LA DERECHA DE LA BARRA DE ARRIBA: el tema, la campana y el círculo de la
 * cuenta.
 *
 * Angel, el 2026-12-09, comparando con la plantilla UKO: «ahí se podía cambiar claro oscuro,
 * había un coso a la derecha de perfil con el botón de cerrar sesión». Son las piezas que esa
 * plantilla lleva arriba a la derecha. Hasta ese día vivían en la barra lateral.
 *
 * SE VEN COMO LAS DE ESA PLANTILLA, medidas en el proyecto de Casablanca (tercera vuelta del
 * mismo día; Angel: «estoy viendo la que está en el proyecto de casablanca y nada que ver»):
 * el tema es un ícono suelto de 40 px, sin borde; la cuenta, un círculo LLENO de 35 px con las
 * iniciales, adentro de un aro fino; y el desplegable trae el círculo, EL NOMBRE y el mail
 * debajo, una raya, y los dos renglones de texto, sin íconos.
 *
 * LA CAMPANA (`bell`, 2026-12-14) va entre el tema y la cuenta, que es donde está en esa
 * plantilla. La arma la app (`MarketBell.jsx`) y acá sólo se le da su lugar: quien no puede
 * usar el Mercado no la recibe.
 *
 * EL NOMBRE ES EL DE «MI PERFIL» (`name`), si lo cargó — Angel: «cuando despliego el chip, si
 * tengo nombre cargado debería aparecer ahí». Sin nombre va el mail solo. Lo arma la app con
 * `identity.js`, junto con las iniciales.
 *
 * Va en el bundle principal, como la barra: la dibujan el inicio, el Mercado y el Panel.
 *
 * EL DESPLEGABLE es el de `popover.js`, el mismo de la campana: fijo, con las coordenadas de su
 * botón, y con su propio Escape. Ahí está el porqué de cada cosa. */
export default function AccountActions({ username, name = '', initials = '?', theme, onToggleTheme, onProfile, onLogout, loggingOut = false, bell = null }) {
  const { place, open, setOpen, button, popover, pick, onBlur } = usePopover()
  const dark = theme === 'dark'

  return (
    <>
      {/* El dibujo es el del tema al que se va: la luna para pasar al oscuro, el sol para
          volver. El rótulo dice lo que hace, así que no lleva además un estado. */}
      {/* `title` y `aria-label` dicen LO MISMO a propósito: el primero es la pista para quien
          pasa el mouse por un botón sin texto, y con dos frases distintas un lector de
          pantalla lee las dos. */}
      <button data-use="bar.theme" type="button" className="topbar-icon" onClick={onToggleTheme}
              aria-label={dark ? 'Cambiar al tema claro' : 'Cambiar al tema oscuro'}
              title={dark ? 'Cambiar al tema claro' : 'Cambiar al tema oscuro'}>
        <Icon name={dark ? 'sun' : 'moon'} size={24} />
      </button>
      {bell}
      <div className="account-menu" onBlur={onBlur}>
        <button data-use="bar.account" type="button" className="account-button" ref={button}
                aria-label="Tu cuenta" title="Tu cuenta" aria-expanded={open} aria-controls="account-popover"
                onClick={() => setOpen(!open)}>
          <span className="account-avatar" aria-hidden="true">{initials}</span>
        </button>
        {open && (
          <div className="account-popover" id="account-popover" role="group" aria-label="Tu cuenta" ref={popover}
               style={{ top: place.top, right: place.right }}>
            <div className="account-who">
              <AccountWho username={username} name={name} initials={initials} />
            </div>
            <button data-use="bar.account.profile" type="button" className="account-item" onClick={pick(onProfile)}>Mi perfil</button>
            <button data-use="bar.account.logout" type="button" className="account-item" onClick={pick(onLogout)} disabled={loggingOut}>
              {loggingOut ? 'Saliendo…' : 'Cerrar sesión'}
            </button>
          </div>
        )}
      </div>
    </>
  )
}

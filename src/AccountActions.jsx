import { useEffect, useRef, useState } from 'react'
import { AccountWho, Icon } from './Sidebar'

/* LO DE LA CUENTA, A LA DERECHA DE LA BARRA DE ARRIBA: el tema y el círculo de la cuenta.
 *
 * Angel, el 2026-12-09, comparando con la plantilla UKO: «ahí se podía cambiar claro oscuro,
 * había un coso a la derecha de perfil con el botón de cerrar sesión». Son las dos piezas que
 * esa plantilla lleva arriba a la derecha. Hasta ese día vivían en la barra lateral.
 *
 * SE VEN COMO LAS DE ESA PLANTILLA, medidas en el proyecto de Casablanca (tercera vuelta del
 * mismo día; Angel: «estoy viendo la que está en el proyecto de casablanca y nada que ver»):
 * el tema es un ícono suelto de 40 px, sin borde; la cuenta, un círculo LLENO de 35 px con las
 * iniciales, adentro de un aro fino; y el desplegable trae el círculo, EL NOMBRE y el mail
 * debajo, una raya, y los dos renglones de texto, sin íconos.
 *
 * EL NOMBRE ES EL DE «MI PERFIL» (`name`), si lo cargó — Angel: «cuando despliego el chip, si
 * tengo nombre cargado debería aparecer ahí». Sin nombre va el mail solo. Lo arma la app con
 * `identity.js`, junto con las iniciales.
 *
 * Va en el bundle principal, como la barra: la dibujan el inicio, el Mercado y el Panel.
 *
 * EL DESPLEGABLE VA CON `position: fixed` y las coordenadas del botón, no `absolute` adentro
 * de la barra: en el Mercado y el Panel la barra lleva `overflow: hidden` (es lo que le
 * reserva el lugar de la barra de scroll, ver `.full-page > .topbar`) y lo recortaría. Fijo
 * no lo recorta nadie. A cambio no acompaña a la página si se mueve, así que cualquier scroll
 * o cambio de tamaño lo cierra. POR ESO LA BARRA NO PUEDE LLEVAR `backdrop-filter` (la de la
 * plantilla lo lleva): un filtro en un ancestro lo vuelve el bloque contenedor de lo fijo, y
 * el desplegable volvería a quedar recortado.
 *
 * NO ES UN DIÁLOGO de los de la app (no entra en `isDialogOpen`, no empuja historial ni frena
 * el scroll): es un desplegable. Pero su Escape tiene que ser SUYO — el Panel, el Mercado y
 * los diálogos escuchan Escape en `window`, y sin frenarlo un Escape cerraba el desplegable
 * Y la pantalla de atrás. Se escucha en la fase de captura y se corta ahí. */
export default function AccountActions({ username, name = '', initials = '?', theme, onToggleTheme, onProfile, onLogout, loggingOut = false }) {
  /* Abierto es «sé dónde va»: `place` guarda las coordenadas, o null si está cerrado. Se miden
     en el mismo click que lo abre —debajo del botón y terminando donde termina él— y no en un
     efecto: midiendo después, el primer dibujo salía sin lugar, había que esconderlo, y el
     foco que se le manda al abrir no entra en algo escondido (falló así en la prueba con
     clicks). */
  const [place, setPlace] = useState(null)
  const open = place !== null
  const button = useRef(null)
  const popover = useRef(null)
  const dark = theme === 'dark'
  const setOpen = (next) => {
    if (!next) { setPlace(null); return }
    const r = button.current.getBoundingClientRect()
    setPlace({ top: Math.round(r.bottom + 8), right: Math.max(8, Math.round(document.documentElement.clientWidth - r.right)) })
  }

  useEffect(() => {
    if (!open) return undefined
    /* El foco entra al desplegable: así Escape y Tab salen de adentro, también en los
       navegadores que no enfocan un botón al clickearlo (Safari). */
    popover.current?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
    const onPointerDown = (e) => {
      if (popover.current?.contains(e.target) || button.current?.contains(e.target)) return
      setOpen(false)
    }
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      button.current?.focus()
    }
    const dismiss = () => setOpen(false)
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('popstate', dismiss)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('popstate', dismiss)
    }
  }, [open])

  /* Elegir algo: el foco vuelve al botón ANTES de abrir lo que sigue. «Mi perfil» es un
     diálogo, y un diálogo devuelve el foco, al cerrarse, a quien lo tenía cuando se abrió: si
     fuera el renglón del desplegable —que ya no existe— el foco se caería al `body`. */
  const pick = (action) => () => {
    button.current?.focus()
    setOpen(false)
    action?.()
  }
  /* Si el foco se va con Tab a otra cosa, se cierra. Sólo cuando hay un destino: un `blur`
     sin destino es un click en algo que no toma foco (o un botón, en Safari), y cerrar ahí
     desmontaría el renglón antes de que le llegue su click. */
  const onBlur = (e) => {
    const to = e.relatedTarget
    if (to && !popover.current?.contains(to) && !button.current?.contains(to)) setOpen(false)
  }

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

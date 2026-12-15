import { useEffect, useRef, useState } from 'react'

/* LOS DESPLEGABLES DE LA BARRA DE ARRIBA: el de la cuenta (`AccountActions`) y el de la campana
 * (`MarketBell`). Es UN mecanismo para los dos — nació adentro del de la cuenta y se mudó acá
 * el 2026-12-14, cuando llegó la campana: copiado, eran cuarenta renglones de oyentes dos veces.
 *
 * VAN CON `position: fixed` y las coordenadas del botón, no `absolute` adentro de la barra: en
 * el Mercado y el Panel la barra lleva `overflow: hidden` (es lo que le reserva el lugar de la
 * barra de scroll, ver `.full-page > .topbar`) y lo recortaría. Fijo no lo recorta nadie. A
 * cambio no acompaña a la página si se mueve, así que cualquier scroll o cambio de tamaño lo
 * cierra. POR ESO LA BARRA NO PUEDE LLEVAR `backdrop-filter` (la de la plantilla lo lleva): un
 * filtro en un ancestro lo vuelve el bloque contenedor de lo fijo, y el desplegable volvería a
 * quedar recortado.
 *
 * NO SON DIÁLOGOS de los de la app (no entran en `isDialogOpen`, no empujan historial ni frenan
 * el scroll). Pero su Escape tiene que ser SUYO — el Panel, el Mercado y los diálogos escuchan
 * Escape en `window`, y sin frenarlo un Escape cerraba el desplegable Y la pantalla de atrás.
 * Se escucha en la fase de captura y se corta ahí. */

/* DÓNDE VA: 8 px debajo del botón y terminando donde termina él. Si dice su ancho y con ese
   ancho se saldría por la izquierda —en un teléfono la campana tiene el tema y la cuenta a su
   derecha—, se corre lo justo. Nunca a menos de `margin` de un borde. Es pura para poder
   probarla: en qué ancho se sale no se ve mirando una sola pantalla. */
export function placeBelow(rect, viewportWidth, width = 0, margin = 8) {
  const aligned = Math.max(margin, Math.round(viewportWidth - rect.right))
  const fits = width ? Math.max(margin, viewportWidth - width - margin) : aligned
  return { top: Math.round(rect.bottom + 8), right: Math.min(aligned, fits) }
}

/* `width`: el ancho que va a tener el desplegable, si es fijo (el de la campana); el de la
   cuenta mide lo que su contenido y no lo dice. Como mucho, la pantalla menos 8 px por lado,
   que es también el tope de su hoja. */
export function usePopover({ width = 0 } = {}) {
  /* Abierto es «sé dónde va»: `place` guarda las coordenadas, o null si está cerrado. Se miden
     en el mismo click que lo abre y no en un efecto: midiendo después, el primer dibujo salía
     sin lugar, había que esconderlo, y el foco que se le manda al abrir no entra en algo
     escondido (falló así en la prueba con clicks). `room` es el alto que queda hasta el borde
     de abajo, para el que tiene una lista que puede ser larga. */
  const [place, setPlace] = useState(null)
  const open = place !== null
  const button = useRef(null)
  const popover = useRef(null)
  const setOpen = (next) => {
    if (!next) { setPlace(null); return }
    const viewport = document.documentElement.clientWidth
    const at = placeBelow(button.current.getBoundingClientRect(), viewport, width ? Math.min(width, viewport - 16) : 0)
    setPlace({ ...at, room: Math.max(200, window.innerHeight - at.top - 16) })
  }

  useEffect(() => {
    if (!open) return undefined
    /* El foco entra al desplegable: así Escape y Tab salen de adentro, también en los
       navegadores que no enfocan un botón al clickearlo (Safari). Si no tiene ningún botón
       —la campana sin nada que avisar—, a la caja. */
    const first = popover.current?.querySelector('button:not(:disabled)') ?? popover.current
    first?.focus({ preventScroll: true })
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
    /* El scroll de la PÁGINA lo cierra; el de su propia lista, no. Los `scroll` no burbujean,
       pero en captura pasan todos por `window`. */
    const onScroll = (e) => {
      if (popover.current?.contains(e.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('popstate', dismiss)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScroll, true)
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

  return { place, open, setOpen, button, popover, pick, onBlur }
}

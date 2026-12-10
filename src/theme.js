/* EL TEMA DE LA APP: claro u oscuro (2026-12-03). Lo pidió Angel mirando el panel —que era lo
 * único oscuro— al lado de las barras blancas: «habría que diferenciar tema claro de tema
 * oscuro», con la plantilla UKO de referencia.
 *
 * El tema es UN atributo en <html> (`data-theme="dark"`); sin él, todo es el claro de siempre.
 * Los colores viven en la hoja (`:root[data-theme="dark"]` en styles.css y su par del panel en
 * dashboard.css): acá sólo se decide cuál va y se lo recuerda.
 *
 * ES DE ESTE APARATO, como qué álbum estás mirando: va en `localStorage` y no en la cuenta. Y
 * el claro NO se guarda —se borra la clave—, así «nunca eligió» y «eligió claro» son lo mismo y
 * el día que cambie el tema por omisión no hay nada que migrar.
 *
 * `public/early.js` pone el atributo antes de que se pinte nada (este módulo llega con el
 * bundle, un segundo después): usa la MISMA clave, y como un script clásico no puede importar
 * de acá, lo ata `test/pages.test.js`. */
export const THEME_STORAGE_KEY = 'dbz-cromeros-tema'

/* La superficie de cada tema (`--white` en styles.css). Los tintes que se calculan en JavaScript
   —las bandas, el «te falta N»— se mezclan contra ella: los colores vienen del catálogo en
   caliente, así que no pueden ser variables de la hoja. */
export const SURFACE = { light: '#ffffff', dark: '#16273f' }

/* El color de la barra del sistema en el teléfono (`<meta name="theme-color">`). */
const SYSTEM_BAR = { light: '#f4a11d', dark: '#101d33' }

export function readTheme() {
  try { return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return
  if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark')
  else document.documentElement.removeAttribute('data-theme')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', SYSTEM_BAR[theme] ?? SYSTEM_BAR.light)
}

/* EL TEMA NUEVO SE ABRE EN CÍRCULO DESDE SU BOTÓN (2026-12-10). Angel: «el tema claro/oscuro
 * transiciona muy rápido, si transicionara desde el ícono hacia el resto de la pantalla sería
 * genial». Hasta ese día era un cambio seco.
 *
 * Es una transición de vista del navegador (`document.startViewTransition`): saca una foto de
 * la pantalla con el tema viejo, corre `apply` —que cambia el tema—, saca la del nuevo y las
 * deja una encima de la otra. Acá se recorta la NUEVA con un círculo que crece desde el botón
 * hasta la esquina más lejana. No hay que dibujar nada dos veces ni tocar la hoja de colores.
 *
 * TRES CASOS EN LOS QUE EL TEMA CAMBIA EN EL ACTO, como antes: el navegador no tiene esa API
 * (los Android viejos que esta app se toma en serio), la persona pidió «reducir movimiento»
 * —que para algunos no es un gusto sino mareo—, o no se sabe de dónde sale el círculo.
 *
 * `apply` TIENE QUE DEJAR LA PANTALLA CAMBIADA ANTES DE VOLVER: lo que no esté pintado cuando
 * vuelve queda en la foto vieja. Por eso quien llama aplica el estado de React con `flushSync`.
 *
 * LA CLASE `theme-switching` va en <html> lo que dura: apaga las otras transiciones de la hoja
 * (si no, adentro del círculo los textos seguían cambiando de color un cuarto de segundo, a
 * destiempo) y le saca a las dos fotos el fundido que el navegador les pone solo. Se saca al
 * terminar, termine como termine.
 *
 * `env` está para poder probarlo sin navegador. */
export const THEME_REVEAL_MS = 520

/* Hasta dónde tiene que crecer el círculo para tapar la pantalla entera: la distancia del botón
   a la esquina más lejana. Con menos queda un gajo del tema viejo hasta que la transición
   termina de golpe. */
export const revealRadius = (x, y, width, height) => Math.hypot(Math.max(x, width - x), Math.max(y, height - y))

let latest = null // la última transición de tema que se arrancó, mientras corre

export function revealTheme(apply, origin, env = globalThis) {
  const doc = env.document
  const reduced = env.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!origin || reduced || typeof doc?.startViewTransition !== 'function') { apply(); return null }
  const root = doc.documentElement
  const { x, y } = origin
  const radius = revealRadius(x, y, env.innerWidth, env.innerHeight)
  root.classList.add('theme-switching')
  /* Si el navegador saltea la transición (la pestaña no se ve, o llega otra encima) igual llama
     a `apply`: el tema cambia siempre, y lo único que se pierde es el dibujo. */
  const transition = doc.startViewTransition(apply)
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: THEME_REVEAL_MS, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
    )
  }).catch(() => { /* salteada: no hay nada que animar */ })
  /* Con dos toques seguidos el navegador termina de golpe la primera transición al arrancar la
     segunda: la clase la saca sólo la ÚLTIMA, o la que sigue corriendo se quedaría sin ella. */
  latest = transition
  const done = () => {
    if (latest !== transition) return
    latest = null
    root.classList.remove('theme-switching')
  }
  transition.finished.then(done, done)
  return transition
}

export function saveTheme(theme) {
  try {
    if (theme === 'dark') localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    else localStorage.removeItem(THEME_STORAGE_KEY)
  } catch { /* modo privado: el tema vale hasta recargar */ }
}

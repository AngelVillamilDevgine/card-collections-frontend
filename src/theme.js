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

export function saveTheme(theme) {
  try {
    if (theme === 'dark') localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    else localStorage.removeItem(THEME_STORAGE_KEY)
  } catch { /* modo privado: el tema vale hasta recargar */ }
}

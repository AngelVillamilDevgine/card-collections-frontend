/* EL RUTEO ENTERO. Son treinta líneas y no una biblioteca a propósito: la app es un solo
   bundle, así que una ruta acá no es un archivo que bajar — es nada más qué dice la
   dirección sobre lo que estás mirando.
 *
 * Hay tres, y cada una es un archivo HTML de verdad en `dist/`:
 *
 *   /             index.html      la landing. NO carga el bundle: es un documento suelto.
 *   /login        login.html      el formulario de entrada.
 *   /collection   collection.html las cartas.
 *
 * Son archivos planos y no carpetas, y eso está medido: Cloudflare Pages sirve
 * `collection.html` en `/collection`, redirige `/collection.html` ahí con un 308, y a una
 * carpeta le AGREGA la barra final con otro 308. Con archivos planos no hay ninguna
 * redirección, y además `./assets/…` resuelve desde `/collection` a `/assets/…`, que es
 * justo donde Vite los pone — o sea que el `base: './'` sigue andando sin tocar nada.
 *
 * LA URL SIGUE AL ESTADO, NO AL REVÉS, y es la decisión que hace que esto no pueda romper
 * nada. `App.jsx` decide qué dibujar exactamente igual que antes —por `account`, no por la
 * dirección— y lo único que hace este módulo es dejar la barra de direcciones diciendo la
 * verdad. Al revés habría que reescribir el árbol de decisión de la app, que es donde
 * viven los tres estados de carga que costaron sus bugs.
 *
 * Y SIEMPRE `replaceState`, NUNCA `pushState`. Con push, entrar dejaba `/login` en el
 * historial: el Atrás siguiente volvía ahí, el efecto veía que hay sesión y te empujaba de
 * vuelta a `/collection` — el botón Atrás preso, que es el mismo bug que el `#panel`
 * existe para evitar. Reemplazando, después de entrar el Atrás te lleva a la landing, que
 * es de donde viniste. */

export const LOGIN = '/login'
export const COLLECTION = '/collection'
export const LANDING = '/'

/* Y UNA CUARTA DIRECCIÓN, que no es un archivo: `/p?n=12`, UNA PUBLICACIÓN DEL MERCADO
 * (2026-12-02). Angel compartió lo que tenía en la barra mirando una publicación
 * —`/collection#mercado/p/1`— y la vista previa de WhatsApp salió genérica. No tiene arreglo
 * con esa forma: lo que va después del `#` nunca viaja al servidor, así que el robot que arma
 * la vista previa pide `/collection` y no puede saber de qué publicación se trata. Y copiar la
 * dirección de la barra es lo que hace cualquiera.
 *
 * Así que mientras se mira una publicación la barra dice `/p?n=12`, que el servidor SÍ lee: la
 * atiende una función de Pages (`functions/p/index.js`) que contesta la tarjeta con la foto, y
 * a quien la abre lo manda a `/collection#mercado/p/12`. O sea que esa dirección nunca CARGA
 * la app: sólo la app, ya andando, la pone en la barra con `replaceState`.
 *
 * SIGUE SIENDO «LA URL SIGUE AL ESTADO». Todo el ruteo de adentro —el panel, el Mercado y sus
 * vistas— se sigue decidiendo por el hash; lo único nuevo son dos traducciones, y las dos
 * pasan por acá:
 *
 *   · `routeHash()` — LEER: `/p?n=12` vale por `#mercado/p/12`. Nadie más lee `location.hash`.
 *   · `hrefFor(hash)` — ESCRIBIR: `#mercado/p/12` se escribe `/p?n=12`, y cualquier otro hash
 *     se escribe sobre `/collection`. Nadie más le pasa una dirección a `pushState`.
 *
 * VA CON `?n=` Y NO COMO `/p/12` (que fue la primera forma del enlace y la función sigue
 * atendiendo): como la app no se recarga, esa dirección pasa a ser la del DOCUMENTO, y contra
 * ella se resuelve todo lo relativo —`./logo.png`, las fotos de los catálogos, el manifest—.
 * Desde `/p/12` eso sería `/p/logo.png`; desde `/p?n=12` sigue siendo la raíz, igual que desde
 * `/collection`. Con un solo tramo de ruta no hay nada que auditar, ni hoy ni cuando alguien
 * agregue una imagen. */
export const LISTING = '/p'
const LISTING_ID = /^[1-9]\d{0,9}$/

/* Y DESDE EL 2026-12-02 SON DOS LAS DIRECCIONES QUE SE COMPARTEN, con la misma forma y por la
 * misma función: una publicación y EL CATÁLOGO DE UN VENDEDOR (Angel: «que cada vendedor tenga
 * su propio compartir catálogo»).
 *
 *   una publicación        /p?n=12   ⇄   #mercado/p/12
 *   lo de un vendedor      /p?v=7    ⇄   #mercado/v/7
 *
 * Es UN solo tramo de ruta para las dos, por lo mismo de arriba: lo relativo se sigue
 * resolviendo contra la raíz. `SHARED` dice qué parámetro de la dirección le toca a cada vista
 * del hash; el orden importa sólo si llegaran los dos juntos (`/p?n=12&v=7`): gana la publicación. */
const SHARED = { p: 'n', v: 'v' }
const SHARED_HASH = /^#mercado\/(p|v)\/([1-9]\d{0,9})$/
const withoutHtml = (pathname) => pathname.replace(/\.html$/, '')

/* EL HASH QUE MANDA, venga escrito como venga. Un hash de verdad gana siempre: `/p?n=12#panel`
   no debería existir, pero si aparece es el panel. */
export function routeHash(loc = location) {
  if (loc.hash) return loc.hash
  if (loc.pathname !== LISTING) return ''
  const query = new URLSearchParams(loc.search)
  for (const [view, param] of Object.entries(SHARED)) {
    const id = query.get(param)
    if (LISTING_ID.test(id ?? '')) return `#mercado/${view}/${id}`
  }
  return ''
}

/* LA DIRECCIÓN QUE LE CORRESPONDE A UN HASH, para dársela a `pushState` o `replaceState`.
   Devuelve SIEMPRE una ruta entera, nunca un `#algo` suelto: suelto se resuelve contra la
   dirección de ahora, y desde `/p?n=12` un `#panel` daría `/p?n=12#panel` — el panel en
   pantalla y, al recargar, la publicación.

   En la pantalla de entrada no se traduce: quien llegó por un enlace sin tener sesión queda en
   `/login#mercado/p/12`, que es la verdad, y al entrar pasa a `/p?n=12`. */
export function hrefFor(hash, loc = location) {
  const shared = SHARED_HASH.exec(hash)
  if (shared && withoutHtml(loc.pathname) !== LOGIN) return `${LISTING}?${SHARED[shared[1]]}=${shared[2]}`
  return (loc.pathname === LISTING ? COLLECTION : loc.pathname + loc.search) + hash
}

/* La dirección que le corresponde a un estado. `undefined` es «todavía no sé si hay
   sesión» y ahí no se toca nada: mover la URL antes de saberlo haría parpadear `/login`
   en cada carga de alguien que sí tiene sesión. */
export function pathFor(account, guestMarket = false) {
  if (account === undefined) return null
  /* SIN SESIÓN HAY DOS PANTALLAS desde el 2026-12-02: el formulario de entrada y el Mercado,
     que se puede mirar sin cuenta. Mirando el Mercado la dirección es la de siempre
     (`/collection#mercado`, o `/p?n=12` en una publicación): es lo que hace que quien abre un
     enlace compartido vea la publicación y pueda, a su vez, copiar la barra y pasarla. */
  return account || guestMarket ? COLLECTION : LOGIN
}

/* ¿La barra dice la pantalla de entrada? Sin sesión, es lo que separa las dos pantallas cuando
   la dirección nombra al Mercado: en `/login#mercado/p/12` va el formulario —ahí queda quien
   tocó «Entrar», y a quien se le venció la sesión— y en cualquier otra, el Mercado. */
export const atLogin = (loc = location) => withoutHtml(loc.pathname) === LOGIN

/* DEL MERCADO AL FORMULARIO, sin sesión: «Entrar» y «Crear cuenta». Lleva el hash, que es lo
   que hace que al entrar se caiga en la MISMA publicación, y `?new=1` para abrir el formulario
   en modo «crear» (lo lee `Login` al montarse, igual que cuando lo manda la landing).

   EMPUJA una entrada, y es la única excepción al «siempre `replaceState`» de arriba: acá no se
   está corrigiendo la barra, es la persona la que abre otra pantalla, y Atrás tiene que volver a
   la publicación que estaba mirando — reemplazando, Atrás la sacaba del sitio. */
export const loginHref = (signup, loc = location) => LOGIN + (signup ? '?new=1' : '') + routeHash(loc)
export function openLogin(signup) {
  history.pushState({ dbzGuestLogin: true }, '', loginHref(signup))
}

/* POR QUÉ CAMINO LLEGÓ AL FORMULARIO esta carga de página (2026-12-14). Lo manda el alta y el
   servidor lo guarda en `usuario.signup_from`, para que el panel pueda partir los registros:
   los que vienen del botón de la landing siguen el embudo, y los demás van aparte. Tres
   respuestas: el botón de la landing con el que se llegó (el `?f=`, de la lista cerrada que le
   pasa `Login`), `market` si se vino mirando el Mercado sin cuenta —el llamador a entrar
   conserva el hash de lo que se miraba—, y `direct` para todo lo demás. Son los nombres de
   `SIGNUP_PATHS` (backend/src/signup.js); lo que no esté ahí, el servidor no lo guarda. */
export function signupArrival(search, hash, landingButtons) {
  let f = null
  try { f = new URLSearchParams(search).get('f') } catch { /* una query que no se puede leer */ }
  if (landingButtons.has(f)) return f
  return String(hash).startsWith('#mercado') ? 'market' : 'direct'
}

/* …Y AL ENTRAR, ESA ENTRADA SE DESHACE. Si no, quedaban dos seguidas de la misma publicación
   —la de antes de tocar «Entrar» y la del formulario, ya convertida— y el primer Atrás no hacía
   nada en pantalla. Antes de volver, a la entrada del formulario se le deja la dirección que le
   corresponde con sesión y se le saca la marca: si alguien llega a ella con Adelante, la barra
   no puede decir `/login` con la publicación a la vista.

   Devuelve si la entrada era nuestra: sólo entonces hay un `popstate` que esperar. */
export function undoOpenLogin() {
  if (!history.state?.dbzGuestLogin) return false
  history.replaceState(null, '', pathToSync(COLLECTION) ?? COLLECTION)
  history.back()
  return true
}

/* Deja la dirección en `path`.
 *
 * EL HASH SE CONSERVA Y LA QUERY NO, y las dos mitades tienen su motivo.
 *
 * El hash importa: `#panel` vive ahí, así que arrastrarlo es lo que impide que cambiar de
 * pantalla cierre el panel solo.
 *
 * La query se tira porque la única que existe es `?new=1`, que la landing usa para abrir
 * el formulario en modo «crear cuenta» y que `Login` consume una sola vez al montarse.
 * Conservándola —que es lo que hacía la primera versión— quedaba pegada para siempre: al
 * entrar te dejaba en `/collection?new=1`, y sobre todo al SALIR te devolvía a
 * `/login?new=1`, o sea al formulario de crear una cuenta nueva a alguien que acaba de
 * cerrar la suya. Lo agarró la prueba con clicks, no el compilador. */
/* Lo que hay que escribir en la barra para ese estado, o `null` si ya está bien. Es la cuenta
   sola, sin tocar nada, para poder probarla. */
export function pathToSync(path, loc = location) {
  if (!path) return null
  const hash = routeHash(loc)
  const here = loc.pathname + loc.search + loc.hash
  /* Con sesión y mirando una publicación, la dirección es la de la publicación — también
     cuando se llegó con `/collection#mercado/p/12`, que es a donde manda el enlace compartido. */
  if (path === COLLECTION && SHARED_HASH.test(hash)) {
    const want = hrefFor(hash, { pathname: COLLECTION, search: '' })
    return want === here ? null : want
  }
  if (withoutHtml(loc.pathname) === path) return null
  /* `hash` y no `loc.hash`: al que se le vence la sesión mirando `/p?n=12` hay que dejarlo en
     `/login#mercado/p/12`, para que al volver a entrar caiga en esa publicación. */
  return path + hash
}

export function syncPath(path) {
  const want = pathToSync(path)
  if (want) history.replaceState(history.state, '', want)
}

/* Deja la barra diciendo la verdad sobre lo que se está mirando AHORA. Es la red para lo que
   cambia el hash sin pasar por `hrefFor`: el enlace de saltar (`href="#cartas"`), una
   dirección escrita a mano, una entrada vieja del historial. Lo normal es que no haga nada. */
export function settleUrl(loc = location) {
  const want = hrefFor(routeHash(loc), loc)
  if (want !== loc.pathname + loc.search + loc.hash) history.replaceState(history.state, '', want)
}

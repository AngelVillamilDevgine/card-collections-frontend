/* CUÁNTO SE USA CADA BOTÓN (2026-12-10).
 *
 * Angel: «¿vos podés poner en cada botón un contador de cuántas veces se usa, para saber cuáles
 * son los más usados y cuáles los menos usados? De manera global, con un patrón de diseño que
 * favorezca el código».
 *
 * EL PATRÓN: CADA BOTÓN DICE CÓMO SE LLAMA Y UN SOLO OYENTE LOS CUENTA A TODOS.
 *
 *   <button data-use="home.export" onClick={openExport}>Exportar</button>
 *
 * Eso es todo lo que hace falta para contar un botón nuevo: un atributo. No hay que envolver el
 * `onClick`, ni importar nada, ni acordarse de llamar a una función: hay UN oyente de clicks
 * para todo el documento (`startUseTracking`, que arranca `main.jsx`), que mira si lo que se
 * tocó está adentro de algo con `data-use` y le suma uno. Es delegación de eventos, lo mismo
 * que hace React con sus propios manejadores.
 *
 * Por qué así y no un `<Button>` propio o un `track()` adentro de cada manejador:
 *   · un manejador que se olvida de llamar a `track()` no avisa; un botón sin `data-use` lo
 *     encuentra un test (`test/uses.test.js` recorre todos los `<button` del código);
 *   · el nombre queda a la vista en el JSX, al lado del botón, y se busca con un grep;
 *   · contar no puede romper lo que el botón hace: el oyente corre aparte, en la fase de
 *     captura, y cuenta aunque el manejador del botón frene el evento.
 *
 * El nombre es `zona.botón` (hasta cuatro tramos, en minúscula): `home.export`,
 * `market.listing.share`. Cómo se le dice a cada uno en el panel está en `use-labels.js`.
 *
 * LAS CARTAS NO SE CUENTAN: marcar cartas ya se mide en el panel («Movieron cartas»), y son
 * miles de botones iguales. Tampoco lo que no es un botón (un desplegable, un campo).
 *
 * LOS TOQUES VIAJAN DE A TANDAS, no de a uno: se juntan en memoria y salen juntos a los
 * `USE_FLUSH_MS` del primero, o cuando la página se va o se esconde. Un toque de botón no es
 * un dato que haya que cuidar —si una tanda se pierde, se perdió una estadística—, así que
 * todo lo de acá falla callado y nunca toca la sesión ni le muestra nada a nadie.
 *
 * SÓLO VIAJA CON SESIÓN: la ruta la pide, y así el servidor puede decir cuántas PERSONAS usan
 * cada botón. Lo que se toca sin sesión (la pantalla de entrada, el Mercado de invitado) se
 * guarda en memoria y viaja sólo si esa persona entra en esa misma visita. */
import { sendUses, token } from './api.js'

export const USE_FLUSH_MS = 20000
/* Cuántos nombres distintos lleva una tanda como mucho. El servidor descarta ENTERA una tanda
   de más de 60 (`MAX_USE_KEYS`, en el backend): acá se parte antes de llegar. */
export const USE_BATCH_KEYS = 40

/* El nombre del botón que se tocó: el de lo más cercano con `data-use`, hacia arriba. Así
   cuenta también el toque que cae en el ícono o en el texto de adentro. */
export const useKeyOf = (target) => target?.closest?.('[data-use]')?.getAttribute('data-use') || null

/* El contador, sin navegador: lo que se toca entra por `count`, y sale por `send(counts,
   token)`, que devuelve una promesa. Si la promesa se RECHAZA es que el pedido no salió (no hay
   red): esos toques vuelven a la tanda siguiente. Si se cumple, el servidor contestó algo
   —aunque sea un error— y no se insiste. */
export function createUseTracker({ send, getToken, flushMs = USE_FLUSH_MS, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let counts = new Map()
  /* De quién son los toques de esta tanda: el token que había cuando se juntaron. Sin sesión
     es null, y la tanda pasa a ser de quien entre. */
  let owner = null
  let timer = null

  const stopTimer = () => { if (timer !== null) { clearTimer(timer); timer = null } }

  const giveBack = (entries, sessionToken) => {
    /* Mientras viajaba cambió la cuenta: esos toques son de otro y se pierden. */
    if (owner && owner !== sessionToken) return
    owner = sessionToken
    for (const [key, times] of entries) counts.set(key, (counts.get(key) ?? 0) + times)
  }

  const dispatch = (entries, sessionToken) => {
    const trips = []
    for (let i = 0; i < entries.length; i += USE_BATCH_KEYS) {
      const chunk = entries.slice(i, i + USE_BATCH_KEYS)
      let sent
      try { sent = Promise.resolve(send(Object.fromEntries(chunk), sessionToken)) } catch (e) { sent = Promise.reject(e) }
      trips.push(sent.then(() => {}, () => giveBack(chunk, sessionToken)))
    }
    return Promise.all(trips).then(() => {})
  }

  /* Devuelve una promesa que se cumple cuando lo que salió terminó de viajar, haya llegado o
     no: es para quien necesita esperarlo (salir de la cuenta). Nunca se rechaza. */
  function flush() {
    stopTimer()
    if (!owner) owner = getToken() || null
    /* Sin sesión no viaja nada: queda guardado, por si la persona entra. */
    if (!owner || counts.size === 0) return Promise.resolve()
    const entries = [...counts]
    const sessionToken = owner
    counts = new Map()
    owner = null
    return dispatch(entries, sessionToken)
  }

  function count(key) {
    const now = getToken() || null
    /* Cambió la cuenta (salió, o entró otra): lo juntado es de la anterior y sale con SU
       token. Si ya no sirve, el servidor lo rechaza y se pierde, que es lo correcto: nunca los
       toques de uno a la cuenta de otro. */
    if (owner && now !== owner) flush()
    if (!owner) owner = now
    counts.set(key, (counts.get(key) ?? 0) + 1)
    if (owner && counts.size >= USE_BATCH_KEYS) { flush(); return }
    if (timer === null) timer = setTimer(flush, flushMs)
  }

  return { count, flush, pending: () => new Map(counts) }
}

let active = null // el contador que arrancó `startUseTracking`

/* Lo juntado, YA, y la promesa de que terminó de viajar. Lo llama «Cerrar sesión» ANTES de
   borrar la sesión: después el token no sirve, así que los últimos toques —el de salir
   incluido— se perderían siempre, y «Cerrar sesión» figuraría como un botón que no usa nadie. */
export const flushUses = () => active?.flush() ?? Promise.resolve()

/* Arranca el oyente. Una sola vez, desde `main.jsx`, fuera de React: no depende de qué esté
   montado, y el modo estricto no lo registra dos veces. */
export function startUseTracking(env = globalThis) {
  const doc = env.document
  if (!doc?.addEventListener) return null
  const tracker = createUseTracker({ send: sendUses, getToken: token })
  active = tracker
  /* En CAPTURA: corre antes que los manejadores de la app, así un botón cuyo manejador frena
     el evento o desmonta el botón cuenta igual. Un botón apagado no dispara `click`. */
  doc.addEventListener('click', (ev) => {
    const key = useKeyOf(ev.target)
    if (key) tracker.count(key)
  }, true)
  /* Yéndose la página no hay «después»: lo juntado sale ahí, con `keepalive` (ver `sendUses`).
     Las dos señales, porque en un teléfono cerrar la app no siempre dispara `pagehide`. */
  env.addEventListener?.('pagehide', () => tracker.flush())
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') tracker.flush() })
  return tracker
}

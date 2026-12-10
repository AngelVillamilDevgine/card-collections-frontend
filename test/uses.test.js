/* EL CONTADOR DE BOTONES (uses.js y use-labels.js).
 *
 * Tres cosas que no se ven compilando ni mirando la pantalla:
 *   · el contador: qué junta, cuándo sale, con el token de quién, y qué pasa cuando no hay red;
 *   · que NINGÚN botón se quede sin nombre: un botón sin `data-use` no rompe nada, simplemente
 *     no se cuenta nunca, y en el panel no aparece ni en cero;
 *   · que la lista de nombres del panel y los `data-use` del código digan lo mismo. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createUseTracker, startUseTracking, flushUses, useKeyOf, USE_BATCH_KEYS, USE_FLUSH_MS } from '../src/uses.js'
import { USE_LABELS, USE_ZONES, ADMIN_USES, rankUses, zoneOf } from '../src/use-labels.js'
import { sendUses, TOKEN_STORAGE_KEY } from '../src/api.js'
import { COLLECTIONS } from '../src/collections.js'

const SRC = new URL('../src/', import.meta.url)
const read = (name) => readFileSync(new URL(name, SRC), 'utf8')
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

/* Un contador con todo de mentira: el reloj se dispara a mano y lo que «viaja» queda anotado. */
function rig({ token = 'tok-ana', failing = false } = {}) {
  const state = { token, failing, sent: [], timers: [] }
  const tracker = createUseTracker({
    getToken: () => state.token,
    send: (counts, sessionToken) => {
      state.sent.push({ counts, token: sessionToken })
      return state.failing ? Promise.reject(new Error('sin red')) : Promise.resolve(true)
    },
    setTimer: (fn, ms) => { state.timers.push({ fn, ms }); return state.timers.length },
    clearTimer: (id) => { if (state.timers[id - 1]) state.timers[id - 1].cleared = true },
  })
  /* Dispara el reloj que esté armado, como si hubiera pasado el plazo. */
  state.fire = () => { const t = state.timers.findLast((x) => !x.cleared && !x.fired); if (t) { t.fired = true; t.fn() } }
  state.armed = () => state.timers.filter((x) => !x.cleared && !x.fired).length
  return { tracker, state }
}

// ---------------------------------------------------------------- el contador

test('los toques se juntan y viajan en UNA tanda, a los veinte segundos del primero', async () => {
  const { tracker, state } = rig()
  tracker.count('home.export')
  tracker.count('home.export')
  tracker.count('home.filter.missing')
  assert.equal(state.sent.length, 0, 'un toque no es un pedido')
  assert.equal(state.armed(), 1, 'un solo reloj por tanda, no uno por toque')
  assert.equal(state.timers[0].ms, USE_FLUSH_MS)
  assert.equal(USE_FLUSH_MS, 20000)
  state.fire()
  await tick()
  assert.deepEqual(state.sent, [{ counts: { 'home.export': 2, 'home.filter.missing': 1 }, token: 'tok-ana' }])
  assert.equal(tracker.pending().size, 0)
  /* La tanda siguiente arranca de cero y con su propio reloj. */
  tracker.count('home.bulk')
  assert.equal(state.armed(), 1)
  state.fire()
  await tick()
  assert.deepEqual(state.sent[1].counts, { 'home.bulk': 1 })
})

test('sin toques no sale ningún pedido', async () => {
  const { tracker, state } = rig()
  await tracker.flush()
  assert.equal(state.sent.length, 0)
})

test('sin sesión no viaja nada; si la persona entra, lo que tocó sale con su cuenta', async () => {
  const { tracker, state } = rig({ token: null })
  tracker.count('market.join.login')
  tracker.count('login.submit')
  state.fire()
  await tick()
  assert.equal(state.sent.length, 0, 'viajó una tanda sin sesión')
  assert.equal(tracker.pending().size, 2, 'lo tocado sin sesión se perdió antes de saber si entraba')
  state.token = 'tok-ana'
  tracker.count('home.export')
  await tracker.flush()
  assert.deepEqual(state.sent, [{ counts: { 'market.join.login': 1, 'login.submit': 1, 'home.export': 1 }, token: 'tok-ana' }])
})

test('si cambia la cuenta, lo juntado sale con el token de quien lo tocó', async () => {
  const { tracker, state } = rig({ token: 'tok-ana' })
  tracker.count('home.export')
  state.token = 'tok-beto'
  tracker.count('home.bulk')
  await tick()
  assert.deepEqual(state.sent, [{ counts: { 'home.export': 1 }, token: 'tok-ana' }], 'los toques de una cuenta fueron a parar a otra')
  await tracker.flush()
  assert.deepEqual(state.sent[1], { counts: { 'home.bulk': 1 }, token: 'tok-beto' })
})

test('al salir de la cuenta, lo juntado no pasa a quien entre después', async () => {
  const { tracker, state } = rig({ token: 'tok-ana' })
  tracker.count('home.export')
  state.token = null
  tracker.count('login.submit')
  await tick()
  assert.deepEqual(state.sent, [{ counts: { 'home.export': 1 }, token: 'tok-ana' }])
  state.token = 'tok-beto'
  await tracker.flush()
  assert.deepEqual(state.sent[1], { counts: { 'login.submit': 1 }, token: 'tok-beto' })
})

test('si el pedido no sale, los toques vuelven a la tanda siguiente; si el servidor contesta, no se insiste', async () => {
  const { tracker, state } = rig({ failing: true })
  tracker.count('home.export')
  tracker.count('home.export')
  await tracker.flush()
  assert.equal(state.sent.length, 1)
  assert.deepEqual([...tracker.pending()], [['home.export', 2]], 'un bache de red se comió los toques')
  /* No reintenta sola en bucle: espera al próximo toque o a que la página se vaya. */
  assert.equal(state.armed(), 0)
  state.failing = false
  tracker.count('home.bulk')
  await tracker.flush()
  assert.deepEqual(state.sent[1], { counts: { 'home.export': 2, 'home.bulk': 1 }, token: 'tok-ana' })
  assert.equal(tracker.pending().size, 0)
  await tracker.flush()
  assert.equal(state.sent.length, 2, 'se mandó dos veces lo mismo')
})

test('lo que no salió no se le pasa a otra cuenta', async () => {
  const { tracker, state } = rig({ failing: true })
  tracker.count('home.export')
  const trip = tracker.flush()
  state.token = 'tok-beto'
  tracker.count('home.bulk') // beto ya está juntando lo suyo cuando falla lo de ana
  await trip
  state.failing = false
  await tracker.flush()
  assert.deepEqual(state.sent.at(-1), { counts: { 'home.bulk': 1 }, token: 'tok-beto' })
})

test('una tanda nunca lleva más nombres de los que el servidor acepta', async () => {
  /* El servidor descarta ENTERA una tanda de más de 60 nombres. Sin sesión se junta sin tope
     (nadie puede mandarlo todavía): al entrar tiene que salir en pedazos. */
  assert.ok(USE_BATCH_KEYS <= 60)
  const { tracker, state } = rig({ token: null })
  for (let i = 0; i < 95; i++) tracker.count(`zona.boton-${i}`)
  state.token = 'tok-ana'
  await tracker.flush()
  assert.equal(state.sent.length, 3)
  for (const trip of state.sent) assert.ok(Object.keys(trip.counts).length <= USE_BATCH_KEYS)
  assert.equal(state.sent.flatMap((trip) => Object.keys(trip.counts)).length, 95, 'se perdió algún nombre al partir')
  /* Con sesión, al llegar al tope sale sola sin esperar al reloj. */
  const other = rig()
  for (let i = 0; i < USE_BATCH_KEYS; i++) other.tracker.count(`zona.boton-${i}`)
  await tick()
  assert.equal(other.state.sent.length, 1)
})

test('`flush` no se rechaza nunca, falle lo que falle', async () => {
  const { tracker } = rig({ failing: true })
  tracker.count('home.export')
  await assert.doesNotReject(tracker.flush())
  const throwing = createUseTracker({ getToken: () => 't', send: () => { throw new Error('boom') }, setTimer: () => 1, clearTimer: () => {} })
  throwing.count('home.export')
  await assert.doesNotReject(throwing.flush())
  assert.equal(throwing.pending().get('home.export'), 1)
})

// ---------------------------------------------------------------- el oyente

test('el nombre es el de lo más cercano con data-use, hacia arriba', () => {
  const button = { getAttribute: (name) => (name === 'data-use' ? 'home.export' : null) }
  const icon = { closest: (selector) => (selector === '[data-use]' ? button : null) } // el svg de adentro
  assert.equal(useKeyOf(icon), 'home.export')
  assert.equal(useKeyOf({ closest: () => null }), null, 'una carta no tiene nombre: no se cuenta')
  assert.equal(useKeyOf(null), null)
  assert.equal(useKeyOf({}), null) // un nodo de texto no tiene `closest`
})

test('un solo oyente, en captura, y lo juntado sale cuando la página se va o se esconde', async () => {
  const listeners = { doc: {}, win: {} }
  const calls = []
  const realFetch = globalThis.fetch
  const realStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: (key) => (key === TOKEN_STORAGE_KEY ? 'tok-ana' : null), setItem() {}, removeItem() {} }
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, status: 204 } }
  try {
    const doc = {
      visibilityState: 'visible',
      addEventListener: (type, fn, capture) => { listeners.doc[type] = { fn, capture } },
    }
    const env = { document: doc, addEventListener: (type, fn) => { listeners.win[type] = { fn } } }
    const tracker = startUseTracking(env)
    assert.ok(tracker)
    assert.deepEqual(Object.keys(listeners.doc).sort(), ['click', 'visibilitychange'])
    assert.equal(listeners.doc.click.capture, true, 'el oyente no va en captura: un manejador que frena el evento lo dejaría sin contar')
    const target = (key) => ({ closest: () => (key ? { getAttribute: () => key } : null) })
    listeners.doc.click.fn({ target: target('home.export') })
    listeners.doc.click.fn({ target: target(null) }) // una carta
    listeners.doc.click.fn({ target: target('home.export') })
    assert.deepEqual([...tracker.pending()], [['home.export', 2]])
    listeners.win.pagehide.fn()
    await tick()
    assert.equal(calls.length, 1)
    assert.deepEqual(JSON.parse(calls[0].options.body), { 'home.export': 2 })
    /* Esconderse también: en un teléfono cerrar la app no siempre dispara `pagehide`. */
    listeners.doc.click.fn({ target: target('home.bulk') })
    listeners.doc.visibilitychange.fn() // sigue visible: no es irse
    await tick()
    assert.equal(calls.length, 1)
    doc.visibilityState = 'hidden'
    listeners.doc.visibilitychange.fn()
    await tick()
    assert.equal(calls.length, 2)
    /* `flushUses` es lo que llama «Cerrar sesión» antes de borrar la sesión. */
    listeners.doc.click.fn({ target: target('bar.account.logout') })
    await flushUses()
    assert.deepEqual(JSON.parse(calls[2].options.body), { 'bar.account.logout': 1 })
  } finally {
    globalThis.fetch = realFetch
    globalThis.localStorage = realStorage
  }
  assert.equal(startUseTracking({}), null, 'sin documento no hay nada que escuchar')
})

test('la tanda viaja con keepalive y con el token que se le pasa, y un 401 no toca la sesión', async () => {
  const calls = []
  const removed = []
  const realFetch = globalThis.fetch
  const realStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: () => 'tok-de-ahora', setItem() {}, removeItem: (key) => removed.push(key) }
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: false, status: 401, json: async () => ({ sesion: true }) } }
  try {
    assert.equal(await sendUses({ 'home.export': 3 }, 'tok-de-antes'), true, 'un 401 se trató como un pedido que no salió: se reintentaría para siempre')
    const { url, options } = calls[0]
    assert.match(url, /\/api\/uses$/)
    assert.equal(options.method, 'POST')
    assert.equal(options.keepalive, true)
    assert.equal(options.headers.Authorization, 'Bearer tok-de-antes', 'salió con el token de ahora y no con el de quien tocó')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(options.body), { 'home.export': 3 })
    assert.deepEqual(removed, [], 'un 401 de una estadística borró la sesión')
    /* Sin red, la promesa se rechaza: es la señal para guardar los toques. */
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch') }
    await assert.rejects(sendUses({ 'home.export': 1 }, 'tok'))
  } finally {
    globalThis.fetch = realFetch
    globalThis.localStorage = realStorage
  }
})

test('main.jsx arranca el oyente y salir de la cuenta espera la última tanda', () => {
  const main = read('main.jsx')
  assert.match(main, /import \{ startUseTracking \} from '\.\/uses'/)
  assert.match(main, /^startUseTracking\(\)$/m)
  const app = read('App.jsx')
  const logout = app.slice(app.indexOf('async function handleLogout()'), app.indexOf('await logout()'))
  assert.match(logout, /const usesSent = flushUses\(\)/)
  assert.match(logout, /Promise\.all\(\[flushing, usesSent\]\)/, 'la sesión se borra sin esperar la tanda: «Cerrar sesión» no se contaría nunca')
})

// ---------------------------------------------------------------- los nombres

/* Las etiquetas de apertura de un archivo: `<button …>` y `<a …>`, saltando lo que va adentro
   de llaves y de comillas (un `onClick={() => a > b}` no termina la etiqueta). */
function openTags(source, tag) {
  const tags = []
  const re = new RegExp(`<${tag}(?=[\\s>])`, 'g')
  let m
  while ((m = re.exec(source))) {
    let depth = 0, quote = null, end = -1
    for (let i = m.index + tag.length + 1; i < source.length; i++) {
      const ch = source[i]
      if (quote) { if (ch === quote) quote = null; continue }
      if (depth === 0 && (ch === '"' || ch === "'")) { quote = ch; continue }
      if (ch === '{') depth++
      else if (ch === '}') depth--
      else if (ch === '>' && depth === 0 && source[i - 1] !== '=') { end = i; break }
    }
    tags.push({ text: source.slice(m.index, end + 1), line: source.slice(0, m.index).split('\n').length })
  }
  return tags
}

const JSX_FILES = readdirSync(SRC).filter((name) => name.endsWith('.jsx')).sort()

/* LO QUE NO LLEVA NOMBRE, A PROPÓSITO. Si un botón nuevo tiene que quedar afuera, se anota acá
   con su motivo: sin eso, el test de abajo lo marca. */
const ADMIN_ONLY_FILES = ['Dashboard.jsx', 'NoticesAdmin.jsx'] // el panel: sólo lo ve el admin, y sus toques no cuentan
const UNNAMED = [
  { file: 'App.jsx', tag: 'button', has: 'className={`card ', why: 'una carta: marcar cartas ya se mide en el panel («Movieron cartas»)' },
  { file: 'App.jsx', tag: 'a', has: 'className="skip"', why: 'el enlace de saltar a las cartas, que es de accesibilidad' },
]

/* UN BOTÓN QUE DIBUJA UN COMPONENTE COMPARTIDO: el enlace de volver del encabezado de cada
   pantalla (`PageHead`, 2026-12-10). Su nombre no puede estar escrito en el componente —es uno
   por pantalla—: le llega por la prop `backUse`, y lo que se revisa es cada lugar que lo usa. */
const PASSED = { file: 'PageHead.jsx', component: 'PageHead', prop: 'backUse', handler: 'onBack' }
/* Un <PageHead> con enlace de volver y SIN nombre, a propósito. */
const UNNAMED_HEADS = [
  { file: 'App.jsx', has: 'onBack={backToPanelNumbers}', why: 'la cáscara del panel mientras su pedazo viaja: es del panel, y sus botones no se cuentan' },
]

/* Y OTRO: los botones del selector de vista (`Segmented`, 2026-12-10), que es el mismo riel en
   las colecciones del inicio, las pestañas del Mercado y los períodos del Panel. El nombre de
   cada uno es un PREFIJO que pasa la pantalla (`use="home.album."`) más el id de la opción. Sin
   `use` no llevan nombre: es lo que hace el Panel, cuyos botones no se cuentan. */
const SEGMENTED = { file: 'Segmented.jsx', component: 'Segmented', prop: 'use', attr: ' data-use={use ? `${use}${option.id}` : undefined}' }

/* El valor de `data-use` de una etiqueta: `{ literal }`, `{ prefix }` (una plantilla, hasta su
   primer `${`) o `{ passed }` (el de un componente compartido, que lo recibe por prop: dice
   cuál); null si no lo tiene. */
function useOf(tagText, file) {
  const literal = tagText.match(/\sdata-use="([^"]*)"/)
  if (literal) return { literal: literal[1] }
  const template = tagText.match(/\sdata-use=\{`([^`$]*)\$\{/)
  if (template) return { prefix: template[1] }
  if (file === PASSED.file && tagText.includes(` data-use={${PASSED.prop}}`)) return { passed: PASSED.component }
  if (file === SEGMENTED.file && tagText.includes(SEGMENTED.attr)) return { passed: SEGMENTED.component }
  return /\sdata-use=/.test(tagText) ? { odd: true } : null
}

const DECLARED = JSX_FILES.flatMap((file) => {
  const source = read(file)
  return ['button', 'a'].flatMap((tag) => openTags(source, tag).map((t) => ({ file, tag, ...t, use: useOf(t.text, file) })))
})
/* Cada <PageHead> del código: si lleva enlace de volver, y con qué nombre. */
const HEADS = JSX_FILES.flatMap((file) => openTags(read(file), PASSED.component).map((t) => ({
  file, ...t,
  back: t.text.includes(` ${PASSED.handler}=`),
  use: t.text.match(new RegExp(`\\s${PASSED.prop}="([^"]*)"`))?.[1] ?? null,
  oddUse: new RegExp(`\\s${PASSED.prop}=\\{`).test(t.text),
})))
/* Cada <Segmented> del código, y con qué prefijo nombra a sus botones. */
const SWITCHES = JSX_FILES.flatMap((file) => openTags(read(file), SEGMENTED.component).map((t) => ({
  file, ...t,
  use: t.text.match(new RegExp(`\\s${SEGMENTED.prop}="([^"]*)"`))?.[1] ?? null,
  oddUse: new RegExp(`\\s${SEGMENTED.prop}=\\{`).test(t.text),
})))

test('NINGÚN botón sin nombre: cada <button> y cada <a> del código declara su data-use', () => {
  assert.ok(DECLARED.length > 120, 'no se encontraron los botones: ¿cambió cómo se los busca?')
  const unnamed = DECLARED.filter((t) => !t.use && !ADMIN_ONLY_FILES.includes(t.file)
    && !UNNAMED.some((u) => u.file === t.file && u.tag === t.tag && t.text.includes(u.has)))
  assert.deepEqual(unnamed.map((t) => `${t.file}:${t.line}`), [],
    'hay botones sin `data-use`: no se van a contar nunca. Ponerles nombre (y su renglón en use-labels.js) o anotarlos en UNNAMED con el motivo')
  /* Las excepciones siguen existiendo: una que ya no señala nada es una puerta abierta. */
  for (const u of UNNAMED) {
    const hits = DECLARED.filter((t) => t.file === u.file && t.tag === u.tag && t.text.includes(u.has))
    assert.equal(hits.length, 1, `la excepción «${u.why}» ya no señala exactamente una etiqueta`)
    assert.equal(hits[0].use, null, `«${u.why}» está anotada como sin nombre y tiene uno`)
  }
  /* El panel no lleva nombres: si alguno aparece ahí, o es un error o hay que sacar el archivo
     de la lista. */
  assert.deepEqual(DECLARED.filter((t) => ADMIN_ONLY_FILES.includes(t.file) && t.use).map((t) => `${t.file}:${t.line}`), [])
  assert.deepEqual(DECLARED.filter((t) => t.use?.odd).map((t) => `${t.file}:${t.line}`), [], 'un data-use que no es ni un texto ni una plantilla')
})

test('el enlace de volver de cada pantalla lleva su nombre: lo dibuja PageHead y se lo pasa quien lo usa', () => {
  assert.equal(DECLARED.filter((t) => t.use?.passed === PASSED.component).length, 1, 'PageHead dibuja UN botón con el nombre que le pasan')
  assert.ok(HEADS.length >= 4, 'no encontré los <PageHead> del código')
  assert.deepEqual(HEADS.filter((h) => h.oddUse).map((h) => `${h.file}:${h.line}`), [], `${PASSED.prop} tiene que ser un texto: si no, este test no lo puede leer`)
  const exempt = (h) => ADMIN_ONLY_FILES.includes(h.file) || UNNAMED_HEADS.some((u) => u.file === h.file && h.text.includes(u.has))
  const backs = HEADS.filter((h) => h.back)
  assert.ok(backs.some((h) => !exempt(h)), 'no encontré ningún enlace de volver fuera del panel')
  assert.deepEqual(backs.filter((h) => !exempt(h) && !h.use).map((h) => `${h.file}:${h.line}`), [],
    `un <PageHead> con enlace de volver y sin ${PASSED.prop}: ese botón no se va a contar nunca`)
  assert.deepEqual(HEADS.filter((h) => exempt(h) && h.use).map((h) => `${h.file}:${h.line}`), [], 'el panel no lleva nombres')
  assert.deepEqual(HEADS.filter((h) => h.use && !h.back).map((h) => `${h.file}:${h.line}`), [], 'un nombre para un enlace de volver que no se dibuja')
  for (const u of UNNAMED_HEADS)
    assert.equal(HEADS.filter((h) => h.file === u.file && h.text.includes(u.has)).length, 1, `la excepción «${u.why}» ya no señala exactamente un <PageHead>`)
})

test('los botones del selector de vista llevan su nombre: los dibuja Segmented, con el prefijo que le pasa cada pantalla', () => {
  assert.equal(DECLARED.filter((t) => t.use?.passed === SEGMENTED.component).length, 1, 'Segmented dibuja UN botón por opción, con el nombre armado del prefijo que le pasan')
  assert.ok(SWITCHES.length >= 3, 'no encontré los <Segmented> del código')
  assert.deepEqual(SWITCHES.filter((s) => s.oddUse).map((s) => `${s.file}:${s.line}`), [], `${SEGMENTED.prop} tiene que ser un texto: si no, este test no lo puede leer`)
  const counted = SWITCHES.filter((s) => !ADMIN_ONLY_FILES.includes(s.file))
  assert.ok(counted.length >= 2, 'no encontré ningún selector de vista fuera del panel')
  assert.deepEqual(counted.filter((s) => !s.use).map((s) => `${s.file}:${s.line}`), [],
    `un <Segmented> sin ${SEGMENTED.prop}: sus botones no se van a contar nunca`)
  assert.deepEqual(SWITCHES.filter((s) => ADMIN_ONLY_FILES.includes(s.file) && s.use).map((s) => `${s.file}:${s.line}`), [], 'el panel no lleva nombres')
  /* El prefijo termina en punto y tiene la forma de un nombre: `home.album.` + el id. */
  for (const s of counted) assert.match(s.use, /^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*){0,2}\.$/, `${s.file}:${s.line}`)
  /* Y los dos de hoy son los de siempre: cambiarlos deja huérfano lo que ya se contó. */
  assert.deepEqual(counted.map((s) => s.use).sort(), ['home.album.', 'market.tab.'])
})

test('data-use va sólo en botones y enlaces: en otra cosa no lo encontraría el test de arriba', () => {
  for (const file of JSX_FILES) {
    const inSource = (read(file).match(/\sdata-use=/g) ?? []).length
    const inTags = DECLARED.filter((t) => t.file === file && t.use).length
    assert.equal(inSource, inTags, `${file}: hay un data-use fuera de un <button> o un <a>`)
  }
})

test('la lista de nombres del panel y el código dicen lo mismo, en las dos direcciones', () => {
  const literals = new Set([...DECLARED.filter((t) => t.use?.literal).map((t) => t.use.literal), ...HEADS.filter((h) => h.use).map((h) => h.use)])
  const prefixes = [...new Set([...DECLARED.filter((t) => t.use?.prefix).map((t) => t.use.prefix), ...SWITCHES.filter((s) => s.use).map((s) => s.use)])]
  const labelled = Object.keys(USE_LABELS)
  /* Del código a la lista: sin su renglón, el botón se muestra con el nombre crudo y nunca
     aparece entre los que nadie tocó. */
  assert.deepEqual([...literals].filter((key) => !(key in USE_LABELS)), [], 'botones del código sin su renglón en use-labels.js')
  for (const prefix of prefixes) {
    assert.ok(labelled.some((key) => key.startsWith(prefix)), `ningún renglón de use-labels.js empieza con «${prefix}»`)
  }
  /* De la lista al código: un renglón que ya no usa ningún botón figuraría para siempre como
     «nadie lo toca». */
  const orphan = labelled.filter((key) => !literals.has(key) && !prefixes.some((prefix) => key.startsWith(prefix)))
  assert.deepEqual(orphan, [], 'renglones de use-labels.js que ya no corresponden a ningún botón')
  /* Las plantillas terminan en punto: `home.filter.${f.id}`, no `home.filter${…}`. */
  for (const prefix of prefixes) assert.match(prefix, /\.$/)
})

test('cada nombre tiene la forma que el servidor acepta, y una zona con su rótulo', () => {
  /* La misma expresión que `USE_KEY` en el backend (src/uses.js): no se puede importar de un
     repo al otro. Un nombre que no la cumple se descarta allá sin avisar. */
  const SERVER_SHAPE = /^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*){1,3}$/
  for (const key of Object.keys(USE_LABELS)) {
    assert.match(key, SERVER_SHAPE, `«${key}» no tiene la forma que acepta el servidor`)
    assert.ok(key.length <= 40, `«${key}» no entra en la columna (40)`)
    assert.ok(zoneOf(key) in USE_ZONES, `la zona de «${key}» no tiene rótulo`)
    assert.ok(USE_LABELS[key].trim().length > 2)
  }
  /* Los literales del código también, por si alguno no está en la lista. */
  for (const t of DECLARED.filter((x) => x.use?.literal)) assert.match(t.use.literal, SERVER_SHAPE, `${t.file}:${t.line}`)
  for (const zone of Object.keys(USE_ZONES)) {
    assert.ok(Object.keys(USE_LABELS).some((key) => zoneOf(key) === zone), `la zona «${zone}» no tiene ningún botón`)
  }
  /* Un álbum nuevo aparece solo. */
  for (const c of COLLECTIONS) assert.equal(USE_LABELS[`home.album.${c.id}`], `Álbum: ${c.name}`)
  for (const key of ADMIN_USES) assert.ok(key in USE_LABELS, `«${key}» está como sólo-admin y no existe`)
})

// ---------------------------------------------------------------- el ranking

test('el ranking: primero lo que mandó el servidor, en su orden, y detrás los que nadie tocó', () => {
  const labels = { 'a.uno': 'Uno', 'a.dos': 'Dos', 'b.tres': 'Tres', 'b.admin': 'Sólo admin' }
  const adminOnly = new Set(['b.admin'])
  const rows = rankUses([['b.tres', 9, 4], ['x.viejo', 5, 2], ['a.uno', 1, 1]], { labels, adminOnly })
  assert.deepEqual(rows.map((r) => [r.key, r.times, r.people]), [['b.tres', 9, 4], ['x.viejo', 5, 2], ['a.uno', 1, 1], ['a.dos', 0, 0]])
  assert.deepEqual(rows.map((r) => r.label), ['Tres', 'x.viejo', 'Uno', 'Dos'], 'un nombre que la lista no conoce se muestra crudo, no se esconde')
  assert.deepEqual(rows.map((r) => r.zone), ['b', 'x', 'a', 'a'])
  assert.deepEqual(rows.map((r) => r.known), [true, false, true, true])
  /* Lo que sólo ve el admin no figura como «nadie lo toca»; pero si llegó del servidor, se ve. */
  assert.ok(!rows.some((r) => r.key === 'b.admin'))
  assert.equal(rankUses([['b.admin', 2, 1]], { labels, adminOnly }).filter((r) => r.key === 'b.admin').length, 1)
  /* Ninguno repetido. */
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length)
})

test('sin ningún toque, el ranking es la lista entera en cero (menos lo del admin)', () => {
  const rows = rankUses([])
  assert.equal(rows.length, Object.keys(USE_LABELS).length - ADMIN_USES.size)
  assert.ok(rows.every((r) => r.times === 0 && r.people === 0 && r.known))
  assert.deepEqual(rankUses(undefined).length, rows.length)
})

test('el panel tiene la pantalla «Botones» en su propia dirección, y la pide aparte', () => {
  const app = read('App.jsx')
  assert.match(app, /buttons: '#panel\/buttons'/)
  assert.match(app, /const PANEL_TITLES = \{ numbers: 'Los números', users: 'Usuarios', buttons: 'Botones' \}/)
  const api = read('api.js')
  assert.match(api, /export const fetchButtonUses = \(\) => request\('\/admin\/uses'\)/)
  /* La lista de nombres viaja con el panel, no con la app: la importa sólo él. */
  for (const file of [...JSX_FILES, 'main.jsx', 'uses.js', 'api.js']) {
    if (file === 'Dashboard.jsx') continue
    assert.doesNotMatch(read(file), /from '\.\/use-labels/, `${file} importa la lista de nombres: se iría al bundle principal`)
  }
  assert.match(read('Dashboard.jsx'), /from '\.\/use-labels'/)
})

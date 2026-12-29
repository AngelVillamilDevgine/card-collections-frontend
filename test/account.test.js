/* LA CUENTA SE ARMA A MANO EN `fetchAccount()`, y cada campo nuevo de /api/yo hay que dejarlo
   pasar ahí. Dos veces falló en silencio: `salud` nunca llegó —el punto rojo del botón
   «Panel», el aviso de la copia de la base, no se encendió ni un día desde que existe— y
   `mustChange` tampoco llegaba. Este test es de comportamiento: llama a la función de
   verdad con un `fetch` falso, no lee el código. */
import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.window = { matchMedia: () => ({ matches: false }) }
globalThis.localStorage = { getItem: () => 'test-token', setItem() {}, removeItem() {} }
let reply
globalThis.fetch = async () =>
  new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } })

const { fetchAccount, login, signup } = await import('../src/api.js')

test('la cuenta trae la salud del admin: sin eso el punto rojo no se enciende nunca', async () => {
  reply = { usuario: 'angel', admin: true, salud: { respaldo: { hace: 4000, valor: {} } } }
  const account = await fetchAccount()
  assert.deepEqual(account.health, reply.salud)
})

test('la cuenta trae la marca de clave provisoria', async () => {
  reply = { usuario: 'gabriel', admin: false, mustChange: true }
  assert.equal((await fetchAccount()).mustChange, true)
})

test('una cuenta común no inventa salud ni marca', async () => {
  reply = { usuario: 'lucas', admin: false }
  const account = await fetchAccount()
  assert.equal(account.mustChange, false)
  assert.equal('health' in account, false)
})

/* LOS DOS CAMPOS DEL 2026-12-02. Sin `notice` el cartel de Angel no le sale a nadie, y sin
   `market` el botón del Mercado queda apagado también para él: los dos fallarían callados,
   igual que `salud`. */
test('la cuenta trae el aviso pendiente, y sin aviso no inventa uno', async () => {
  reply = { usuario: 'ana', admin: false, notice: { id: 7, title: 'Se viene el Mercado', body: 'Falta poco.' } }
  assert.deepEqual((await fetchAccount()).notice, reply.notice)
  reply = { usuario: 'ana', admin: false }
  assert.equal('notice' in await fetchAccount(), false)
})

test('el Mercado se le enciende sólo a quien el servidor se lo dice', async () => {
  reply = { usuario: 'angel', admin: true, market: true }
  assert.equal((await fetchAccount()).market, true)
  reply = { usuario: 'lucas', admin: false, market: false }
  assert.equal((await fetchAccount()).market, false)
  /* Un servidor viejo que todavía no manda el campo: apagado, que es el lado inofensivo. */
  reply = { usuario: 'lucas', admin: false }
  assert.equal((await fetchAccount()).market, false)
})

/* Cuántas publicaciones esperan revisión: el número que le muestra al admin el botón del
   Mercado. Si no pasa por acá, el aviso no se prende nunca y nadie lo nota — lo mismo que le
   pasó a `salud`. */
test('al admin le llega cuántas publicaciones esperan su revisión, y a nadie más', async () => {
  reply = { usuario: 'angel', admin: true, market: true, marketPending: 3 }
  assert.equal((await fetchAccount()).marketPending, 3)
  reply = { usuario: 'angel', admin: true, market: true, marketPending: 0 }
  assert.equal((await fetchAccount()).marketPending, 0)
  reply = { usuario: 'lucas', admin: false, market: true }
  assert.equal('marketPending' in await fetchAccount(), false)
})

/* «SE VENDE UNA CARTA QUE TE FALTA» (2026-12-14): el servidor manda qué cartas están en venta;
   el cruce con la colección lo hace la app. Si no pasan por acá, la campana, el número del botón
   «Mercado» y la caja al entrar al Mercado no aparecen nunca, callados. El «hasta cuándo se le
   avisó» (`marketSeen`) dejó de leerse el 2026-12-29, con el cartel que salía al abrir la app. */
test('la cuenta trae las cartas en venta y descarta lo que no tiene forma de carta; «hasta cuándo se le avisó» ya no se lee', async () => {
  const good = { id: 4, cardKey: 'gl-2:1355', at: 1797000100, price: 3000 }
  reply = { usuario: 'ana', admin: false, market: true, marketSeen: 1797000000,
    marketCards: [good, null, 'x', { id: 'x', cardKey: 'a:1', at: 1, price: 1 }, { id: 5, cardKey: 7, at: 1, price: 1 }, { id: 6, cardKey: 'exp-1:5', at: 'ayer', price: 10 }] }
  const account = await fetchAccount()
  assert.deepEqual(account.marketCards, [good])
  assert.ok(!('marketSeen' in account), 'un servidor de antes todavía lo manda, y la cuenta no lo carga')
  /* Un servidor de antes no manda nada en venta. */
  reply = { usuario: 'ana', admin: false, market: true }
  assert.deepEqual((await fetchAccount()).marketCards, [])
  reply = { usuario: 'ana', admin: false, market: true, marketCards: 'muchas' }
  assert.deepEqual((await fetchAccount()).marketCards, [])
})

/* EL NOMBRE DEL PERFIL (2026-12-09): lo muestra el desplegable de la cuenta, en la barra de
   arriba. Angel: «si tengo nombre cargado debería aparecer ahí». Si no pasa por acá, el
   desplegable sigue mostrando el mail aunque el servidor mande el nombre, y nadie lo nota. */
test('la cuenta trae el nombre y el apellido cuando el servidor los manda, y no inventa ninguno', async () => {
  reply = { usuario: 'gabriel@ejemplo.com', admin: false, firstName: 'Gabriel', lastName: 'Rivarola' }
  let account = await fetchAccount()
  assert.equal(account.firstName, 'Gabriel')
  assert.equal(account.lastName, 'Rivarola')
  reply = { usuario: 'ana@ejemplo.com', admin: false, firstName: 'Ana' }
  account = await fetchAccount()
  assert.equal(account.firstName, 'Ana')
  assert.equal('lastName' in account, false)
  /* Un servidor de antes, o un perfil sin cargar: ninguno de los dos campos. Y lo que no es
     un texto no pasa: un `null` o un número se dibujarían tal cual en la barra. */
  for (const body of [{ usuario: 'lucas', admin: false }, { usuario: 'lucas', admin: false, firstName: null, lastName: '' }, { usuario: 'lucas', admin: false, firstName: 7 }]) {
    reply = body
    account = await fetchAccount()
    assert.equal('firstName' in account, false, JSON.stringify(body))
    assert.equal('lastName' in account, false, JSON.stringify(body))
  }
})

/* EL NÚMERO DE LA CUENTA (2026-12-16): es el que arma la dirección del catálogo propio
   (`/p?v=<número>`), al que lleva «Las mías». Sin él, «Las mías» sería una lista sin dirección,
   como antes; y un servidor de antes no lo manda. */
test('la cuenta trae su número cuando el servidor lo manda, y no inventa uno', async () => {
  reply = { usuario: 'ana', admin: false, market: true, id: 42 }
  assert.equal((await fetchAccount()).id, 42)
  for (const body of [{ usuario: 'ana', admin: false }, { usuario: 'ana', admin: false, id: '42' }, { usuario: 'ana', admin: false, id: 4.5 }, { usuario: 'ana', admin: false, id: null }]) {
    reply = body
    assert.equal('id' in await fetchAccount(), false, JSON.stringify(body))
  }
})

/* AL ENTRAR, LA CUENTA ES LA MISMA QUE AL RECARGAR. Lo que contestan /sesion y /registro es lo
   mínimo, y con eso solo se armaba la cuenta: desde que se lanzó el Mercado, a quien entraba o
   se registraba el botón le decía «Pronto» hasta que recargaba. Los tests de arriba no lo
   podían ver: prueban `fetchAccount`, y el que entra por el formulario no pasaba por ahí. */
const answering = (routes, asked = []) => async (url, options = {}) => {
  const path = new URL(url).pathname
  asked.push(`${options.method ?? 'GET'} ${path}`)
  const body = routes[path]
  if (body === undefined) throw new TypeError('sin red')
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
}
const SESSION = { token: 't', usuario: 'ana', admin: false, mustChange: false }
const WHOAMI = { usuario: 'ana', admin: false, market: true, notice: { id: 7, title: 'Hola', body: 'Ya está el Mercado.' } }

test('al entrar y al registrarse, la cuenta sale de /api/yo: con el Mercado y el aviso, sin esperar a recargar', async () => {
  const original = globalThis.fetch
  const asked = []
  globalThis.fetch = answering({ '/api/sesion': SESSION, '/api/registro': SESSION, '/api/yo': WHOAMI }, asked)
  try {
    for (const enter of [login, signup]) {
      const account = await enter('ana', 'kamehameha')
      assert.equal(account.username, 'ana')
      assert.equal(account.market, true, 'el botón del Mercado tiene que andar apenas se entra')
      assert.deepEqual(account.notice, WHOAMI.notice)
    }
    assert.deepEqual(asked, ['POST /api/sesion', 'GET /api/yo', 'POST /api/registro', 'GET /api/yo'])
  } finally { globalThis.fetch = original }
})

test('si /api/yo falla justo al entrar, se entra igual con lo mínimo (y la clave provisoria no se pierde)', async () => {
  const original = globalThis.fetch
  globalThis.fetch = answering({ '/api/sesion': { ...SESSION, admin: true, mustChange: true } })
  try {
    assert.deepEqual(await login('ana', 'kamehameha'), { username: 'ana', admin: true, mustChange: true })
  } finally { globalThis.fetch = original }
})

test('si el navegador no deja guardar el token, entrar no se queda esperando una cuenta que no va a llegar', async () => {
  const original = globalThis.fetch
  const read = globalThis.localStorage.getItem
  const asked = []
  globalThis.fetch = answering({ '/api/sesion': SESSION, '/api/yo': WHOAMI }, asked)
  globalThis.localStorage.getItem = () => null
  try {
    assert.deepEqual(await login('ana', 'kamehameha'), { username: 'ana', admin: false, mustChange: false })
    assert.deepEqual(asked, ['POST /api/sesion'], 'sin token no hay con qué preguntar quién soy')
  } finally { globalThis.fetch = original; globalThis.localStorage.getItem = read }
})

test('un 200 que NO es JSON no le muestra a la persona el error del parser', async () => {
  /* Lo que contesta un portal cautivo —el wifi del bar que primero te pide entrar— y lo
     que contestaba la API durante el blip de cada deploy: la página HTML de Cloudflare.
     Sin el arreglo, el mensaje en pantalla era literalmente
     «Unexpected token '<', "<!doctype "... is not valid JSON». */
  const original = globalThis.fetch
  globalThis.fetch = async () =>
    new Response('<!doctype html><p>wifi', { status: 200, headers: { 'content-type': 'text/html' } })
  try {
    await assert.rejects(fetchAccount(), (e) => {
      assert.match(e.message, /inesperado/, `el mensaje era: ${e.message}`)
      assert.doesNotMatch(e.message, /JSON|token|doctype/i, 'se filtró el error crudo del parser')
      return true
    })
  } finally { globalThis.fetch = original }
})

/* EL ALTA DICE POR QUÉ CAMINO LLEGÓ (2026-12-14): el servidor lo guarda para partir los
   registros del panel. Entrar no lo manda: ahí no se crea nada. */
test('registrarse manda el camino por el que se llegó, y entrar no', async () => {
  const original = globalThis.fetch
  const sent = []
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname
    if (options.body) sent.push([path, JSON.parse(options.body)])
    return new Response(JSON.stringify(path === '/api/yo' ? WHOAMI : SESSION), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    await signup('ana', 'kamehameha', 'hero')
    await signup('ana', 'kamehameha')
    await login('ana', 'kamehameha')
    assert.deepEqual(sent, [
      ['/api/registro', { usuario: 'ana', clave: 'kamehameha', from: 'hero' }],
      ['/api/registro', { usuario: 'ana', clave: 'kamehameha' }],
      ['/api/sesion', { usuario: 'ana', clave: 'kamehameha' }],
    ])
  } finally { globalThis.fetch = original }
})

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

const { fetchAccount } = await import('../src/api.js')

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

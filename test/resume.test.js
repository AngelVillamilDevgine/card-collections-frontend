/* `public/resume.js` CORRIDO DE VERDAD, con un navegador de mentira.
 *
 * Es un script clásico que corre antes que cualquier módulo: no se puede importar. Los
 * contratos de `pages.test.js` lo leen como texto; acá se lo EJECUTA, porque lo que hay que
 * atar es qué manda en el aviso de la visita.
 *
 * DE DÓNDE VIENE (2026-12-14): el aviso lleva un quinto campo, el NOMBRE DEL SITIO de donde
 * llegó la visita. Nunca la dirección entera: el `document.referrer` trae el camino y los
 * parámetros de la página de origen, que no son nuestros para guardar. El servidor lo reduce
 * a una lista cerrada (`sourceOf`, en backend/src/pulse.js). */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('../public/resume.js', import.meta.url), 'utf8')
const VID = 'abcdef0123456789'

function run({ referrer = '', token = null, vid = VID, standalone = false } = {}) {
  const beacons = []
  const replaced = []
  const store = new Map()
  if (token) store.set('dbz-cromeros-token', token)
  if (vid) store.set('dbz-cromeros-vid', vid)
  const context = {
    document: { referrer },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    sessionStorage: { setItem() {} },
    navigator: { standalone, sendBeacon: (url, body) => { beacons.push({ url, body }); return true } },
    location: { hostname: 'cromeros.com.ar', search: '', hash: '', replace: (to) => replaced.push(to) },
    crypto: { getRandomValues: (bytes) => bytes.fill(7) },
    Uint8Array,
  }
  context.window = context
  vm.runInNewContext(source, context)
  return { beacons, replaced }
}
const bodyOf = (options) => {
  const { beacons } = run(options)
  assert.equal(beacons.length, 1, 'tiene que salir UN aviso')
  assert.equal(beacons[0].url, 'https://api.cromeros.com.ar/api/pulse')
  return beacons[0].body
}

test('el aviso lleva el SITIO de donde vino, nunca la dirección entera', () => {
  const body = bodyOf({ referrer: 'https://l.facebook.com/l.php?u=https%3A%2F%2Fcromeros.com.ar%2F&h=AT0algoprivado' })
  assert.equal(body, `v1|${VID}|0|0|l.facebook.com`)
  assert.ok(!body.includes('algoprivado') && !body.includes('l.php'))
})

test('sin referencia van los cinco campos igual, con el último vacío', () => {
  /* Vacío es «directo»; CUATRO campos es un front de antes, y ahí el servidor no sabe. */
  assert.equal(bodyOf({ referrer: '' }), `v1|${VID}|0|0|`)
})

test('el nombre del sitio va en minúsculas y sin el puerto', () => {
  assert.equal(bodyOf({ referrer: 'https://WWW.Google.com.AR:443/search?q=cartas+dragon+ball' }), `v1|${VID}|0|0|www.google.com.ar`)
})

test('cuando Android dice qué app abrió el enlace, va la app', () => {
  assert.equal(bodyOf({ referrer: 'android-app://com.google.android.googlequicksearchbox/' }), `v1|${VID}|0|0|app:com.google.android.googlequicksearchbox`)
  assert.equal(bodyOf({ referrer: 'android-app://com.facebook.katana' }), `v1|${VID}|0|0|app:com.facebook.katana`)
})

test('una referencia rara no rompe el formato: el campo queda vacío', () => {
  /* El servidor parte el aviso por `|`: un nombre con una barra adentro correría los campos. */
  for (const referrer of ['https://a|b.example/', 'no es una dirección', 'about:blank', 'https://ejemplo con espacios.com/'])
    assert.equal(bodyOf({ referrer }).split('|').length, 5, referrer)
  assert.equal(bodyOf({ referrer: 'https://a|b.example/' }), `v1|${VID}|0|0|`)
})

test('con sesión manda la bandera y redirige igual: el aviso sale ANTES', () => {
  const { beacons, replaced } = run({ token: 't', referrer: 'https://www.google.com/' })
  assert.equal(beacons[0].body, `v1|${VID}|1|0|www.google.com`)
  assert.deepEqual(replaced, ['/collection'])
})

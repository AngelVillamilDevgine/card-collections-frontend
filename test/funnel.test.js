/* EL EMBUDO DEL PANEL, como dato: qué estaciones se dibujan y sobre qué se calcula cada
 * porcentaje. Vivía adentro de `Dashboard.jsx`, que no se puede importar desde acá (tiene JSX),
 * así que ningún test lo veía.
 *
 * Los tres agregados del 2026-12-14 salieron de revisar el embudo con Angel, y cada uno arregla
 * un porcentaje que decía otra cosa de lo que parecía:
 *   · «Clicks a anotarse» se dividía por TODOS los visitantes, incluidos los que pasan con
 *     sesión y son redirigidos antes de ver el botón;
 *   · «Registros» contaba toda cuenta nueva y se dividía por esos clicks, como si fueran la
 *     misma gente, y entre los dos faltaba dónde se pierde de verdad: antes de escribir;
 *   · y no se sabía de dónde venía nadie.
 * Un servidor de antes no manda los campos nuevos: ahí el embudo tiene que quedar COMO ERA. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { funnelStations, SOURCE_NAMES } from '../src/funnel.js'

const day = (d) => `«${d}»`
const byLabel = (stations) => Object.fromEntries(stations.map((s) => [s.label, s]))
const labels = (stations) => stations.map((s) => s.label)

/* Diciembre de 2026, que es de donde salió todo esto. */
const OLD = { visitors: 89, visitorsNew: 69, toSignup: 48, toSignupPeople: 37, clicksSince: '2026-10-08', signups: 23, signupsLoaded: 5, devices: [{ device: 'android', n: 43 }] }

test('con un servidor de antes el embudo queda como era', () => {
  const s = funnelStations(OLD, day)
  assert.deepEqual(labels(s), ['Visitantes únicos de la landing', 'Visitantes únicos nuevos', 'Clicks a anotarse', 'Registros', 'Cargaron más de 20 cartas'])
  assert.deepEqual(s.map((x) => x.n), [89, 69, 37, 23, 5])
  assert.deepEqual(s.map((x) => x.conv ?? null), [null, 78, 42, 62, 22])
  assert.deepEqual(s[0].links, ['devices'])
  assert.ok(s.every((x) => x.note === undefined))
})

test('el click a anotarse se calcula sobre los que VIERON la landing, y lo dice', () => {
  const s = byLabel(funnelStations({ ...OLD, visitorsGuest: 74 }, day))
  assert.equal(s['Clicks a anotarse'].conv, 50)
  assert.equal(s['Clicks a anotarse'].note, 'de los 74 que vieron la landing')
  // «Nuevos» sigue siendo sobre todos los visitantes: es otra pregunta.
  assert.equal(s['Visitantes únicos nuevos'].conv, 78)
  // Si todos la vieron no hay nada que aclarar.
  const same = byLabel(funnelStations({ ...OLD, visitorsGuest: 89 }, day))
  assert.equal(same['Clicks a anotarse'].conv, 42)
  assert.equal(same['Clicks a anotarse'].note, undefined)
})

test('«Escribieron en el formulario de registro» va entre los clicks y los registros, sobre los que clickearon', () => {
  const s = funnelStations({ ...OLD, visitorsGuest: 74, typedPeople: 17, typedSince: '2026-11-14', signupsByButton: null, pathsSince: null }, day)
  assert.deepEqual(labels(s), ['Visitantes únicos de la landing', 'Visitantes únicos nuevos', 'Clicks a anotarse', 'Escribieron en el formulario de registro', 'Registros', 'Cargaron más de 20 cartas'])
  const b = byLabel(s)
  assert.equal(b['Escribieron en el formulario de registro'].n, 17)
  assert.equal(b['Escribieron en el formulario de registro'].conv, 46)
})

test('mientras los registros no se puedan partir por camino, van SIN porcentaje y dicen por qué', () => {
  /* 23 registros debajo de 17 que escribieron: cualquier porcentaje ahí sería sobre otra gente. */
  const none = byLabel(funnelStations({ ...OLD, typedPeople: 17, signupsByButton: null, pathsSince: null }, day))
  assert.equal(none.Registros.n, 23)
  assert.equal(none.Registros.conv ?? null, null)
  assert.equal(none.Registros.note, 'por cualquier camino')
  const later = byLabel(funnelStations({ ...OLD, typedPeople: 17, signupsByButton: null, pathsSince: '2026-12-16' }, day))
  assert.equal(later.Registros.note, 'por cualquier camino · separados desde el «2026-12-16»')
  // «Cargaron más de 20» sigue siendo sobre todos los registros.
  assert.equal(later['Cargaron más de 20 cartas'].conv, 22)
})

test('con el camino anotado, los registros del botón siguen el embudo y los otros van aparte', () => {
  const p = { ...OLD, visitorsGuest: 74, typedPeople: 17, signupsByButton: 16, signupsOther: 7, signupsMarket: 4, pathsSince: '2026-12-01' }
  const s = funnelStations(p, day)
  assert.deepEqual(labels(s), ['Visitantes únicos de la landing', 'Visitantes únicos nuevos', 'Clicks a anotarse', 'Escribieron en el formulario de registro',
    'Registros por el botón', 'Registros por otro camino', 'Cargaron más de 20 cartas'])
  const b = byLabel(s)
  assert.equal(b['Registros por el botón'].n, 16)
  assert.equal(b['Registros por el botón'].conv, 94, 'sobre los 17 que escribieron')
  assert.equal(b['Registros por otro camino'].n, 7)
  assert.equal(b['Registros por otro camino'].conv ?? null, null, 'no son un paso del embudo: no llevan porcentaje')
  assert.equal(b['Registros por otro camino'].note, '4 desde el Mercado')
  // Los que cargaron son de TODOS los registros, y con dos estaciones arriba hay que decirlo.
  assert.equal(b['Cargaron más de 20 cartas'].conv, 22)
  assert.equal(b['Cargaron más de 20 cartas'].note, 'de los 23 registros')
})

test('sin registros por otro camino esa estación no se dibuja, y sin ninguno del Mercado no lo nombra', () => {
  const p = { ...OLD, typedPeople: 17, signups: 16, signupsByButton: 16, signupsOther: 0, signupsMarket: 0, pathsSince: '2026-12-01' }
  const s = funnelStations(p, day)
  assert.ok(!labels(s).includes('Registros por otro camino'))
  assert.equal(byLabel(s)['Cargaron más de 20 cartas'].note, undefined)
  const other = byLabel(funnelStations({ ...p, signups: 18, signupsOther: 2 }, day))
  assert.equal(other['Registros por otro camino'].note, undefined)
})

test('un período de antes de los clicks por persona sigue contando cargas, sin estaciones nuevas', () => {
  const s = funnelStations({ visitors: 50, visitorsNew: 40, toSignup: 30, toSignupPeople: null, clicksSince: '2026-10-08', signups: 12, visitorsGuest: 44, typedPeople: null }, day)
  assert.deepEqual(labels(s), ['Visitantes únicos de la landing', 'Visitantes únicos nuevos', 'Clicks a anotarse', 'Registros'])
  const b = byLabel(s)
  assert.equal(b['Clicks a anotarse'].conv, 75, 'cargas sobre los nuevos, como siempre')
  assert.equal(b['Clicks a anotarse'].note, 'cuenta cargas · por persona desde el «2026-10-08»')
  assert.equal(b.Registros.conv, 40)
})

test('el primer renglón ofrece ver los aparatos y los orígenes sólo si hay qué mostrar', () => {
  assert.deepEqual(funnelStations({ ...OLD, devices: [] }, day)[0].links, [])
  assert.deepEqual(funnelStations({ ...OLD, sources: [{ source: 'facebook', n: 3, clicked: 1 }] }, day)[0].links, ['devices', 'sources'])
  assert.deepEqual(funnelStations({ ...OLD, devices: [], sources: [] }, day)[0].links, [])
})

test('cada origen que manda el servidor tiene su nombre', () => {
  /* La lista del servidor (`SOURCES`, en backend/src/pulse.js) no se puede importar desde acá:
     va escrita. Un origen sin nombre saldría crudo en el panel. */
  const SERVER = ['directo', 'google', 'buscador', 'facebook', 'instagram', 'whatsapp', 'youtube', 'tiktok', 'twitter', 'telegram', 'otro']
  assert.deepEqual(Object.keys(SOURCE_NAMES).sort(), [...SERVER].sort())
  for (const name of Object.values(SOURCE_NAMES)) assert.ok(typeof name === 'string' && name.length > 0)
})

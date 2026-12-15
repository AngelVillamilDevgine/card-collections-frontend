/* «SE VENDE UNA CARTA QUE TE FALTA» (2026-12-14): la regla, que es lo que no se ve mirando la
 * pantalla con los datos de hoy.
 *
 * Angel: «estaría bueno que de alguna forma el market te avise cuando alguna carta que te falta
 * se está vendiendo». Medido ese día en producción, con la regla simple —«no la tenés»— a 61 de
 * 65 cuentas les faltaba casi todo lo que estaba en venta: avisar así era avisarle de todo a
 * todos. Lo que eligió: SÓLO de expansiones que la persona ya empezó.
 *
 * O sea que avisa cuando se cumplen las dos:
 *   · TE FALTA: el hueco no tiene nada — ni la base ni ninguna variante. Es la misma cuenta que
 *     hace la banda de la expansión; con otra, el aviso podría decir «te falta» con la banda
 *     diciendo que la tenés.
 *   · LA ESTÁS JUNTANDO: ya tenés alguna carta de ESA expansión. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { COLLECTIONS, withVariants, variantsFor, wantedOnSale, cardName } from '../src/collections.js'
import { cardTitle } from '../src/listing.js'
import { marketCount, marketLabel } from '../src/market-badge.js'

const source = (name) => fs.readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')

const collection = (expansiones) => ({ expansiones: expansiones.map((e) => withVariants(e, { expansiones })), condicion: true })
const A = { id: 'a', nombre: 'Expansión A', desde: 1, hasta: 5, color: '#336699' }
const B = { id: 'b', nombre: 'Expansión B', desde: 6, hasta: 10 }
const V = {
  id: 'v', nombre: 'Con fondos', desde: 1, hasta: 4, prefijo: 'F',
  grupos: [{ cartas: [1, 2, 3, 4], variantes: [{ id: 'com', nombre: 'Común', corto: 'COM' }, { id: 'azu', nombre: 'Azul', corto: 'AZU' }] }],
}
const catalogs = { uno: collection([A, B]), dos: collection([V]) }
const sale = (id, cardKey) => ({ id, cardKey, at: 1000 + id, price: 500 * id })
const ids = (cards, quantities, cats = catalogs) => wantedOnSale(cards, cats, quantities).map((w) => w.id)

test('avisa de una carta que no tenés, de una expansión donde ya tenés alguna', () => {
  const wanted = wantedOnSale([sale(1, 'a:2'), sale(2, 'a:1'), sale(3, 'b:6')], catalogs, { 'a:1': 1 })
  assert.deepEqual(wanted, [{ id: 1, cardKey: 'a:2', at: 1001, price: 500, name: 'Carta 2', expansion: 'Expansión A', collection: 'uno', color: '#336699' }])
})

test('una expansión que no empezaste no avisa, aunque tengas cartas de otra de la misma colección', () => {
  assert.deepEqual(ids([sale(1, 'b:6'), sale(2, 'b:7')], { 'a:1': 3, 'a:2': 1 }), [])
  /* Recién llegado, con el álbum vacío: le falta todo, y no se le avisa de nada. */
  assert.deepEqual(ids([sale(1, 'a:2'), sale(2, 'b:6'), sale(3, 'v:1')], {}), [])
  /* Con la primera carta de esa expansión, sí. */
  assert.deepEqual(ids([sale(1, 'b:6'), sale(2, 'b:7')], { 'b:10': 1 }), [1, 2])
})

test('«tener» es lo que cuenta la banda: una variante es tenerla, y una fila con un fondo que el catálogo no declara, también', () => {
  const quantities = { 'v-azu:1': 1, 'v-zz:2': 1 }
  const cards = [sale(1, 'v:1'), sale(2, 'v-com:1'), sale(3, 'v:2'), sale(4, 'v-azu:3'), sale(5, 'v:4')]
  const wanted = wantedOnSale(cards, catalogs, quantities)
  /* La 1 la tiene en azul y la 2 en un fondo sin declarar: ninguna de las dos le falta, se venda
     en el fondo que se venda. Y con sólo variantes, la expansión ya está empezada. */
  assert.deepEqual(wanted.map((w) => w.id), [4, 5])
  assert.equal(wanted[0].name, 'Carta F3 Azul', 'una variante se nombra con su fondo')
  assert.equal(wanted[1].name, 'Carta F4')
  assert.equal(wanted[0].collection, 'dos')
})

test('una cantidad en cero no es tenerla', () => {
  assert.deepEqual(ids([sale(1, 'a:2')], { 'a:1': 0 }), [], 'con un cero la expansión no está empezada')
  assert.deepEqual(ids([sale(1, 'a:2')], { 'a:1': 1, 'a:2': 0 }), [1])
  assert.deepEqual(ids([sale(1, 'a:2')], { 'a:1': 1, 'a:2': 2 }), [])
})

test('dos publicaciones de la misma carta son dos avisos, y salen en el orden en que llegaron', () => {
  assert.deepEqual(ids([sale(5, 'a:3'), sale(2, 'a:3'), sale(7, 'a:2')], { 'a:1': 1 }), [5, 2, 7])
})

test('lo que no apunta a un hueco no rompe ni avisa, y sin catálogo o sin colección no hay nada que cruzar', () => {
  const junk = [null, {}, 'texto', sale(9, 'zzz:1'), sale(10, 'a:99'), sale(11, 'a'), { id: 12, cardKey: 7 }, sale(1, 'a:2')]
  assert.deepEqual(ids(junk, { 'a:1': 1 }), [1])
  /* Una colección que no cargó es `null`, no un catálogo vacío. */
  assert.deepEqual(ids([sale(1, 'a:2'), sale(2, 'v:1')], { 'a:1': 1, 'v:2': 1 }, { uno: catalogs.uno, dos: null }), [1])
  assert.deepEqual(wantedOnSale(undefined, catalogs, { 'a:1': 1 }), [])
  assert.deepEqual(wantedOnSale([sale(1, 'a:2')], null, { 'a:1': 1 }), [])
  assert.deepEqual(wantedOnSale([sale(1, 'a:2')], catalogs, null), [])
})

/* Los catálogos de verdad, armados como los arma `loadCatalogs`. */
const real = Object.fromEntries(COLLECTIONS.map((c) => {
  const raw = JSON.parse(fs.readFileSync(new URL(`../public/${c.file}`, import.meta.url), 'utf8'))
  return [c.id, { ...raw, expansiones: raw.expansiones.map((e) => withVariants(e, raw)), condicion: raw.condicion !== false }]
}))
const expOf = (col, id) => real[col].expansiones.find((e) => e.id === id)

test('contra los catálogos de verdad: cada carta con su nombre, su expansión y su colección', () => {
  const gl2 = expOf('cromeros', 'gl-2')
  const another = gl2.cardNumbers.find((n) => n !== 1355)
  const quantities = { [`gl-2:${another}`]: 1, 'especiales:504': 1, 'manuales:1': 1, 'ley-gl1-azh:1088': 1 }
  const cards = [sale(1, 'gl-2:1355'), sale(2, 'sb-2:1566'), sale(3, 'especiales:109'), sale(4, 'manuales:3'),
    sale(5, 'ley-gl1-mtx:1088'), sale(6, 'ley-gl1-mtx:1090'), sale(7, `gl-2:${another}`)]
  const wanted = wantedOnSale(cards, real, quantities)
  const matrix = variantsFor(expOf('leyenda', 'ley-gl1'), 1090).find((v) => v.id === 'mtx').nombre
  assert.deepEqual(wanted.map((w) => [w.id, w.name, w.expansion, w.collection]), [
    [1, 'Carta 1355', 'Guerreros Legendarios 2', 'cromeros'],
    [3, 'Carta 109E', 'Cartas Especiales', 'cromeros'],
    [4, 'Manual 3', 'Manuales', 'cromeros'],
    [6, `Carta 1090 ${matrix}`, 'Guerreros Legendarios 1', 'leyenda'],
  ])
})

test('el nombre del aviso es el mismo con el que empieza el título de la publicación, para toda carta y variante', () => {
  let checked = 0
  for (const c of COLLECTIONS) {
    for (const exp of real[c.id].expansiones) {
      for (const n of exp.cardNumbers) {
        for (const variant of [null, ...variantsFor(exp, n)]) {
          const name = cardName(exp, n, variant)
          const title = cardTitle(c.name, exp, n, variant)
          /* Un título que no entró en las 80 letras termina en «…»: se compara hasta ahí. */
          const head = title.endsWith('…') ? title.slice(0, -1) : title.split(' · ')[0]
          assert.ok(title.endsWith('…') ? name.startsWith(head) || head.startsWith(name) : head === name, `${c.id} ${exp.id}:${n} ${variant?.id ?? ''}: «${name}» contra «${title}»`)
          checked++
        }
      }
    }
  }
  assert.ok(checked > 3600, `se recorrieron ${checked}`)
})

/* ------------------------------------------------------------ dónde se dice */

test('el número del botón «Mercado»: al admin, primero lo que espera su revisión; a cualquiera, lo que le falta; y cero es «Beta»', () => {
  assert.equal(marketCount(0, 0), 0)
  assert.equal(marketCount(0, 3), 3)
  assert.equal(marketCount(2, 3), 2, 'lo que espera revisión es trabajo del admin, y va primero')
  assert.equal(marketCount(2, 0), 2)
  assert.equal(marketCount(undefined, 4), 4, 'a una cuenta común no le llega `marketPending`')
  assert.equal(marketCount(undefined, undefined), 0)
})

test('en voz alta el botón dice las dos cosas, en singular y en plural', () => {
  assert.equal(marketLabel(false, 3, 3), 'Mercado, todavía no está disponible')
  assert.equal(marketLabel(true), 'Mercado, en beta')
  assert.equal(marketLabel(true, 0, 1), 'Mercado, en beta. Se vende una carta que te falta')
  assert.equal(marketLabel(true, undefined, 4), 'Mercado, en beta. Se venden 4 cartas que te faltan')
  assert.equal(marketLabel(true, 1, 0), 'Mercado, en beta. Una publicación espera tu revisión')
  assert.equal(marketLabel(true, 2, 4), 'Mercado, en beta. 2 publicaciones esperan tu revisión. Se venden 4 cartas que te faltan')
})

/* EL NÚMERO DEL BOTÓN, LA PESTAÑA «ME FALTAN», EL CARTELITO Y EL CARTEL SALEN DE UN SOLO CRUCE.
   Con dos, el botón diría «3» y la pestaña listaría otra cosa: es el error de los contadores
   que no cierran entre sí, que en esta app ya pasó. Son archivos con JSX, que acá no se pueden
   importar: se lee el fuente. */
test('el cruce se hace UNA vez, con la colección ya cargada, y de ahí lo leen las dos barras, el Mercado y el cartel', () => {
  const app = source('App.jsx')
  assert.equal(app.match(/wantedOnSale\(/g).length, 1, 'el cruce se hace en más de un lugar')
  assert.match(app, /account\?\.market && collectionLoaded \? wantedOnSale\(account\.marketCards, catalogs, collectionData\.cantidades\) : \[\]/,
    'sin la colección cargada todo «falta»: el cruce espera')
  assert.match(app, /marketWanted=\{wanted\.length\}/, 'la barra lateral')
  assert.match(app, /marketLabel\(!!account\.market, account\.marketPending, wanted\.length\)/, 'la barra de abajo, en voz alta')
  assert.match(app, /marketCount\(account\.marketPending, wanted\.length\) > 0 \? <b className="count">\{marketCount\(account\.marketPending, wanted\.length\)\}<\/b>/, 'la barra de abajo, el número')
  assert.match(app, /wanted=\{wantedIds\} tabRequest=\{marketTab\}/, 'el Mercado')
  assert.match(app, /<WantedDialog fresh=\{freshWanted\} total=\{wanted\.length\} onSee=\{seeWanted\} onClose=\{dismissWanted\} \/>/, 'el cartel')
  const sidebar = source('Sidebar.jsx')
  assert.match(sidebar, /aria-label=\{marketLabel\(marketEnabled, marketPending, marketWanted\)\}/)
  assert.match(sidebar, /marketCount\(marketPending, marketWanted\) > 0 \? <em className="sidebar-soon sidebar-count">\{marketCount\(marketPending, marketWanted\)\}<\/em>/)
})

test('el cartel sale una vez por tanda: sólo lo publicado después de lo último que esa cuenta vio, y nunca encima de otra cosa', () => {
  const app = source('App.jsx')
  assert.match(app, /const freshWanted = useMemo\(\(\) => wanted\.filter\(\(w\) => w\.at > \(account\?\.marketSeen \?\? 0\)\), \[wanted, account\?\.marketSeen\]\)/)
  /* Ni sobre otro diálogo, ni sobre el Mercado o el Panel, ni junto con el aviso de Angel, ni
     tapando el cambio de clave obligatorio. */
  assert.match(app, /const wantedVisible = freshWanted\.length > 0 && !account\.mustChange && !otherDialogOpen && panelView === null && !noticeVisible\n/)
  /* Es un diálogo más: Atrás lo cierra, y cerrarlo —como sea— es haberlo visto. */
  assert.match(app, /const isDialogOpen = otherDialogOpen \|\| noticeVisible \|\| wantedVisible\n/)
  assert.match(app, /const closeDialogs = useCallback\(\(\) => \{\n\s*dismissNotice\(\)\n\s*dismissWanted\(\)\n/)
  /* Lo que se anota es la más nueva de TODAS las que le faltan, no sólo de las que se listaron. */
  assert.match(app, /visibleWantedAt\.current = wantedVisible \? Math\.max\(\.\.\.wanted\.map\(\(w\) => w\.at\)\) : 0\n/)
  assert.match(app, /markMarketSeen\(at\)\.catch\(\(\) => \{\}\)/)
  /* «Verlas» espera a que el cartel termine de cerrarse antes de abrir el Mercado. */
  assert.match(app, /window\.addEventListener\('popstate', \(\) => openMarketOn\('wanted'\), \{ once: true \}\)\n\s*dismissWanted\(\)/)
})

test('en el Mercado: «Te falta» va en la caja de los carteles, y la pestaña existe sólo si hay alguna', () => {
  const market = source('Market.jsx')
  assert.match(market, /\{\(showsStatus \|\| wanted \|\| state\) && \(\n\s*<span className="market-card-chips">/, 'una carta que sólo lleva «Te falta» se quedó sin caja')
  assert.equal(market.match(/market-status market-wanted/g).length, 2, 'el cartelito va en la tarjeta y en la publicación abierta, y en ningún otro lado')
  /* Ni una propia ni una vendida «te faltan», diga lo que diga el conjunto que llegó al arrancar. */
  assert.match(market, /const isWanted = \(listing\) => wanted\.has\(listing\.id\) && !listing\.mine && !isSold\(listing\)\n/)
  assert.match(market, /const visible = shownTab === 'wanted' \? list\?\.filter\(isWanted\) \?\? null : list\n/)
  assert.match(market, /\.\.\.\(wanted\.size \? \[\{ id: 'wanted', label: 'Me faltan', shortLabel: 'Faltan', note: `\$\{wanted\.size\} en venta` \}\] : \[\]\)/)
  /* Si la última se va estando en esa pestaña, se cae sola a «Todas»: sin eso el selector
     quedaba sin ninguna elegida y la lista, vacía sin explicación. */
  assert.match(market, /const chosenTab = tab === 'wanted' && wanted\.size === 0 \? 'feed' : tab\n/)
  assert.match(market, /value=\{chosenTab\}/)
  assert.match(market, /useState\(tabRequest\.tab === 'wanted' \? 'wanted' : 'feed'\)/)
  const css = source('market.css')
  assert.match(css, /\.market-wanted \{ border-color: var\(--accent\); background: var\(--accent\); color: var\(--on-accent\); \}/, 'sin su regla, «Te falta» sale gris')
})

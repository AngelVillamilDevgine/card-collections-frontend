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
 *   · LA ESTÁS JUNTANDO: ya tenés alguna carta de ESA expansión.
 *
 * Y DESDE EL 2026-12-15, TAMBIÉN POR VARIANTE. Angel: «cuando alguien sube una variante al
 * market de leyenda me gustaría que me avise si me falta esa variante». Si lo que se vende es
 * una carta EN UNA VARIANTE y esa variante no la tenés, avisa aunque tengas la carta en otra
 * (`variantOnly`). Hasta ese día tenerla en cualquier fondo era «tenerla». */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { COLLECTIONS, withVariants, variantsFor, wantedOnSale, cardName } from '../src/collections.js'
import { cardTitle } from '../src/listing.js'
import { marketCount, marketLabel, pendingPhrase, wantedPhrase } from '../src/market-badge.js'
import { USE_LABELS, ADMIN_USES } from '../src/use-labels.js'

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

test('una publicación SIN variante mira el hueco: «tener» es lo que cuenta la banda, también un fondo que el catálogo no declara', () => {
  const quantities = { 'v-azu:1': 1, 'v-zz:2': 1 }
  const cards = [sale(1, 'v:1'), sale(3, 'v:2'), sale(4, 'v-azu:3'), sale(5, 'v:4')]
  const wanted = wantedOnSale(cards, catalogs, quantities)
  /* La 1 la tiene en azul y la 2 en un fondo sin declarar: una publicación que no dice en qué
     variante es no le falta. Y con sólo variantes, la expansión ya está empezada. */
  assert.deepEqual(wanted.map((w) => w.id), [4, 5])
  assert.equal(wanted[0].name, 'Carta F3 Azul', 'una variante se nombra con su fondo')
  assert.equal(wanted[1].name, 'Carta F4')
  assert.equal(wanted[0].collection, 'dos')
  assert.ok(wanted.every((w) => !('variantOnly' in w)), 'las dos le faltan ENTERAS: no es un aviso de variante')
})

/* EL AVISO POR VARIANTE (2026-12-15). Quien junta una colección con variantes no «tiene» la carta
   por tenerla en un fondo: le falta cada fondo que no tiene. */
test('una carta en venta EN UNA VARIANTE que no tenés avisa, aunque la tengas en otra', () => {
  const quantities = { 'v-azu:1': 1, 'v-zz:2': 1, 'v:3': 1 }
  const cards = [sale(1, 'v-com:1'), sale(2, 'v-azu:1'), sale(3, 'v-azu:2'), sale(4, 'v-com:3'), sale(5, 'v-azu:4')]
  const wanted = wantedOnSale(cards, catalogs, quantities)
  /* La 1 la tiene en azul: en común le falta (1) y en azul no (2). La 2 la tiene en un fondo que
     el catálogo no declara: en azul le falta (3). La 3 la tiene sin decir en cuál: en común, que
     la app sepa, le falta (4). Y la 4 no la tiene en ninguna: le falta entera (5). */
  assert.deepEqual(wanted.map((w) => [w.id, w.name, w.variantOnly ?? false]), [
    [1, 'Carta F1 Común', true],
    [3, 'Carta F2 Azul', true],
    [4, 'Carta F3 Común', true],
    [5, 'Carta F4 Azul', false],
  ])
  /* Tenerla en ESA variante es tenerla, sume las repetidas que sume; en cero, no. */
  assert.deepEqual(ids([sale(1, 'v-com:1')], { 'v-azu:1': 1, 'v-com:1': 2 }), [])
  assert.deepEqual(ids([sale(1, 'v-com:1')], { 'v-azu:1': 1, 'v-com:1': 0 }), [1])
})

test('el aviso por variante sigue pidiendo que estés juntando esa expansión, y que la variante exista para esa carta', () => {
  /* Sin ninguna carta de esa expansión no avisa de nada, en la variante que sea. */
  assert.deepEqual(ids([sale(1, 'v-com:1'), sale(2, 'v-azu:2')], { 'a:1': 1 }), [])
  /* Una variante que el catálogo no conoce no es «una variante que te falta»: se mira el hueco,
     como en una publicación sin variante. */
  assert.deepEqual(ids([sale(1, 'v-zz:1'), sale(2, 'v-zz:2')], { 'v-azu:1': 1 }), [2])
  assert.equal(wantedOnSale([sale(2, 'v-zz:2')], catalogs, { 'v-azu:1': 1 })[0].variantOnly, undefined)
  /* Y una que la expansión declara pero NO para esa carta, tampoco: la 3 de «w» no sale en azul. */
  const W = { id: 'w', nombre: 'A medias', desde: 1, hasta: 3, grupos: [{ cartas: [1, 2], variantes: [{ id: 'com', nombre: 'Común', corto: 'COM' }, { id: 'azu', nombre: 'Azul', corto: 'AZU' }] }] }
  const cats = { tres: collection([W]) }
  assert.deepEqual(ids([sale(1, 'w-azu:3'), sale(2, 'w-azu:2')], { 'w:3': 1, 'w-com:2': 1 }, cats), [2])
  /* En una colección sin variantes no cambia nada: la que tenés no te falta. */
  assert.deepEqual(ids([sale(1, 'a:1'), sale(2, 'a:2')], { 'a:1': 4 }), [2])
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
    /* La 1088 la tiene en Azul hielo: en Verde Matrix le falta, y se le avisa por la variante. */
    [5, `Carta 1088 ${matrix}`, 'Guerreros Legendarios 1', 'leyenda'],
    [6, `Carta 1090 ${matrix}`, 'Guerreros Legendarios 1', 'leyenda'],
  ])
  assert.deepEqual(wanted.map((w) => [w.id, w.variantOnly ?? false]), [[1, false], [3, false], [4, false], [5, true], [6, false]])
  /* Daima tiene variantes como Leyenda: la 5 en Normal no es tenerla en Crystal Shard. */
  const daima = wantedOnSale([sale(8, 'dai-base-cry:5'), sale(9, 'dai-base-nor:5')], real, { 'dai-base-nor:5': 1 })
  assert.deepEqual(daima.map((w) => [w.id, w.variantOnly]), [[8, true]])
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

/* EL NÚMERO DEL BOTÓN, EL CHECK «ME FALTAN», EL CARTELITO Y EL CARTEL SALEN DE UN SOLO CRUCE.
   Con dos, el botón diría «3» y el check listaría otra cosa: es el error de los contadores
   que no cierran entre sí, que en esta app ya pasó. Son archivos con JSX, que acá no se pueden
   importar: se lee el fuente. */
test('el cruce se hace UNA vez, con la colección ya cargada, y de ahí lo leen las dos barras, la campana y el Mercado', () => {
  const app = source('App.jsx')
  assert.equal(app.match(/wantedOnSale\(/g).length, 1, 'el cruce se hace en más de un lugar')
  assert.match(app, /account\?\.market && collectionLoaded \? wantedOnSale\(account\.marketCards, catalogs, collectionData\.cantidades\) : \[\]/,
    'sin la colección cargada todo «falta»: el cruce espera')
  assert.match(app, /marketWanted=\{wanted\.length\}/, 'la barra lateral')
  assert.match(app, /marketLabel\(!!account\.market, account\.marketPending, wanted\.length\)/, 'la barra de abajo, en voz alta')
  assert.match(app, /marketCount\(account\.marketPending, wanted\.length\) > 0 \? <b className="count">\{marketCount\(account\.marketPending, wanted\.length\)\}<\/b>/, 'la barra de abajo, el número')
  assert.match(app, /wanted=\{wantedIds\} wantedRequest=\{wantedRequest\}/, 'el Mercado')
  assert.match(app, /<MarketBell items=\{wanted\} /, 'la campana')
  const sidebar = source('Sidebar.jsx')
  assert.match(sidebar, /aria-label=\{marketLabel\(marketEnabled, marketPending, marketWanted\)\}/)
  assert.match(sidebar, /marketCount\(marketPending, marketWanted\) > 0 \? <em className="sidebar-soon sidebar-count">\{marketCount\(marketPending, marketWanted\)\}<\/em>/)
})

/* EL CARTEL QUE SALÍA AL ABRIR LA APP SE FUE (2026-12-29). Angel, al ver las cajas que reciben al
   entrar al Mercado: «sacá el cartel que sale al abrir la app». Lo mismo lo dicen la campana, el
   número del botón «Mercado» y esa caja. Con él se fue el «ya lo vi» (`marketSeen`), que no tenía
   otro consumidor: el servidor de antes lo sigue mandando y la app no lo lee. Este test es para que
   no vuelva a medias: un pedazo del cartel sin el resto es un diálogo que nadie puede cerrar. */
test('el cartel al abrir la app no existe más: ni el componente, ni su estado, ni su «ya lo vi», ni sus botones, ni su hoja', () => {
  /* Sin los comentarios: el que explica que el cartel se fue nombra sus piezas a propósito. */
  const app = source('App.jsx').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.ok(!fs.existsSync(new URL('../src/WantedNotice.jsx', import.meta.url)), 'WantedNotice.jsx volvió')
  for (const piece of ['WantedDialog', 'WantedNotice', 'freshWanted', 'wantedVisible', 'dismissWanted', 'markWantedSeen', 'markMarketSeen', 'marketSeen', 'seeBell', 'seeWanted'])
    assert.ok(!app.includes(piece), `App.jsx todavía nombra ${piece}`)
  /* Los diálogos de la app son los de siempre más el aviso de Angel, y nada más. */
  assert.match(app, /const isDialogOpen = otherDialogOpen \|\| noticeVisible\n/)
  assert.match(app, /const closeDialogs = useCallback\(\(\) => \{\n\s*dismissNotice\(\)\n\s*setExportOpen\(false\)/)
  assert.doesNotMatch(source('api.js'), /marketSeen|market\/seen|markMarketSeen/, 'api.js sigue leyendo o mandando el «ya lo vi»')
  assert.doesNotMatch(source('MarketBell.jsx'), /onOpen\b/, 'la campana sigue avisando que se abrió')
  assert.doesNotMatch(source('styles.css'), /\.wanted-list|\.dialog\.wanted/, 'la hoja del cartel sigue')
  assert.ok(!USE_LABELS['app.wanted.see'] && !USE_LABELS['app.wanted.later'], 'los botones del cartel siguen en el contador')
})

/* «ME FALTAN» ES UN CHECK JUNTO A LOS FILTROS (2026-12-15). Angel: «agregá un check en el mercado
   de "Me faltan" con los filtros». Fue una pestaña, que existía sólo si había alguna y no se podía
   usar adentro del catálogo de un vendedor. Lo que lista es lo de siempre —las que llevan el
   cartelito «Te falta», ni una más—, así que la campana, el número del botón y la lista cierran. */
test('en el Mercado: «Te falta» va en la caja de los carteles, y «Me faltan» es un check junto a los filtros', () => {
  const market = source('Market.jsx')
  assert.match(market, /if \(!status && !wanted && !state\) return null\n\s*return \(\n\s*<span className="market-card-chips">/, 'una carta que sólo lleva «Te falta» se quedó sin caja')
  /* Se escribe UNA vez, en la caja de los carteles (`ListingChips`), que usan la tarjeta y la
     publicación abierta: en las dos va sobre la foto, en el mismo lugar. */
  assert.equal(market.match(/market-status market-wanted/g).length, 1, 'el cartelito se escribe en la caja de los carteles, y en ningún otro lado')
  assert.equal(market.match(/<ListingChips /g).length, 2, 'la caja de los carteles va en la tarjeta y en la publicación abierta')
  /* Ni una propia ni una vendida «te faltan», diga lo que diga el conjunto que llegó al arrancar. */
  assert.match(market, /const isWanted = \(listing\) => wanted\.has\(listing\.id\) && !listing\.mine && !isSold\(listing\)\n/)
  /* EL CHECK VALE SOBRE LO PUBLICADO —«Todas» y el catálogo de un vendedor— y sólo con sesión:
     sin ella no hay colección con la que cruzar, y entre las propias nunca hay una que te falte. */
  assert.match(market, /const wantedOn = onlyWanted && !guest && shownTab === 'feed'\n/)
  assert.match(market, /const visible = wantedOn \? list\?\.filter\(isWanted\) \?\? null : list\n/)
  /* Con el check puesto es OTRA lista: se vuelve a pedir, y no se mezcla con la de sin él. */
  assert.match(market, /const listKey = `\$\{shownTab\}\|\$\{wantedOn \? 'wanted' : ''\}\|\$\{collection\}\|/)
  /* Va CON los filtros, último, y se dibuja sólo donde vale. */
  assert.match(market, /\{!guest && shownTab === 'feed' && \(\n\s*<label className="market-check market-filter-check">\n\s*<input type="checkbox" checked=\{onlyWanted\} onChange=\{\(e\) => setOnlyWanted\(e\.target\.checked\)\} \/>\n\s*<span>Me faltan<\/span>\n\s*<\/label>\n\s*\)\}\n\s*<\/div>/,
    'el check no está al final del bloque de los filtros')
  /* Y YA NO ES UNA PESTAÑA: con las dos cosas, lo mismo estaría dos veces en la pantalla. */
  assert.doesNotMatch(market, /id: 'wanted'/, 'volvió la pestaña «Me faltan»')
  assert.doesNotMatch(market, /chosenTab/)
  /* (Desde el 2026-12-16 marca la que se LISTA, que adentro del catálogo propio es «Las mías»: ver own-catalog.test.js.) */
  assert.match(market, /<Segmented label="Qué publicaciones ver" use="market\.tab\." value=\{shownTab\} onChange=\{changeTab\} options=\{tabs\} \/>/)
  assert.doesNotMatch(source('use-labels.js'), /market\.tab\.wanted/, 'quedó el renglón de un botón que ya no existe')
  /* Sin nada que le falte en venta, lo dice con la regla: de las expansiones que está juntando. */
  assert.match(market, /: wantedOn \? `De las expansiones que estás juntando, \$\{sellerMode \? 'este vendedor no tiene' : 'no hay en venta'\} ninguna carta que te falte\.`\n/)
  /* Con el check puesto, un catálogo vacío no ofrece «Ir al Mercado»: está filtrado, no vacío. */
  assert.match(market, /\{sellerMode && !ownCatalog && !filtered && !wantedOn && <button data-use="market\.empty\.feed"/)
  const css = source('market.css')
  assert.match(css, /\.market-wanted \{ border-color: var\(--accent\); background: var\(--accent\); color: var\(--on-accent\); \}/, 'sin su regla, «Te falta» sale gris')
  assert.match(css, /\.market-filter-check \{[^}]*-webkit-tap-highlight-color: transparent;[^}]*\}/, 'en el teléfono, el recuadro azul al tocar')
})

/* EL CHECK VA EN LA FILA DE LOS DESPLEGABLES, COMO UN CONTROL MÁS (2026-12-15, el mismo día).
   Salió en un renglón aparte, suelto debajo de los filtros, y Angel lo rechazó al verlo: «está muy
   mal integrado ese ui, cómo lo vas a poner abajo en un salto de línea». */
test('el check «Me faltan» va en la fila de los desplegables, con la misma caja', () => {
  const css = source('market.css')
  const rule = (selector) => {
    const found = new RegExp(`\\n${selector.replace(/[.-]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)
    assert.ok(found, `falta la regla ${selector}`)
    return found[1]
  }
  const valueOf = (body, prop) => new RegExp(`(?:^|[;\\s])${prop}:\\s*([^;]+);`).exec(body)?.[1].trim()
  /* LA MISMA CAJA QUE UN DESPLEGABLE: son dos reglas, y si una cambia sin la otra el check deja
     de leerse como un filtro más de esa fila. */
  const select = rule('.market-filter select'), box = rule('.market-filter-check')
  for (const prop of ['min-height', 'border', 'border-radius', 'background', 'font-size']) {
    assert.ok(valueOf(select, prop), `el desplegable no dice su ${prop}`)
    assert.equal(valueOf(box, prop), valueOf(select, prop), `la caja del check y la de un desplegable no coinciden en ${prop}`)
  }
  /* DE 640 PX PARA ARRIBA, EN LA MISMA FILA: los filtros son una fila que no se parte, alineada
     por abajo (los desplegables llevan su rótulo arriba y el check no), y el check no se achica. */
  const row = /@media \(min-width: 640px\) \{\s*\.market-filters \{ display: flex; align-items: flex-end; \}\s*\.market-filter \{ flex: 0 100 220px; min-width: 130px; \}\s*\.market-filter-wide \{ flex-shrink: 1; min-width: 0; \}\s*\}/
  assert.match(css, row)
  assert.equal(valueOf(box, 'flex'), 'none')
  assert.doesNotMatch(css, /\.market-filters \{[^}]*flex-wrap/, 'si la fila se parte, el check vuelve a quedar solo en un renglón')
  /* CUANDO NO ENTRAN A 220, CEDEN PRIMERO COLECCIÓN Y TIPO (cien veces más que el de expansión,
     hasta su mínimo): lo que dicen es corto, y los nombres de las expansiones son largos. Parejo,
     «Guerreros Legendarios 1» salía cortado de 1024 a 1100 px, que es una compu. Y ese mínimo
     sólo vale si la fila va DESPUÉS de la regla de base, que dice `min-width: 0`. */
  const base = css.indexOf('\n.market-filter { display: flex; flex-direction: column;')
  assert.ok(base > 0 && css.search(row) > base, 'la fila de 640 px tiene que ir después de la regla de base de .market-filter: si no, su min-width no vale')
  /* EN EL TELÉFONO NO ENTRA AL LADO —dos desplegables ya llenan el ancho—: va debajo y AL ANCHO
     ENTERO, como un campo más, no suelto a la izquierda. */
  assert.equal(valueOf(box, 'grid-column'), '1 / -1')
  assert.equal(valueOf(box, 'justify-self'), undefined, 'en el teléfono el check volvió a quedar suelto a la izquierda')
  /* Sigue después de `.market-check`: misma especificidad, gana la última del archivo. */
  assert.ok(css.indexOf('\n.market-filter-check {') > css.indexOf('\n.market-check {'), 'la regla del check de los filtros tiene que ir después de .market-check')
})

/* LA PUBLICACIÓN ABIERTA DICE CÓMO ESTÁS CON ESA CARTA, SIEMPRE (2026-12-15; Angel: «quiero que
   agregues info de si la carta que estás viendo te falte», y eligió «siempre, los cuatro casos»):
   te falta, no la tenés (de una expansión sin empezar), te falta esta variante, o ya la tenés y
   en qué estado. Sale de la colección de AHORA y de la misma regla del aviso (`cardStanding`, que
   comparte `standingOf` con `wantedOnSale`: lo ata `standing.test.js` sobre los catálogos de
   verdad), no del conjunto que se armó al abrir la app: una publicación que salió después también
   lo dice. Fue una frase suelta que sólo distinguía «te falta» de «te falta la variante». */
test('la publicación abierta dice cómo estás con esa carta, con la colección de ahora', () => {
  const app = source('App.jsx')
  /* La app le pasa la colección al Mercado: las cantidades sólo cuando ya llegaron (un `{}` de
     «todavía no sé» diría «no la tenés» de todas), y los estados. */
  assert.match(app, /wanted=\{wantedIds\} wantedRequest=\{wantedRequest\}\n?\s*quantities=\{collectionLoaded \? collectionData\.cantidades : null\} conditions=\{collectionData\.estados\}/)
  assert.doesNotMatch(app, /wantedVariant/, 'quedó la cuenta aparte de las variantes: hoy sale de `cardStanding`')
  const market = source('Market.jsx')
  assert.doesNotMatch(market, /wantedVariant/)
  assert.match(market, /quantities = null, conditions = null, accountId = null,\n/)
  /* Sólo de una CARTA (un lote no es un casillero del álbum) y sólo con sesión. */
  assert.match(market, /const openedStanding = useMemo\(\n\s*\(\) => \(opened\?\.kind === 'card' && !guest \? cardStanding\(opened\.cardKey, catalogs, quantities, conditions\) : null\),\n\s*\[opened, guest, catalogs, quantities, conditions\]\n\s*\)/)
  assert.match(market, /standing=\{openedStanding\}/)
  /* NUNCA en una propia ni en una vendida: de ésas no hay nada que decidir. */
  assert.match(market, /const own = !guest && !listing\.mine && !sold \? standingText\(standing, listing\) : null\n/)
  /* El cartel «Te falta» de la foto sale de esa MISMA cuenta: no puede decir una cosa la foto y otra el bloque. */
  assert.match(market, /const wanted = !!own && \(standing\.kind === 'missing' \|\| standing\.kind === 'variant'\)\n/)
  /* EL BLOQUE: el cuadrito es esa carta como se ve en el álbum —su número, con los colores de
     «me falta» o del estado en que la tenés— y al lado, la frase. */
  assert.match(market, /\{own && \(\n\s*<div className=\{`market-standing market-standing-\$\{own\.tone\}`\}>\n\s*<span className=\{`market-standing-tile market-tile-\$\{own\.tile\}`\} aria-hidden="true">\{standing\.n\}<\/span>\n\s*<p className="market-standing-text">\n\s*<b>\{own\.title\}<\/b>\n\s*\{own\.detail && <span>\{own\.detail\}<\/span>\}/)
  const css = source('market.css')
  assert.match(css, /\n\.market-standing-tile \{[^}]*border: 1px solid var\(--missing-line\);[^}]*background: var\(--missing-bg\);[^}]*color: var\(--missing-ink\);/)
  for (const tile of ['good', 'perfect', 'replace', 'owned'])
    assert.ok(css.includes(`\n.market-tile-${tile} { border-color: var(--${tile}-line); background: var(--${tile}-bg); color: var(--${tile}-ink); }`), `el cuadrito de «${tile}» no lleva los colores de su casillero`)
  /* El que LLAMA (te falta, o la que se vende está mejor que la tuya) va con el acento. */
  assert.match(css, /\n\.market-standing-call \{ border-color: var\(--accent\); background: var\(--accent-wash\); \}/)
})

/* LAS DOS CAJAS AL ENTRAR AL MERCADO (2026-12-29). Idea de Angel del 2026-12-16 —usar la caja que
   decía «Tu catálogo» «para avisar cosas útiles»—, hecha cuando la pidió: arriba de las pestañas,
   al admin lo que espera su revisión con «Ver por aprobar», y a cualquiera con sesión las cartas
   que le faltan en venta con «Verlas», que pone el check «Me faltan» y suelta los otros filtros,
   EXACTAMENTE lo que hace el pedido de la campana. Son las MISMAS frases del botón «Mercado», el
   cartel y la campana: un número, una frase. */
test('al entrar al Mercado, dos cajas con la frase de siempre: lo que espera revisión (admin) y lo que te falta (todos), cada una con su botón', () => {
  assert.equal(pendingPhrase(1), 'Una publicación espera tu revisión')
  assert.equal(pendingPhrase(3), '3 publicaciones esperan tu revisión')
  assert.equal(pendingPhrase(0), '')
  assert.equal(marketLabel(true, 3, 0), `Mercado, en beta. ${pendingPhrase(3)}`, 'el botón «Mercado» la dice con la misma función')
  const market = source('Market.jsx')
  /* La del admin: con algo que espera y fuera de «Por aprobar», donde ya lo está mirando. */
  assert.match(market, /\{admin && pendingCount > 0 && shownTab !== 'review' && \(\n\s*<div className="market-callout market-notice">\n\s*<p className="market-callout-text">\{pendingPhrase\(pendingCount\)\}\.<\/p>\n\s*<div className="market-callout-actions">\n\s*<button data-use="market\.notice\.review" type="button" className="market-button market-button-primary" onClick=\{\(\) => changeTab\('review'\)\}>Ver por aprobar<\/button>/,
    'la caja del admin no está, o no es la caja de siempre con la frase de siempre')
  /* La de lo que te falta: con sesión, en el feed de todos (no en un catálogo ni en «Las mías»),
     sin el check puesto, y sólo si hay alguna. */
  assert.match(market, /\{!guest && !sellerMode && shownTab === 'feed' && !wantedOn && wanted\.size > 0 && \(\n\s*<div className="market-callout market-notice">\n\s*<p className="market-callout-text">\{wantedPhrase\(wanted\.size\)\}\.<\/p>\n\s*<div className="market-callout-actions">\n\s*<button data-use="market\.notice\.wanted" type="button" className="market-button market-button-primary" onClick=\{showWanted\}>Verlas<\/button>/,
    'la caja de lo que te falta no está, o no es la caja de siempre con la frase de siempre')
  /* «Verlas» es UNA función con el pedido de la campana: si se separan, «Verlas» mostraría menos que el número. */
  assert.match(market, /const showWanted = \(\) => \{ setTab\('feed'\); setOnlyWanted\(true\); setCollection\('all'\); setKind\('all'\); setExpansion\('all'\) \}/)
  assert.match(market, /useEffect\(\(\) => \{\n\s*if \(!wantedRequest\.on\) return\n\s*showWanted\(\)\n\s*\}, \[wantedRequest\]\)/)
  /* Van ARRIBA de las pestañas, y la del admin primero: es trabajo suyo. */
  const review = market.indexOf('data-use="market.notice.review"')
  const wantedBox = market.indexOf('data-use="market.notice.wanted"')
  const tabs = market.indexOf('<Segmented label="Qué publicaciones ver"')
  assert.ok(review > 0 && wantedBox > review && tabs > wantedBox, 'las cajas van antes de las pestañas, la del admin primero')
  /* La caja es la de siempre; lo único suyo es el texto en tinta llena, que es una frase para actuar. */
  assert.match(source('market.css'), /\n\.market-notice \.market-callout-text \{ color: var\(--ink\); \}/)
  /* Sus nombres para el contador de botones; el del admin no figura como «nadie lo toca». */
  assert.ok(USE_LABELS['market.notice.review'] && USE_LABELS['market.notice.wanted'], 'falta el nombre de alguna de las dos cajas')
  assert.ok(ADMIN_USES.has('market.notice.review'), 'la caja del admin sólo la ve el admin')
})

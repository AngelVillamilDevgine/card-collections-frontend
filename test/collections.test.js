// `collections.js` es el corazón del modelo de variantes y no tenía un solo test.
//
// Los otros dos archivos prueban los CATÁLOGOS, que se leen en caliente. Esto prueba el
// CÓDIGO que los interpreta, y son preguntas distintas: un catálogo perfecto con este
// módulo roto ofrece variantes que no corresponden, esconde casilleros que el usuario
// cargó, o —la peor— le dice al pie que borre cartas que apuntan a un hueco que existe.
//
// Cada test de acá está por un camino que si se rompe NO se ve compilando ni mirando la
// pantalla con los datos de hoy: hace falta tener la fila guardada, o un id con la forma
// justa, para que aparezca.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  parseNumberList, bulkTargets, bulkPlan, expansionRangeText, bandRangeText, numberRuns,
  COLLECTIONS, DEFAULT_COLLECTION, readCollection, readHiddenCollections, rememberHiddenCollections, visibleCollections, albumNames, cardLabel, cardDetail, listLabel, albumPercent,
  withVariants, variantsFor, slotKey, slotsOf, missingVariantsOf, albumTally, closestToComplete, drawableVariants, pointsToASlot, numbersOf,
  slotOf, slotName, orphanName, completionBy, countsInTally, isExportable, expansionForNumber, plainNumberRun, finishGuide, holeOwned,
} from '../src/collections.js'
import { columnStyleOf, tintOf } from '../src/color.js'

/* Una expansión como sale de un json, para no depender de los catálogos de verdad: lo que
   se prueba acá es el código, y tiene que seguir andando el día que los datos cambien. */
const GOLD = { id: 'dor', nombre: 'Dorado', corto: 'Dor' }
const SILVER = { id: 'pla', nombre: 'Plateado', corto: 'Pla' }
const GLITTER = { id: 'gli', nombre: 'Glitter', corto: 'Gli' }

const makeExpansion = (e, raw = {}) => withVariants(e, raw)

// ---------------------------------------------------------------- numbersOf

test('numbersOf: la lista suelta gana sobre el rango, que es para lo que existe', () => {
  /* Un set de números que no son una corrida —las 13 cartas que repiten número, por
     ejemplo— sólo se puede escribir así. Si esto se rompe, esas cartas no se dibujan. */
  assert.deepEqual(numbersOf({ numeros: [103, 109, 124], desde: 1, hasta: 900 }), [103, 109, 124])
  assert.deepEqual(numbersOf({ desde: 5, hasta: 8 }), [5, 6, 7, 8], 'el rango incluye las dos puntas')
  assert.deepEqual(numbersOf({ numeros: [] }), [], 'una lista vacía es vacía, no el rango')
})

// ---------------------------------------------------------------- withVariants

test('withVariants: `cartas` pasa a Set, que es lo que `variantsFor` necesita', () => {
  /* El test de Leyenda tenía su propia copia justamente porque no podía llamar a
     `variantsFor` con listas. Si esto se rompe, `g.cartas.has` revienta. */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 3, grupos: [{ cartas: [2], variantes: [GOLD] }] })
  assert.ok(e.grupos[0].cartas instanceof Set)
  assert.ok(e.grupos[0].cartas.has(2))
})

test('withVariants: `variantes` queda siendo la UNIÓN, que es lo que se dibuja', () => {
  const e = makeExpansion({
    id: 'x', desde: 1, hasta: 40,
    grupos: [{ cartas: [1], variantes: [GOLD] }, { cartas: [2], variantes: [SILVER, GOLD] }],
  })
  assert.deepEqual(e.variantes.map((v) => v.id), ['dor', 'pla'], 'sin repetir y en orden de aparición')
  /* Y sigue siendo distinta de lo que ofrece cada carta: eso es el bug que Angel vio en
     la 957 y en la 1069. */
  assert.deepEqual(variantsFor(e, 1).map((v) => v.id), ['dor'])
  assert.deepEqual(variantsFor(e, 3).map((v) => v.id), [], 'una carta sin grupo no ofrece nada')
})

test('withVariants: una suelta de la expansión no la puede redefinir un grupo', () => {
  /* La copia que tenía el test de Leyenda hacía lo contrario: el grupo pisaba el rótulo
     de la suelta. Nadie lo iba a notar hasta que una expansión tuviera las dos cosas. */
  const otherGold = { id: 'dor', nombre: 'Dorado de la caja', corto: 'Caja' }
  const e = makeExpansion({
    id: 'x', desde: 1, hasta: 9, variantes: [GOLD],
    grupos: [{ cartas: [1], variantes: [otherGold] }],
  })
  assert.equal(e.variantes.find((v) => v.id === 'dor').nombre, 'Dorado')
})

test('withVariants: sin grupos ni sueltas hereda las de la colección, y si no, ninguna', () => {
  const inherited = makeExpansion({ id: 'x', desde: 1, hasta: 9 }, { variantes: [GLITTER] })
  assert.deepEqual(inherited.variantes.map((v) => v.id), ['gli'])
  /* Y todo Cromeros cae acá: ninguna variante en ningún lado. */
  const bare = makeExpansion({ id: 'exp-1', desde: 1, hasta: 129 })
  assert.deepEqual(bare.variantes, [])
  assert.deepEqual(variantsFor(bare, 5), [], 'y entonces el toque no pregunta nada')
})

test('withVariants: `cardNumbers` sale de numbersOf, no de desde/hasta a mano', () => {
  assert.deepEqual(makeExpansion({ id: 'x', numeros: [7, 9] }).cardNumbers, [7, 9])
  assert.deepEqual(makeExpansion({ id: 'x', desde: 2, hasta: 4 }).cardNumbers, [2, 3, 4])
})

// ---------------------------------------------------------------- variantsFor

test('variantsFor: una carta en dos grupos ofrece la unión de los dos', () => {
  /* En la 4ta los colores y el glitter son dos planillas distintas, y hay cartas en las
     dos. Ofrecer sólo las del primer grupo que la contenga sería perder la otra mitad. */
  const e = makeExpansion({
    id: 'x', desde: 1, hasta: 9,
    grupos: [{ cartas: [1, 2], variantes: [GOLD, SILVER] }, { cartas: [2], variantes: [GLITTER] }],
  })
  assert.deepEqual(variantsFor(e, 2).map((v) => v.id), ['dor', 'pla', 'gli'])
  assert.deepEqual(variantsFor(e, 1).map((v) => v.id), ['dor', 'pla'])
})

test('variantsFor: las sueltas valen para TODAS las cartas, también las que están en un grupo', () => {
  const e = makeExpansion({
    id: 'x', desde: 1, hasta: 9, variantes: [GLITTER],
    grupos: [{ cartas: [1], variantes: [GOLD] }],
  })
  assert.deepEqual(variantsFor(e, 1).map((v) => v.id), ['dor', 'gli'])
  assert.deepEqual(variantsFor(e, 8).map((v) => v.id), ['gli'])
})

test('variantsFor: sin expansión no revienta, devuelve nada', () => {
  /* Se la llama mientras un catálogo todavía no cargó. */
  assert.deepEqual(variantsFor(null, 1), [])
  assert.deepEqual(variantsFor(undefined, 1), [])
})

// ---------------------------------------------------------------- slotKey / slotsOf

test('slotKey: la variante es un SUFIJO en el id de la expansión y nada más', () => {
  assert.equal(slotKey('ley-5', 551), 'ley-5:551')
  assert.equal(slotKey('ley-5', 551, 'e'), 'ley-5-e:551')
  assert.equal(slotKey('ley-5', 551, null), 'ley-5:551', 'sin variante no se agrega el guion')
  assert.equal(slotKey('ley-5', 551, ''), 'ley-5:551')
})

test('slotsOf: un hueco sin nada es UN casillero vacío, la carta que te falta', () => {
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 9, grupos: [{ cartas: [1], variantes: [GOLD] }] })
  assert.deepEqual(slotsOf(e, 1, variantsFor(e, 1), {}), [{ cardKey: 'x:1', variant: null }])
  /* Una cantidad en cero es lo mismo que no tenerla: no dibuja casillero de variante. */
  assert.deepEqual(slotsOf(e, 1, variantsFor(e, 1), { 'x-dor:1': 0 }), [{ cardKey: 'x:1', variant: null }])
})

test('slotsOf: SI TENÉS LA VARIANTE Y NO LA BASE, el casillero base no se dibuja', () => {
  /* Sin esta regla quedaba una carta en blanco diciendo «me falta» justo al lado de la
     misma carta que sí tenés, y el filtro «Me faltan» la contaba. */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 9, grupos: [{ cartas: [1], variantes: [GOLD, SILVER] }] })
  const vs = variantsFor(e, 1)
  assert.deepEqual(slotsOf(e, 1, vs, { 'x-dor:1': 1 }), [{ cardKey: 'x-dor:1', variant: GOLD }])
  /* Con la base sí, y la base va primera. */
  assert.deepEqual(
    slotsOf(e, 1, vs, { 'x:1': 1, 'x-pla:1': 3 }),
    [{ cardKey: 'x:1', variant: null }, { cardKey: 'x-pla:1', variant: SILVER }]
  )
})

// ---------------------------------------------------------------- missingVariantsOf

test('missingVariantsOf: cuenta sólo donde YA TENÉS algo — lo demás va en «Me faltan»', () => {
  /* Es la cuenta compartida entre la lista «Me faltan variantes» del exportar y el filtro
     «Faltan variantes»: los dos conjuntos no se pisan con «Me faltan». */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 9, grupos: [{ cartas: [1, 2], variantes: [GOLD, SILVER] }] })
  assert.deepEqual(missingVariantsOf(e, 1, {}), [], 'sin nada, la carta entera te falta')
  assert.deepEqual(missingVariantsOf(e, 1, { 'x-dor:1': 0 }), [], 'una cantidad en cero es no tenerla')
  assert.deepEqual(missingVariantsOf(e, 1, { 'x:1': 1 }).map((v) => v.id), ['dor', 'pla'],
    'con la base sola te faltan todas las ofrecidas')
  assert.deepEqual(missingVariantsOf(e, 1, { 'x-dor:1': 1 }).map((v) => v.id), ['pla'],
    'tener una variante sin la base también es tener algo')
  assert.deepEqual(missingVariantsOf(e, 1, { 'x:1': 1, 'x-dor:1': 1, 'x-pla:1': 2 }), [],
    'con todas no falta ninguna')
})

test('missingVariantsOf: una carta sin variantes ofrecidas nunca aparece', () => {
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 9, grupos: [{ cartas: [1], variantes: [GOLD] }] })
  assert.deepEqual(missingVariantsOf(e, 8, { 'x:8': 3 }), [], 'la 8 no está en ningún grupo')
})

test('missingVariantsOf: tener SÓLO una variante que el catálogo ya no declara es tener algo', () => {
  /* Es lo que deja una corrección de id del catálogo (ya pasó: hgl → hol). Ese hueco se
     dibuja y summary lo pinta como tenido; mirando sólo base + declaradas acá parecía
     vacío, y la carta quedaba invisible para «Me faltan» Y para «Faltan variantes» a la
     vez. Lo encontró la revisión. «Tenés algo» se decide con las DIBUJABLES. */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 9, grupos: [{ cartas: [1], variantes: [GOLD, SILVER] }] })
  const quantities = { 'x-hgl:1': 1 }
  const drawable = drawableVariants([e], quantities)['x']
  assert.deepEqual(missingVariantsOf(e, 1, quantities, drawable).map((v) => v.id), ['dor', 'pla'],
    'le faltan las dos ofrecidas, aunque lo único tenido sea un sufijo viejo')
})

// ---------------------------------------------------------------- albumTally

test('albumTally: cuenta HUECOS, no casilleros — dos variantes del mismo número son uno', () => {
  /* Es la cuenta que muestran el avance del encabezado y el selector de álbum. Contando
     casilleros, tener la 1 en dos fondos daría «3 de 2». */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 2, grupos: [{ cartas: [1], variantes: [GOLD, SILVER] }] })
  assert.deepEqual(albumTally([e], {}), { total: 2, owned: 0 })
  assert.deepEqual(albumTally([e], { 'x-dor:1': 1, 'x-pla:1': 1 }), { total: 2, owned: 1 },
    'dos variantes del mismo número son UN hueco')
  assert.deepEqual(albumTally([e], { 'x:1': 3 }), { total: 2, owned: 1 }, 'tres repetidas son un hueco')
  assert.deepEqual(albumTally([e], { 'x:1': 1, 'x:2': 1 }), { total: 2, owned: 2 })
  assert.deepEqual(albumTally([e], { 'x:1': 0 }), { total: 2, owned: 0 }, 'una cantidad en cero no es tener')
})

test('albumTally: una variante que el catálogo ya no declara igual cuenta como tenida', () => {
  /* Mismo criterio que la banda de la expansión y que el festejo: si no, el selector
     diría «faltan 2» sobre un hueco que la grilla dibuja como tuyo. */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 2, grupos: [{ cartas: [1], variantes: [GOLD] }] })
  assert.deepEqual(albumTally([e], { 'x-hgl:1': 1 }), { total: 2, owned: 1 })
})

test('albumTally: sin catálogo no revienta', () => {
  /* Se la llama mientras un archivo todavía no cargó. */
  assert.deepEqual(albumTally(null, {}), { total: 0, owned: 0 })
  assert.deepEqual(albumTally([], {}), { total: 0, owned: 0 })
})

// ---------------------------------------------------------------- closestToComplete

test('closestToComplete: la que menos le falta, y sólo si está EMPEZADA', () => {
  /* Una expansión en cero no está «cerca» de nada: sin esa guarda, la más chica del
     álbum saldría elegida apenas entrás, antes de marcar la primera carta. */
  const chica = makeExpansion({ id: 'chica', desde: 1, hasta: 3 })
  const grande = makeExpansion({ id: 'grande', desde: 1, hasta: 20 })
  assert.equal(closestToComplete([chica, grande], {}), null, 'sin nada cargado no dice nada')
  assert.equal(closestToComplete([chica, grande], { 'grande:1': 1 }), null,
    'con una sola de veinte no está cerca')
  const casi = { 'grande:1': 1 }
  for (let n = 2; n <= 18; n++) casi[`grande:${n}`] = 1
  assert.deepEqual(closestToComplete([chica, grande], casi), { exp: grande, faltan: 2 })
})

test('closestToComplete: con dos candidatas elige la que MENOS le falta', () => {
  /* El caso que de verdad ejercita la comparación: dos expansiones empezadas y las dos
     dentro del límite. Sin este test, invertir el `<` por un `>` pasaba en verde. */
  const cerca = makeExpansion({ id: 'cerca', desde: 1, hasta: 10 })
  const lejos = makeExpansion({ id: 'lejos', desde: 1, hasta: 10 })
  const q = {}
  for (let n = 1; n <= 9; n++) q[`cerca:${n}`] = 1   // le falta 1
  for (let n = 1; n <= 6; n++) q[`lejos:${n}`] = 1   // le faltan 4
  assert.deepEqual(closestToComplete([lejos, cerca], q), { exp: cerca, faltan: 1 },
    'aunque la otra venga primera en el catálogo')
})

test('closestToComplete: una completa no cuenta, y empata por la más chica', () => {
  const a = makeExpansion({ id: 'a', desde: 1, hasta: 3 })
  const b = makeExpansion({ id: 'b', desde: 1, hasta: 8 })
  /* `a` completa y `b` a una: tiene que elegir `b`, que es la que falta. */
  const q = { 'a:1': 1, 'a:2': 1, 'a:3': 1 }
  for (let n = 1; n <= 7; n++) q[`b:${n}`] = 1
  assert.deepEqual(closestToComplete([a, b], q), { exp: b, faltan: 1 })
  /* Las dos a una: gana la más chica, que es la que se termina antes. */
  const empate = { 'a:1': 1, 'a:2': 1 }
  for (let n = 1; n <= 7; n++) empate[`b:${n}`] = 1
  assert.equal(closestToComplete([a, b], empate).exp, a)
})

test('closestToComplete: «tener» es lo mismo que cuenta la banda', () => {
  /* Con la variante y sin la base, el hueco está tenido: si acá contara distinto, el
     aviso podría decir «te falta 1» con la banda diciendo «3 de 3». */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 3, grupos: [{ cartas: [1], variantes: [GOLD] }] })
  assert.deepEqual(closestToComplete([e], { 'x-dor:1': 1, 'x:2': 1 }), { exp: e, faltan: 1 })
  assert.equal(closestToComplete([e], { 'x-dor:1': 1, 'x:2': 1, 'x:3': 1 }), null, 'completa no avisa')
})

test('closestToComplete: el tope decide hasta dónde es «cerca»', () => {
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 20 })
  const q = {}
  for (let n = 1; n <= 12; n++) q[`x:${n}`] = 1   // le faltan 8
  assert.equal(closestToComplete([e], q), null, 'con el tope de 5 no avisa')
  assert.deepEqual(closestToComplete([e], q, 10), { exp: e, faltan: 8 })
})

// ---------------------------------------------------------------- drawableVariants

test('drawableVariants: un sufijo que el catálogo NO declara se dibuja igual', () => {
  /* Es la red que deja corregir el catálogo. Sin esto, una fila guardada con el id viejo
     se volvía invisible: no estaba en la grilla, el pie no la ofrecía como huérfana —a
     propósito— y seguía ocupando una fila. Invisible es peor que borrada. */
  const expansions = [makeExpansion({ id: 'ley-6', desde: 727, hasta: 902, grupos: [{ cartas: [824], variantes: [GOLD] }] })]
  const drawable = drawableVariants(expansions, { 'ley-6-hgl:824': 1 })
  assert.deepEqual(drawable['ley-6'].map((v) => v.id), ['dor', 'hgl'])
  assert.equal(drawable['ley-6'][1].nombre, 'HGL', 'el rótulo sale del id en mayúscula: la señal de que le falta el renglón')
})

test('drawableVariants: lo declarado no se duplica ni se pierde el orden', () => {
  const expansions = [makeExpansion({ id: 'x', desde: 1, hasta: 9, grupos: [{ cartas: [1], variantes: [GOLD, SILVER] }] })]
  const drawable = drawableVariants(expansions, { 'x-dor:1': 2, 'x-pla:1': 1 })
  assert.deepEqual(drawable['x'].map((v) => v.id), ['dor', 'pla'])
})

test('drawableVariants: una cantidad en cero no inventa una variante', () => {
  /* Una fila en cero es una carta que NO tenés: no puede agregar un casillero. */
  const expansions = [makeExpansion({ id: 'x', desde: 1, hasta: 9 })]
  assert.deepEqual(drawableVariants(expansions, { 'x-zzz:1': 0 })['x'], [])
})

test('drawableVariants: la clave base nunca se lee como una variante', () => {
  /* `ley-2-3:200` es la carta 200 de «Expansiones 2 y 3», no la variante «3» de un
     `ley-2`. Se lee contra el id más largo primero justamente por esto. */
  const expansions = [makeExpansion({ id: 'ley-2-3', desde: 177, hasta: 384 }), makeExpansion({ id: 'ley-4', desde: 385, hasta: 550 })]
  const drawable = drawableVariants(expansions, { 'ley-2-3:200': 1, 'ley-4:400': 1 })
  assert.deepEqual(drawable['ley-2-3'], [])
  assert.deepEqual(drawable['ley-4'], [])
})

test('drawableVariants: con un id que es prefijo de otro, gana el más largo', () => {
  /* Es para lo que existe el `sort` por largo, y sin él la variante se le colgaba a la
     expansión equivocada: `ley-6-dor:824` leído contra un `ley` da la variante «6-dor»
     de `ley`, que ni existe. Hoy ningún par de ids es así, y esto es lo que hace que
     agregar uno no rompa nada en silencio. */
  const expansions = [
    makeExpansion({ id: 'ley', desde: 1, hasta: 1078 }),
    makeExpansion({ id: 'ley-6', desde: 727, hasta: 902 }),
  ]
  const drawable = drawableVariants(expansions, { 'ley-6-dor:824': 1 })
  assert.deepEqual(drawable['ley-6'].map((v) => v.id), ['dor'])
  assert.deepEqual(drawable['ley'], [], 'y no se le cuelga a `ley` una variante «6-dor»')
})

test('drawableVariants: una clave de otra colección no se mete en ésta', () => {
  const expansions = [makeExpansion({ id: 'ley-5', desde: 551, hasta: 726 })]
  const drawable = drawableVariants(expansions, { 'exp-1:5': 1, 'sin-dos-puntos': 1 })
  assert.deepEqual(drawable['ley-5'], [])
})

test('drawableVariants: sin catálogo y sin cantidades no revienta', () => {
  assert.deepEqual(drawableVariants(null, null), {})
  assert.deepEqual(drawableVariants(undefined, undefined), {})
})

// ---------------------------------------------------------------- pointsToASlot

const CATALOGS = {
  cromeros: { expansiones: [makeExpansion({ id: 'exp-1', corto: 'E1', desde: 1, hasta: 129 })] },
  leyenda: {
    expansiones: [makeExpansion({
      id: 'ley-6', corto: 'E6', desde: 727, hasta: 902,
      grupos: [{ cartas: [824], variantes: [GOLD] }],
    })],
  },
}

test('pointsToASlot: la base y la variante declarada apuntan a un hueco', () => {
  assert.equal(pointsToASlot('exp-1:1', CATALOGS), true)
  assert.equal(pointsToASlot('ley-6:824', CATALOGS), true)
  assert.equal(pointsToASlot('ley-6-dor:824', CATALOGS), true)
})

test('pointsToASlot: UN SUFIJO DESCONOCIDO TAMBIÉN, y esto es lo que evita un borrado', () => {
  /* Si sacás una línea de `"variantes"`, esas filas siguen apuntando a un hueco que
     existe. Editar un json no puede ofrecer borrar cartas de verdad. */
  assert.equal(pointsToASlot('ley-6-hgl:824', CATALOGS), true)
  assert.equal(pointsToASlot('ley-6-lo-que-sea:902', CATALOGS), true)
})

test('pointsToASlot: un número fuera de la corrida NO apunta a nada', () => {
  /* Éste es el caso que el pie tiene que ofrecer sacar: un `"hasta"` mal tipeado. */
  assert.equal(pointsToASlot('exp-1:200', CATALOGS), false)
  assert.equal(pointsToASlot('ley-6:1', CATALOGS), false)
  assert.equal(pointsToASlot('ley-6-dor:1', CATALOGS), false)
})

test('pointsToASlot: una expansión que no existe, y una clave sin forma de clave', () => {
  assert.equal(pointsToASlot('exp-99:1', CATALOGS), false)
  assert.equal(pointsToASlot('exp-1', CATALOGS), false, 'sin los dos puntos')
  assert.equal(pointsToASlot('exp-1:', CATALOGS), false, 'sin número')
  assert.equal(pointsToASlot('exp-1:hola', CATALOGS), false)
})

test('pointsToASlot: una colección que NO cargó no hace que todo sea huérfano', () => {
  /* `loadCatalogs` devuelve `null` para la que falló. Si esto reventara o dijera `false`
     de todo, el pie ofrecería borrar la colección entera por un archivo que no llegó. */
  const withOneFailed = { cromeros: CATALOGS.cromeros, leyenda: null }
  assert.equal(pointsToASlot('exp-1:1', withOneFailed), true)
  assert.equal(pointsToASlot('ley-6:824', withOneFailed), false)
  assert.equal(pointsToASlot('exp-1:1', null), false)
})

// ---------------------------------------------------------------- cardDetail

test('cardDetail: devuelve lo que el catálogo sabe de esa carta, o nada', () => {
  const e = makeExpansion({
    id: 'ley-unicas', corto: 'CU', desde: 1, hasta: 9, prefijo: 'Leyenda ',
    detalle: { 1: { nombre: 'Goku (Báculo)', copias: 1500 }, 9: { nombre: 'Shenron', copias: 500 } },
  })
  assert.deepEqual(cardDetail(e, 1), { nombre: 'Goku (Báculo)', copias: 1500 })
  assert.equal(cardDetail(e, 9).copias, 500, 'Shenron es la única de 500')
  assert.equal(cardDetail(e, 5), null, 'sin entrada, nada')
  /* Las claves del json son cadenas y el número viene como número: el acceso las iguala,
     y si eso dejara de ser cierto la grilla se dibujaría vacía sin que nada avise. */
  assert.equal(cardDetail(e, Number('1')).nombre, 'Goku (Báculo)')
})

test('cardDetail: una expansión sin detalle no revienta, que son todas menos una', () => {
  assert.equal(cardDetail(makeExpansion({ id: 'exp-1', desde: 1, hasta: 129 }), 5), null)
  assert.equal(cardDetail(null, 5), null)
  assert.equal(cardDetail(undefined, 5), null)
})

test('cardDetail: la MISMA referencia en cada llamada, que es lo que deja vivo el memo', () => {
  /* `Card` va con React.memo y el CLAUDE.md dice que las props tienen que ser estables.
     `cardDetail` devuelve el objeto del catálogo tal cual — si armara uno nuevo, las 1936
     cartas se volverían a renderizar en cada toque. */
  const e = makeExpansion({ id: 'x', desde: 1, hasta: 2, detalle: { 1: { nombre: 'Uno', copias: 10 } } })
  assert.ok(cardDetail(e, 1) === cardDetail(e, 1))
})

// ---------------------------------------------------------------- albumPercent

test('albumPercent: el 100 se reserva para cuando de verdad están todas', () => {
  /* Con `Math.round`, 1096 de 1097 da 100% y te deja mirando un álbum «completo» al que
     le falta una carta — el peor error posible acá, porque es el que hace que dejes de
     buscarla. Es el mismo criterio que el resto del proyecto: el modo de falla no puede
     ser la respuesta más tranquilizadora. */
  assert.equal(albumPercent(1097, 1097), 100)
  assert.equal(albumPercent(1096, 1097), 99, 'le falta una: NO puede decir 100')
  assert.equal(albumPercent(1935, 1936), 99)
  assert.equal(albumPercent(1936, 1936), 100)
})

test('albumPercent: trunca, no redondea', () => {
  assert.equal(albumPercent(1, 1936), 0, 'una de 1936 es 0%, no 1%')
  assert.equal(albumPercent(549, 1097), 50)
  assert.equal(albumPercent(548, 1097), 49, 'el redondeo diría 50')
})

test('albumPercent: sin álbum y sin cartas no revienta ni dibuja NaN', () => {
  assert.equal(albumPercent(0, 0), 0)
  assert.equal(albumPercent(0, 1097), 0)
  assert.equal(albumPercent(5, 0), 0, 'sin denominador no hay porcentaje')
  /* Y si alguna vez el numerador se pasara —que es el bug que tenía el panel— se recorta
     en vez de dibujar 176%. */
  assert.equal(albumPercent(2000, 1097), 100)
})

// ---------------------------------------------------------------- slotOf / slotName

test('slotOf: dice de qué hueco es una clave, mirando TODAS las colecciones', () => {
  /* Mirar todas y no sólo la que estás viendo importa para el pie: si tocaste una de
     Leyenda y te cambiaste a Cromeros, tiene que poder nombrarla. */
  assert.deepEqual(
    { id: slotOf('exp-1:1', CATALOGS).exp.id, n: slotOf('exp-1:1', CATALOGS).n, v: slotOf('exp-1:1', CATALOGS).variantId },
    { id: 'exp-1', n: 1, v: null }
  )
  const withVariant = slotOf('ley-6-dor:824', CATALOGS)
  assert.equal(withVariant.exp.id, 'ley-6')
  assert.equal(withVariant.variantId, 'dor', 'la parte de la expansión NO se parte por guion')
  assert.equal(slotOf('exp-1:200', CATALOGS), null, 'fuera de la corrida no es un hueco')
  assert.equal(slotOf('exp-1:', CATALOGS), null)
  assert.equal(slotOf('exp-1', CATALOGS), null)
  assert.equal(slotOf(null, CATALOGS), null)
})

test('slotName: EL PIE IMPRIMÍA LA CLAVE INTERNA cuando era una variante', () => {
  /* `ley-6-dor:824` se partía por los dos puntos, `ley-6-dor` no figuraba en la tabla de
     rótulos —ahí sólo hay ids de expansión— y salía tal cual: «No se pudo guardar
     ley-6-dor 824», en el único cartel que aparece cuando algo salió mal. */
  assert.equal(slotName('exp-1:1', CATALOGS), '1')
  assert.equal(slotName('ley-6:824', CATALOGS), '824')
  assert.equal(slotName('ley-6-dor:824', CATALOGS), '824 Dorado',
    'el nombre ENTERO: esto va en una frase, y ahi «824 DO» no dice nada')
  /* Y un sufijo que el catálogo no declara sale en mayúscula, igual que al dibujarlo. */
  assert.equal(slotName('ley-6-hgl:824', CATALOGS), '824 HGL')
  assert.equal(slotName('exp-1:999', CATALOGS), null, 'lo que no es un hueco no tiene nombre de carta')
})

test('EL PREFIJO Y EL CORTO NO SE APILAN: «F F504» era lo que decía', () => {
  /* Los dos hacen el mismo trabajo —decir de qué expansión es— y el 2026-09-27 se
     apilaron: el pie de lo que no se pudo guardar decía «Son la F F504» y el diálogo que
     BORRA listaba «CU Leyenda 3». No se vio contra producción porque no hay ni una carta
     cargada de las dos expansiones con prefijo, así que el test es el único que lo agarra. */
  const withPrefix = makeExpansion({ id: 'ley-f', corto: 'F', desde: 504, hasta: 513, prefijo: 'F' })
  const withoutPrefix = makeExpansion({ id: 'ley-6', corto: 'E6', desde: 727, hasta: 902 })
  /* De otra colección: hay que decir de dónde es. */
  assert.equal(listLabel(withPrefix, 504, false), 'F504', 'el prefijo ya la identifica')
  assert.equal(listLabel(withoutPrefix, 824, false), 'E6 824', 'sin prefijo, va el corto')
  /* De la que estás mirando: el número pelado, que es lo que se lee mejor. */
  assert.equal(listLabel(withPrefix, 504, true), 'F504')
  assert.equal(listLabel(withoutPrefix, 824, true), '824')
  /* Y sin ninguno de los dos, el número y nada más. */
  assert.equal(listLabel(makeExpansion({ id: 'x', desde: 1, hasta: 9 }), 5, false), '5')
  /* El sufijo identifica igual que el prefijo: «CE 504E» apilaría lo mismo que «F F504». */
  const withSuffix = makeExpansion({ id: 'especiales', corto: 'CE', desde: 504, hasta: 513, sufijo: 'E' })
  assert.equal(listLabel(withSuffix, 504, false), '504E', 'el sufijo ya la identifica')
  assert.equal(listLabel(withSuffix, 504, true), '504E')
})

test('el doble prefijo, contra los CATÁLOGOS DE VERDAD y no contra un fixture', () => {
  const rawLeyenda = JSON.parse(fs.readFileSync(new URL('../public/data/leyenda.json', import.meta.url), 'utf8'))
  const rawCromeros = JSON.parse(fs.readFileSync(new URL('../public/data/expansiones.json', import.meta.url), 'utf8'))
  const cats = {
    cromeros: { expansiones: rawCromeros.expansiones.map((e) => withVariants(e, rawCromeros)) },
    leyenda: { expansiones: rawLeyenda.expansiones.map((e) => withVariants(e, rawLeyenda)) },
  }
  for (const col of Object.values(cats)) for (const exp of col.expansiones) {
    if (!exp.prefijo && !exp.sufijo) continue
    const n = exp.cardNumbers[0]
    const label = slotName(`${exp.id}:${n}`, cats, false)
    assert.ok(!label.startsWith(`${exp.corto} `),
      `${exp.id}: «${label}» apila el corto sobre el prefijo o el sufijo`)
    assert.ok(!orphanName(`${exp.id}:999999`, cats).startsWith(`${exp.corto} `),
      `${exp.id}: el diálogo que borra apila el corto sobre el prefijo o el sufijo`)
  }
})

test('orphanName: una huérfana se nombra por su expansión, no por su clave', () => {
  /* Éste es el diálogo que BORRA: la lista es con lo que se decide. Una huérfana no apunta
     a ningún hueco, pero su expansión casi siempre existe —el caso típico es un `"hasta"`
     mal tipeado— así que hay algo mejor que decir que la clave cruda. */
  assert.equal(orphanName('exp-1:9999', CATALOGS), 'E1 9999')
  assert.equal(orphanName('ley-6-dor:9999', CATALOGS), 'E6 9999')
  /* Y si ni la expansión existe, la clave es lo único que hay. */
  assert.equal(orphanName('exp-99:1', CATALOGS), 'exp-99:1')
  assert.equal(orphanName('cualquier-cosa', CATALOGS), 'cualquier-cosa')
})

// ---------------------------------------------------------------- la elección del álbum

test('readCollection: sin localStorage se cae a la de siempre en vez de reventar', () => {
  /* Modo privado, o acá mismo: en Node no hay `localStorage` y el acceso tira. */
  assert.equal(readCollection(), DEFAULT_COLLECTION)
  assert.ok(COLLECTIONS.some((c) => c.id === DEFAULT_COLLECTION), 'la de omisión tiene que existir')
})

// ---------------------------------------------------------------- cardLabel

test('cardLabel: el número va con el prefijo —o el sufijo— de su expansión', () => {
  assert.equal(cardLabel({ id: 'ley-f', prefijo: 'F' }, 504), 'F504')
  assert.equal(cardLabel({ id: 'ley-unicas', prefijo: 'Leyenda ' }, 3), 'Leyenda 3')
  /* Las Cartas Especiales de Cromeros llevan la letra ATRÁS, que es como las nombra
     Angel: «504E», no «E504». */
  assert.equal(cardLabel({ id: 'especiales', sufijo: 'E' }, 504), '504E')
  /* El resto de Cromeros no tiene ni prefijo ni sufijo y su texto sale byte por byte
     igual que siempre: son 28 personas que ya leen ese formato. */
  assert.equal(cardLabel({ id: 'exp-1' }, 5), '5')
  assert.equal(cardLabel(null, 5), '5', 'sin expansión no revienta')
})

/* LA TABLA DE ACABADOS: sale de lo declarado, una vez por acabado. */
test('finishGuide: cada acabado una vez, con su aspecto y cuántas cartas lo tienen', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../public/data/leyenda.json', import.meta.url), 'utf8'))
  const exps = raw.expansiones.map((e) => withVariants(e, raw))
  const guide = finishGuide(exps)
  assert.equal(new Set(guide.map((f) => f.id)).size, guide.length, 'un acabado aparece una sola vez')
  const byId = Object.fromEntries(guide.map((f) => [f.id, f]))
  /* El nombre general, no el de las ocho especiales: «Verde oliva» y no «Verde manzana». */
  assert.equal(byId.vcl.nombre, 'Verde oliva')
  assert.equal(byId.psy.nombre, 'Ocular')
  /* Primero los que tienen dibujo, después los colores lisos, y al final los que sólo tienen letras. */
  const rank = (f) => (f.foto ? 0 : f.color ? 1 : 2)
  assert.deepEqual(guide.map(rank), [...guide.map(rank)].sort((a, b) => a - b))
  assert.ok(guide.some((f) => rank(f) === 0) && guide.some((f) => rank(f) === 1) && guide.some((f) => rank(f) === 2))
  /* Cuentan cartas distintas: la Dorada sale en todas las únicas (18) y en muchas más. */
  assert.ok(byId.dor.cartas > 18)
  assert.equal(byId.fue.cartas, 44, 'Fucsia Viento: las 44 holográficas de Guerreros Legendarios 1')
})

test('columnStyleOf: la foto manda sobre el color y cada caso cae donde tiene que caer', () => {
  const both = { id: 'avi', foto: 'acabados/avi.webp', color: '#7fa8d9' }
  assert.deepEqual(columnStyleOf(both), { photo: 'acabados/avi.webp', headInk: '#1a1a1a', cellInk: '#1a1a1a' }, 'foto y color: gana la foto')
  /* Una foto que no cargó cae al color. */
  const fallback = columnStyleOf(both, false)
  assert.equal(fallback.photo, undefined)
  assert.equal(fallback.head, tintOf('#7fa8d9', 0.5))
  assert.equal(fallback.cell, tintOf('#7fa8d9', 0.15))
  /* Sólo color: el tinte de siempre. Sin nada: sin teñir. */
  assert.equal(columnStyleOf({ id: 'nar', color: '#f4a11d' }).head, tintOf('#f4a11d', 0.5))
  assert.equal(columnStyleOf({ id: 'com' }), null)
  assert.equal(columnStyleOf({ id: 'x', foto: 'f.webp' }, false), null, 'foto sin cargar y sin color: sin teñir')
})

test('columnStyleOf usado con map no pierde la primera columna (el índice no es «loaded»)', () => {
  /* El bug que hubo: `cols.map(columnStyleOf)` pasaba 0 como `loaded` y la columna 0 caía al color. */
  const cols = [{ id: 'avi', foto: 'a.webp', color: '#7fa8d9' }, { id: 'tor', foto: 't.webp' }]
  const styles = cols.map(columnStyleOf)
  assert.equal(styles[0].photo, 'a.webp')
  assert.equal(styles[1].photo, 't.webp')
})

test('finishGuide: sin acabados no hay tabla', () => {
  assert.deepEqual(finishGuide([]), [])
  assert.deepEqual(finishGuide(null), [])
  assert.deepEqual(finishGuide([{ id: 'x', nombre: 'X', cardNumbers: [1] }]), [])
})

test('cardLabel: LOS 29 HUECOS QUE REPITEN NÚMERO quedan distinguidos', () => {
  /* `ley-f` va de 504 a 513 sobre el tramo de `ley-4`, y `ley-unicas` de 1 a 9 sobre el de
     `ley-inicial`. Sin prefijo, la etiqueta hablada y el título del diálogo decían lo
     mismo para dos cartas distintas. Se lee del catálogo de verdad: el día que alguien le
     saque el `prefijo` a una de las dos, esto se pone rojo. */
  const raw = JSON.parse(fs.readFileSync(new URL('../public/data/leyenda.json', import.meta.url), 'utf8'))
  const exps = raw.expansiones.map((e) => withVariants(e, raw))
  const byId = (id) => exps.find((e) => e.id === id)

  const collisions = []
  for (const a of exps) for (const b of exps) {
    if (a.id >= b.id) continue
    for (const n of a.cardNumbers) if (b.cardNumbers.includes(n)) collisions.push([a, b, n])
  }
  /* 19 de antes (504 a 513 y 1 a 9) más las nueve únicas nuevas, L10 a L18, sobre la 10 a la 18
     del Mazo inicial, y la F1222 sobre la 1222 de Guerreros Legendarios 1. */
  assert.equal(collisions.length, 29, 'son 29 huecos con dos cartas cada uno')
  for (const [a, b, n] of collisions)
    assert.notEqual(cardLabel(a, n), cardLabel(b, n),
      `${a.id} y ${b.id} llaman igual a la ${n}: hablado no hay banda que los separe`)

  assert.equal(cardLabel(byId('ley-f'), 504), 'F504')
  assert.equal(cardLabel(byId('ley-4'), 504), '504')
  assert.equal(cardLabel(byId('ley-unicas'), 1), 'Leyenda 1')
  assert.equal(cardLabel(byId('ley-inicial'), 1), '1')
})

test('cardLabel: Y LOS 23 DE CROMEROS, entre especiales y manuales', () => {
  /* Desde el 2026-10-29 Cromeros tiene sus propios números repetidos: `especiales`
     repite 504 a 513 sobre el tramo de Expansión 4 (y, desde el 2026-12-11, la 103, la 109
     y la 124 de Expansión 1: las tres del título equivocado), y `manuales` numera sus diez del 1
     al 10, que también son cartas de Expansión 1 — ahí el número es nuestro, no impreso,
     y lo que separa es el rótulo entero («Manual 1» contra «1»). Mismo seguro que el
     de arriba: el día que alguien saque el `sufijo` o el `prefijo`, esto se pone rojo. */
  const raw = JSON.parse(fs.readFileSync(new URL('../public/data/expansiones.json', import.meta.url), 'utf8'))
  const exps = raw.expansiones.map((e) => withVariants(e, raw))
  const byId = (id) => exps.find((e) => e.id === id)

  const collisions = []
  for (const a of exps) for (const b of exps) {
    if (a.id >= b.id) continue
    for (const n of a.cardNumbers) if (b.cardNumbers.includes(n)) collisions.push([a, b, n])
  }
  assert.equal(collisions.length, 23, 'trece de las especiales y diez de los manuales')
  for (const [a, b, n] of collisions)
    assert.notEqual(cardLabel(a, n), cardLabel(b, n),
      `${a.id} y ${b.id} llaman igual a la ${n}: hablado no hay banda que los separe`)

  assert.equal(cardLabel(byId('especiales'), 504), '504E')
  assert.equal(cardLabel(byId('exp-4'), 504), '504')
  assert.equal(cardLabel(byId('especiales'), 109), '109E')
  assert.equal(cardLabel(byId('exp-1'), 109), '109')
  assert.equal(cardLabel(byId('manuales'), 1), 'Manual 1')
  assert.equal(cardLabel(byId('exp-1'), 1), '1')
})

test('albumNames: los nombra en prosa y sale de la lista, no escrito a mano', () => {
  /* La bajada de la pantalla de entrada decía «Cartas Cromeros · 2007–2008» y quedó sin
     cambiar el día que entró Leyenda. Sacándolo de acá, agregar una tercera no lo deja
     viejo. */
  assert.equal(albumNames(), 'Cromeros, Leyenda, Serie Dorada y Daima')
  for (const c of COLLECTIONS) assert.ok(albumNames().includes(c.name), `${c.name} no aparece`)
})

test('cada colección tiene id, nombre y archivo, y ningún id repetido', () => {
  for (const c of COLLECTIONS) {
    assert.ok(c.id && c.name && c.file, `${c.id}: le falta algo`)
    assert.match(c.file, /^data\/.+\.json$/, `${c.id}: el archivo va en public/data/`)
  }
  assert.equal(new Set(COLLECTIONS.map((c) => c.id)).size, COLLECTIONS.length)
})

// ---------------------------------------------------------------- completionBy

test('completionBy: festeja el toque que completa la expansión, y ningún otro', () => {
  const a = makeExpansion({ id: 'a', desde: 1, hasta: 3 })
  const b = makeExpansion({ id: 'b', desde: 4, hasta: 5 })
  const album = { expansiones: [a, b] }
  const before = { 'a:1': 1, 'a:2': 1 }
  assert.deepEqual(completionBy('a:3', before, { ...before, 'a:3': 1 }, album), { expansion: a, album: false })
  assert.equal(completionBy('a:2', before, { ...before, 'a:2': 2 }, album), null, 'una repetida no completa nada')
  assert.equal(completionBy('b:4', before, { ...before, 'b:4': 1 }, album), null, 'a la b le falta la 5')
})

test('completionBy: el último hueco del álbum lo dice', () => {
  const a = makeExpansion({ id: 'a', desde: 1, hasta: 2 })
  const b = makeExpansion({ id: 'b', desde: 3, hasta: 3 })
  const album = { expansiones: [a, b] }
  const before = { 'a:1': 1, 'a:2': 3 }
  assert.deepEqual(completionBy('b:3', before, { ...before, 'b:3': 1 }, album), { expansion: b, album: true })
})

test('completionBy: una variante cuenta como tener el hueco, y una segunda variante del mismo hueco no festeja', () => {
  const a = makeExpansion({ id: 'a', desde: 1, hasta: 2, grupos: [{ cartas: [2], variantes: [GOLD, SILVER] }] })
  const album = { expansiones: [a] }
  const before = { 'a:1': 1 }
  assert.deepEqual(completionBy('a-dor:2', before, { ...before, 'a-dor:2': 1 }, album), { expansion: a, album: true },
    'la 2 sólo en dorado completa')
  const full = { 'a:1': 1, 'a-dor:2': 1 }
  assert.equal(completionBy('a-pla:2', full, { ...full, 'a-pla:2': 1 }, album), null, 'la 2 ya contaba')
  assert.equal(completionBy('a:2', full, { ...full, 'a:2': 1 }, album), null, 'la base de la 2 tampoco')
})

test('completionBy: una variante que el catálogo no declara cuenta igual que en la banda', () => {
  const a = makeExpansion({ id: 'a', desde: 1, hasta: 2 })
  const album = { expansiones: [a] }
  const before = { 'a:1': 1 }
  assert.deepEqual(completionBy('a-zz:2', before, { ...before, 'a-zz:2': 1 }, album), { expansion: a, album: true })
})

test('completionBy: una clave de otro álbum, o que no apunta a ningún hueco, no festeja', () => {
  const a = makeExpansion({ id: 'a', desde: 1, hasta: 1 })
  const album = { expansiones: [a] }
  assert.equal(completionBy('b:1', {}, { 'b:1': 1 }, album), null)
  assert.equal(completionBy('a:9', {}, { 'a:9': 1 }, album), null)
  assert.equal(completionBy('a:1', {}, { 'a:1': 1 }, null), null, 'sin álbum cargado')
})

// ---------------------------------------------------------------- countsInTally
// Los Manuales de Cromeros: se marcan como todo pero no son cartas, así que quedan
// fuera de todas las cuentas globales. Es el pedido de Angel del 2026-10-29:
// «visualmente igual pero que no contabilice en las cartas».

test('countsInTally: sólo un `contabiliza: false` explícito saca a una expansión', () => {
  assert.equal(countsInTally({ id: 'exp-1' }), true, 'sin el campo, cuenta')
  assert.equal(countsInTally({ id: 'manuales', contabiliza: false }), false)
  assert.equal(countsInTally({ id: 'x', contabiliza: true }), true)
  assert.equal(countsInTally(null), true, 'sin expansión no revienta')
})

test('isExportable: no contar para el avance NO saca del exportar; eso lo dice `exporta: false`', () => {
  assert.equal(isExportable({ id: 'exp-1' }), true, 'sin el campo, se exporta')
  assert.equal(isExportable({ id: 'ley-unicas', contabiliza: false }), true, 'no cuenta, pero es una carta que se cambia')
  assert.equal(isExportable({ id: 'manuales', contabiliza: false, exporta: false }), false)
  assert.equal(isExportable(null), true, 'sin expansión no revienta')
})

test('contra los catálogos DE VERDAD: tres expansiones no cuentan, y sólo los Manuales no se exportan', () => {
  /* El seguro de las dos preguntas: si alguien le saca el `exporta` a los manuales, vuelven al
     «ME FALTAN» de Cromeros; si se lo pone a las únicas o a las limitadas, desaparecen del
     exportar y de la planilla de variantes, que es donde se cambian. */
  const uncounted = []
  const hidden = []
  for (const { file } of COLLECTIONS) {
    const raw = JSON.parse(fs.readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8'))
    for (const e of raw.expansiones) {
      if (!countsInTally(e)) uncounted.push(e.id)
      if (!isExportable(e)) hidden.push(e.id)
    }
  }
  assert.deepEqual(uncounted, ['manuales', 'ley-unicas', 'dai-limitadas'])
  assert.deepEqual(hidden, ['manuales'])
})

test('albumTally: lo que no contabiliza no entra ni al total ni a lo tenido', () => {
  const cards = makeExpansion({ id: 'a', desde: 1, hasta: 2 })
  const manuals = makeExpansion({ id: 'man', desde: 1, hasta: 10, contabiliza: false })
  const catalog = [cards, manuals]
  assert.deepEqual(albumTally(catalog, {}), { total: 2, owned: 0 }, 'diez manuales no agrandan el álbum')
  assert.deepEqual(albumTally(catalog, { 'man:1': 1, 'man:2': 3 }), { total: 2, owned: 0 },
    'marcar manuales no mueve el avance')
  assert.deepEqual(albumTally(catalog, { 'a:1': 1, 'man:1': 1 }), { total: 2, owned: 1 })
})

test('albumTally contra el catálogo DE VERDAD: Cromeros es «de 1949»', () => {
  /* El seguro de que el número grande no cambió el día que entraron los Manuales: el
     catálogo tiene 1959 huecos dibujables y el avance cuenta 1949 (la corrida del 1 al 1936
     y las trece Especiales; fueron 1946 hasta el 2026-12-11, cuando entraron las tres
     de Expansión 1). Si esto se pone rojo, o se tocó la corrida o alguien le sacó el
     `contabiliza` a los manuales. */
  const raw = JSON.parse(fs.readFileSync(new URL('../public/data/expansiones.json', import.meta.url), 'utf8'))
  const exps = raw.expansiones.map((e) => withVariants(e, raw))
  assert.equal(exps.reduce((a, e) => a + e.cardNumbers.length, 0), 1959, 'los huecos dibujables')
  assert.equal(albumTally(exps, {}).total, 1949, 'las cartas que contabilizan')
})

test('closestToComplete: estar a uno de completar los Manuales no es noticia', () => {
  const manuals = makeExpansion({ id: 'man', desde: 1, hasta: 3, contabiliza: false })
  const cards = makeExpansion({ id: 'a', desde: 1, hasta: 136 })
  const q = { 'man:1': 1, 'man:2': 1 }
  assert.equal(closestToComplete([manuals, cards], q), null,
    'el «te falta 1» es de cartas, y acá sólo hay manuales empezados')
})

test('completionBy: completar los Manuales no festeja, y no tenerlos no frena el festejo del álbum', () => {
  const cards = makeExpansion({ id: 'a', desde: 1, hasta: 2 })
  const manuals = makeExpansion({ id: 'man', desde: 1, hasta: 2, contabiliza: false })
  const album = { expansiones: [cards, manuals] }
  /* El último manual no abre ningún diálogo de festejo: no completó cartas. */
  const allCards = { 'a:1': 1, 'a:2': 1, 'man:1': 1 }
  assert.equal(completionBy('man:2', allCards, { ...allCards, 'man:2': 1 }, album), null)
  /* Y el álbum está completo cuando están las CARTAS, tengas los manuales o no. */
  const before = { 'a:1': 1 }
  assert.deepEqual(completionBy('a:2', before, { ...before, 'a:2': 1 }, album),
    { expansion: cards, album: true })
})

// ---------------------------------------------------------------- expansionForNumber
// «Agregar por número»: un número tipeado no trae contexto, así que sólo puede resolver
// contra las expansiones de número pelado — las de prefijo o sufijo repiten números de la
// corrida A PROPÓSITO (504E, Manual 1, F504) y entrarían a la rifa en silencio.

test('expansionForNumber: las de prefijo o sufijo no juegan, aunque vengan primero en el catálogo', () => {
  /* El orden importa para el mutante: si se saca el salto, acá gana la de prefijo. En el
     catálogo real las especiales van al final, así que un test sobre el catálogo de
     verdad NO agarra esta rotura. */
  const manuals = makeExpansion({ id: 'man', prefijo: 'Manual ', desde: 1, hasta: 10 })
  const specials = makeExpansion({ id: 'esp', sufijo: 'E', desde: 1, hasta: 10 })
  const cards = makeExpansion({ id: 'a', desde: 1, hasta: 10 })
  assert.equal(expansionForNumber([manuals, specials, cards], 5), cards)
  assert.equal(expansionForNumber([manuals, specials], 5), null, 'sin corrida pelada no hay carta 5')
  assert.equal(expansionForNumber([cards], 11), null)
  assert.equal(expansionForNumber(null, 5), null, 'sin catálogo no revienta')
})

test('expansionForNumber: con sufijo gana la que declara ESA letra, mayúscula o no', () => {
  const specials = makeExpansion({ id: 'esp', sufijo: 'E', desde: 504, hasta: 513 })
  const cards = makeExpansion({ id: 'a', desde: 1, hasta: 1000 })
  const catalog = [cards, specials]
  assert.equal(expansionForNumber(catalog, 504, 'E'), specials)
  assert.equal(expansionForNumber(catalog, 504, 'e'), specials, 'tipeado en minúscula vale igual')
  assert.equal(expansionForNumber(catalog, 504), cards, 'sin la letra es la común')
  assert.equal(expansionForNumber(catalog, 504, 'F'), null, 'una letra que nadie declara')
  assert.equal(expansionForNumber(catalog, 514, 'E'), null, 'la letra está pero el número no')
})

test('plainNumberRun: el rango es el de las peladas, sin que las otras lo estiren', () => {
  /* El mutante que cuenta también las de sufijo no se ve contra el catálogo real —las
     especiales caen adentro del 1..1936— así que acá la de sufijo se va de rango. */
  const cards = makeExpansion({ id: 'a', desde: 1, hasta: 10 })
  const specials = makeExpansion({ id: 'esp', sufijo: 'E', desde: 50, hasta: 60 })
  assert.deepEqual(plainNumberRun([cards, specials]), { min: 1, max: 10 })
  assert.equal(plainNumberRun([specials]), null, 'sin ninguna pelada no hay rango, y el botón no se dibuja')
  assert.equal(plainNumberRun([]), null)
})

test('expansionForNumber y plainNumberRun contra el catálogo DE VERDAD de Cromeros', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../public/data/expansiones.json', import.meta.url), 'utf8'))
  const exps = raw.expansiones.map((e) => withVariants(e, raw))
  assert.deepEqual(plainNumberRun(exps), { min: 1, max: 1936 }, 'lo que dice el diálogo')
  assert.equal(expansionForNumber(exps, 1).id, 'exp-1', 'la 1 es la carta, no el Manual 1')
  assert.equal(expansionForNumber(exps, 504).id, 'exp-4', 'la 504 pelada es la común, no la 504E')
  assert.equal(expansionForNumber(exps, 504, 'e').id, 'especiales', 'con la letra, la especial')
  assert.equal(expansionForNumber(exps, 109).id, 'exp-1', 'la 109 pelada es la de la corrida («Egos enfrentados»), no la 109E')
  assert.equal(expansionForNumber(exps, 109, 'E').id, 'especiales', 'con la letra, la del título equivocado («Hermano vs hermano»)')
  assert.equal(expansionForNumber(exps, 110, 'e'), null, 'la 110E no existe: las Especiales van salteadas')
  assert.equal(expansionForNumber(exps, 1936).id, 'bf-2', 'la última de la corrida')
  assert.equal(expansionForNumber(exps, 1937), null, 'después de la corrida no hay nada')
  assert.equal(expansionForNumber(exps, 0), null)
})

test('Serie Dorada: dos expansiones de 116 con condicion y su caja, y sus ids no chocan con los otros catalogos', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../public/data/serie-dorada.json', import.meta.url), 'utf8'))
  assert.notEqual(raw.condicion, false, 'marca por condicion como Cromeros')
  assert.deepEqual(raw.expansiones.map((e) => [e.id, e.nombre, e.desde, e.hasta]),
    [['dor-1', 'Expansión 1', 1, 116], ['dor-2', 'Expansión 2', 1, 116]])
  for (const e of raw.expansiones) {
    assert.ok(fs.existsSync(new URL('../public/' + e.imagen, import.meta.url)), e.id + ': falta la foto de la caja')
  }
  /* Los ids de las tres colecciones tienen que ser disjuntos Y ninguno puede ser otro mas un
     sufijo de variante (`ley-6` / `ley-6-dor`): el panel compara por prefijo. */
  const ids = ['expansiones', 'leyenda', 'serie-dorada', 'daima'].flatMap((f) =>
    JSON.parse(fs.readFileSync(new URL('../public/data/' + f + '.json', import.meta.url), 'utf8')).expansiones.map((e) => e.id))
  assert.equal(new Set(ids).size, ids.length)
  for (const a of ids) for (const b of ids) if (a !== b) assert.ok(!b.startsWith(a + '-'), a + ' es prefijo de ' + b)
})

test('plainNumberRun: si un numero pelado cae en dos expansiones no hay corrida (Serie Dorada), y el boton no se ofrece', () => {
  const dorada = JSON.parse(fs.readFileSync(new URL('../public/data/serie-dorada.json', import.meta.url), 'utf8')).expansiones
  assert.equal(plainNumberRun(dorada), null, 'las dos van del 1 al 116: «5» son dos cartas')
  const a = { id: 'a', desde: 1, hasta: 5 }
  const b = { id: 'b', desde: 5, hasta: 9 }
  assert.equal(plainNumberRun([a, b]), null, 'basta un solo numero repetido')
  assert.deepEqual(plainNumberRun([a, { id: 'c', desde: 6, hasta: 9 }]), { min: 1, max: 9 })
})

test('visibleCollections: todas menos las ocultas, y nunca ninguna', () => {
  const all = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(visibleCollections(all, []).map((c) => c.id), ['a', 'b', 'c'])
  assert.deepEqual(visibleCollections(all, ['b']).map((c) => c.id), ['a', 'c'])
  assert.deepEqual(visibleCollections(all, ['x']).map((c) => c.id), ['a', 'b', 'c'], 'un id que no existe no esconde nada')
  assert.deepEqual(visibleCollections(all, ['a', 'b', 'c']).map((c) => c.id), ['a', 'b', 'c'], 'todas ocultas: se muestran todas')
  assert.deepEqual(visibleCollections([], ['a']), [])
})

test('colecciones ocultas: se guardan en el aparato y un valor roto no rompe nada', () => {
  const store = new Map()
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }
  try {
    assert.deepEqual(readHiddenCollections(), [])
    rememberHiddenCollections(['leyenda'])
    assert.deepEqual(readHiddenCollections(), ['leyenda'])
    store.set('dbz-cromeros-colecciones-ocultas', '{no es json')
    assert.deepEqual(readHiddenCollections(), [], 'json roto')
    store.set('dbz-cromeros-colecciones-ocultas', '{"a":1}')
    assert.deepEqual(readHiddenCollections(), [], 'no es una lista')
    store.set('dbz-cromeros-colecciones-ocultas', '["leyenda", 3, null]')
    assert.deepEqual(readHiddenCollections(), ['leyenda'], 'sólo textos')
  } finally { delete globalThis.localStorage }
})

// ------------------------------------------------------------------ carga masiva

const cromeros = JSON.parse(fs.readFileSync(new URL('../public/data/expansiones.json', import.meta.url), 'utf8')).expansiones

test('parseNumberList: lee las formas en que alguien enumera cartas sin pensar', () => {
  const ok = (text) => parseNumberList(text).items.map((i) => [i.from, i.to, i.suffix])
  assert.deepEqual(ok('5, 17, 20-22'), [[5, 5, null], [17, 17, null], [20, 22, null]])
  assert.deepEqual(ok('1 a 10 y 15'), [[1, 10, null], [15, 15, null]])
  assert.deepEqual(ok('20 al 25'), [[20, 25, null]])
  assert.deepEqual(ok('20 - 25;30'), [[20, 25, null], [30, 30, null]])
  assert.deepEqual(ok('22-20'), [[20, 22, null]], 'un tramo al revés se da vuelta')
  assert.deepEqual(ok('504e, 505E'), [[504, 504, 'e'], [505, 505, 'e']])
  assert.deepEqual(ok('  '), [], 'vacío no es un error: la lista es opcional')
  assert.deepEqual(ok(''), [])
  for (const nothing of ['ninguna', 'Nada', 'no', 'sin', '-']) assert.deepEqual(ok(nothing), [], nothing + ' es lo mismo que dejarlo vacío')
  assert.ok(parseNumberList('ninguna 5, hola').error, 'pero mezclado con basura sigue siendo un error')
})

test('parseNumberList: lo que no entiende lo dice, con un ejemplo', () => {
  for (const garbage of ['hola', '5, abc', '12x3', '1,,,x', '5 6 siete']) {
    const r = parseNumberList(garbage)
    assert.ok(r.error, garbage)
    assert.match(r.error, /por ejemplo/, 'tiene que mostrar cómo se escribe')
  }
})

test('bulkTargets: una expansión entera, con sus claves de verdad', () => {
  const r = bulkTargets(cromeros, { scope: 'expansion', expansionId: 'exp-3' })
  assert.equal(r.error, undefined)
  assert.equal(r.targets.length, 136)
  assert.equal(r.targets[0].cardKey, 'exp-3:266')
  assert.equal(r.targets.at(-1).cardKey, 'exp-3:401')
  assert.equal(r.excludedCount, 0)
  assert.ok(bulkTargets(cromeros, { scope: 'expansion', expansionId: 'no-existe' }).error)
  assert.ok(bulkTargets(cromeros, { scope: 'expansion' }).error, 'sin elegir ninguna')
})

test('bulkTargets: una expansión, menos las que no tiene', () => {
  const r = bulkTargets(cromeros, { scope: 'expansion', expansionId: 'exp-3', except: '270, 275-277' })
  assert.equal(r.targets.length, 136 - 4)
  const keys = new Set(r.targets.map((x) => x.cardKey))
  for (const n of [270, 275, 276, 277]) assert.ok(!keys.has('exp-3:' + n), 'la ' + n + ' no se marca')
  assert.equal(r.excludedCount, 4)
  // Una excepción de OTRA expansión es un error y no se ignora: casi seguro es un número mal escrito.
  const wrong = bulkTargets(cromeros, { scope: 'expansion', expansionId: 'exp-3', except: '5' })
  assert.match(wrong.error, /no es de Expansión 3/)
  assert.match(wrong.error, /266/, 'y dice de dónde a dónde va')
  assert.ok(bulkTargets(cromeros, { scope: 'expansion', expansionId: 'exp-3', except: '270e' }).error, 'la letra no es de esta expansión')
  assert.ok(bulkTargets(cromeros, { scope: 'expansion', expansionId: 'exp-3', except: 'hola' }).error)
})

test('bulkTargets: un tramo de números, también si cruza de una expansión a otra', () => {
  const r = bulkTargets(cromeros, { scope: 'range', from: '1', to: '50' })
  assert.equal(r.targets.length, 50)
  assert.equal(r.targets[0].cardKey, 'exp-1:1')
  // Expansión 1 es 1-129 y Expansión 2 es 130-265: el tramo 120-140 cae en las dos.
  const cross = bulkTargets(cromeros, { scope: 'range', from: '120', to: '140' })
  assert.equal(cross.targets.length, 21)
  assert.equal(cross.targets[0].cardKey, 'exp-1:120')
  assert.equal(cross.targets.at(-1).cardKey, 'exp-2:140')
  assert.equal(cross.targets.filter((x) => x.exp.id === 'exp-1').length, 10)
  // «50 a 1» es lo mismo que «1 a 50».
  assert.equal(bulkTargets(cromeros, { scope: 'range', from: '50', to: '1' }).targets.length, 50)
  // Una sola carta.
  assert.equal(bulkTargets(cromeros, { scope: 'range', from: '7', to: '7' }).targets.length, 1)
})

test('bulkTargets: el tramo sólo usa números pelados, nunca las Especiales ni los Manuales', () => {
  const r = bulkTargets(cromeros, { scope: 'range', from: '500', to: '520' })
  // La 504 a 513 existen como pelada en Expansión 4 Y como 504E a 513E: sólo cuenta la pelada.
  const ids = new Set(r.targets.map((x) => x.exp.id))
  assert.ok(!ids.has('especiales') && !ids.has('manuales'))
  assert.equal(r.targets.length, 21)
})

test('bulkTargets: los errores del tramo dicen qué hacer', () => {
  const err = (from, to) => bulkTargets(cromeros, { scope: 'range', from, to }).error
  assert.match(err('', '5'), /desde/)
  assert.match(err('5', ''), /hasta/)
  assert.match(err('a', '5'), /sólo números/)
  assert.match(err('1.5', '5'), /sólo números/)
  assert.match(err('0', '5'), /no existe/)
  assert.match(err('1', '2000'), /1936/, 'dice hasta dónde llega el álbum')
  assert.match(err('-3', '5'), /sólo números/)
})

test('bulkTargets: todo el álbum son las 1949 que cuentan, sin los Manuales', () => {
  const r = bulkTargets(cromeros, { scope: 'all' })
  assert.equal(r.targets.length, 1949)
  assert.ok(r.targets.some((x) => x.cardKey === 'especiales:109'), 'las tres de Expansión 1 también')
  assert.ok(!r.targets.some((x) => x.exp.id === 'manuales'))
  assert.ok(r.targets.some((x) => x.cardKey === 'especiales:504'), 'las Especiales sí')
  // Menos algunas: por número pelado y por letra.
  const menos = bulkTargets(cromeros, { scope: 'all', except: '5, 504e, 100-102' })
  assert.equal(menos.targets.length, 1949 - 5)
  const keys = new Set(menos.targets.map((x) => x.cardKey))
  assert.ok(!keys.has('exp-1:5') && !keys.has('especiales:504') && keys.has('exp-4:504'), 'la 504 pelada y la 504E son cartas distintas')
  assert.match(bulkTargets(cromeros, { scope: 'all', except: '2000' }).error, /no existe/)
})

test('bulkTargets: una excepción fuera del tramo elegido es un error, no se ignora', () => {
  const r = bulkTargets(cromeros, { scope: 'range', from: '1', to: '50', except: '60' })
  assert.match(r.error, /no está entre las que elegiste/)
  assert.equal(bulkTargets(cromeros, { scope: 'range', from: '1', to: '50', except: '10-12' }).targets.length, 47)
})

test('bulkPlan: sólo se marcan las que NO tenés, y las que están a medio guardar se saltan', () => {
  const targets = bulkTargets(cromeros, { scope: 'range', from: '1', to: '10' }).targets
  const quantities = { 'exp-1:2': 1, 'exp-1:3': 4 }
  const { toMark, owned } = bulkPlan(targets, quantities, (k) => k === 'exp-1:9')
  assert.deepEqual(owned.map((x) => x.cardKey), ['exp-1:2', 'exp-1:3'])
  assert.equal(toMark.length, 10 - 2 - 1)
  assert.ok(!toMark.some((x) => x.cardKey === 'exp-1:9'), 'la que está viajando no se pisa')
  assert.ok(!toMark.some((x) => owned.includes(x)), 'una carta no cae en las dos')
  // Con todas ya marcadas no hay nada para hacer.
  const all = Object.fromEntries(targets.map((x) => [x.cardKey, 1]))
  assert.equal(bulkPlan(targets, all).toMark.length, 0)
})

/* LA CARGA MASIVA EN LAS OTRAS DOS COLECCIONES. Leyenda no tiene estado y sí variantes; Serie Dorada tiene
   estado pero repite los números de una expansión a la otra. */
const leyendaRaw = JSON.parse(fs.readFileSync(new URL('../public/data/leyenda.json', import.meta.url), 'utf8'))
const leyenda = leyendaRaw.expansiones.map((e) => withVariants(e, leyendaRaw))
const doradaRaw = JSON.parse(fs.readFileSync(new URL('../public/data/serie-dorada.json', import.meta.url), 'utf8'))
const dorada = doradaRaw.expansiones.map((e) => withVariants(e, doradaRaw))

test('holeOwned: la base o cualquier variante cuenta como tenerla', () => {
  const exp = leyenda.find((e) => e.id === 'ley-personajes')
  assert.equal(holeOwned(exp, 957, {}), false)
  assert.equal(holeOwned(exp, 957, { 'ley-personajes:957': 1 }), true)
  assert.equal(holeOwned(exp, 957, { 'ley-personajes-azu:957': 1 }), true, 'sólo la azul también es tenerla')
  assert.equal(holeOwned(exp, 957, { 'ley-personajes-azu:958': 1 }), false, 'la azul de OTRA carta no cuenta')
  assert.equal(holeOwned(cromeros.find((e) => e.id === 'exp-1'), 5, { 'exp-1:5': 2 }), true)
})

test('bulkPlan en Leyenda: las cartas con variantes NO se marcan y se cuentan aparte', () => {
  const targets = bulkTargets(leyenda, { scope: 'expansion', expansionId: 'ley-personajes' }).targets
  assert.equal(targets.length, 176)
  const plan = bulkPlan(targets, {})
  assert.equal(plan.skipped.length, 44, 'las 44 de Personajes que tienen acabados')
  assert.equal(plan.toMark.length, 176 - 44)
  assert.equal(plan.owned.length, 0)
  assert.ok(plan.skipped.every((t) => variantsFor(t.exp, t.n).length > 0))
  assert.ok(plan.toMark.every((t) => variantsFor(t.exp, t.n).length === 0), 'sólo se marcan las que no tienen variantes')
  /* Las tres piezas cierran: ninguna carta cae en dos, y no se pierde ninguna. */
  assert.equal(plan.toMark.length + plan.skipped.length + plan.owned.length, targets.length)
  /* Una con variante que ya tenés en azul es «ya la tenías», no «con variantes». */
  const withBlue = bulkPlan(targets, { 'ley-personajes-azu:957': 1 })
  assert.equal(withBlue.owned.length, 1)
  assert.equal(withBlue.skipped.length, 43)
  /* Y una sin variantes que ya tenés se salta como siempre. */
  const loose = plan.toMark[0]
  assert.equal(bulkPlan(targets, { [loose.cardKey]: 1 }).owned.length, 1)
})

test('bulkPlan en Cromeros no cambia: no hay variantes, así que nada se salta', () => {
  const targets = bulkTargets(cromeros, { scope: 'all' }).targets
  const plan = bulkPlan(targets, {})
  assert.equal(plan.skipped.length, 0)
  assert.equal(plan.toMark.length, 1949)
})

test('bulkTargets en Leyenda: el álbum entero son los 1225 huecos que cuentan, y el tramo usa sólo números pelados', () => {
  /* Sin las 18 únicas, que desde el 2026-12-09 no cuentan. Igual se saltaban: todas tienen variantes. */
  const whole = bulkTargets(leyenda, { scope: 'all' }).targets
  assert.equal(whole.length, 1225)
  assert.ok(!whole.some((t) => t.exp.id === 'ley-unicas'))
  const range = bulkTargets(leyenda, { scope: 'range', from: '1070', to: '1100' })
  /* 1070 a 1078 y 1088 a 1100: la 1079 a 1087 no está publicada y no se inventa. */
  assert.equal(range.targets.length, 9 + 13)
  assert.ok(!range.targets.some((t) => t.exp.id === 'ley-f' || t.exp.id === 'ley-unicas'), 'las F y las únicas no entran por número pelado')
  assert.match(bulkTargets(leyenda, { scope: 'range', from: '1', to: '2000' }).error, /1223/)
  /* Las F y las únicas sí se cargan eligiendo su expansión. */
  assert.equal(bulkTargets(leyenda, { scope: 'expansion', expansionId: 'ley-unicas' }).targets.length, 18)
  assert.equal(bulkTargets(leyenda, { scope: 'expansion', expansionId: 'ley-f' }).targets.length, 10)
})

test('Serie Dorada: no hay tramo porque 1–116 se repite, pero sí una expansión o todo el álbum', () => {
  assert.equal(plainNumberRun(dorada), null)
  assert.match(bulkTargets(dorada, { scope: 'range', from: '1', to: '5' }).error, /no se puede cargar por tramo/)
  assert.equal(bulkTargets(dorada, { scope: 'expansion', expansionId: 'dor-1' }).targets.length, 116)
  assert.equal(bulkTargets(dorada, { scope: 'all' }).targets.length, 232)
  /* En UNA expansión los números sí se entienden: «5» es de esa. */
  const menos = bulkTargets(dorada, { scope: 'expansion', expansionId: 'dor-2', except: '5, 10-12' })
  assert.equal(menos.targets.length, 116 - 4)
  assert.ok(!menos.targets.some((t) => t.cardKey === 'dor-2:5') && menos.targets.some((t) => t.cardKey === 'dor-1:5') === false)
  /* Ninguna de las dos expansiones tiene variantes: todo se marca. */
  assert.equal(bulkPlan(bulkTargets(dorada, { scope: 'all' }).targets, {}).toMark.length, 232)
})

test('expansionRangeText: usa el mismo rótulo que el resto', () => {
  const by = (id) => cromeros.find((e) => e.id === id)
  assert.equal(expansionRangeText(by('exp-1')), '1–129')
  /* Las Especiales van salteadas: se dicen sus tramos, no «103E–513E». */
  assert.equal(expansionRangeText(by('especiales')), '103E, 109E, 124E, 504E–513E')
  assert.equal(expansionRangeText(by('manuales')), 'Manual 1–Manual 10')
  assert.equal(expansionRangeText({ id: 'x', desde: 7, hasta: 7, prefijo: 'F' }), 'F7', 'una sola carta no es un rango')
  assert.equal(expansionRangeText({ id: 'x', numeros: [] }), '')
})

/* UNA EXPANSIÓN PUEDE SER UNA LISTA DE NÚMEROS SUELTOS (2026-12-11): las Cartas Especiales de
   Cromeros son la 103, la 109, la 124 y de la 504 a la 513. Todo lo que decía «de tal a tal»
   tiene que decir otra cosa para ella, y seguir diciendo lo mismo para las que son una corrida. */
test('numberRuns y bandRangeText: una expansión salteada no se dice como una corrida', () => {
  assert.deepEqual(numberRuns([1, 2, 3]), [[1, 3]])
  assert.deepEqual(numberRuns([103, 109, 124, 504, 505, 506]), [[103, 103], [109, 109], [124, 124], [504, 506]])
  assert.deepEqual(numberRuns([5]), [[5, 5]])
  assert.deepEqual(numberRuns([]), [])
  const by = (id) => cromeros.find((e) => e.id === id)
  /* La banda va sin prefijo ni sufijo. La salteada, con puntos suspensivos y no con raya. */
  assert.equal(bandRangeText(by('especiales')), '103 … 513')
  assert.equal(bandRangeText(by('exp-1')), '1–129')
  assert.equal(bandRangeText(by('manuales')), '1–10')
  assert.equal(bandRangeText({ id: 'x', numeros: [] }), '')
  /* TODAS las que son una corrida dicen lo que decía la banda cuando leía desde–hasta. */
  let runs = 0
  for (const c of COLLECTIONS) {
    const raw = JSON.parse(fs.readFileSync(new URL('../public/' + c.file, import.meta.url), 'utf8'))
    for (const exp of raw.expansiones) {
      if (exp.numeros) continue
      runs++
      assert.equal(bandRangeText(withVariants(exp, raw)), `${exp.desde}–${exp.hasta}`, exp.id)
    }
  }
  assert.ok(runs > 30, 'se miraron las bandas de los cuatro catálogos')
  /* Y la banda lo pide de ahí: con `desde`/`hasta` a mano, las Especiales dirían «undefined». */
  const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /<span className="range">\{bandRangeText\(exp\)\}<\/span>/)
  for (const file of fs.readdirSync(new URL('../src/', import.meta.url)).filter((f) => /\.jsx?$/.test(f) && f !== 'collections.js'))
    assert.doesNotMatch(fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'), /\bexp\.(desde|hasta)\b/, file + ' lee desde/hasta a mano')
})

test('bulkTargets con las Especiales: las trece, y el error de una que no es dice cuáles son', () => {
  const all = bulkTargets(cromeros, { scope: 'expansion', expansionId: 'especiales' })
  assert.deepEqual(all.targets.map((t) => t.cardKey), [103, 109, 124, 504, 505, 506, 507, 508, 509, 510, 511, 512, 513].map((n) => 'especiales:' + n))
  const less = bulkTargets(cromeros, { scope: 'expansion', expansionId: 'especiales', except: '109, 504e' })
  assert.equal(less.targets.length, 11)
  assert.ok(!less.targets.some((t) => t.cardKey === 'especiales:109'))
  /* La 110 cae ENTRE la primera y la última, pero no es de las Especiales. */
  const wrong = bulkTargets(cromeros, { scope: 'expansion', expansionId: 'especiales', except: '110' })
  assert.match(wrong.error, /La 110E no es de Cartas Especiales: sus cartas son 103E, 109E, 124E, 504E–513E\./)
  /* Una corrida lo sigue diciendo como siempre. */
  assert.match(bulkTargets(cromeros, { scope: 'expansion', expansionId: 'exp-1', except: '500' }).error, /esa expansión va de la 1 a la 129\./)
})
/* CÓMO ESTÁS CON LA CARTA DE UNA PUBLICACIÓN (2026-12-15). Angel, al pedir el rediseño de la
 * publicación abierta: «quiero que agregues info de si la carta que estás viendo te falta». Hasta
 * ese día la publicación sólo decía algo cuando la carta te faltaba Y ya habías empezado esa
 * expansión (la regla del aviso, `wantedOnSale`); si la tenías, o no habías empezado la
 * expansión, no decía nada. Eligió por el formulario que diga SIEMPRE, los cuatro casos, y
 * además en qué estado la tenés:
 *
 *   · missing    no la tenés, y estás juntando esa expansión      → «Te falta»
 *   · unstarted  no la tenés, y no empezaste esa expansión        → «No la tenés»
 *   · variant    la tenés, pero no en la variante que se vende    → «Te falta esta variante»
 *   · owned      la tenés                                        → «Ya la tenés»
 *
 * `missing` y `variant` son EXACTAMENTE las que avisa `wantedOnSale` —el cartelito «Te falta» del
 * feed, la campana, el número del botón «Mercado»—: si las dos cuentas se separan, la publicación
 * abierta diría una cosa y su tarjeta otra. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { COLLECTIONS, withVariants, variantsFor, wantedOnSale, cardStanding, slotKey } from '../src/collections.js'
import { standingText } from '../src/listing.js'

const collection = (expansiones, condicion = true) => ({ expansiones: expansiones.map((e) => withVariants(e, { expansiones })), condicion })
const A = { id: 'a', nombre: 'Expansión A', desde: 1, hasta: 5 }
const B = { id: 'b', nombre: 'Expansión B', desde: 6, hasta: 10 }
const V = {
  id: 'v', nombre: 'Con fondos', desde: 1, hasta: 4, prefijo: 'F',
  grupos: [{ cartas: [1, 2, 3], variantes: [{ id: 'com', nombre: 'Común', corto: 'COM' }, { id: 'azu', nombre: 'Azul', corto: 'AZU' }, { id: 'roj', nombre: 'Rojo', corto: 'ROJ' }] }],
}
/* «uno» lleva estado (como Cromeros); «dos» no: ahí lo que se junta son las variantes (Leyenda). */
const catalogs = { uno: collection([A, B]), dos: collection([V], false) }
const standing = (cardKey, quantities, conditions = {}) => cardStanding(cardKey, catalogs, quantities, conditions)

test('los cuatro casos: te falta, no la tenés, te falta esta variante y ya la tenés', () => {
  /* No la tiene, y de esa expansión tiene otra: es la que avisa el Mercado. */
  assert.deepEqual(standing('a:2', { 'a:1': 1 }), { kind: 'missing', n: 2, expansion: 'Expansión A', count: 0, condition: null, variant: null, heldIn: [] })
  /* No la tiene, y de esa expansión no tiene ninguna (aunque tenga de otra de la misma colección). */
  assert.equal(standing('b:6', { 'a:1': 3 }).kind, 'unstarted')
  assert.equal(standing('a:2', {}).kind, 'unstarted', 'con el álbum vacío no está juntando nada')
  /* La tiene. */
  assert.equal(standing('a:1', { 'a:1': 1 }).kind, 'owned')
  /* La tiene en azul y se vende en común: le falta ESA variante. */
  const other = standing('v-com:1', { 'v-azu:1': 1 })
  assert.deepEqual([other.kind, other.variant, other.heldIn], ['variant', 'Común', ['Azul']])
  /* Una cantidad en cero no es tenerla. */
  assert.equal(standing('a:2', { 'a:1': 1, 'a:2': 0 }).kind, 'missing')
  assert.equal(standing('a:2', { 'a:1': 0 }).kind, 'unstarted')
})

test('cuántas tenés: las de ESE casillero si la publicación dice la variante; si no, las del hueco entero', () => {
  assert.equal(standing('a:1', { 'a:1': 3 }).count, 3)
  /* Se vende en azul, y en azul tiene dos (y una en rojo, que no cuenta para ésta). */
  const blue = standing('v-azu:1', { 'v-azu:1': 2, 'v-roj:1': 1 })
  assert.deepEqual([blue.kind, blue.count, blue.variant, blue.heldIn], ['owned', 2, 'Azul', ['Azul', 'Rojo']])
  /* La publicación no dice en cuál: tiene la carta, tres en total, en dos fondos. */
  const any = standing('v:1', { 'v-azu:1': 2, 'v-roj:1': 1 })
  assert.deepEqual([any.kind, any.count, any.variant, any.heldIn], ['owned', 3, null, ['Azul', 'Rojo']])
  /* Marcada sin decir en cuál (el casillero base): la tiene, y no hay fondo que nombrar. */
  assert.deepEqual(standing('v:2', { 'v:2': 1 }).heldIn, [])
  /* Y si lo que se vende es una variante que no tiene, cuenta lo que tiene de esa carta. */
  assert.equal(standing('v-com:1', { 'v-azu:1': 2, 'v-roj:1': 1 }).count, 3)
})

test('una variante que el catálogo no ofrece para esa carta se mira por el hueco, igual que en el aviso', () => {
  /* «zz» no existe: tener la carta en azul es tenerla. */
  assert.deepEqual([standing('v-zz:1', { 'v-azu:1': 1 }).kind, standing('v-zz:1', { 'v-azu:1': 1 }).variant], ['owned', null])
  /* La 4 no está en ningún grupo: no sale en azul. Se mira el hueco. */
  assert.equal(standing('v-azu:4', { 'v:4': 1 }).kind, 'owned')
  assert.equal(standing('v-azu:4', { 'v:1': 1 }).kind, 'missing')
  /* Tenerla en un fondo que el catálogo no declara también es tenerla: es lo que cuenta la banda. */
  assert.equal(standing('v:3', { 'v-zz:3': 1 }).kind, 'owned')
})

test('el estado en que la tenés: sólo en un álbum que lo lleva, y sin estado cargado es «buen estado»', () => {
  assert.equal(standing('a:1', { 'a:1': 1 }, { 'a:1': 'reemplazar' }).condition, 'reemplazar')
  assert.equal(standing('a:1', { 'a:1': 1 }, { 'a:1': 'perfecta' }).condition, 'perfecta')
  /* Una copia vieja puede no traer el estado: cuenta como «buen estado», igual que en el avance. */
  assert.equal(standing('a:1', { 'a:1': 1 }).condition, 'bien')
  assert.equal(standing('a:1', { 'a:1': 1 }, null).condition, 'bien')
  /* Si no la tiene, no hay estado que decir, aunque haya quedado uno guardado. */
  assert.equal(standing('a:2', { 'a:1': 1 }, { 'a:2': 'perfecta' }).condition, null)
  /* Y un álbum sin estado (lo que se junta son las variantes) no lo dice nunca. */
  assert.equal(standing('v-azu:1', { 'v-azu:1': 1 }, { 'v-azu:1': 'perfecta' }).condition, null)
  /* EN UN ÁLBUM CON ESTADO Y CON VARIANTES (hoy no hay ninguno, pero las dos cosas salen del
     catálogo, que se edita sin recompilar): el estado es el de LA VARIANTE QUE SE VENDE, no el de
     la primera que tenga. Si no, «la tenés para reemplazar» hablaría de otra carta. */
  const both = { tres: collection([V]) }
  const held = { 'v-azu:1': 1, 'v-roj:1': 1 }, states = { 'v-azu:1': 'reemplazar', 'v-roj:1': 'perfecta' }
  assert.equal(cardStanding('v-roj:1', both, held, states).condition, 'perfecta')
  assert.equal(cardStanding('v-azu:1', both, held, states).condition, 'reemplazar')
  /* Y si la publicación no dice en cuál, la primera que tiene (en el orden en que se dibujan). */
  assert.equal(cardStanding('v:1', both, held, states).condition, 'reemplazar')
})

test('lo que no apunta a un hueco no dice nada, y sin catálogo o sin colección tampoco', () => {
  for (const cardKey of [null, undefined, 7, '', 'zzz:1', 'a:99', 'a', 'a:']) assert.equal(standing(cardKey, { 'a:1': 1 }), null, String(cardKey))
  assert.equal(cardStanding('a:1', null, { 'a:1': 1 }), null)
  assert.equal(cardStanding('a:1', catalogs, null), null, 'la colección todavía no llegó: no se sabe')
  /* Una colección que no cargó es `null`, no un catálogo vacío. */
  assert.equal(cardStanding('v:1', { uno: catalogs.uno, dos: null }, { 'v:1': 1 }), null)
  assert.equal(cardStanding('a:1', { uno: catalogs.uno, dos: null }, { 'a:1': 1 }).kind, 'owned')
})

/* Los catálogos de verdad, armados como los arma `loadCatalogs`. */
const real = Object.fromEntries(COLLECTIONS.map((c) => {
  const raw = JSON.parse(fs.readFileSync(new URL(`../public/${c.file}`, import.meta.url), 'utf8'))
  return [c.id, { ...raw, expansiones: raw.expansiones.map((e) => withVariants(e, raw)), condicion: raw.condicion !== false }]
}))

test('contra los catálogos de verdad: «te falta» acá es EXACTAMENTE lo que avisa el Mercado', () => {
  /* Una colección de mentira que toca todos los casos: de cada expansión, las cartas impares (la
     primera variante que ofrezcan, o la base), y las últimas tres expansiones de cada álbum sin
     empezar. */
  const quantities = {}
  for (const catalog of Object.values(real)) {
    catalog.expansiones.slice(0, -3).forEach((exp) => {
      for (const n of exp.cardNumbers) if (n % 2) quantities[slotKey(exp.id, n, variantsFor(exp, n)[0]?.id)] = 1 + (n % 3)
    })
  }
  /* En venta: cada carta en su base y en cada variante que ofrece. */
  const cards = []
  for (const catalog of Object.values(real))
    for (const exp of catalog.expansiones)
      for (const n of exp.cardNumbers)
        for (const variantId of [undefined, ...variantsFor(exp, n).map((v) => v.id)]) cards.push({ id: cards.length + 1, cardKey: slotKey(exp.id, n, variantId), at: 1, price: 1 })
  assert.ok(cards.length > 5000, 'no se recorrieron los catálogos')

  const wanted = new Map(wantedOnSale(cards, real, quantities).map((w) => [w.id, w]))
  const kinds = { missing: 0, unstarted: 0, variant: 0, owned: 0 }
  for (const card of cards) {
    const s = cardStanding(card.cardKey, real, quantities, {})
    assert.ok(s, `${card.cardKey} no dice nada`)
    kinds[s.kind]++
    const w = wanted.get(card.id)
    assert.equal(s.kind === 'missing' || s.kind === 'variant', !!w, `${card.cardKey}: la publicación dice «${s.kind}» y el aviso ${w ? 'la avisa' : 'no la avisa'}`)
    assert.equal(s.kind === 'variant', !!w?.variantOnly, `${card.cardKey}: no coinciden en si lo que falta es la variante`)
    /* El estado, sólo en los álbumes que lo llevan (Cromeros y Serie Dorada). */
    if (s.kind === 'owned') assert.equal(s.condition !== null, card.cardKey.startsWith('ley-') || card.cardKey.startsWith('dai-') ? false : true, card.cardKey)
    else assert.equal(s.condition, null, card.cardKey)
  }
  for (const [kind, n] of Object.entries(kinds)) assert.ok(n > 50, `el caso «${kind}» casi no se probó (${n})`)
})

/* --- LO QUE SE LEE. Una frase fuerte y, debajo, el detalle. `tone` dice cómo se pinta el bloque
   («call» llama: te sirve; «have»: ya está; «plain»: ni una ni otra) y `tile`, el cuadrito con
   el número, que lleva los colores de esa carta en TU álbum. */

const say = (cardKey, quantities, conditions, listing = {}) => standingText(standing(cardKey, quantities, conditions), listing)

test('te falta y no la tenés: lo que dice cada uno', () => {
  assert.deepEqual(say('a:2', { 'a:1': 1 }), { tone: 'call', tile: 'missing', title: 'Te falta', detail: 'Es de una expansión que estás juntando.' })
  assert.deepEqual(say('b:6', { 'a:1': 1 }), { tone: 'plain', tile: 'missing', title: 'No la tenés', detail: 'Todavía no empezaste Expansión B.' })
  assert.equal(standingText(null, {}), null)
})

test('te falta esta variante: dice en cuáles la tenés', () => {
  assert.deepEqual(say('v-com:1', { 'v-azu:1': 1 }), { tone: 'call', tile: 'missing', title: 'Te falta esta variante', detail: 'La tenés en Azul.' })
  assert.equal(say('v-com:1', { 'v-azu:1': 1, 'v-roj:1': 2 }).detail, 'La tenés en Azul y Rojo.')
  /* Marcada sin decir en cuál: no hay fondo que nombrar. */
  assert.equal(say('v-com:2', { 'v:2': 1 }).detail, 'La tenés, pero no en esta variante.')
})

test('ya la tenés, en un álbum con estado: en qué estado, cuántas, y si la que se vende está mejor', () => {
  assert.deepEqual(say('a:1', { 'a:1': 1 }, { 'a:1': 'bien' }), { tone: 'have', tile: 'good', title: 'Ya la tenés', detail: 'La tenés en buen estado.' })
  assert.deepEqual(say('a:1', { 'a:1': 1 }, { 'a:1': 'perfecta' }), { tone: 'have', tile: 'perfect', title: 'Ya la tenés', detail: 'La tenés perfecta.' })
  assert.deepEqual(say('a:1', { 'a:1': 1 }, { 'a:1': 'reemplazar' }), { tone: 'have', tile: 'replace', title: 'Ya la tenés', detail: 'La tenés para reemplazar.' })
  assert.equal(say('a:1', { 'a:1': 3 }, { 'a:1': 'bien' }).detail, 'Tenés 3, en buen estado.')
  assert.equal(say('a:1', { 'a:1': 2 }, { 'a:1': 'perfecta' }).detail, 'Tenés 2, perfectas.')
  assert.equal(say('a:1', { 'a:1': 2 }, { 'a:1': 'reemplazar' }).detail, 'Tenés 2, para reemplazar.')
  /* LA QUE SE VENDE ESTÁ MEJOR QUE LA TUYA: lo dice, y llama. Es para lo que sirve anotar una
     carta como «para reemplazar». */
  assert.deepEqual(say('a:1', { 'a:1': 1 }, { 'a:1': 'reemplazar' }, { condition: 'bien' }),
    { tone: 'call', tile: 'replace', title: 'Ya la tenés', detail: 'La tenés para reemplazar. Ésta está en buen estado.' })
  assert.equal(say('a:1', { 'a:1': 1 }, { 'a:1': 'reemplazar' }, { condition: 'perfecta' }).detail, 'La tenés para reemplazar. Ésta está perfecta.')
  assert.deepEqual([say('a:1', { 'a:1': 1 }, { 'a:1': 'bien' }, { condition: 'perfecta' }).tone, say('a:1', { 'a:1': 1 }, { 'a:1': 'bien' }, { condition: 'perfecta' }).detail],
    ['call', 'La tenés en buen estado. Ésta está perfecta.'])
  /* Igual o peor que la tuya, o sin estado anotado en la publicación: no hay nada que agregar. */
  for (const [mine, offered] of [['bien', 'bien'], ['perfecta', 'bien'], ['perfecta', 'perfecta'], ['bien', 'reemplazar'], ['reemplazar', 'reemplazar'], ['reemplazar', null], ['bien', undefined], ['bien', 'cualquiera']]) {
    const text = say('a:1', { 'a:1': 1 }, { 'a:1': mine }, { condition: offered })
    assert.equal(text.tone, 'have', `${mine} contra ${offered}`)
    assert.doesNotMatch(text.detail, /Ésta/, `${mine} contra ${offered}`)
  }
})

test('ya la tenés, en un álbum sin estado: en qué variante, y cuántas', () => {
  assert.deepEqual(say('v-azu:1', { 'v-azu:1': 1 }), { tone: 'have', tile: 'owned', title: 'Ya la tenés', detail: 'La tenés en Azul.' })
  assert.equal(say('v-azu:1', { 'v-azu:1': 2, 'v-roj:1': 1 }).detail, 'Tenés 2 en Azul.')
  /* La publicación no dice en cuál: en cuáles la tenés. */
  assert.equal(say('v:1', { 'v-azu:1': 1, 'v-roj:1': 1, 'v-com:1': 1 }).detail, 'La tenés en Común, Azul y Rojo.')
  /* Sin fondo que nombrar: sólo la cantidad, y si es una, nada más que decir. */
  assert.deepEqual(say('v:4', { 'v:4': 1 }), { tone: 'have', tile: 'owned', title: 'Ya la tenés', detail: null })
  assert.equal(say('v:4', { 'v:4': 3 }).detail, 'Tenés 3.')
})

test('con muchas variantes la lista se acorta', () => {
  const many = { kind: 'variant', n: 1, expansion: 'X', count: 5, condition: null, variant: 'Común', heldIn: ['Azul', 'Rojo', 'Verde', 'Plateado', 'Dorado'] }
  assert.equal(standingText(many, {}).detail, 'La tenés en Azul, Rojo y 3 más.')
})

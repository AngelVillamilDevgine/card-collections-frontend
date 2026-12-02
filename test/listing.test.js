/* LAS PUBLICACIONES DEL MERCADO, la parte que no necesita pantalla (`src/listing.js` y la
 * cuenta de tamaños de `src/photo.js`).
 *
 * Lo que más importa de acá no se ve mirando la app con los datos de hoy: que el título que
 * se arma solo entre SIEMPRE en el ancho que acepta el servidor —para cualquier carta de
 * cualquier catálogo, y el catálogo se edita sin recompilar—, que la clave que viaja sea la
 * de la variante elegida y no la de la base, y que un precio tipeado con centavos no salga
 * cien veces más caro. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { COLLECTIONS, withVariants, variantsFor, numbersOf } from '../src/collections.js'
import {
  TITLE_MAX, PRICE_MAX, parsePrice, formatPrice, cardTitle, buildListing, statusOf, ownerActions, contactUrl,
} from '../src/listing.js'
import { fitInside } from '../src/photo.js'

/* Los catálogos de verdad, armados como los arma `loadCatalogs`. */
const catalogs = Object.fromEntries(COLLECTIONS.map((c) => {
  const raw = JSON.parse(fs.readFileSync(new URL(`../public/${c.file}`, import.meta.url), 'utf8'))
  return [c.id, { ...raw, expansiones: raw.expansiones.map((e) => withVariants(e, raw)), condicion: raw.condicion !== false }]
}))
const expOf = (collection, id) => catalogs[collection].expansiones.find((e) => e.id === id)

const card = (extra) => ({
  kind: 'card', collection: 'cromeros', expansionId: 'exp-1', number: '5', variantId: '',
  condition: 'perfecta', title: '', description: '', price: '1500', negotiable: false, ...extra,
})

test('el precio vale lo que dicen sus dígitos, se tipee como se tipee', () => {
  assert.equal(parsePrice('12000'), 12000)
  assert.equal(parsePrice('12.000'), 12000)
  assert.equal(parsePrice('$ 12.000'), 12000)
  assert.equal(parsePrice('12 000'), 12000)
  assert.equal(parsePrice('1.250.000'), 1250000)
})

test('una cola de centavos se saca en vez de sumarle dos ceros al precio', () => {
  assert.equal(parsePrice('12.000,50'), 12000)
  assert.equal(parsePrice('12000,5'), 12000)
  assert.equal(parsePrice('1500.50'), 1500)
  /* Un punto con TRES dígitos atrás es el separador de miles, no centavos. */
  assert.equal(parsePrice('1.500'), 1500)
})

test('lo que no es un precio no pasa', () => {
  for (const text of ['', '   ', 'gratis', '0', '$', null, undefined]) assert.equal(parsePrice(text), null, String(text))
  assert.equal(parsePrice(String(PRICE_MAX)), PRICE_MAX)
  assert.equal(parsePrice(String(PRICE_MAX + 1)), null)
})

test('el precio se muestra con el punto de miles de acá', () => {
  assert.equal(formatPrice(12000), '$ 12.000')
  assert.equal(formatPrice(1250000), '$ 1.250.000')
  assert.equal(formatPrice(900), '$ 900')
})

test('el título de una carta usa su rótulo de siempre, con «Carta» sólo si es un número', () => {
  assert.equal(cardTitle('Cromeros', expOf('cromeros', 'exp-1'), 5), 'Carta 5 · Expansión 1 · Cromeros')
  assert.equal(cardTitle('Cromeros', expOf('cromeros', 'especiales'), 504), 'Carta 504E · Cartas Especiales · Cromeros')
  assert.equal(cardTitle('Cromeros', expOf('cromeros', 'manuales'), 1), 'Manual 1 · Manuales · Cromeros')
  assert.match(cardTitle('Leyenda', expOf('leyenda', 'ley-f'), 504), /^Carta F504 · /)
  assert.match(cardTitle('Leyenda', expOf('leyenda', 'ley-unicas'), 3), /^Leyenda 3 · /)
})

test('con variante, el título la nombra', () => {
  const gl1 = expOf('leyenda', 'ley-gl1')
  const matrix = variantsFor(gl1, 1088).find((v) => v.id === 'mtx')
  assert.equal(cardTitle('Leyenda', gl1, 1088, matrix), `Carta 1088 Verde Matrix · ${gl1.nombre} · Leyenda`)
})

test('NINGÚN título armado se pasa del ancho que acepta el servidor, en los tres catálogos', () => {
  let checked = 0
  for (const c of COLLECTIONS) {
    for (const exp of catalogs[c.id].expansiones) {
      for (const n of exp.cardNumbers ?? numbersOf(exp)) {
        for (const variant of [null, ...variantsFor(exp, n)]) {
          const title = cardTitle(c.name, exp, n, variant)
          assert.ok(title.length <= TITLE_MAX, `${title} (${title.length})`)
          assert.ok(!title.endsWith('…'), `quedó cortado: ${title}`)
          checked++
        }
      }
    }
  }
  assert.ok(checked > 3400, `sólo miró ${checked}`)
})

test('una carta de Cromeros viaja con su clave, su estado y el título armado', () => {
  const { payload, error } = buildListing(card(), catalogs, COLLECTIONS)
  assert.equal(error, undefined)
  assert.deepEqual(payload, {
    kind: 'card', title: 'Carta 5 · Expansión 1 · Cromeros', description: '', price: 1500,
    negotiable: false, collection: 'cromeros', cardKey: 'exp-1:5', condition: 'perfecta',
  })
})

test('el número tiene que ser de ESA expansión', () => {
  assert.equal(buildListing(card({ number: '130' }), catalogs, COLLECTIONS).field, 'number')
  assert.equal(buildListing(card({ number: '' }), catalogs, COLLECTIONS).field, 'number')
  assert.equal(buildListing(card({ expansionId: '' }), catalogs, COLLECTIONS).field, 'expansion')
  /* Con la letra tipeada también vale: la expansión ya está elegida, no hay ambigüedad. */
  const special = buildListing(card({ expansionId: 'especiales', number: '504E' }), catalogs, COLLECTIONS)
  assert.equal(special.payload.cardKey, 'especiales:504')
})

test('en Leyenda una carta con variantes exige decir cuál, y viaja la clave de ESA variante', () => {
  const base = card({ collection: 'leyenda', expansionId: 'ley-gl1', number: '1088' })
  assert.equal(buildListing(base, catalogs, COLLECTIONS).field, 'variant')
  /* Una variante que ESA carta no ofrece es lo mismo que no haber elegido: «Ocular» (psy)
     existe en la expansión, pero la 1088 no sale en ese fondo (la tabla de Angel del 2026-11-24). */
  assert.equal(buildListing({ ...base, variantId: 'psy' }, catalogs, COLLECTIONS).field, 'variant')
  const { payload } = buildListing({ ...base, variantId: 'mtx' }, catalogs, COLLECTIONS)
  assert.equal(payload.cardKey, 'ley-gl1-mtx:1088')
  assert.equal(payload.collection, 'leyenda')
  /* Leyenda no usa estado: no viaja aunque el formulario traiga el de Cromeros puesto. */
  assert.equal(payload.condition, null)
})

test('una carta de Leyenda sin variantes viaja con la clave base', () => {
  const gl1 = expOf('leyenda', 'ley-gl1')
  const plain = (gl1.cardNumbers ?? numbersOf(gl1)).find((n) => variantsFor(gl1, n).length === 0)
  const { payload } = buildListing(card({ collection: 'leyenda', expansionId: 'ley-gl1', number: String(plain) }), catalogs, COLLECTIONS)
  assert.equal(payload.cardKey, `ley-gl1:${plain}`)
})

test('toda clave que puede salir del formulario tiene la forma que el servidor acepta', () => {
  /* 34 caracteres + «:» + hasta 5 dígitos: la regla de `isValidCardKey` del backend. */
  const shape = /^[a-z0-9-]{1,34}:\d{1,5}$/
  for (const c of COLLECTIONS) {
    for (const exp of catalogs[c.id].expansiones) {
      const n = (exp.cardNumbers ?? numbersOf(exp))[0]
      for (const variant of [null, ...variantsFor(exp, n)]) {
        const { payload, error } = buildListing(
          card({ collection: c.id, expansionId: exp.id, number: String(n), variantId: variant?.id ?? variantsFor(exp, n)[0]?.id ?? '' }),
          catalogs, COLLECTIONS
        )
        assert.equal(error, undefined, `${exp.id}:${n}`)
        assert.match(payload.cardKey, shape)
      }
    }
  }
})

test('un lote o algo sellado lleva título propio y NO lleva carta ni estado', () => {
  const lot = { ...card(), kind: 'lot', title: '  Lote de   40 cartas ', collection: '' }
  const { payload } = buildListing(lot, catalogs, COLLECTIONS)
  assert.deepEqual(payload, {
    kind: 'lot', title: 'Lote de 40 cartas', description: '', price: 1500,
    negotiable: false, collection: null, cardKey: null, condition: null,
  })
  assert.equal(buildListing({ ...lot, collection: 'leyenda', kind: 'sealed' }, catalogs, COLLECTIONS).payload.collection, 'leyenda')
  assert.equal(buildListing({ ...lot, title: '   ' }, catalogs, COLLECTIONS).field, 'title')
  assert.equal(buildListing({ ...lot, title: 'x'.repeat(TITLE_MAX + 1) }, catalogs, COLLECTIONS).field, 'title')
  assert.equal(buildListing({ ...lot, collection: 'inventada' }, catalogs, COLLECTIONS).field, 'collection')
})

test('sin precio no hay publicación, y «negociable» sólo vale tildado', () => {
  assert.equal(buildListing(card({ price: '' }), catalogs, COLLECTIONS).field, 'price')
  assert.equal(buildListing(card({ price: 'a convenir' }), catalogs, COLLECTIONS).field, 'price')
  assert.equal(buildListing(card({ negotiable: true }), catalogs, COLLECTIONS).payload.negotiable, true)
  assert.equal(buildListing(card({ negotiable: 'sí' }), catalogs, COLLECTIONS).payload.negotiable, false)
  assert.equal(buildListing(card({ kind: 'otra' }), catalogs, COLLECTIONS).field, 'kind')
  assert.equal(buildListing(card({ description: 'x'.repeat(1001) }), catalogs, COLLECTIONS).field, 'description')
})

test('una publicada a la que se le pasó el plazo es «Vencida», y sólo ésa', () => {
  assert.deepEqual(statusOf({ status: 'approved', expired: true }), { id: 'expired', label: 'Vencida' })
  assert.equal(statusOf({ status: 'approved', expired: false }).id, 'approved')
  /* Pausada y vencida sigue siendo pausada: volver a publicarla le renueva el plazo. */
  assert.equal(statusOf({ status: 'paused', expired: true }).id, 'paused')
  assert.equal(statusOf({ status: 'pending', expired: false }).label, 'En revisión')
})

test('a cada estado, lo que su dueño puede hacer: son los movimientos que acepta el servidor', () => {
  const of = (status, extra = {}) => ownerActions({ status, expired: false, photos: [{ id: 1 }], ...extra })
  assert.deepEqual(of('draft'), ['publish', 'delete'])
  /* Un borrador sin fotos no se puede publicar: sólo queda borrarlo. */
  assert.deepEqual(of('draft', { photos: [] }), ['delete'])
  assert.deepEqual(of('pending'), ['delete'])
  assert.deepEqual(of('approved'), ['pause', 'sold', 'delete'])
  assert.deepEqual(of('approved', { expired: true }), ['renew', 'sold', 'delete'])
  assert.deepEqual(of('paused'), ['resume', 'sold', 'delete'])
  assert.deepEqual(of('sold'), ['delete'])
  assert.deepEqual(of('rejected'), ['delete'])
})

test('el WhatsApp al vendedor va a SU número y dice por qué publicación es', () => {
  const url = contactUrl({ title: 'Carta 5 · Expansión 1 · Cromeros', seller: { whatsapp: '5491155551234' } })
  assert.ok(url.startsWith('https://wa.me/5491155551234?text='))
  const text = decodeURIComponent(url.split('?text=')[1])
  assert.match(text, /«Carta 5 · Expansión 1 · Cromeros»/)
  assert.match(text, /www\.cromeros\.com\.ar/)
})

test('la foto se achica sin deformarse y nunca se agranda', () => {
  assert.deepEqual(fitInside(4000, 3000, 1280), { width: 1280, height: 960 })
  assert.deepEqual(fitInside(3000, 4000, 1280), { width: 960, height: 1280 })
  assert.deepEqual(fitInside(800, 600, 1280), { width: 800, height: 600 })
  /* Una tira finita no puede quedar con un lado en cero: el canvas no se podría dibujar. */
  assert.deepEqual(fitInside(10000, 3, 1280), { width: 1280, height: 1 })
})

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
  isSold, isOnView, cardParts, canShare, publishedOn, mergePage, reloadSize, FEED_PAGE, WANTED_PAGE,
  canEdit, formFromListing, nextPhotoStep, MAX_PHOTOS,
} from '../src/listing.js'
import { listingsQuery } from '../src/api.js'
import { USE_LABELS } from '../src/use-labels.js'
import { expansionChoices, chosenExpansion, shareUrl } from '../src/listing.js'
import { nearWidth } from '../src/photo.js'
import {
  fitInside, turnedSize, coverCrop, wholeCrop, cropLimits, clampCrop, panCrop, zoomCrop, sizeAt, positionOf,
  CROP_ASPECT, cropHeight, cropOutput,
} from '../src/photo.js'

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

/* NO VENCEN (2026-12-14). Angel: «¿por qué después de 30 días se borran? eso no está bien». No se
   borraban —a los 30 días dejaban de mostrarse hasta que su dueño las renovara—, pero para quien
   busca era lo mismo. Hoy una publicación en venta sigue a la vista hasta que su dueño la pausa,
   la vende o la borra: no hay «Vencida», ni «Renovar», ni se le promete un plazo a nadie. */
test('una publicación no vence: no hay «Vencida» ni «Renovar», y nada habla de un plazo', () => {
  /* Aunque una respuesta vieja traiga `expired`, no cambia nada. */
  assert.deepEqual(statusOf({ status: 'approved', expired: true }), { id: 'approved', label: 'Publicada' })
  assert.equal(statusOf({ status: 'paused', expired: true }).id, 'paused')
  assert.equal(statusOf({ status: 'pending' }).label, 'En revisión')
  assert.equal(isOnView({ status: 'approved', expired: true }), true)
  assert.equal(canShare({ status: 'approved', expired: true }), true)
  for (const file of ['Market.jsx', 'MarketForm.jsx', 'listing.js', 'use-labels.js', 'market.css']) {
    const code = fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(code, /expired|renew|[Vv]encid|30 días|treinta días/, `${file} todavía habla de un vencimiento`)
  }
  /* Como ya pueden durar más de un año, la fecha de una que no es de este año lo dice. */
  const now = new Date('2027-03-10T12:00:00Z')
  assert.match(publishedOn({ published: '2027-03-02T15:00:00Z' }, now), /^2 (de )?mar\.?$/)
  assert.match(publishedOn({ published: '2026-12-02T15:00:00Z' }, now), /^2 (de )?dic\.? (de )?2026$/)
  assert.equal(publishedOn({ published: 'cualquier cosa' }, now), '')
})

/* LO VENDIDO SIGUE A LA VISTA (2026-12-10). Angel: «cuando marco algo como vendido no quiero que
   deje de mostrarse, sólo que se agregue un chip que diga vendido sobre la miniatura de la card
   en la parte de la imagen». El servidor la sigue mandando; acá se prueba lo que la pantalla
   hace con ella: que el cartel salga en CUALQUIER lista, que diga «Vendido», y que nada le
   prometa a nadie que «deja de mostrarse». */
test('lo vendido sigue a la vista: el cartel dice «Vendido» en cualquier lista, y no se le escribe al vendedor por eso', () => {
  assert.deepEqual(statusOf({ status: 'sold', expired: false }), { id: 'sold', label: 'Vendido' })
  assert.equal(statusOf({ status: 'sold', expired: true }).id, 'sold')
  assert.equal(isSold({ status: 'sold' }), true)
  for (const status of ['draft', 'pending', 'approved', 'paused', 'rejected']) assert.equal(isSold({ status }), false, status)
  /* Lo que ve cualquiera: la misma regla que ON_VIEW en el backend. */
  for (const listing of [{ status: 'approved' }, { status: 'sold' }, { status: 'approved', expired: true }, { status: 'sold', expired: true }])
    assert.equal(isOnView(listing), true, JSON.stringify(listing))
  for (const listing of [{ status: 'pending' }, { status: 'paused' }, { status: 'draft' }, { status: 'rejected' }])
    assert.equal(isOnView(listing), false, JSON.stringify(listing))

  const market = fs.readFileSync(new URL('../src/Market.jsx', import.meta.url), 'utf8')
  /* La tarjeta: el cartel va si la lista muestra estados O si está vendida. */
  assert.match(market, /const showsStatus = showStatus \|\| sold\n/, 'el cartel «Vendido» no sale en el feed')
  assert.match(market, /<span className="market-card-photo">[\s\S]*?<ListingChips status=\{showsStatus \? status : null\} wanted=\{wanted\} state=\{state\} \/>\s*<\/span>/, 'el cartel «Vendido» no sale en el feed')
  /* Y EL ESTADO DE LA CARTA VA EN EL MISMO LUGAR, a su lado (2026-12-14, Angel: «el chip de
     vendido y el de estado los pondría en el mismo lugar, así cuando una persona mira las cards
     siempre mira al mismo lugar para ver info extra»): los dos adentro de la misma caja, sobre
     la foto. */
  /* Entre los dos va «Te falta» (el mismo día, más tarde): es info extra de esa publicación, y
     por la misma razón va en esa caja y no en otro lado. Lo suyo está en `wanted.test.js`.
     LA CAJA ES UNA PIEZA (`ListingChips`, 2026-12-15) que usan la tarjeta y la publicación
     abierta: los mismos carteles, en el mismo orden y en el mismo lugar de la foto. */
  assert.match(market, /function ListingChips\(\{ status = null, wanted = false, state = null \}\) \{\n\s*if \(!status && !wanted && !state\) return null\n\s*return \(\n\s*<span className="market-card-chips">\s*\{status && <em className=\{`market-status market-status-\$\{status\.id\}`\}>\{status\.label\}<\/em>\}\s*\{wanted && <em className="market-status market-wanted">Te falta<\/em>\}\s*\{state && <em className=\{`market-status market-state-\$\{state\.css\}`\}>\{state\.label\}<\/em>\}\s*<\/span>/,
    'el cartel de la publicación, «Te falta» y el estado de la carta dejaron de ir juntos sobre la foto')
  assert.equal(market.match(/market-card-chips/g).length, 1, 'la caja de los carteles se arma en otro lado además de `ListingChips`')
  assert.equal(market.match(/market-state-/g).length, 1, 'el estado de la carta se dibuja en otro lugar de la tarjeta además del de los carteles')
  /* La publicación abierta: el estado se le muestra a cualquiera si se vendió, con su línea; y
     sobre la foto, de su estado, sólo «Vendido» (los demás son de su dueño y van con sus botones). */
  assert.match(market, /\{\(listing\.mine \|\| reviewing \|\| sold\) && \(/)
  assert.match(market, /sold && <span>Esta publicación ya se vendió\.<\/span>/)
  assert.match(market, /<div className="market-detail-photo">[\s\S]*?<ListingChips status=\{sold \? status : null\} wanted=\{wanted\} state=\{state\} \/>/)
  /* Por una vendida no se ofrece el WhatsApp ni el llamador a entrar; sí lo demás del vendedor. */
  assert.match(market, /const canContact = !listing\.mine && listing\.status === 'approved' && /)
  assert.match(market, /const invites = guest && !sold\n/)
  assert.match(market, /\{canContact && \(\n\s*<a data-use="market\.listing\.contact"/)
  assert.match(market, /\{invites && \(\n\s*<button data-use="market\.join\.login"/)
  assert.match(market, /\{onSeller && !listing\.mine && isOnView\(listing\) && \(/)
  /* Y a su dueño ya no se le dice que deja de mostrarse. */
  const soldTexts = market.split('\n').filter((line) => /^\s*sold: /.test(line))
  assert.equal(soldTexts.length, 3, 'la nota, el botón y la pregunta de «vendido»')
  for (const line of soldTexts) assert.doesNotMatch(line, /[Dd]eja de mostrarse|no se muestra/, line.trim())
  assert.ok(soldTexts.some((line) => /Sigue a la vista|sigue a la vista/.test(line)))
  /* El cartel tiene su dibujo: en tinta llena, que se lee sobre cualquier foto. */
  const css = fs.readFileSync(new URL('../src/market.css', import.meta.url), 'utf8')
  assert.match(css, /\.market-status-sold \{[^}]*background: var\(--ink\);[^}]*color: var\(--white\);/)
  assert.match(css, /\.market-card-chips \{ position: absolute; top: 8px; right: 8px; left: 8px;/, 'los carteles ya no van arriba de la foto')
  /* Los tres estados de una carta tienen sus colores: sin la regla, el cartel sale gris. */
  for (const state of ['good', 'perfect', 'replace'])
    assert.match(css, new RegExp(`\\.market-state-${state} \\{ border-color: var\\(--${state}-line\\); background: var\\(--${state}-bg\\); color: var\\(--${state}-ink\\); \\}`), state)
})

test('a cada estado, lo que su dueño puede hacer: son los movimientos que acepta el servidor', () => {
  const of = (status, extra = {}) => ownerActions({ status, expired: false, photos: [{ id: 1 }], ...extra })
  assert.deepEqual(of('draft'), ['publish', 'edit', 'delete'])
  /* Un borrador sin fotos no se puede publicar: se lo edita para agregarle una, o se lo borra. */
  assert.deepEqual(of('draft', { photos: [] }), ['edit', 'delete'])
  assert.deepEqual(of('pending'), ['edit', 'delete'])
  assert.deepEqual(of('approved'), ['pause', 'edit', 'sold', 'delete'])
  assert.deepEqual(of('approved', { expired: true }), ['pause', 'edit', 'sold', 'delete'], 'ya no hay nada que renovar')
  assert.deepEqual(of('paused'), ['resume', 'edit', 'sold', 'delete'])
  assert.deepEqual(of('sold'), ['delete'])
  assert.deepEqual(of('sold', { expired: true }), ['delete'])
  assert.deepEqual(of('rejected'), ['delete'])
  /* Y cada una tiene su nombre para el contador de botones: salen de una plantilla
     (`market.action.${action}`), así que el test de los botones no ve si falta alguno. */
  const offered = new Set(['approve', 'reject'])
  for (const status of ['draft', 'pending', 'approved', 'paused', 'sold', 'rejected'])
    for (const action of [...of(status), ...of(status, { photos: [] })]) offered.add(action)
  for (const action of offered) assert.ok(USE_LABELS[`market.action.${action}`], `falta el nombre de «${action}»`)
  /* «EDITAR» (2026-12-15) va justo donde el servidor deja editar (`EDITABLE`, en market.js, que
     no se puede importar): mientras está viva. Vendida o no aprobada, no. */
  for (const status of ['draft', 'pending', 'approved', 'paused', 'sold', 'rejected']) {
    assert.equal(canEdit({ status }), ['draft', 'pending', 'approved', 'paused'].includes(status), status)
    assert.equal(of(status).includes('edit'), canEdit({ status }), status)
  }
})

test('el WhatsApp al vendedor va a SU número, dice por qué publicación es y trae SU enlace', () => {
  const url = contactUrl({ id: 12, title: 'Carta 5 · Expansión 1 · Cromeros', seller: { whatsapp: '5491155551234' } })
  assert.ok(url.startsWith('https://wa.me/5491155551234?text='))
  const text = new URL(url).searchParams.get('text')
  assert.match(text, /«Carta 5 · Expansión 1 · Cromeros»/)
  /* EL ENLACE DE ESA PUBLICACIÓN, no la dirección del sitio (2026-12-15). Angel: «para marcarla
     como vendida tengo que hacer un quilombo»: quien vende recibía el título y tenía que salir a
     buscar cuál era. Es el mismo enlace de «Compartir» (`shareUrl`), solo en el último renglón. */
  assert.equal(text, '¡Hola! Vi tu publicación «Carta 5 · Expansión 1 · Cromeros». ¿Sigue disponible?\nhttps://cromeros.com.ar/p?n=12')
  assert.ok(text.endsWith('\n' + shareUrl({ id: 12 })))
  /* Y ES LA ÚNICA DIRECCIÓN DEL MENSAJE: WhatsApp arma la vista previa con la primera que
     encuentra, y con «www.cromeros.com.ar» adelante mostraría la tarjeta del sitio y no la foto
     de la publicación. */
  assert.equal(text.match(/cromeros\.com\.ar/g).length, 1)
  assert.doesNotMatch(url, /[\s#]/, 'nada sin codificar')
  /* Otra publicación, otro enlace. */
  assert.ok(new URL(contactUrl({ id: 345, title: 'Lote', seller: { whatsapp: '5491155551234' } })).searchParams.get('text').endsWith('/p?n=345'))
})

/* --- LA TARJETA DEL FEED (2026-12-14). El título de una carta lo arma la app de corrido
   —«Carta 1088 Azul · Guerreros Legendarios 1 · Leyenda»— y la tarjeta lo muestra en tres
   renglones. Los dos lados tienen que hablar el mismo idioma: por eso lo que se parte acá es
   lo que arma `cardTitle` de verdad, para TODAS las cartas de todos los catálogos. */

test('la tarjeta parte el título de cualquier carta: el número con su variante, la expansión, la colección', () => {
  let seen = 0
  for (const { id, name } of COLLECTIONS) {
    for (const exp of catalogs[id].expansiones) {
      for (const n of numbersOf(exp)) {
        for (const variant of [null, ...variantsFor(exp, n)]) {
          const title = cardTitle(name, exp, n, variant)
          const parts = cardParts({ kind: 'card', title, collection: id, condition: null }, COLLECTIONS)
          const where = `${id} ${exp.id}:${n} ${variant?.id ?? ''}`
          assert.equal(parts.eyebrow, name, where)
          assert.equal(parts.sub, exp.nombre, where)
          assert.ok(title.startsWith(`${parts.title} · `), `${where}: «${parts.title}» no es el principio de «${title}»`)
          assert.ok(!parts.title.includes(exp.nombre), `${where}: la expansión quedó en el renglón del número`)
          if (variant) assert.ok(parts.title.endsWith(variant.nombre), `${where}: el renglón grande perdió la variante`)
          seen++
        }
      }
    }
  }
  assert.ok(seen > 3600, `recorrió ${seen} cartas`)
})

test('en un lote o un sellado el título va entero, y arriba dice qué es y de qué colección', () => {
  const lot = { kind: 'lot', title: '24 cartas nuevas · GL2', collection: 'cromeros', condition: null }
  assert.deepEqual(cardParts(lot, COLLECTIONS), { eyebrow: 'Lote · Cromeros', title: '24 cartas nuevas · GL2', sub: null, state: null })
  /* «Varias» es no decir ninguna colección: arriba queda sólo el tipo. */
  const sealed = { kind: 'sealed', title: 'Caja sellada', collection: null, condition: null }
  assert.deepEqual(cardParts(sealed, COLLECTIONS), { eyebrow: 'Sellado', title: 'Caja sellada', sub: null, state: null })
})

test('el estado de la carta sale con su nombre y con la clase de sus colores; sin estado, nada', () => {
  const of = (condition) => cardParts({ kind: 'card', title: 'Carta 5 · Expansión 1 · Cromeros', collection: 'cromeros', condition }, COLLECTIONS).state
  assert.deepEqual(of('bien'), { label: 'Buen estado', css: 'good' })
  assert.deepEqual(of('perfecta'), { label: 'Perfecta', css: 'perfect' })
  assert.deepEqual(of('reemplazar'), { label: 'Para reemplazar', css: 'replace' })
  assert.equal(of(null), null)
  assert.equal(of('impecable'), null)
})

test('una colección que esta versión de la app no conoce se lee del propio título, y si no, dice «Carta»', () => {
  /* Una pestaña abierta de antes de que se sumara una colección no la tiene en su lista. */
  const known = cardParts({ kind: 'card', title: 'Carta 7 · Base · Nueva', collection: 'nueva', condition: null }, COLLECTIONS)
  assert.deepEqual(known, { eyebrow: 'Nueva', title: 'Carta 7', sub: 'Base', state: null })
  /* El título largo pierde la colección (ver `cardTitle`): la dice la lista. */
  const short = cardParts({ kind: 'card', title: 'Carta 7 · Base', collection: 'leyenda', condition: null }, COLLECTIONS)
  assert.equal(short.eyebrow, 'Leyenda')
  /* Sin ninguna de las dos, y sin lista. */
  assert.equal(cardParts({ kind: 'card', title: 'Carta 7 · Base', collection: 'nueva', condition: null }).eyebrow, 'Carta')
  /* Un título de carta que no trae separador no rompe nada: va entero. */
  assert.deepEqual(cardParts({ kind: 'card', title: 'Carta 7', collection: 'cromeros', condition: null }, COLLECTIONS),
    { eyebrow: 'Cromeros', title: 'Carta 7', sub: null, state: null })
})

test('la foto se achica sin deformarse y nunca se agranda', () => {
  assert.deepEqual(fitInside(4000, 3000, 1280), { width: 1280, height: 960 })
  assert.deepEqual(fitInside(3000, 4000, 1280), { width: 960, height: 1280 })
  assert.deepEqual(fitInside(800, 600, 1280), { width: 800, height: 600 })
  /* Una tira finita no puede quedar con un lado en cero: el canvas no se podría dibujar. */
  assert.deepEqual(fitInside(10000, 3, 1280), { width: 1280, height: 1 })
})

/* --- EL RECORTE. Un cuadro fijo y VERTICAL sobre la foto, de 3 a 4 como la tarjeta del feed:
   { x, y, size } en píxeles de la foto, donde `size` es el ANCHO del cuadro y su alto sale de
   la proporción. Lo que se prueba acá es la cuenta; que el dibujo coincida con ella lo mira la
   prueba con clicks, que lee los píxeles de lo que se sube.
   Las fotos de estos tests miden 3600×2400 (acostada) y 2400×3600 (parada) para que las
   cuentas den números redondos. */

test('el cuadro del recorte tiene la proporción de la foto de la tarjeta: 3 a 4, en los cuatro lugares', () => {
  assert.equal(CROP_ASPECT, 3 / 4)
  assert.equal(cropHeight(1800), 2400)
  /* La tarjeta del feed, el cuadro del recorte, la miniatura del formulario y LA FOTO DE LA
     PUBLICACIÓN ABIERTA son la MISMA proporción: si una cambia sola, lo que se recorta deja de
     ser lo que se ve. Las cuatro van con `padding-top` (los Android viejos no tienen
     `aspect-ratio`).
     La de la publicación abierta faltó cuando el recorte pasó de cuadrado a vertical
     (2026-12-14): siguió cuadrada, y una foto recortada salía con una franja blanca a cada
     lado. Angel, al otro día: «cuando abro una publicación no se usa el recorte que yo elegí». */
  const css = fs.readFileSync(new URL('../src/market.css', import.meta.url), 'utf8')
  for (const selector of ['.market-card-photo', '.market-crop-frame', '.market-photo', '.market-detail-photo']) {
    const rule = css.match(new RegExp(`\\n${selector.replace('.', '\\.')} \\{([^}]*)\\}`))
    assert.ok(rule, `no encontré la regla de ${selector}`)
    const percent = rule[1].match(/padding-top:\s*(?:calc\()?([\d.]+)%/)
    assert.ok(percent, `${selector} no tiene su alto en porcentaje del ancho`)
    assert.ok(Math.abs(Number(percent[1]) / 100 - 1 / CROP_ASPECT) < 0.001, `${selector}: ${percent[1]}% no es 3 a 4`)
  }
  /* Las miniaturas de la publicación abierta, también: son esas mismas fotos, en chico. */
  const thumb = css.match(/\n\.market-thumb \{([^}]*)\}/)[1]
  const side = (name) => Number(thumb.match(new RegExp(`\\b${name}:\\s*([\\d.]+)px`))[1])
  assert.equal(side('width') / side('height'), CROP_ASPECT, 'las miniaturas de la publicación no son 3 a 4')
  /* Y UNA FOTO VERTICAL NO PUEDE MEDIR MÁS QUE LA PANTALLA: el ancho de su cuadro sale del alto
     que queda (por tres cuartos), igual que el del recorte. Sin eso, en una compu la foto
     abierta mide 700 px de alto y hay que scrollear para verla entera.
     Desde que la publicación es una sola ficha (2026-12-15) son DOS lugares: en el teléfono, el
     cuadro (`.market-detail-frame`); en escritorio, la columna de la foto, que es la primera de
     la grilla de la ficha. */
  const frame = css.match(/\n\.market-detail-frame \{([^}]*)\}/)[1]
  assert.match(frame, /max-width:\s*max\(\d+px, calc\(\(100vh - \d+px\) \* 0\.75\)\)/, 'el cuadro de la foto abierta no se achica por alto')
  const desktop = css.match(/\n@media \(min-width: 760px\) \{\n([\s\S]*?)\n\}\n/)[1]
  const column = /\.market-sheet \{ grid-template-columns: min\(50%, (\d+)px, max\(280px, calc\(\(100vh - (\d+)px\) \* 0\.75\)\)\) minmax\(0, 1fr\); \}/.exec(desktop)
  assert.ok(column, 'en escritorio, la columna de la foto no sale del alto de la pantalla')
  /* CON MINIATURAS LA COLUMNA MIDE 84 PX MÁS (64 de la miniatura y 10 de aire arriba y abajo): se
     le descuentan al alto, o la ficha de un lote con varias fotos no entra en la pantalla. */
  const thumbed = /\.market-detail-thumbed \.market-sheet \{ grid-template-columns: min\(50%, (\d+)px, max\(280px, calc\(\(100vh - (\d+)px\) \* 0\.75\)\)\) minmax\(0, 1fr\); \}/.exec(desktop)
  assert.ok(thumbed, 'con miniaturas, la columna de la foto no descuenta su alto')
  const padding = Number(css.match(/\n\.market-thumbs \{[^}]*padding: (\d+)px;/)[1])
  assert.equal(Number(thumbed[2]) - Number(column[2]), side('height') + 2 * padding, 'lo que se descuenta no es lo que miden las miniaturas')
  /* Y TIENE TOPE: en una pantalla grande la foto crecía hasta dejar un hueco entre los datos y el
     pie. El mismo en las dos. */
  assert.equal(thumbed[1], column[1])
  /* El tope de ancho de la ficha usa la MISMA cuenta que su columna: si no, sobra o falta lugar para los datos. */
  for (const [selector, room] of [['.market-detail', column[2]], ['.market-detail-thumbed', thumbed[2]]])
    assert.ok(desktop.includes(`${selector} { max-width: calc(min(${column[1]}px, max(280px, calc((100vh - ${room}px) * 0.75))) + 580px); }`), `el ancho de ${selector} no acompaña a su columna`)
  const market = fs.readFileSync(new URL('../src/Market.jsx', import.meta.url), 'utf8')
  assert.match(market, /\$\{listing\.photos\.length > 1 \? ' market-detail-thumbed' : ''\}/)
  assert.match(market, /\{listing\.photos\.length > 1 && \(\n\s*<div className="market-thumbs">/)
})

/* UNA PUBLICACIÓN ABIERTA ES UNA SOLA FICHA (2026-12-15). Angel, con una captura: «me gustaría un
   rediseño de esto, que sea más unificado, parece que está todo en el aire». Eligió por el
   formulario: una sola ficha en escritorio, el precio y el WhatsApp fijos abajo en el teléfono,
   la foto en grande al tocarla, y cómo estás con esa carta, siempre. Acá se ata la ESTRUCTURA,
   que es lo que se desarma sin que nada avise; cómo se ve lo miran las pruebas con clicks. */
test('la publicación abierta es una sola ficha: la foto, los datos y, al pie, el precio con el botón', () => {
  const market = fs.readFileSync(new URL('../src/Market.jsx', import.meta.url), 'utf8')
  const css = fs.readFileSync(new URL('../src/market.css', import.meta.url), 'utf8')
  const detail = market.slice(market.indexOf('\nfunction ListingDetail('), market.indexOf('\nexport default function Market('))
  /* TODO va adentro de la ficha, en este orden; afuera sólo queda la foto en grande, que tapa la pantalla. */
  assert.match(detail, /<article className=\{`market-detail[^\n]*\n\s*<div className="market-sheet">\n\s*<div className="market-detail-media">/)
  const order = ['<div className="market-detail-media">', '<div className="market-detail-info">', '<div className={`market-detail-buy', '{zoomed && photo?.url && (']
  const at = order.map((piece) => detail.indexOf(piece))
  assert.ok(at.every((i) => i > 0), 'falta una parte de la ficha')
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'las partes de la ficha cambiaron de orden')
  assert.match(detail, /\n {6}<\/div>\n\n {6}\{zoomed && photo\?\.url && \(\n\s*<PhotoZoom [^\n]*\n\s*\)\}\n {4}<\/article>/, 'algo quedó suelto, afuera de la ficha')
  /* LO DE SU DUEÑO Y LO DEL ADMIN, ADENTRO y al fondo de los datos: debajo de la ficha, en una
     compu de 768 px de alto quedaban cortados. */
  const info = detail.slice(at[1], at[2])
  assert.match(info, /<div className="market-manage">\n\s*<p className="market-label">\{listing\.mine \? 'Tu publicación' : 'Moderación'\}<\/p>/)
  assert.match(info, /<div className="market-problem" role="alert">/)
  assert.match(css, /\n\.market-manage \{[^}]*margin-top: auto;[^}]*\}/, 'la caja de su dueño dejó de ir al fondo de los datos')
  /* LAS REGIONES VIVAS VACÍAS NO OCUPAN LUGAR: los datos son una columna con aire entre sus partes
     (`gap`), y un párrafo vacío también se lleva el suyo —el primer renglón quedaba 16 px más abajo
     que el relleno de los costados—. La nota de «se guardó» sigue en el documento (es una región
     viva, tiene que estar antes de que llegue el texto): sale del flujo, no se esconde. */
  assert.match(info, /<p className="market-flash" role="status">\{note\}<\/p>/)
  assert.match(css, /\n\.market-detail-info \.market-flash:empty \{ position: absolute; \}/, 'la nota vacía de «se guardó» corre los datos hacia abajo')
  assert.match(css, /\n\.market-share-note:empty \{ display: none; \}/)
  assert.match(css, /\n\.market-problem:empty \{ display: none; \}/)
  /* EL PIE: el precio y cómo llegar a quien vende. */
  const foot = detail.slice(at[2], at[3])
  assert.match(foot, /<p className="market-detail-price">\n\s*<b>\{formatPrice\(listing\.price\)\}<\/b>\n\s*\{listing\.negotiable && <small>Negociable<\/small>\}/)
  assert.match(foot, /className="market-contact" href=\{contactUrl\(listing\)\} target="_blank" rel="noopener noreferrer"\n\s*aria-label="Escribirle por WhatsApp">/)
  /* EN EL TELÉFONO QUEDA FIJO ABAJO, y sólo cuando hay algo que hacer con él (su dueño no lo ve fijo). */
  assert.match(detail, /<div className=\{`market-detail-buy\$\{canContact \|\| invites \? ' market-detail-buy-fixed' : ''\}`\}>/)
  assert.match(css, /\n@media \(max-width: 759px\) \{\n\s*\.market-detail-buy-fixed \{\n\s*position: sticky;\n\s*bottom: 0;\n/)
  /* POR ESO LA FICHA NO RECORTA EN EL TELÉFONO: un ancestro con `overflow` pasa a ser el marco
     del pegajoso y el pie deja de pegarse a la pantalla. En escritorio sí recorta (y ahí no es pegajoso). */
  assert.doesNotMatch(css.match(/\n\.market-sheet \{([^}]*)\}/)[1], /overflow/, 'con la ficha recortando, el pie deja de quedar fijo en el teléfono')
  assert.doesNotMatch(css.match(/\n\.market-detail \{([^}]*)\}/)[1], /overflow/)
  const desktop = css.match(/\n@media \(min-width: 760px\) \{\n([\s\S]*?)\n\}\n/)[1]
  assert.match(desktop, /\.market-sheet \{ display: grid; [^}]*grid-template-rows: 1fr auto; overflow: hidden; \}/)
  assert.match(desktop, /\.market-detail-media \{[^}]*grid-row: 1 \/ 3;/, 'la foto dejó de ocupar el alto entero de la ficha')
  assert.match(desktop, /\.market-detail-buy \{ grid-column: 2;/)
  /* Y el corte del pie fijo es el de las dos columnas: entre los dos no queda ningún ancho sin dueño. */
  assert.ok(css.includes('@media (max-width: 759px)') && css.includes('@media (min-width: 760px)'))
  /* En un teléfono «Escribirle por WhatsApp» no entra al lado del precio: queda «WhatsApp», y el
     nombre entero lo dice el `aria-label`. */
  assert.match(css, /@media \(max-width: 479px\) \{\n\s*\.market-contact-rest \{ display: none; \}\n\}/)
  /* LA FOTO QUE NO LLENA EL CUADRO lleva de fondo esa misma foto, desenfocada (no dos franjas blancas). */
  assert.match(detail, /<img className="market-detail-backdrop" src=\{photo\.url\} alt="" aria-hidden="true" \/>\n\s*<img className="market-detail-shot" src=\{photo\.url\}/)
  assert.match(css, /\n\.market-detail-shot \{ object-fit: contain; \}/)
  assert.match(css, /\n\.market-detail-backdrop \{ object-fit: cover; filter: blur\(/)
  /* EN ESCRITORIO EL CUADRO LLENA SU COLUMNA: si los datos son más altos que la foto, crece con
     ellos (la foto sigue entera, sobre su fondo) en vez de dejar una franja de papel debajo. */
  assert.match(desktop, /\.market-detail-media \{[^}]*display: flex; flex-direction: column;[^}]*\}/)
  /* (Y sin margen automático: en una columna flexible le saca el estirado, el cuadro mide cero y
     la foto desaparece. Pasó.) */
  assert.match(desktop, /\.market-detail-frame \{ display: flex; flex: 1 1 auto; flex-direction: column; max-width: none; margin: 0; \}/)
  assert.match(desktop, /\.market-detail-photo \{ flex: 1 1 auto; \}/)
})

test('la foto se abre en grande al tocarla: tapa la pantalla, y Atrás y Escape la cierran sin salir de la publicación', () => {
  const market = fs.readFileSync(new URL('../src/Market.jsx', import.meta.url), 'utf8')
  const css = fs.readFileSync(new URL('../src/market.css', import.meta.url), 'utf8')
  const zoom = market.slice(market.indexOf('\nfunction PhotoZoom('), market.indexOf('\nfunction ListingDetail('))
  /* LA FOTO ENTERA ES EL BOTÓN (la lupa de la esquina sólo lo dice). */
  assert.match(market, /<button data-use="market\.listing\.zoom" type="button" className="market-detail-zoom"\n\s*aria-label="Ver la foto en grande" onClick=\{\(\) => setZoomed\(true\)\}>/)
  assert.match(css, /\n\.market-detail-zoom \{\n\s*position: absolute;\n\s*top: 0;\n\s*left: 0;\n\s*width: 100%;\n\s*height: 100%;/)
  /* VA POR PORTAL A `body`: en escritorio el Mercado deja la barra lateral a la vista, y lo que
     se dibuje adentro de su página no puede taparla. Y encima del telón de los diálogos (80). */
  assert.match(zoom, /return createPortal\(\n[\s\S]*,\n\s*document\.body\n\s*\)\n\}/)
  assert.ok(Number(css.match(/\n\.market-zoom \{[^}]*z-index: (\d+);/)[1]) > 80)
  /* ATRÁS LA CIERRA sin salir de la publicación, y el fondo no scrollea. */
  assert.match(zoom, /useCloseOnBack\(true, onClose\)\n\s*useLockScroll\(true\)\n\s*useEffect\(\(\) => trapFocus\(box\.current, opener\.current\), \[\]\)/)
  /* ESCAPE ES SUYO: en captura y frenado, porque el Mercado también lo escucha en `window` y un
     solo Escape cerraría la foto Y la publicación. */
  assert.match(zoom, /if \(e\.key === 'Escape'\) \{ e\.stopPropagation\(\); close\.current\(\) \}/)
  assert.match(zoom, /window\.addEventListener\('keydown', onKey, true\)/)
  /* Un toque la acerca y otro la aleja; de cerca se recorre scrolleando, y arranca en el centro.
     «DE CERCA» ES EL DOBLE DE COMO SE VEÍA ENTERA, medido en el momento (`nearWidth`): con un
     ancho fijo en la hoja (fue `min(220vw, 1280px)`), en una pantalla grande una foto apaisada
     «de cerca» quedaba más CHICA que entera. */
  assert.match(zoom, /aria-label=\{near \? 'Alejar la foto' : 'Acercar la foto'\} onClick=\{\(\) => setNear\(\(now\) => \(now \? null : nearWidth\(stage\.current\)\)\)\}/)
  assert.match(zoom, /<img src=\{url\} alt=\{label\} style=\{near \? \{ width: near \} : undefined\} \/>/)
  assert.doesNotMatch(css.match(/\n\.market-zoom-near \.market-zoom-photo img \{([^}]*)\}/)[1], /width/, 'el ancho de cerca lo pone la cuenta, no la hoja')
  /* La cuenta: lo que mide la foto pintada entera (lo que entra en el escenario, sin su relleno) por dos.
     El relleno es el de la hoja: si cambia de un solo lado, «de cerca» deja de ser el doble. */
  const pad = 2 * Number(css.match(/\n\.market-zoom-photo \{[^}]*padding: (\d+)px;/)[1])
  const stageOf = (w, h, nw, nh) => ({ clientWidth: w, clientHeight: h, querySelector: () => ({ naturalWidth: nw, naturalHeight: nh }) })
  assert.equal(nearWidth(stageOf(412, 860, 960, 1280)), 2 * (412 - pad), 'una parada en un teléfono: la limita el ancho')
  assert.equal(nearWidth(stageOf(1366, 569, 960, 1280)), Math.round(2 * (569 - pad) * 0.75), 'una parada en una compu: la limita el alto')
  assert.equal(nearWidth(stageOf(1920, 1024, 1280, 720)), Math.round(2 * (1024 - pad) * (1280 / 720)), 'una apaisada en una pantalla grande: más ancha que entera, nunca más chica')
  assert.equal(nearWidth(stageOf(1366, 569, 0, 0)), Math.round(2 * (569 - pad) * 0.75), 'una foto que todavía no cargó: como si fuera 3 a 4')
  assert.equal(nearWidth(null), null)
  assert.match(zoom, /el\.scrollLeft = \(el\.scrollWidth - el\.clientWidth\) \/ 2/)
  assert.match(css, /\n\.market-zoom-stage \{[^}]*overflow: auto;[^}]*\}/)
  /* Se abre con la foto que se está mirando, no siempre con la primera. */
  assert.match(market, /\{zoomed && photo\?\.url && \(\n\s*<PhotoZoom url=\{photo\.url\} /)
  for (const use of ['market.listing.zoom', 'market.zoom.close', 'market.zoom.toggle']) assert.ok(USE_LABELS[use], `falta el nombre de «${use}»`)
})

test('el recorte arranca LLENANDO el cuadro, centrado: lo que el feed ya mostraba de esa foto', () => {
  /* Acostada: el cuadro toma todo el alto y sobra a los costados. */
  assert.deepEqual(coverCrop(3600, 2400), { x: 900, y: 0, size: 1800 })
  /* Más parada que 3 a 4 (la foto de cualquier teléfono): todo el ancho, y sobra arriba y abajo. */
  assert.deepEqual(coverCrop(2400, 3600), { x: 0, y: 200, size: 2400 })
  /* Justo de 3 a 4: entra entera y no sobra nada. */
  assert.deepEqual(coverCrop(1200, 1600), { x: 0, y: 0, size: 1200 })
  /* Cuadrada (una que se recortó con el cuadro de antes): pierde los costados. */
  assert.deepEqual(coverCrop(1000, 1000), { x: 125, y: 0, size: 750 })
})

test('«entera» es el cuadro donde entra toda la foto, con blanco repartido a los dos lados', () => {
  assert.deepEqual(wholeCrop(3600, 2400), { x: 0, y: -1200, size: 3600 })
  assert.deepEqual(wholeCrop(2400, 3600), { x: -150, y: 0, size: 2700 })
})

test('mover la foto no deja asomar blanco de un solo lado: frena en el borde', () => {
  const start = coverCrop(3600, 2400) // x 900, sobra 900 de cada lado
  /* Arrastrar la foto a la derecha es mirar más a su izquierda. */
  assert.equal(panCrop(start, 200, 0, 3600, 2400).x, 700)
  assert.equal(panCrop(start, 5000, 0, 3600, 2400).x, 0)
  assert.equal(panCrop(start, -5000, 0, 3600, 2400).x, 1800)
  /* En el eje donde la foto llena justo, no hay para dónde moverla. */
  assert.equal(panCrop(start, 0, 800, 3600, 2400).y, 0)
  /* Y para arriba y para abajo el borde lo pone el ALTO del cuadro, que no es su ancho: en la
     parada el cuadro mide 2400×3200 y sobran 200 de cada lado. */
  const tall = coverCrop(2400, 3600)
  assert.equal(panCrop(tall, 0, 5000, 2400, 3600).y, 0)
  assert.equal(panCrop(tall, 0, -5000, 2400, 3600).y, 400)
  assert.equal(panCrop(tall, 300, 0, 2400, 3600).x, 0)
})

test('con la foto entera a la vista queda centrada, se la arrastre para donde sea', () => {
  const whole = wholeCrop(3600, 2400)
  assert.deepEqual(panCrop(whole, 900, 900, 3600, 2400), whole)
  /* A medio camino: el eje que ya cubre se puede mover, el que no, sigue centrado. */
  const mid = clampCrop({ x: 0, y: 0, size: 2700 }, 3600, 2400)
  assert.deepEqual(mid, { x: 0, y: -600, size: 2700 })
  assert.equal(panCrop(mid, -9999, 0, 3600, 2400).x, 900)
})

test('acercar deja quieto el punto que se toca', () => {
  const start = coverCrop(3600, 2400)
  /* El punto a un cuarto del ancho y tres cuartos del alto del cuadro, antes y después. */
  const at = (c) => [c.x + c.size * 0.25, c.y + cropHeight(c.size) * 0.75]
  const closer = zoomCrop(start, 2, 3600, 2400, 0.25, 0.75)
  assert.equal(closer.size, 900)
  assert.deepEqual(at(closer), at(start))
  /* Sin decir dónde, el que queda quieto es el centro. */
  const centered = zoomCrop(start, 2, 3600, 2400)
  assert.deepEqual([centered.x + centered.size / 2, centered.y + cropHeight(centered.size) / 2], [1800, 1200])
})

test('no se puede alejar más que hasta que entre entera, ni acercar más que cuatro veces', () => {
  const start = coverCrop(3600, 2400)
  assert.deepEqual(zoomCrop(start, 0.01, 3600, 2400), wholeCrop(3600, 2400))
  assert.equal(zoomCrop(start, 100, 3600, 2400).size, 450)
  assert.deepEqual(cropLimits(3600, 2400), { min: 450, max: 3600 })
  assert.deepEqual(cropLimits(2400, 3600), { min: 600, max: 2700 })
  /* En una foto mediana el piso son 320 px de ancho: más cerca se sube un pedacito borroso. */
  assert.equal(cropLimits(1000, 800).min, 320)
  /* Y una chiquita, que ya está por debajo de eso, no se acerca más que hasta llenar. */
  assert.deepEqual(cropLimits(300, 200), { min: 150, max: 300 })
  assert.equal(zoomCrop(coverCrop(300, 200), 5, 300, 200).size, 150)
})

test('un recorte que llega con cualquier cosa se acomoda adentro de lo posible', () => {
  assert.deepEqual(clampCrop({ x: -900, y: 9000, size: 1200 }, 3600, 2400), { x: 0, y: 800, size: 1200 })
  assert.deepEqual(clampCrop({ x: 0, y: 0, size: 99999 }, 3600, 2400), wholeCrop(3600, 2400))
  assert.equal(clampCrop({ x: 0, y: 0, size: 1 }, 3600, 2400).size, 450)
})

test('girada un cuarto de vuelta, la foto cambia el ancho por el alto', () => {
  assert.deepEqual(turnedSize(4000, 3000, 0), { width: 4000, height: 3000 })
  assert.deepEqual(turnedSize(4000, 3000, 1), { width: 3000, height: 4000 })
  assert.deepEqual(turnedSize(4000, 3000, 2), { width: 4000, height: 3000 })
  assert.deepEqual(turnedSize(4000, 3000, 3), { width: 3000, height: 4000 })
})

test('la barra de acercar va de «entera» a lo más cerca, y vuelve al mismo lugar', () => {
  assert.equal(sizeAt(0, 3600, 2400), 3600)
  assert.ok(Math.abs(sizeAt(1, 3600, 2400) - 450) < 1e-6)
  assert.equal(positionOf(3600, 3600, 2400), 0)
  assert.ok(Math.abs(positionOf(450, 3600, 2400) - 1) < 1e-9)
  for (const position of [0.1, 0.37, 0.5, 0.9]) {
    assert.ok(Math.abs(positionOf(sizeAt(position, 3600, 2400), 3600, 2400) - position) < 1e-9)
  }
  /* Llenar el cuadro cae en el medio de la barra, no en una punta: se puede ir para los dos lados. */
  const cover = positionOf(coverCrop(3600, 2400).size, 3600, 2400)
  assert.ok(cover > 0.1 && cover < 0.9, String(cover))
  /* Una foto chiquita y justo de 3 a 4 no tiene recorrido: la barra no puede dividir por cero. */
  assert.equal(positionOf(150, 150, 200), 0)
})

test('lo que se sube de un recorte es vertical, de 3 a 4, y el lado largo no pasa del máximo', () => {
  /* Un recorte grande se achica hasta que su ALTO es el máximo. */
  assert.deepEqual(cropOutput(1800, 1280), { width: 960, height: 1280 })
  assert.deepEqual(cropOutput(960, 1280), { width: 960, height: 1280 })
  /* Uno chico sale del tamaño que tiene: nunca se agranda. */
  assert.deepEqual(cropOutput(600, 1280), { width: 600, height: 800 })
  /* La miniatura del formulario. */
  assert.deepEqual(cropOutput(2400, 320), { width: 240, height: 320 })
  /* Y nunca un lado en cero: el canvas no se podría dibujar. */
  assert.deepEqual(cropOutput(0.2, 1280), { width: 1, height: 1 })
})

/* EL FEED VA DE A PÁGINAS (2026-12-14). Angel: «¿por qué no tiene un auto scroll el feed?». Traía
   las 60 más nuevas y ahí se terminaba. Ahora pide una página y, al llegar abajo, la siguiente.
   Acá va la cuenta, que no necesita pantalla; que de verdad cargue al scrollear se prueba con
   clicks. */
test('las páginas del feed se pegan sin repetir, y releer trae de una vez lo que ya había en pantalla', () => {
  const loaded = [{ id: 9 }, { id: 8 }, { id: 7 }]
  /* Entre dos páginas alguien publicó: la segunda vuelve a traer la 7. No se dibuja dos veces. */
  assert.deepEqual(mergePage(loaded, [{ id: 7 }, { id: 6 }]).map((l) => l.id), [9, 8, 7, 6])
  assert.deepEqual(mergePage(loaded, []), loaded)
  assert.deepEqual(mergePage([], loaded), loaded)
  /* La que ya estaba queda como estaba: no se vuelve a dibujar media grilla. */
  assert.equal(mergePage(loaded, [{ id: 7, title: 'otra' }])[2], loaded[2])
  /* Releer después de pausar o borrar: lo que había cargado, ni menos que una página ni más que
     el techo de un pedido (PAGE_MAX en el backend, que no se puede importar). */
  assert.equal(reloadSize(0), FEED_PAGE)
  assert.equal(reloadSize(10), FEED_PAGE)
  assert.equal(reloadSize(48), 48)
  assert.equal(reloadSize(5000), 300)
  assert.equal(FEED_PAGE, 24)
  assert.equal((FEED_PAGE % 2) + (FEED_PAGE % 3) + (FEED_PAGE % 4), 0, 'la grilla va de a 2, 3 y 4: una página tiene que cerrar el renglón')
  assert.ok(WANTED_PAGE >= FEED_PAGE && WANTED_PAGE <= 60, 'por número el servidor entrega a lo sumo 60 (IDS_MAX)')
})

test('lo que se le pide al servidor: la página, el salto y, para «Me faltan», los números', () => {
  assert.equal(listingsQuery(), '')
  assert.equal(listingsQuery({ collection: null, kind: null, seller: null, mine: false }), '')
  assert.equal(listingsQuery({ collection: 'leyenda', kind: 'card', limit: 24, offset: 48 }), '?collection=leyenda&kind=card&limit=24&offset=48')
  assert.equal(listingsQuery({ limit: 24, offset: 0 }), '?limit=24', 'la primera página no manda el salto')
  assert.equal(listingsQuery({ mine: true, seller: 7, limit: 24 }), '?seller=7&mine=1&limit=24')
  assert.equal(listingsQuery({ ids: [5, 9, 2] }), '?ids=5%2C9%2C2')
  /* Una lista de números vacía se manda igual, y el servidor contesta vacío: si no viajara,
     «Me faltan» mostraría el feed entero. */
  assert.equal(listingsQuery({ ids: [] }), '?ids=')
})

test('el Mercado pide de a páginas, trae más al llegar abajo, y «Me faltan» pide las suyas por número', () => {
  const market = fs.readFileSync(new URL('../src/Market.jsx', import.meta.url), 'utf8')
  const api = fs.readFileSync(new URL('../src/api.js', import.meta.url), 'utf8')
  /* Con sesión y sin ella arman la dirección con la misma función; sin sesión no viaja `mine`. */
  assert.match(api, /export const fetchListings = \(filters\) => request\(`\/market\/listings\$\{listingsQuery\(filters\)\}`\)/)
  assert.match(api, /export const fetchPublicListings = \(\{ mine, \.\.\.filters \} = \{\}\) => request\(`\/market\/public\/listings\$\{listingsQuery\(filters\)\}`\)/)
  /* La primera página; al releer la misma lista, todo lo que ya estaba en pantalla. */
  assert.match(market, /const size = wantedOn \? WANTED_PAGE : same \? reloadSize\(listRef\.current\?\.length \?\? 0\) : FEED_PAGE\n/)
  assert.match(market, /fetchPage\(0, size\)/)
  /* «Me faltan»: los números de las que le faltan, de a tandas, y no «la lista cargada». */
  assert.match(market, /const ids = wantedIds\.slice\(offset, offset \+ limit\)\n/)
  /* CON LOS FILTROS DE SIEMPRE ENCIMA, y el del vendedor es uno más (2026-12-15): con el check
     puesto adentro de un catálogo se ven las de ESE vendedor. Mientras «Me faltan» fue una pestaña
     el vendedor se pisaba con null: un catálogo no tiene pestañas. */
  assert.match(market, /const filters = \{[^\n]*, seller: listSeller \}\n/)
  assert.match(market, /fetchListings\(\{ \.\.\.filters, ids \}\)/)
  assert.doesNotMatch(market, /seller: null/)
  /* Lo que llega después se pega sin repetir, y una respuesta de otra lista se descarta. */
  assert.match(market, /\.then\(\(page\) => \{\n\s+if \(run !== listRun\.current\) return\n\s+cursor\.current \+=/, 'lo que llega de otra lista no se pega')
  assert.match(market, /\.catch\(\(e\) => \{\n\s+if \(run !== listRun\.current\) return\n/, 'ni su error marca como fallida la lista de ahora')
  assert.match(market, /setList\(\(current\) => mergePage\(current \?\? \[\], page\.listings\)\)/)
  /* Y si el servidor dice que hay más pero no manda nada, no se queda pidiendo para siempre. */
  assert.match(market, /setMore\(page\.more === true && \(wantedOn \|\| page\.listings\.length > 0\)\)/)
  /* AL LLEGAR ABAJO: mira el final de la lista adentro de lo que scrollea (no de la ventana),
     con margen para pedirla antes de que se vea el final. */
  assert.match(market, /new IntersectionObserver\(/)
  assert.match(market, /\{ root: page\.current, rootMargin: '0px 0px 600px 0px' \}/)
  assert.match(market, /if \(!node \|\| !more \|\| moreState !== 'idle' \|\| typeof IntersectionObserver === 'undefined'\) return undefined/)
  /* Y SIEMPRE hay un botón: donde eso no existe, o si la carga falló, se sigue a mano. */
  assert.match(market, /data-use="market\.more" className="market-button" disabled=\{moreState === 'loading'\} onClick=\{loadMore\}/)
  assert.match(market, /data-use="market\.more\.retry" className="market-button" onClick=\{loadMore\}/)
})

/* EDITAR (2026-12-15). Angel: «poné que se pueda editar una publicación». El formulario es el de
   publicar, arrancando con lo que la publicación ya tiene. Lo que no puede pasar es que ABRIRLO Y
   GUARDAR SIN TOCAR NADA cambie algo —otra carta, otro título, un precio cien veces más caro—:
   lo que se armó al publicarla tiene que volver a armarse igual desde lo guardado. */
test('el formulario de editar arranca con lo que la publicación ya tiene: sin tocar nada, viaja lo mismo', () => {
  /* La primera y la última carta de CADA expansión de cada catálogo, en cada variante que ofrece. */
  let checked = 0
  for (const c of COLLECTIONS) {
    for (const exp of catalogs[c.id].expansiones) {
      const numbers = exp.cardNumbers ?? numbersOf(exp)
      for (const n of new Set([numbers[0], numbers.at(-1)])) {
        const offered = variantsFor(exp, n)
        for (const variant of offered.length ? offered : [null]) {
          const { payload, error } = buildListing(
            card({ collection: c.id, expansionId: exp.id, number: String(n), variantId: variant?.id ?? '', description: 'Con detalle.\nDos renglones.', price: '12.500', negotiable: true }),
            catalogs, COLLECTIONS
          )
          assert.equal(error, undefined, `${exp.id}:${n}`)
          const form = formFromListing({ id: 7, status: 'approved', photos: [], ...payload }, catalogs)
          assert.deepEqual([form.collection, form.expansionId, form.number, form.variantId], [c.id, exp.id, String(n), variant?.id ?? ''], payload.cardKey)
          assert.deepEqual(buildListing(form, catalogs, COLLECTIONS).payload, payload, payload.cardKey)
          checked++
        }
      }
    }
  }
  assert.ok(checked > 100, `sólo miró ${checked}`)

  /* Un lote: el título es el suyo, y «varias colecciones» vuelve como el renglón vacío. */
  const lot = { id: 8, status: 'paused', kind: 'lot', title: 'Lote de 40 cartas', description: 'Todas en folio.', price: 8000, negotiable: false, collection: null, cardKey: null, condition: null, photos: [] }
  assert.deepEqual(formFromListing(lot, catalogs), {
    kind: 'lot', collection: '', expansionId: '', number: '', variantId: '', condition: 'bien',
    title: 'Lote de 40 cartas', description: 'Todas en folio.', price: '8000', negotiable: false,
  })
  assert.deepEqual(buildListing(formFromListing(lot, catalogs), catalogs, COLLECTIONS).payload, {
    kind: 'lot', title: 'Lote de 40 cartas', description: 'Todas en folio.', price: 8000, negotiable: false, collection: null, cardKey: null, condition: null,
  })
  assert.equal(formFromListing({ ...lot, kind: 'sealed', collection: 'leyenda' }, catalogs).collection, 'leyenda')

  /* UNA CARTA QUE EL CATÁLOGO YA NO CONOCE (o el catálogo todavía sin cargar): no se inventa cuál
     es. Queda por elegir, y sin elegirla no se guarda. */
  const lost = { id: 9, status: 'approved', kind: 'card', title: 'Carta 9 · Otra', description: '', price: 100, negotiable: false, collection: 'cromeros', cardKey: 'ya-no-existe:9', condition: 'perfecta', photos: [] }
  const lostForm = formFromListing(lost, catalogs)
  assert.deepEqual([lostForm.collection, lostForm.expansionId, lostForm.number, lostForm.condition], ['cromeros', '', '', 'perfecta'])
  assert.equal(buildListing(lostForm, catalogs, COLLECTIONS).field, 'expansion')
  assert.equal(formFromListing({ ...lost, cardKey: 'exp-1:5' }, null).expansionId, '', 'sin catálogos no hay de dónde sacarla')
  assert.equal(formFromListing({ ...lost, cardKey: 'exp-1:999' }, catalogs).number, '', 'un número que esa expansión no tiene')
  /* LA COLECCIÓN ES LA DE LA CARTA, diga lo que diga la guardada: los dos desplegables tienen que
     ser del mismo álbum, o la expansión elegida no estaría en la lista de al lado. */
  const crossed = formFromListing({ ...lost, collection: 'leyenda', cardKey: 'exp-1:5' }, catalogs)
  assert.deepEqual([crossed.collection, crossed.expansionId, crossed.number], ['cromeros', 'exp-1', '5'])
  /* Una variante que esa carta ya no ofrece: la carta queda elegida y la variante, por elegir. */
  const gone = formFromListing({ ...lost, collection: 'leyenda', cardKey: 'ley-gl1-zzz:1088', condition: null }, catalogs)
  assert.deepEqual([gone.collection, gone.expansionId, gone.number, gone.variantId, gone.condition], ['leyenda', 'ley-gl1', '1088', '', 'bien'])
  assert.equal(buildListing(gone, catalogs, COLLECTIONS).field, 'variant')
})

/* AL GUARDAR, LAS FOTOS VAN DE A UNA, y el servidor no deja que una publicación que ya salió se
   quede sin fotos ni que pase de cuatro. Cambiar la única foto es «primero subo la nueva»; con
   cuatro y cambiando una es «primero saco». `nextPhotoStep` decide el paso que sigue mirando
   cuántas hay AHORA, así el orden sale bien en todos los casos sin pensarlos de a uno. */
test('las fotos se sacan y se suben en un orden que nunca deja la publicación sin foto ni con más de cuatro', () => {
  let cases = 0
  for (let existing = 0; existing <= MAX_PHOTOS; existing++) {
    for (let removing = 0; removing <= existing; removing++) {
      for (let adding = 0; existing - removing + adding <= MAX_PHOTOS; adding++) {
        const final = existing - removing + adding
        if (final < 1) continue // el formulario no deja guardar sin fotos
        const label = `había ${existing}, saca ${removing}, agrega ${adding}`
        let [count, toRemove, toUpload] = [existing, removing, adding]
        for (let guard = 0; guard < 20; guard++) {
          const step = nextPhotoStep(count, toRemove, toUpload)
          if (!step) break
          if (step === 'remove') {
            assert.ok(toRemove > 0 && count > 1, `${label}: sacó la última`)
            count--; toRemove--
          } else {
            assert.equal(step, 'upload', label)
            assert.ok(toUpload > 0 && count < MAX_PHOTOS, `${label}: se pasó de ${MAX_PHOTOS}`)
            count++; toUpload--
          }
        }
        assert.deepEqual([toRemove, toUpload, count], [0, 0, final], label)
        cases++
      }
    }
  }
  assert.ok(cases > 30, `sólo miró ${cases}`)
  assert.equal(nextPhotoStep(1, 1, 1), 'upload', 'cambiar la única: primero sube la nueva')
  assert.equal(nextPhotoStep(MAX_PHOTOS, 1, 1), 'remove', 'con el máximo y cambiando una: primero saca')
  assert.equal(nextPhotoStep(2, 0, 0), null)
  assert.equal(nextPhotoStep(1, 1, 0), null, 'la última no se saca nunca')
  assert.equal(nextPhotoStep(MAX_PHOTOS, 0, 1), null, 'con el máximo y nada que sacar, no sube otra')
})

test('editar va por su ruta y con el formulario de publicar: los datos por PUT, y cada foto que se saca por DELETE', () => {
  const api = fs.readFileSync(new URL('../src/api.js', import.meta.url), 'utf8')
  assert.match(api, /export const updateListing = \(id, listing\) => request\(`\/market\/listings\/\$\{id\}`, \{ method: 'PUT', json: listing \}\)/)
  assert.match(api, /export const removeListingPhoto = \(id, photoId\) => request\(`\/market\/listings\/\$\{id\}\/photos\/\$\{photoId\}`, \{ method: 'DELETE' \}\)/)
  const form = fs.readFileSync(new URL('../src/MarketForm.jsx', import.meta.url), 'utf8')
  /* Arranca con lo de la publicación, y el orden de las fotos lo decide la cuenta de arriba. */
  assert.match(form, /const editing = listing !== null\n/)
  assert.match(form, /useState\(\(\) => \(editing \? formFromListing\(listing, catalogs\) : \{/)
  assert.match(form, /useState\(\(\) => \(editing\n\s+\? listing\.photos\.map\(/, 'y con sus fotos')
  assert.match(form, /await updateListing\(listing\.id, built\.payload\)/)
  assert.match(form, /nextPhotoStep\(count, toRemove\.length, toUpload\.length\)/)
  /* El aviso de que vuelve a revisión es sólo para quien le toca: cuenta común, publicada o pausada. */
  assert.match(form, /const reviewWarning = editing && !admin && \(listing\.status === 'approved' \|\| listing\.status === 'paused'\)/)
  const market = fs.readFileSync(new URL('../src/Market.jsx', import.meta.url), 'utf8')
  assert.match(market, /edit: 'Editar',/)
  /* Sólo la propia y sólo mientras se puede: con la dirección escrita a mano no alcanza. */
  assert.match(market, /opened\.mine && canEdit\(opened\)/)
})

// ------------------------------------------------------------ el filtro por expansión

/* 2026-12-15. Angel: «cuando selecciono una colección que se renderice otro filtro (nuevo) que
   sea por expansión». El filtro lo aplica el servidor (el feed llega de a páginas), que no conoce
   los catálogos: recibe el id de la expansión y busca las cartas cuya clave empieza así. */
test('el filtro por expansión ofrece las expansiones de la colección elegida, y sólo con una elegida', () => {
  assert.deepEqual(expansionChoices(catalogs, 'all'), [], 'sin colección no hay expansiones que ofrecer')
  assert.deepEqual(expansionChoices(catalogs, 'inventada'), [])
  assert.deepEqual(expansionChoices(null, 'cromeros'), [], 'con el catálogo todavía viajando no se ofrece nada')
  assert.deepEqual(expansionChoices({ cromeros: null }, 'cromeros'), [], 'ni con uno que no cargó')
  for (const c of COLLECTIONS) {
    const choices = expansionChoices(catalogs, c.id)
    /* Todas las del catálogo, en su orden, con su nombre: es lo que dice la banda del álbum. */
    assert.deepEqual(choices, catalogs[c.id].expansiones.map((e) => ({ id: e.id, name: e.nombre })), c.id)
    assert.ok(choices.length > 0 && choices.every((e) => e.id && e.name), c.id)
    assert.equal(new Set(choices.map((e) => e.name)).size, choices.length, `${c.id}: dos expansiones con el mismo nombre no se distinguen en el desplegable`)
  }
  assert.deepEqual(expansionChoices(catalogs, 'cromeros')[0], { id: 'exp-1', name: 'Expansión 1' })

  /* LA ELEGIDA VALE SÓLO SI ES DE LA COLECCIÓN QUE SE ESTÁ MIRANDO: si no, no filtra. */
  const cromeros = expansionChoices(catalogs, 'cromeros')
  assert.equal(chosenExpansion(cromeros, 'exp-1'), 'exp-1')
  assert.equal(chosenExpansion(cromeros, 'all'), null)
  assert.equal(chosenExpansion(cromeros, 'ley-gl1'), null, 'una expansión de otra colección no filtra')
  assert.equal(chosenExpansion([], 'exp-1'), null, 'sin colección elegida no hay expansión que valga')
})

test('el id de una expansión es lo que el servidor sabe leer, y ninguno se confunde con otro', () => {
  /* Las dos expresiones están copiadas de `backend/src/market.js` (`EXPANSION_ID`, y el
     patrón con el que busca las claves): no se puede importar de un repo al otro. */
  const SERVER_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
  const keysOf = (id) => new RegExp(`^${id}(-[a-z0-9]{1,3})?:[0-9]+$`)
  const all = COLLECTIONS.flatMap((c) => catalogs[c.id].expansiones.map((e) => ({ collection: c.id, exp: e })))
  assert.ok(all.length >= 35)
  for (const { exp } of all) {
    assert.match(exp.id, SERVER_SHAPE, `«${exp.id}» no tiene la forma que acepta el filtro del servidor`)
    assert.ok(exp.id.length <= 34, exp.id)
  }
  /* CADA CARTA, EN CADA VARIANTE, CAE EN SU EXPANSIÓN Y EN NINGUNA OTRA. Si un id fuera otro más
     un guion y hasta tres letras («ley-f» y «ley-f-gl1»), el filtro de una traería las cartas de
     la otra, y nada avisaría. */
  const patterns = all.map(({ exp }) => [exp.id, keysOf(exp.id)])
  let checked = 0
  for (const { exp } of all) {
    const numbers = exp.cardNumbers ?? numbersOf(exp)
    const suffixes = new Set([''])
    for (const n of numbers) for (const v of variantsFor(exp, n)) suffixes.add(`-${v.id}`)
    for (const suffix of suffixes) {
      const key = `${exp.id}${suffix}:${numbers[0]}`
      const owners = patterns.filter(([, pattern]) => pattern.test(key)).map(([id]) => id)
      assert.deepEqual(owners, [exp.id], `la clave ${key} la reclaman ${owners.join(' y ') || 'ninguna'}`)
      checked++
    }
  }
  assert.ok(checked > 100)
})

test('el filtro por expansión viaja al servidor, y está cableado en el Mercado', () => {
  assert.equal(listingsQuery({ collection: 'leyenda', expansion: 'ley-gl1', limit: 24 }), '?collection=leyenda&expansion=ley-gl1&limit=24')
  assert.equal(listingsQuery({ collection: 'leyenda', expansion: null, limit: 24 }), '?collection=leyenda&limit=24', 'sin expansión elegida no viaja')
  assert.equal(listingsQuery({ expansion: 'exp-1', ids: [3, 4] }), '?expansion=exp-1&ids=3%2C4', '«Me faltan» también filtra')

  const market = fs.readFileSync(new URL('../src/Market.jsx', import.meta.url), 'utf8')
  /* Qué se ofrece y cuál vale salen de las dos funciones de arriba. */
  assert.match(market, /const expansions = expansionChoices\(catalogs, collection\)/)
  assert.match(market, /const activeExpansion = chosenExpansion\(expansions, expansion\)/)
  /* ES OTRA LISTA: cambiar de expansión vuelve a pedir desde la primera página, y lo que llega
     de la anterior se descarta. */
  assert.match(market, /const listKey = `\$\{shownTab\}\|\$\{wantedOn \? 'wanted' : ''\}\|\$\{collection\}\|\$\{kind\}\|\$\{activeExpansion \?\? ''\}\|\$\{listSeller \?\? ''\}`/)
  assert.match(market, /const filters = \{[^}]*\bexpansion: activeExpansion\b[^}]*\}/, 'la expansión elegida no viaja con los demás filtros')
  /* CAMBIAR DE COLECCIÓN LA SUELTA: si no, al volver a esa colección el filtro reaparecería
     puesto sin que nadie lo eligiera. */
  assert.match(market, /<select value=\{collection\} onChange=\{\(e\) => \{ setCollection\(e\.target\.value\); setExpansion\('all'\) \}\}>/)
  /* EL DESPLEGABLE SÓLO EXISTE CON UNA COLECCIÓN ELEGIDA (y su catálogo cargado). */
  assert.match(market, /\{expansions\.length > 0 && \(\s*<label className="market-filter market-filter-wide">\s*<span>Expansión<\/span>\s*<select value=\{activeExpansion \?\? 'all'\} onChange=\{\(e\) => setExpansion\(e\.target\.value\)\}>\s*<option value="all">Todas<\/option>\s*\{expansions\.map\(\(e\) => <option key=\{e\.id\} value=\{e\.id\}>\{e\.name\}<\/option>\)\}/)
  assert.match(market, /const filtered = collection !== 'all' \|\| kind !== 'all' \|\| activeExpansion !== null/, 'con una expansión elegida, una lista vacía es «con esos filtros»')
  /* SIN SESIÓN TAMBIÉN: el Mercado de invitado recibe los catálogos (la app los carga igual). */
  const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /<Market guest collections=\{COLLECTIONS\} catalogs=\{catalogs\} onLogin=\{openGuestLogin\} \/>/)
  /* En el teléfono va debajo de los otros dos y al ancho entero; de 640 px para arriba, tercero,
     en la misma fila (que ahí es una fila flexible: cada desplegable mide 220 px como mucho, y
     si no entran el de expansión es el último en achicarse: sus nombres son los largos). */
  const css = fs.readFileSync(new URL('../src/market.css', import.meta.url), 'utf8')
  assert.match(css, /\n\.market-filter-wide \{ grid-column: 1 \/ -1; \}/)
  assert.match(css, /@media \(min-width: 640px\) \{\s*\.market-filters \{ display: flex; align-items: flex-end; \}\s*\.market-filter \{ flex: 0 100 220px; min-width: 130px; \}\s*\.market-filter-wide \{ flex-shrink: 1; min-width: 0; \}\s*\}/)
})

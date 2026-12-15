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
} from '../src/listing.js'
import { listingsQuery } from '../src/api.js'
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
  assert.match(market, /\{showsStatus && <em className=\{`market-status market-status-\$\{status\.id\}`\}>/, 'el cartel «Vendido» no sale en el feed')
  /* Y EL ESTADO DE LA CARTA VA EN EL MISMO LUGAR, a su lado (2026-12-14, Angel: «el chip de
     vendido y el de estado los pondría en el mismo lugar, así cuando una persona mira las cards
     siempre mira al mismo lugar para ver info extra»): los dos adentro de la misma caja, sobre
     la foto. */
  /* Entre los dos va «Te falta» (el mismo día, más tarde): es info extra de esa publicación, y
     por la misma razón va en esa caja y no en otro lado. Lo suyo está en `wanted.test.js`. */
  assert.match(market, /<span className="market-card-photo">[\s\S]*?<span className="market-card-chips">\s*\{showsStatus && <em [^\n]*\n\s*\{wanted && <em className="market-status market-wanted">Te falta<\/em>\}\s*\{state && <em className=\{`market-status market-state-\$\{state\.css\}`\}>\{state\.label\}<\/em>\}\s*<\/span>/,
    'el cartel de la publicación, «Te falta» y el estado de la carta dejaron de ir juntos sobre la foto')
  assert.equal(market.match(/market-state-/g).length, 1, 'el estado de la carta se dibuja en otro lugar de la tarjeta además del de los carteles')
  /* La publicación abierta: el estado se le muestra a cualquiera si se vendió, con su línea. */
  assert.match(market, /\{\(listing\.mine \|\| reviewing \|\| sold\) && \(/)
  assert.match(market, /sold && <span>Esta publicación ya se vendió\.<\/span>/)
  /* Por una vendida no se ofrece el WhatsApp ni el llamador a entrar; sí lo demás del vendedor. */
  assert.match(market, /const canContact = !listing\.mine && listing\.status === 'approved' && /)
  assert.match(market, /\{guest && !sold && \(/)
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
  assert.deepEqual(of('draft'), ['publish', 'delete'])
  /* Un borrador sin fotos no se puede publicar: sólo queda borrarlo. */
  assert.deepEqual(of('draft', { photos: [] }), ['delete'])
  assert.deepEqual(of('pending'), ['delete'])
  assert.deepEqual(of('approved'), ['pause', 'sold', 'delete'])
  assert.deepEqual(of('approved', { expired: true }), ['pause', 'sold', 'delete'], 'ya no hay nada que renovar')
  assert.deepEqual(of('paused'), ['resume', 'sold', 'delete'])
  assert.deepEqual(of('sold'), ['delete'])
  assert.deepEqual(of('sold', { expired: true }), ['delete'])
  assert.deepEqual(of('rejected'), ['delete'])
})

test('el WhatsApp al vendedor va a SU número y dice por qué publicación es', () => {
  const url = contactUrl({ title: 'Carta 5 · Expansión 1 · Cromeros', seller: { whatsapp: '5491155551234' } })
  assert.ok(url.startsWith('https://wa.me/5491155551234?text='))
  const text = decodeURIComponent(url.split('?text=')[1])
  assert.match(text, /«Carta 5 · Expansión 1 · Cromeros»/)
  assert.match(text, /www\.cromeros\.com\.ar/)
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

test('el cuadro del recorte tiene la proporción de la foto de la tarjeta: 3 a 4, en los tres lugares', () => {
  assert.equal(CROP_ASPECT, 3 / 4)
  assert.equal(cropHeight(1800), 2400)
  /* La tarjeta del feed, el cuadro del recorte y la miniatura del formulario son la MISMA
     proporción: si una cambia sola, lo que se recorta deja de ser lo que se ve. Las tres van
     con `padding-top` (los Android viejos no tienen `aspect-ratio`). */
  const css = fs.readFileSync(new URL('../src/market.css', import.meta.url), 'utf8')
  for (const selector of ['.market-card-photo', '.market-crop-frame', '.market-photo']) {
    const rule = css.match(new RegExp(`\\n${selector.replace('.', '\\.')} \\{([^}]*)\\}`))
    assert.ok(rule, `no encontré la regla de ${selector}`)
    const percent = rule[1].match(/padding-top:\s*(?:calc\()?([\d.]+)%/)
    assert.ok(percent, `${selector} no tiene su alto en porcentaje del ancho`)
    assert.ok(Math.abs(Number(percent[1]) / 100 - 1 / CROP_ASPECT) < 0.001, `${selector}: ${percent[1]}% no es 3 a 4`)
  }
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
  assert.match(market, /const size = shownTab === 'wanted' \? WANTED_PAGE : same \? reloadSize\(listRef\.current\?\.length \?\? 0\) : FEED_PAGE\n/)
  assert.match(market, /fetchPage\(0, size\)/)
  /* «Me faltan»: los números de las que le faltan, de a tandas, y no «la lista cargada». */
  assert.match(market, /const ids = wantedIds\.slice\(offset, offset \+ limit\)\n/)
  assert.match(market, /fetchListings\(\{ \.\.\.filters, seller: null, ids \}\)/)
  /* Lo que llega después se pega sin repetir, y una respuesta de otra lista se descarta. */
  assert.match(market, /\.then\(\(page\) => \{\n\s+if \(run !== listRun\.current\) return\n\s+cursor\.current \+=/, 'lo que llega de otra lista no se pega')
  assert.match(market, /\.catch\(\(e\) => \{\n\s+if \(run !== listRun\.current\) return\n/, 'ni su error marca como fallida la lista de ahora')
  assert.match(market, /setList\(\(current\) => mergePage\(current \?\? \[\], page\.listings\)\)/)
  /* Y si el servidor dice que hay más pero no manda nada, no se queda pidiendo para siempre. */
  assert.match(market, /setMore\(page\.more === true && \(shownTab === 'wanted' \|\| page\.listings\.length > 0\)\)/)
  /* AL LLEGAR ABAJO: mira el final de la lista adentro de lo que scrollea (no de la ventana),
     con margen para pedirla antes de que se vea el final. */
  assert.match(market, /new IntersectionObserver\(/)
  assert.match(market, /\{ root: page\.current, rootMargin: '0px 0px 600px 0px' \}/)
  assert.match(market, /if \(!node \|\| !more \|\| moreState !== 'idle' \|\| typeof IntersectionObserver === 'undefined'\) return undefined/)
  /* Y SIEMPRE hay un botón: donde eso no existe, o si la carga falló, se sigue a mano. */
  assert.match(market, /data-use="market\.more" className="market-button" disabled=\{moreState === 'loading'\} onClick=\{loadMore\}/)
  assert.match(market, /data-use="market\.more\.retry" className="market-button" onClick=\{loadMore\}/)
})

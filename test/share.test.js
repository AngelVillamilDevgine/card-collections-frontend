/* COMPARTIR UNA PUBLICACIÓN: la página que lee el robot de WhatsApp (`src/share-page.js`), la
 * función de Pages que la contesta (`functions/p/`) y el enlace que arma la app.
 *
 * Son tres piezas que no se pueden importar entre sí en producción —la función corre en el
 * borde de Cloudflare, la app en el navegador— y que fallan en silencio si se desincronizan:
 * la vista previa sale genérica y nadie lo relaciona con esto. Y la página es HTML armado con
 * texto de un usuario: que esté escapado se demuestra acá. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { sharePage, sellerPage, shareLink, sellerLink, pesos, escapeHtml, SHARE_HEADERS, SITE } from '../src/share-page.js'
import { shareUrl, shareText, canShare, sellerUrl, sellerTitle, sellerShareText, SHARE_ORIGIN } from '../src/listing.js'
import { onRequestGet as byPath } from '../functions/p/[id].js'
import { onRequestGet as byQuery } from '../functions/p/index.js'

/* Las dos formas del enlace: `/p?n=12`, la de hoy, y `/p/12`, la primera, que sigue andando
   para los que ya se compartieron. Tienen que contestar LO MISMO. */
const ROUTES = [
  ['/p?n=<id>', (id) => byQuery({ request: new Request(`https://cromeros.com.ar/p${id === undefined ? '' : `?n=${encodeURIComponent(id)}`}`) })],
  ['/p/<id>', (id) => byPath({ params: { id } })],
]

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const LISTING = { id: 12, kind: 'card', title: 'Carta 1088 Verde Matrix · Guerreros Legendarios 1 · Leyenda', price: 15000, negotiable: true, cover: 'https://fotos.cromeros.com.ar/p/12/0123456789abcdef.jpg' }
const meta = (html, property) => html.match(new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)">`))?.[1]

test('la tarjeta lleva la foto de portada, el título y el precio', () => {
  const html = sharePage(LISTING)
  assert.equal(meta(html, 'og:image'), LISTING.cover)
  assert.equal(meta(html, 'og:title'), 'Carta 1088 Verde Matrix · Guerreros Legendarios 1 · Leyenda · $ 15.000 (negociable)')
  assert.equal(meta(html, 'og:url'), 'https://cromeros.com.ar/p?n=12')
  assert.equal(shareLink(12), 'https://cromeros.com.ar/p?n=12')
  assert.equal(meta(html, 'twitter:card'), 'summary_large_image')
  assert.ok(meta(html, 'og:description').length > 20)
  assert.equal(meta(html, 'og:title'), sharePage({ ...LISTING, negotiable: false }).match(/og:title" content="([^"]*)"/)[1] + ' (negociable)')
})

/* UNA VENDIDA CONSERVA SU TARJETA (2026-12-10): sigue a la vista, así que su enlace se sigue
   abriendo. La tarjeta lo dice adelante de todo, y sólo con un `true` de verdad. */
test('la tarjeta de una vendida dice «Vendido», y sigue llevando a esa publicación', () => {
  const html = sharePage({ ...LISTING, sold: true })
  assert.equal(meta(html, 'og:title'), 'Vendido · Carta 1088 Verde Matrix · Guerreros Legendarios 1 · Leyenda · $ 15.000')
  assert.equal(meta(html, 'og:image'), LISTING.cover)
  assert.match(meta(html, 'og:description'), /ya se vendió/)
  assert.equal(meta(html, 'og:url'), 'https://cromeros.com.ar/p?n=12')
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/collection#mercado\/p\/12">/)
  /* Sin el campo —una API de antes— o con otra cosa, es la tarjeta de siempre. */
  for (const sold of [undefined, false, null, 'true', 1]) {
    const usual = sharePage({ ...LISTING, sold })
    assert.equal(usual, sharePage(LISTING), String(sold))
    assert.doesNotMatch(meta(usual, 'og:description'), /vendió/)
  }
})

test('a la persona la manda a esa publicación adentro de la app, sin una línea de JavaScript', () => {
  const html = sharePage(LISTING)
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/collection#mercado\/p\/12">/)
  assert.match(html, /<a href="\/collection#mercado\/p\/12">/)
  assert.ok(!/<script/i.test(html), 'la página no puede llevar scripts: su política de seguridad los prohíbe')
  assert.match(SHARE_HEADERS['content-security-policy'], /default-src 'none'/)
  assert.ok(!/script-src|unsafe/.test(SHARE_HEADERS['content-security-policy']))
  assert.match(SHARE_HEADERS['content-type'], /text\/html; charset=utf-8/)
})

test('lo que escribió un usuario no puede salirse de su etiqueta', () => {
  const evil = { ...LISTING, title: `"><script>alert(1)</script><meta http-equiv="refresh" content="0;url=https://malo.example">` }
  const html = sharePage(evil)
  assert.ok(!html.includes('<script>alert'), 'el título quedó sin escapar')
  assert.equal((html.match(/http-equiv="refresh"/g) ?? []).length, 1, 'no puede aparecer una segunda redirección')
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.equal(escapeHtml(`<a href="x" title='y'>&`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;')
})

test('una portada que no es una dirección https no se pone en la página', () => {
  for (const cover of [null, undefined, '', 'javascript:alert(1)', 'http://fotos.cromeros.com.ar/x.jpg', 'https://x.com/a.jpg" onerror="x', 'data:image/png;base64,AAAA']) {
    const html = sharePage({ ...LISTING, cover })
    assert.equal(meta(html, 'og:image'), `${SITE}/icono-512.png`, String(cover))
    assert.equal(meta(html, 'twitter:card'), 'summary')
  }
})

test('sin publicación, la tarjeta es la del Mercado y la persona cae en el feed', () => {
  for (const nothing of [null, undefined, {}, { id: 'x', title: 'y' }, { id: -3 }]) {
    const html = sharePage(nothing)
    assert.equal(meta(html, 'og:title'), 'Mercado de Cromeros')
    assert.equal(meta(html, 'og:image'), `${SITE}/icono-512.png`)
    assert.match(html, /content="0; url=\/collection#mercado">/)
  }
})

test('el precio lleva el punto de miles sin depender de Intl', () => {
  assert.equal(pesos(900), '$ 900')
  assert.equal(pesos(15000), '$ 15.000')
  assert.equal(pesos(1250000), '$ 1.250.000')
  assert.equal(pesos('x'), '$ 0')
})

/* --- la función, con una API de mentira --- */
async function withFetch(fake, run) {
  const real = globalThis.fetch
  globalThis.fetch = fake
  try { return await run() } finally { globalThis.fetch = real }
}

test('las dos funciones le preguntan a la API por ESA publicación y contestan su tarjeta', async () => {
  for (const [name, call] of ROUTES) {
    const asked = []
    const response = await withFetch(async (url) => { asked.push(String(url)); return new Response(JSON.stringify(LISTING), { status: 200 }) },
      () => call('12'))
    assert.deepEqual(asked, ['https://api.cromeros.com.ar/api/market/share/12'], name)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /text\/html/)
    assert.match(response.headers.get('cache-control'), /max-age=300/)
    const html = await response.text()
    assert.equal(meta(html, 'og:image'), LISTING.cover, name)
    /* Las dos dicen que la dirección de esa publicación es la de hoy. */
    assert.equal(meta(html, 'og:url'), 'https://cromeros.com.ar/p?n=12', name)
  }
})

test('si no existe, no está publicada o la API no contesta, sale la tarjeta genérica y nunca un error', async () => {
  for (const fake of [
    async () => new Response('{"error":"Esa dirección no existe."}', { status: 404 }),
    async () => new Response('<html>caído</html>', { status: 521 }),
    async () => { throw new Error('sin red') },
    async () => new Response('esto no es json', { status: 200 }),
  ]) {
    for (const [name, call] of ROUTES) {
      const response = await withFetch(fake, () => call('12'))
      assert.equal(response.status, 200, name)
      assert.equal(meta(await response.text(), 'og:title'), 'Mercado de Cromeros', name)
    }
  }
})

test('lo que no tiene forma de número ni viaja a la API', async () => {
  let calls = 0
  for (const [name, call] of ROUTES) {
    for (const id of ['abc', '', '12abc', '0', '-1', '1.5', '../yo', '12345678901', '12&n=13', ' 12', undefined]) {
      const response = await withFetch(async () => { calls++; return new Response('{}') }, () => call(id))
      assert.equal(meta(await response.text(), 'og:title'), 'Mercado de Cromeros', `${name} con ${String(id)}`)
    }
  }
  assert.equal(calls, 0)
})

/* --- los contratos entre las piezas --- */
test('el enlace que arma la app lo atiende una función, y sólo `/p` y `/p/*` pasan por funciones', () => {
  assert.equal(shareUrl({ id: 12 }), 'https://cromeros.com.ar/p?n=12')
  assert.equal(shareUrl({ id: 12 }), shareLink(12))
  assert.equal(SHARE_ORIGIN, SITE)
  /* `index.js` atiende `/p` (con su `?n=`) y `[id].js`, `/p/<id>`. Si `_routes.json` no nombra
     las dos, la que falte la contesta el sitio estático —o sea LA LANDING, con 200— y la vista
     previa sale genérica sin que nada falle. */
  assert.ok(fs.existsSync(new URL('../functions/p/index.js', import.meta.url)))
  assert.ok(fs.existsSync(new URL('../functions/p/[id].js', import.meta.url)))
  assert.deepEqual(JSON.parse(read('public/_routes.json')), { version: 1, include: ['/p', '/p/*'], exclude: [] })
})

test('a dónde manda la página es una dirección que el Mercado sabe abrir', () => {
  const market = read('src/Market.jsx')
  /* La página manda a `#mercado/p/<id>`: el mismo hash y la misma forma que lee Market.jsx. */
  assert.match(market, /const MARKET_HASH = '#mercado'/)
  assert.ok(market.includes(String.raw`/^p\/\d+$/.test(route)`), 'Market.jsx ya no reconoce `p/<id>`')
  assert.match(read('src/App.jsx'), /market: '#mercado'/)
})

test('se comparte sólo lo que cualquiera puede abrir, con el título y el precio de texto', () => {
  assert.equal(canShare({ status: 'approved' }), true)
  assert.equal(canShare({ status: 'approved', expired: true }), true, 'ya nada vence (2026-12-14)')
  for (const listing of [{ status: 'pending' }, { status: 'paused' }, { status: 'draft' }, { status: 'sold' }, { status: 'rejected' }])
    assert.equal(canShare(listing), false, JSON.stringify(listing))
  assert.equal(shareText(LISTING), 'Carta 1088 Verde Matrix · Guerreros Legendarios 1 · Leyenda · $ 15.000')
})

/* ============ EL CATÁLOGO DE UN VENDEDOR: `/p?v=7` (2026-12-02) ============
   Angel: «me gustaría que cada vendedor tenga su propio compartir catálogo». La tarjeta sale de
   lo que contesta el feed público con su filtro: no hay una ruta de «perfil», así que de quien
   no tiene nada a la vista no se arma ninguna. */
const MIGUEL = { id: 7, name: 'Miguel', province: 'Córdoba' }
const HIS = [
  { id: 31, kind: 'lot', title: 'Lote de 40 repetidas', price: 12000, seller: MIGUEL, photos: [{ id: 5, url: 'https://fotos.cromeros.com.ar/p/31/aaaaaaaaaaaaaaaa.jpg' }, { id: 6, url: 'https://fotos.cromeros.com.ar/p/31/cccccccccccccccc.jpg' }] },
  { id: 30, kind: 'card', title: 'Carta 1088 Azul', price: 500, seller: MIGUEL, photos: [{ id: 4, url: 'https://fotos.cromeros.com.ar/p/30/bbbbbbbbbbbbbbbb.jpg' }] },
]
const bySeller = (v) => byQuery({ request: new Request(`https://cromeros.com.ar/p?${v}`) })

test('la tarjeta del catálogo dice de quién es, cuántas tiene y lleva la portada de la más nueva', () => {
  const html = sellerPage(7, HIS)
  assert.equal(meta(html, 'og:title'), 'Publicaciones de Miguel · Córdoba')
  assert.equal(meta(html, 'og:image'), HIS[0].photos[0].url)
  assert.equal(meta(html, 'og:url'), 'https://cromeros.com.ar/p?v=7')
  assert.equal(sellerLink(7), 'https://cromeros.com.ar/p?v=7')
  assert.match(meta(html, 'og:description'), /^2 publicaciones en el Mercado/)
  assert.match(meta(sellerPage(7, HIS.slice(1)), 'og:description'), /^1 publicación en el Mercado/)
  assert.equal(meta(html, 'twitter:card'), 'summary_large_image')
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/collection#mercado\/v\/7">/)
  assert.match(html, /<a href="\/collection#mercado\/v\/7">Abrir sus publicaciones en la app<\/a>/)
  assert.ok(!/<script/i.test(html))
  /* Con el número como texto —así llega de la dirección— es lo mismo. */
  assert.equal(sellerPage('7', HIS), html)
})

test('la portada del catálogo es la de la más nueva EN VENTA: una vendida no va primera', () => {
  const sold = { ...HIS[0], status: 'sold' }, onSale = { ...HIS[1], status: 'approved' }
  const html = sellerPage(7, [sold, onSale])
  assert.equal(meta(html, 'og:image'), onSale.photos[0].url)
  assert.match(meta(html, 'og:description'), /^2 publicaciones en el Mercado/, 'las vendidas están a la vista: se cuentan')
  /* Si son todas vendidas, la más nueva. Y sin estado (una API de antes), la primera, como siempre. */
  assert.equal(meta(sellerPage(7, [sold, { ...HIS[1], status: 'sold' }]), 'og:image'), sold.photos[0].url)
  assert.equal(meta(sellerPage(7, HIS), 'og:image'), HIS[0].photos[0].url)
})

test('sin nombre o sin provincia la tarjeta sigue teniendo sentido, y sin foto va el ícono', () => {
  const anon = HIS.map((l) => ({ ...l, seller: { id: 7, name: null, province: null }, photos: [] }))
  const html = sellerPage(7, anon)
  assert.equal(meta(html, 'og:title'), 'Publicaciones de un coleccionista')
  assert.equal(meta(html, 'og:image'), `${SITE}/icono-512.png`)
  assert.equal(meta(html, 'twitter:card'), 'summary')
  assert.equal(meta(sellerPage(7, HIS.map((l) => ({ ...l, seller: { id: 7, name: '  ', province: 'Salta' } }))), 'og:title'), 'Publicaciones de un coleccionista · Salta')
  for (const url of ['javascript:alert(1)', 'http://fotos.cromeros.com.ar/x.jpg', 'https://x.com/a.jpg" onerror="x'])
    assert.equal(meta(sellerPage(7, [{ ...HIS[0], photos: [{ id: 1, url }] }]), 'og:image'), `${SITE}/icono-512.png`, url)
})

test('sin nada de ESE vendedor a la vista, la tarjeta es la del Mercado: no se inventa un catálogo', () => {
  const generic = sharePage(null)
  for (const [id, listings] of [
    [7, []], [7, null], [7, undefined], [7, 'x'], [7, [null, {}, { seller: null }]],
    /* La API contestó el feed entero —una versión que no conoce el filtro—: no son suyas. */
    [8, HIS], [7, HIS.map((l) => ({ ...l, seller: { ...MIGUEL, id: 9 } }))],
    ['abc', HIS], ['0', HIS], [null, HIS], ['7 ', HIS], ['7abc', HIS],
  ]) assert.equal(sellerPage(id, listings), generic, `${String(id)} con ${JSON.stringify(listings)?.slice(0, 40)}`)
  /* Si vienen mezcladas, cuentan sólo las suyas. */
  const mixed = sellerPage(7, [{ ...HIS[0], id: 99, seller: { id: 9, name: 'Otra', province: 'Salta' } }, ...HIS])
  assert.equal(meta(mixed, 'og:title'), 'Publicaciones de Miguel · Córdoba')
  assert.match(meta(mixed, 'og:description'), /^2 publicaciones/)
})

test('el nombre y la provincia los escribió un usuario: tampoco pueden salirse de su etiqueta', () => {
  const evil = { id: 7, name: `"><script>alert(1)</script>`, province: `"><meta http-equiv="refresh" content="0;url=https://malo.example">` }
  const html = sellerPage(7, HIS.map((l) => ({ ...l, seller: evil })))
  assert.ok(!html.includes('<script>alert'), 'el nombre quedó sin escapar')
  assert.equal((html.match(/http-equiv="refresh"/g) ?? []).length, 1, 'no puede aparecer una segunda redirección')
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
})

test('`/p?v=7` le pregunta a la API UNA vez, por lo de ese vendedor, y contesta su tarjeta', async () => {
  const asked = []
  const response = await withFetch(async (url) => { asked.push(String(url)); return new Response(JSON.stringify({ listings: HIS }), { status: 200 }) },
    () => bySeller('v=7'))
  assert.deepEqual(asked, ['https://api.cromeros.com.ar/api/market/public/listings?seller=7'])
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/html/)
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/)
  const html = await response.text()
  assert.equal(meta(html, 'og:title'), 'Publicaciones de Miguel · Córdoba')
  assert.equal(meta(html, 'og:url'), 'https://cromeros.com.ar/p?v=7')
})

test('con los dos en la dirección manda la publicación, y sigue siendo UNA sola pregunta a la API', async () => {
  for (const query of ['n=12&v=7', 'v=7&n=12']) {
    const asked = []
    const response = await withFetch(async (url) => { asked.push(String(url)); return new Response(JSON.stringify(LISTING), { status: 200 }) },
      () => bySeller(query))
    assert.deepEqual(asked, ['https://api.cromeros.com.ar/api/market/share/12'], query)
    assert.equal(meta(await response.text(), 'og:url'), 'https://cromeros.com.ar/p?n=12', query)
  }
})

test('un vendedor que no es un número ni viaja a la API, y si la API falla sale la tarjeta genérica', async () => {
  let calls = 0
  for (const v of ['abc', '', '0', '-1', '1.5', '7abc', '12345678901', '../yo', '7%20OR%201=1']) {
    const response = await withFetch(async () => { calls++; return new Response('{}') }, () => bySeller(`v=${v}`))
    assert.equal(meta(await response.text(), 'og:title'), 'Mercado de Cromeros', v)
  }
  assert.equal(calls, 0)
  for (const fake of [
    async () => new Response('{"error":"Esa dirección no existe."}', { status: 404 }),
    async () => new Response('<html>caído</html>', { status: 521 }),
    async () => { throw new Error('sin red') },
    async () => new Response('esto no es json', { status: 200 }),
    async () => new Response('{"listings":"x"}', { status: 200 }),
    async () => new Response('null', { status: 200 }),
  ]) {
    const response = await withFetch(fake, () => bySeller('v=7'))
    assert.equal(response.status, 200)
    assert.equal(meta(await response.text(), 'og:title'), 'Mercado de Cromeros')
  }
})

test('el enlace del catálogo que arma la app es el de la tarjeta, y el Mercado lo sabe abrir', () => {
  assert.equal(sellerUrl(7), 'https://cromeros.com.ar/p?v=7')
  assert.equal(sellerUrl(7), sellerLink(7))
  assert.equal(sellerTitle(MIGUEL), 'Publicaciones de Miguel')
  assert.equal(sellerTitle({ id: 7, name: null }), 'Publicaciones de un coleccionista')
  assert.equal(sellerTitle(MIGUEL, true), 'Mis publicaciones')
  assert.equal(sellerShareText(MIGUEL), 'Publicaciones de Miguel en el Mercado de Cromeros')
  /* La tarjeta manda a `#mercado/v/<id>`: la misma forma que lee Market.jsx. */
  assert.ok(read('src/Market.jsx').includes(String.raw`/^v\/[1-9]\d{0,9}$/.test(route)`), 'Market.jsx ya no reconoce `v/<id>`')
})
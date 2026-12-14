/* LA DIRECCIÓN DE UNA PUBLICACIÓN, `/p?n=12`, y las dos traducciones de `routes.js`.
 *
 * Mirando una publicación del Mercado la barra dice `/p?n=12` —una dirección que el servidor
 * puede leer, para que copiarla de la barra dé vista previa en WhatsApp— y adentro de la app
 * eso vale por `#mercado/p/12`. `routeHash` lee, `hrefFor` escribe.
 *
 * Lo que falla si esto se rompe NO se ve compilando ni mirando la pantalla un rato: el botón
 * Atrás que vuelve a una publicación y encuentra el Mercado cerrado, el panel que al recargar
 * resulta ser una publicación, la sesión que se vence y al volver a entrar ya no sabe qué
 * estabas mirando. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { routeHash, hrefFor, pathToSync, pathFor, atLogin, loginHref, signupArrival, COLLECTION, LOGIN, LISTING } from '../src/routes.js'
import { shareUrl, sellerUrl } from '../src/listing.js'
import { sharePage, sellerPage, SITE } from '../src/share-page.js'

/* Una dirección, como la ve `location`. */
const at = (url) => {
  const u = new URL(url, SITE)
  return { pathname: u.pathname, search: u.search, hash: u.hash }
}

test('leer: `/p?n=12` vale por `#mercado/p/12`, y un hash de verdad gana siempre', () => {
  assert.equal(routeHash(at('/p?n=12')), '#mercado/p/12')
  assert.equal(routeHash(at('/collection#mercado/p/12')), '#mercado/p/12')
  assert.equal(routeHash(at('/collection#mercado')), '#mercado')
  assert.equal(routeHash(at('/collection#panel/users')), '#panel/users')
  assert.equal(routeHash(at('/collection')), '')
  assert.equal(routeHash(at('/login?new=1')), '')
  /* No debería existir, pero si aparece es el panel y no la publicación. */
  assert.equal(routeHash(at('/p?n=12#panel')), '#panel')
})

test('leer: lo que no es el número de una publicación no abre nada', () => {
  for (const url of ['/p', '/p?n=', '/p?n=abc', '/p?n=0', '/p?n=012', '/p?n=12abc', '/p?n=-1', '/p?n=1.5', '/p?n=12345678901',
    '/p?m=12', '/px?n=12', '/collection?n=12', '/login?n=12',
    /* La primera forma del enlace nunca es la dirección de la app andando: la contesta la función. */
    '/p/12'])
    assert.equal(routeHash(at(url)), '', url)
})

test('escribir: una publicación se escribe `/p?n=12`, y todo lo demás sobre `/collection`', () => {
  const home = at('/collection')
  assert.equal(hrefFor('#mercado/p/12', home), '/p?n=12')
  assert.equal(hrefFor('#mercado', home), '/collection#mercado')
  assert.equal(hrefFor('#mercado/nueva', home), '/collection#mercado/nueva')
  assert.equal(hrefFor('#panel', home), '/collection#panel')
  assert.equal(hrefFor('', home), '/collection')
  /* Lo que se parece a una publicación y no lo es, queda como hash: Market.jsx le muestra el feed. */
  for (const hash of ['#mercado/p/abc', '#mercado/p/0', '#mercado/p/12/x', '#mercado/p/', '#mercado/p/12345678901', '#panel/p/12'])
    assert.equal(hrefFor(hash, home), `/collection${hash}`, hash)
})

test('escribir DESDE una publicación: nunca queda `/p?n=12#algo`', () => {
  const listing = at('/p?n=12')
  /* Con un `#panel` suelto, `pushState` dejaba `/p?n=12#panel`: el panel en pantalla y, al
     recargar, la publicación. */
  assert.equal(hrefFor('#panel', listing), '/collection#panel')
  assert.equal(hrefFor('#mercado', listing), '/collection#mercado')
  assert.equal(hrefFor('#mercado/nueva', listing), '/collection#mercado/nueva')
  assert.equal(hrefFor('', listing), '/collection')
  assert.equal(hrefFor('#mercado/p/13', listing), '/p?n=13')
})

test('escribir: siempre una ruta entera, y en desarrollo no se pierde el `.html`', () => {
  for (const from of ['/collection', '/collection.html', '/p?n=12', '/login', '/login.html?new=1'])
    for (const hash of ['', '#panel', '#mercado', '#mercado/p/12', '#mercado/nueva/recorte'])
      assert.match(hrefFor(hash, at(from)), /^\//, `${from} + ${hash}`)
  assert.equal(hrefFor('#panel', at('/collection.html')), '/collection.html#panel')
  assert.equal(hrefFor('#mercado/p/12', at('/collection.html')), '/p?n=12')
})

test('en la pantalla de entrada la publicación NO se traduce: sin sesión la barra dice login', () => {
  assert.equal(hrefFor('#mercado/p/12', at('/login')), '/login#mercado/p/12')
  assert.equal(hrefFor('#mercado/p/12', at('/login.html')), '/login.html#mercado/p/12')
})

test('ida y vuelta: lo que se escribe es lo que se lee', () => {
  for (const id of ['1', '12', '999', '4294967295']) {
    const hash = `#mercado/p/${id}`
    assert.equal(routeHash(at(hrefFor(hash, at('/collection')))), hash)
  }
})

test('la dirección sigue al estado: qué queda en la barra según haya sesión o no', () => {
  const cases = [
    /* [dónde estoy, cuenta, qué hay que escribir (null = nada)] */
    ['/collection', { username: 'a' }, null],
    ['/login', { username: 'a' }, '/collection'],
    ['/login?new=1', { username: 'a' }, '/collection'],
    ['/collection#panel', null, '/login#panel'],
    ['/collection', undefined, null],
    ['/p?n=12', undefined, null],
    /* El enlace compartido manda a `/collection#mercado/p/12`: con sesión, pasa a la dirección de la publicación. */
    ['/collection#mercado/p/12', { username: 'a' }, '/p?n=12'],
    ['/collection.html#mercado/p/12', { username: 'a' }, '/p?n=12'],
    ['/p?n=12', { username: 'a' }, null],
    /* Sin sesión, a la entrada, SIN perder qué publicación era… */
    ['/collection#mercado/p/12', null, '/login#mercado/p/12'],
    ['/p?n=12', null, '/login#mercado/p/12'],
    /* …y al entrar, de vuelta a la publicación. */
    ['/login#mercado/p/12', { username: 'a' }, '/p?n=12'],
    ['/login#mercado/p/12', null, null],
    /* Lo que no debería existir se corrige igual. */
    ['/p?n=12#panel', { username: 'a' }, '/collection#panel'],
    ['/p?n=12&x=1', { username: 'a' }, '/p?n=12'],
  ]
  for (const [where, account, want] of cases)
    assert.equal(pathToSync(pathFor(account), at(where)), want, `${where} con ${account === undefined ? 'cuenta sin saber' : account ? 'sesión' : 'sin sesión'}`)
})

/* SIN SESIÓN, EL MERCADO SE PUEDE MIRAR (2026-12-02): la barra dice lo mismo que con sesión, y
   por eso quien abre un enlace compartido sin tener cuenta puede, a su vez, copiarla y pasarla. */
test('sin sesión y mirando el Mercado, la dirección es la del Mercado y no la de entrada', () => {
  assert.equal(pathFor(null, true), COLLECTION)
  assert.equal(pathFor(null, false), LOGIN)
  assert.equal(pathFor(null), LOGIN, 'sin decir nada, sin sesión es el formulario: lo de siempre')
  assert.equal(pathFor(undefined, true), null, 'antes de saber si hay sesión no se toca la barra')
  assert.equal(pathFor({ username: 'a' }, false), COLLECTION)
  const cases = [
    /* A donde manda el enlace compartido: pasa a la dirección de la publicación, igual que con sesión. */
    ['/collection#mercado/p/12', '/p?n=12'],
    ['/collection.html#mercado/p/12', '/p?n=12'],
    ['/p?n=12', null],
    ['/collection#mercado', null],
    ['/collection#mercado/nueva', null],
  ]
  for (const [where, want] of cases) assert.equal(pathToSync(pathFor(null, true), at(where)), want, where)
})

test('«Entrar» desde el Mercado lleva al formulario SIN perder qué se estaba mirando', () => {
  assert.equal(loginHref(false, at('/p?n=12')), '/login#mercado/p/12')
  assert.equal(loginHref(true, at('/p?n=12')), '/login?new=1#mercado/p/12')
  assert.equal(loginHref(false, at('/collection#mercado')), '/login#mercado')
  assert.equal(loginHref(true, at('/collection.html#mercado')), '/login?new=1#mercado')
  /* Y es ESA dirección la que separa las dos pantallas sin sesión: ahí va el formulario. */
  for (const [url, want] of [
    ['/login#mercado/p/12', true], ['/login?new=1#mercado', true], ['/login.html#mercado', true], ['/login', true],
    ['/p?n=12', false], ['/collection#mercado', false], ['/collection.html#mercado/p/12', false], ['/', false],
  ]) assert.equal(atLogin(at(url)), want, url)
  /* Ida y vuelta: del formulario, al entrar, a la publicación de la que se salió. */
  assert.equal(pathToSync(COLLECTION, at(loginHref(true, at('/p?n=12')))), '/p?n=12')
  assert.equal(pathToSync(COLLECTION, at(loginHref(false, at('/collection#mercado')))), '/collection#mercado')
  /* Sin sesión y en el formulario, la barra se queda como está: no se pierde el `?new=1`. */
  assert.equal(pathToSync(pathFor(null, false), at('/login?new=1#mercado/p/12')), null)
})

/* EL CATÁLOGO DE UN VENDEDOR (2026-12-02): `/p?v=7` ⇄ `#mercado/v/7`. Misma forma, misma
   función y las mismas dos traducciones que una publicación; cambia la letra. */
test('el catálogo de un vendedor tiene su dirección, `/p?v=7`, y se lee y se escribe igual que una publicación', () => {
  assert.equal(routeHash(at('/p?v=7')), '#mercado/v/7')
  assert.equal(hrefFor('#mercado/v/7', at('/collection')), '/p?v=7')
  assert.equal(hrefFor('#mercado/v/7', at('/collection.html')), '/p?v=7')
  /* De una publicación al catálogo de quien la publica, y de vuelta: nunca queda una mezcla. */
  assert.equal(hrefFor('#mercado/v/7', at('/p?n=12')), '/p?v=7')
  assert.equal(hrefFor('#mercado/p/12', at('/p?v=7')), '/p?n=12')
  assert.equal(hrefFor('#mercado', at('/p?v=7')), '/collection#mercado')
  assert.equal(hrefFor('#panel', at('/p?v=7')), '/collection#panel')
  assert.equal(hrefFor('', at('/p?v=7')), '/collection')
  for (const id of ['1', '7', '4294967295'])
    assert.equal(routeHash(at(hrefFor(`#mercado/v/${id}`, at('/collection')))), `#mercado/v/${id}`)
  /* Un hash de verdad gana, y si llegan los dos manda la publicación, vengan en el orden que vengan. */
  assert.equal(routeHash(at('/p?v=7#panel')), '#panel')
  assert.equal(routeHash(at('/p?n=12&v=7')), '#mercado/p/12')
  assert.equal(routeHash(at('/p?v=7&n=12')), '#mercado/p/12')
})

test('lo que no es el número de un vendedor no abre ningún catálogo', () => {
  for (const url of ['/p?v=', '/p?v=abc', '/p?v=0', '/p?v=07', '/p?v=-1', '/p?v=1.5', '/p?v=7abc', '/p?v=12345678901',
    '/collection?v=7', '/login?v=7', '/px?v=7', '/p/v/7'])
    assert.equal(routeHash(at(url)), '', url)
  for (const hash of ['#mercado/v/abc', '#mercado/v/0', '#mercado/v/7/x', '#mercado/v/', '#mercado/v/12345678901', '#panel/v/7', '#mercado/x/7'])
    assert.equal(hrefFor(hash, at('/collection')), `/collection${hash}`, hash)
})

test('mirando el catálogo de un vendedor, la barra dice su dirección: con sesión, sin sesión y al entrar', () => {
  const cases = [
    /* [dónde estoy, cuenta, ¿mirando el Mercado sin sesión?, qué hay que escribir] */
    ['/collection#mercado/v/7', { username: 'a' }, false, '/p?v=7'],
    ['/collection.html#mercado/v/7', { username: 'a' }, false, '/p?v=7'],
    ['/p?v=7', { username: 'a' }, false, null],
    ['/collection#mercado/v/7', null, true, '/p?v=7'],
    ['/p?v=7', null, true, null],
    /* Se venció la sesión mirándolo: a la entrada, sin perder de quién era… */
    ['/p?v=7', null, false, '/login#mercado/v/7'],
    ['/login#mercado/v/7', null, false, null],
    /* …y al entrar, de vuelta a ese catálogo. */
    ['/login#mercado/v/7', { username: 'a' }, false, '/p?v=7'],
    ['/login?new=1#mercado/v/7', { username: 'a' }, false, '/p?v=7'],
  ]
  for (const [where, account, guest, want] of cases)
    assert.equal(pathToSync(pathFor(account, guest), at(where)), want, where)
  assert.equal(hrefFor('#mercado/v/7', at('/login')), '/login#mercado/v/7', 'en la entrada no se traduce')
  assert.equal(loginHref(false, at('/p?v=7')), '/login#mercado/v/7')
  assert.equal(loginHref(true, at('/p?v=7')), '/login?new=1#mercado/v/7')
})

test('la barra, los botones de compartir y la tarjeta dicen LA MISMA dirección del catálogo', () => {
  assert.equal(sellerUrl(7), SITE + hrefFor('#mercado/v/7', at('/collection')))
  const html = sellerPage(7, [{ id: 1, title: 'x', price: 1, seller: { id: 7, name: 'Ana', province: 'Salta' }, photos: [] }])
  assert.match(html, /<meta property="og:url" content="https:\/\/cromeros\.com\.ar\/p\?v=7">/)
  /* Y a donde manda la tarjeta es una dirección que, ya adentro, vuelve a ser ésa. */
  const target = html.match(/http-equiv="refresh" content="0; url=([^"]+)"/)[1]
  assert.equal(pathToSync(COLLECTION, at(target)), '/p?v=7')
  assert.equal(routeHash(at(target)), '#mercado/v/7')
})

/* --- los contratos con las otras piezas --- */
test('la barra, el botón «Compartir» y la página dicen LA MISMA dirección', () => {
  assert.equal(LISTING, '/p')
  assert.equal(shareUrl({ id: 12 }), SITE + hrefFor('#mercado/p/12', at('/collection')))
  assert.match(sharePage({ id: 12, title: 'x', price: 1 }), /<meta property="og:url" content="https:\/\/cromeros\.com\.ar\/p\?n=12">/)
  /* Y a donde manda la página es una dirección que, ya adentro, vuelve a ser ésa. */
  const target = sharePage({ id: 12, title: 'x', price: 1 }).match(/http-equiv="refresh" content="0; url=([^"]+)"/)[1]
  assert.equal(pathToSync(COLLECTION, at(target)), '/p?n=12')
  assert.equal(pathToSync(LOGIN, at(target)), '/login#mercado/p/12')
})

/* NADIE MÁS LEE `location.hash` NI ESCRIBE UN `#algo` SUELTO. Es lo que hace que las dos
   traducciones alcancen: un lector que mire `location.hash` directo ve vacío en `/p?n=12` y
   cierra el Mercado; un `pushState(…, '#panel')` suelto, desde ahí, deja `/p?n=12#panel`. */
test('nadie más lee `location.hash` ni le pasa una dirección suelta al historial', () => {
  const dir = new URL('../src/', import.meta.url)
  const sources = fs.readdirSync(dir).filter((f) => /\.jsx?$/.test(f) && f !== 'routes.js')
  assert.ok(sources.includes('App.jsx') && sources.includes('Market.jsx'), 'no leyó los fuentes')
  const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  let writes = 0
  for (const file of sources) {
    const lines = withoutComments(fs.readFileSync(new URL(file, dir), 'utf8')).split('\n')
    for (const line of lines) {
      assert.ok(!/location\.hash/.test(line), `${file} lee location.hash: ${line.trim()}`)
      if (!/history\.(pushState|replaceState)\(/.test(line)) continue
      writes++
      /* O la dirección sale de `hrefFor`, o no se pasa ninguna (`''`: la entrada de un diálogo,
         que no cambia la dirección). */
      assert.ok(/hrefFor\(/.test(line) || /,\s*''\)\s*$/.test(line.trim()), `${file} escribe una dirección que no sale de hrefFor: ${line.trim()}`)
    }
  }
  assert.ok(writes >= 9, `esperaba encontrar las escrituras del historial y encontró ${writes}`)
})

/* POR QUÉ CAMINO LLEGÓ AL FORMULARIO la carga de página que crea una cuenta (2026-12-14). El
   panel dividía «Registros» por los clicks a anotarse, y desde que el Mercado se ve sin cuenta
   hay altas que no pasan por ese botón. El servidor lo guarda en `usuario.signup_from` y sólo
   acepta estos seis nombres (`SIGNUP_PATHS`, en backend/src/signup.js: no se puede importar). */
test('el camino del alta: el botón de la landing, el Mercado, o directo', () => {
  const BUTTONS = new Set(['hero', 'closing', 'hero-acct', 'closing-acct'])
  for (const f of BUTTONS) assert.equal(signupArrival(`?new=1&f=${f}`, '', BUTTONS), f)
  // Mirando el Mercado sin cuenta: el llamador a entrar lleva el hash de lo que se miraba.
  assert.equal(signupArrival('?new=1', '#mercado/p/12', BUTTONS), 'market')
  assert.equal(signupArrival('', '#mercado', BUTTONS), 'market')
  assert.equal(signupArrival('', '#mercado/v/7', BUTTONS), 'market')
  // Todo lo demás es directo: la dirección escrita, un marcador, una `f` inventada.
  assert.equal(signupArrival('', '', BUTTONS), 'direct')
  assert.equal(signupArrival('?new=1', '', BUTTONS), 'direct')
  assert.equal(signupArrival('?f=inventada', '', BUTTONS), 'direct')
  assert.equal(signupArrival('?new=1', '#panel', BUTTONS), 'direct')
  assert.equal(signupArrival('?new=1', '#cartas', BUTTONS), 'direct')
  // El botón de la landing manda aunque haya un hash.
  assert.equal(signupArrival('?new=1&f=hero', '#mercado', BUTTONS), 'hero')
  // Y nunca sale un nombre que el servidor no conozca.
  const SERVER = ['hero', 'closing', 'hero-acct', 'closing-acct', 'market', 'direct']
  for (const [search, hash] of [['?f=hero', ''], ['?f=x', '#mercado'], ['', ''], ['?f=__proto__', ''], ['%', '#x']])
    assert.ok(SERVER.includes(signupArrival(search, hash, BUTTONS)), `${search} ${hash}`)
})

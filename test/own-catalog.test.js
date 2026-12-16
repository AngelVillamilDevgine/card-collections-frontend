/* «LAS MÍAS» ES EL CATÁLOGO PROPIO (2026-12-16).
 *
 * Angel: «¿por qué cuando en el mercado toco la opción de "Las mías" me salta un cartel que dice
 * "Tu catálogo" con opciones de compartir y ver, en vez de ir directamente a mi catálogo? (…) me
 * parece que hay un paso intermedio innecesario», y después: «quiero que el botón "Las mías" me
 * mande directamente ahí. Y no quiero que el selector entre "Todas", "Las mías" y "Por aprobar"
 * desaparezca cuando estoy en un catálogo».
 *
 * Lo que queda: «Las mías» LLEVA al catálogo propio —la misma dirección que se comparte,
 * `/p?v=<número de la cuenta>`, con su cabecera y «Compartir»—; las pestañas siguen a la vista
 * en cualquier catálogo (en el propio, marcada «Las mías»; en el de otro, «Todas»); y en el
 * propio su dueño ve TODO lo suyo, con el cartel de estado de lo que no está publicado, mientras
 * que quien abre el enlace ve sólo lo publicado y lo vendido (eligió Angel). La caja «Tu
 * catálogo» con «Verlo» se fue.
 *
 * Para saber cuál es el catálogo propio la app necesita el número de su cuenta: desde ese día
 * viaja en /api/yo (`id`) y la app se lo pasa al Mercado (`accountId`). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { isOwnCatalog, catalogTab, ownCatalogNote } from '../src/listing.js'
import { USE_LABELS } from '../src/use-labels.js'

const source = (name) => fs.readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')

test('un catálogo es el propio sólo si su número es el de la cuenta, y la cuenta tiene número', () => {
  assert.equal(isOwnCatalog(7, 7), true)
  assert.equal(isOwnCatalog(7, 8), false)
  /* Sin número de cuenta (un servidor de antes, o sin sesión) ningún catálogo es el propio: ni
     siquiera comparando «nada» con «nada». */
  assert.equal(isOwnCatalog(null, null), false)
  assert.equal(isOwnCatalog(7, undefined), false)
  assert.equal(isOwnCatalog(7, null), false)
  assert.equal(isOwnCatalog(7, '7'), false)
})

test('qué pestaña se lista: fuera de un catálogo, la elegida; en el propio, «Las mías»; en el de otro, «Todas»', () => {
  assert.equal(catalogTab(null, 7, 'review'), 'review')
  assert.equal(catalogTab(null, 7, 'feed'), 'feed')
  assert.equal(catalogTab(7, 7, 'feed'), 'mine', 'el catálogo propio ES «Las mías», se venga de donde se venga')
  assert.equal(catalogTab(7, 7, 'review'), 'mine')
  assert.equal(catalogTab(9, 7, 'mine'), 'feed', 'en el de otro se lista lo publicado, como en «Todas»')
  assert.equal(catalogTab(9, null, 'mine'), 'feed', 'sin número de cuenta, todo catálogo es ajeno')
})

/* Lo que la cabecera le dice al dueño: si hay algo que los demás no ven, lo aclara. Mira la lista
   que llegó (lo cargado), no un conteo: el feed llega de a páginas y un número podía quedar corto. */
test('la cabecera del catálogo propio dice qué ven los demás, y aclara cuando hay algo que sólo ve su dueño', () => {
  const approved = { status: 'approved' }
  const sold = { status: 'sold' }
  assert.equal(ownCatalogNote([]), 'Así las ve quien abre tu enlace.')
  assert.equal(ownCatalogNote([approved, sold]), 'Así las ve quien abre tu enlace.')
  for (const status of ['draft', 'pending', 'paused', 'rejected'])
    assert.equal(ownCatalogNote([approved, { status }]), 'Quien abre tu enlace ve las publicadas y las vendidas. Las demás las ves sólo vos.', status)
})

test('en el Mercado: «Las mías» lleva al catálogo propio, las pestañas quedan en cualquier catálogo, y la caja «Tu catálogo» se fue', () => {
  const market = source('Market.jsx')
  /* El número de la cuenta llega del lado de la app, y de /api/yo. */
  assert.match(market, /export default function Market\(\{[^}]*\baccountId = null\b/)
  const app = source('App.jsx')
  assert.match(app, /<Market onClose=\{closeDashboard\}[^>]*\baccountId=\{account\.id\}/s, 'la app no le pasa al Mercado el número de la cuenta')
  assert.doesNotMatch(app, /<Market guest[^>]*accountId/, 'sin sesión no hay cuenta')
  assert.match(source('api.js'), /\.\.\.\(Number\.isInteger\(d\.id\) \? \{ id: d\.id \} : \{\}\)/, 'fetchAccount tiene que dejar pasar el número')

  /* QUÉ SE LISTA Y CUÁL ES EL PROPIO salen de las dos funciones de arriba. */
  assert.match(market, /const shownTab = catalogTab\(listSeller, accountId, tab\)\n/)
  assert.match(market, /const ownCatalog = sellerMode && isOwnCatalog\(routeSeller, accountId\)\n/)

  /* «LAS MÍAS» CAMBIA LA DIRECCIÓN, EN EL LUGAR (sin dejar una entrada, como ninguna pestaña la
     deja), y elegir otra pestaña saca del catálogo. Sin número de cuenta, «Las mías» sigue
     siendo la lista de antes. */
  assert.match(market, /const changeTab = \(next\) => \{\n\s*setFlash\(''\)\n\s*if \(next === 'mine' && Number\.isInteger\(accountId\)\) \{\n(?:.*\n){0,6}?\s*replace\(`v\/\$\{accountId\}`\)\n\s*return\n\s*\}\n\s*if \(sellerMode\) \{ leaveList\(\); replace\(''\) \}\n\s*setTab\(next\)\n\s*\}/)
  /* Y `replace('')` tiene que dejar `#mercado` a secas, no `#mercado/`. */
  assert.match(market, /const replace = \(next\) => \{\n\s*history\.replaceState\(history\.state, '', hrefFor\(next \? `\$\{MARKET_HASH\}\/\$\{next\}` : MARKET_HASH\)\)/)
  /* RECIÉN PUBLICADA, al catálogo propio: ahí está, aunque haya quedado en revisión. */
  assert.match(market, /function published\(status\) \{(?:.*\n){0,12}?\s*if \(Number\.isInteger\(accountId\)\) \{ knownSeller\.current = \{ id: accountId \}; setTab\('feed'\); replace\(`v\/\$\{accountId\}`\) \}\n\s*else \{ setTab\('mine'\); back\(\) \}/)

  /* LAS PESTAÑAS SE DIBUJAN CON SESIÓN, también adentro de un catálogo, marcando la que se lista. */
  assert.match(market, /\{!guest && \(\n\s*<Segmented label="Qué publicaciones ver" use="market\.tab\." value=\{shownTab\} onChange=\{changeTab\} options=\{tabs\} \/>\n\s*\)\}/)
  assert.match(market, /\{sellerMode && seller && <SellerHead key=\{seller\.id\} seller=\{seller\} mine=\{ownCatalog\} listings=\{list\} \/>\}/)
  /* Y LA CAJA «TU CATÁLOGO» NO EXISTE MÁS: ni en el código ni en el contador de botones. */
  assert.doesNotMatch(market, /function CatalogCall|<CatalogCall|ownShared|market-catalog-view|data-use="market\.mine\./)
  assert.equal(Object.keys(USE_LABELS).filter((k) => k.startsWith('market.mine.')).length, 0, 'quedó el renglón de un botón que ya no existe')
  assert.ok(USE_LABELS['market.catalog.share'], 'el «Compartir» de la cabecera sigue')

  /* EL PROPIO ES UNA PESTAÑA, no una vista de adentro: sin «Todo el Mercado» ni «Ir al
     Mercado», y Escape cierra el Mercado como en el feed. El de otro sigue teniendo las dos salidas. */
  assert.match(market, /backLabel=\{view === 'edit' \? 'Volver a la publicación'\n\s*: view !== 'feed' \? 'Volver al Mercado' : sellerMode && !ownCatalog \? 'Todo el Mercado' : null\}/)
  assert.match(market, /\{sellerMode && !ownCatalog && !filtered && !wantedOn && <button data-use="market\.empty\.feed"/)
  assert.match(market, /if \(view === 'detail' \|\| \(sellerMode && !ownCatalog\)\) back\(\)\n/)
  /* En el propio vacío se dice lo de «Las mías»; en el de otro, lo de un vendedor. */
  assert.match(market, /: shownTab === 'mine' \? 'Todavía no publicaste nada\.'\n\s*: sellerMode \? 'Este vendedor no tiene publicaciones a la vista\.' : 'Todavía no hay publicaciones\.'/)
  /* SU DUEÑO VE TODO LO SUYO, con el cartel de estado: en el propio se lista como «Las mías»
     (el servidor manda todos los estados con `mine`), y la tarjeta muestra el estado. */
  assert.match(market, /mine: shownTab === 'mine'/)
  assert.match(market, /showStatus=\{shownTab === 'mine' \|\| shownTab === 'review'\}/)
  /* Con la dirección escrita a mano y nada publicado, el propio igual tiene su cabecera. */
  assert.match(market, /: ownCatalog \? \{ id: routeSeller \} : null/)
})

test('la cabecera del catálogo: al dueño le dice qué ven los demás, y comparte sólo si hay algo a la vista', () => {
  const market = source('Market.jsx')
  assert.match(market, /function SellerHead\(\{ seller, mine, listings \}\)/)
  assert.match(market, /const shareable = !mine \|\| \(listings\?\.some\(isOnView\) \?\? false\)\n/)
  assert.match(market, /\{mine \? \(listings && <p>\{ownCatalogNote\(listings\)\}<\/p>\) : seller\.province && <p>\{seller\.province\}<\/p>\}/)
  assert.match(market, /\{shareable && \(\n\s*<div className="market-callout-actions">\n\s*<button data-use="market\.catalog\.share"/)
})

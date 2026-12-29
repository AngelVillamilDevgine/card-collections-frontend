/* LA CAMPANA DE LA BARRA DE ARRIBA (2026-12-14). Angel: «el template de casablanca tiene el icon
 * de notificaciones y la estética, podrías adaptarlo acá para que esté siempre disponible cada
 * publicación que tiene un faltante».
 *
 * Es la campana de esa plantilla, MEDIDA en el navegador (botón de 40 px, globo de 20,
 * desplegable de 375 con renglones de 72), y como allá no hay nada que marcar como leído: cada
 * renglón existe mientras esa carta siga en venta y a esta persona le siga faltando, y el globo
 * es cuántas son. Sale del MISMO cruce que el cartel, el número del botón «Mercado» y la
 * pestaña «Me faltan» (`wantedOnSale`, ver `wanted.test.js`).
 *
 * Acá va lo que no se ve mirando la pantalla: dónde cae el desplegable en cada ancho, cómo se
 * dice «hace cuánto», y que la campana no se arme con una cuenta ni con un mecanismo propios. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { placeBelow } from '../src/popover.js'
import { agoText, wantedPhrase, marketLabel } from '../src/market-badge.js'
import { COLLECTIONS, withVariants, wantedOnSale } from '../src/collections.js'
import { tintOf, inkOn, contrastRatio, tileOn, TILE_MIN_CONTRAST } from '../src/color.js'
import { SURFACE } from '../src/theme.js'

const source = (name) => fs.readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')
const withoutComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const rect = (left, right, bottom = 56) => ({ left, right, bottom })

test('el desplegable cae 8 px debajo de su botón y termina donde termina él', () => {
  /* Escritorio (1265 de ancho útil): la campana termina en 1162. */
  assert.deepEqual(placeBelow(rect(1122, 1162), 1265, 375), { top: 64, right: 103 })
  /* El de la cuenta no dice su ancho (mide lo que su contenido): como siempre. */
  assert.deepEqual(placeBelow(rect(1204, 1241), 1265), { top: 64, right: 24 })
  /* Un botón que cae en medio píxel no deja el desplegable borroso. */
  assert.deepEqual(placeBelow({ left: 1204.5, right: 1241.5, bottom: 54.5 }, 1265), { top: 63, right: 24 })
})

test('si con su ancho no entra, se corre lo justo: nunca a menos de 8 px de ningún borde', () => {
  /* Teléfono de 412: a la derecha de la campana están el tema y la cuenta, así que termina a
     102 px del borde. Con 375 de ancho se saldría 65 px por la izquierda. */
  assert.deepEqual(placeBelow(rect(270, 310), 412, 375), { top: 64, right: 29 })
  /* A 320 el desplegable ya mide 304 (la pantalla menos 8 por lado). */
  assert.deepEqual(placeBelow(rect(190, 230), 320, 304), { top: 64, right: 8 })
  /* Y un botón pegado al borde no lo deja pegado a él. */
  assert.deepEqual(placeBelow(rect(280, 318), 320), { top: 64, right: 8 })
  assert.deepEqual(placeBelow(rect(280, 318), 320, 304), { top: 64, right: 8 })
})

test('«hace cuánto» está en venta: minutos, horas y días, sin inventar cuando no se sabe', () => {
  const now = 1_800_000_000
  assert.equal(agoText(now, now), 'recién')
  assert.equal(agoText(now - 59, now), 'recién')
  assert.equal(agoText(now - 60, now), 'hace 1 min')
  assert.equal(agoText(now - 3599, now), 'hace 59 min')
  assert.equal(agoText(now - 3600, now), 'hace 1 h')
  assert.equal(agoText(now - 86399, now), 'hace 23 h')
  assert.equal(agoText(now - 86400, now), 'hace 1 día')
  assert.equal(agoText(now - 2 * 86400, now), 'hace 2 días')
  assert.equal(agoText(now - 30 * 86400 + 1, now), 'hace 29 días')
  /* Desde que nada vence (2026-12-14) una publicación puede llevar meses en venta: «hace 213
     días» no se lee. De dos meses para arriba, en meses; de un año para arriba, en años. */
  assert.equal(agoText(now - 59 * 86400, now), 'hace 59 días')
  assert.equal(agoText(now - 60 * 86400, now), 'hace 2 meses')
  assert.equal(agoText(now - 213 * 86400, now), 'hace 7 meses')
  assert.equal(agoText(now - 364 * 86400, now), 'hace 12 meses')
  assert.equal(agoText(now - 365 * 86400, now), 'hace 1 año')
  assert.equal(agoText(now - 800 * 86400, now), 'hace 2 años')
  /* El reloj del aparato puede atrasar respecto del servidor: nada de «hace -3 min». */
  assert.equal(agoText(now + 500, now), 'recién')
  assert.equal(agoText(undefined, now), '')
  assert.equal(agoText(0, now), '')
})

test('la campana, el cartel y el botón «Mercado» lo dicen con la MISMA frase', () => {
  assert.equal(wantedPhrase(0), 'No se vende ninguna carta que te falte')
  assert.equal(wantedPhrase(1), 'Se vende una carta que te falta')
  assert.equal(wantedPhrase(4), 'Se venden 4 cartas que te faltan')
  assert.equal(marketLabel(true, 0, 4), `Mercado, en beta. ${wantedPhrase(4)}`)
  assert.equal(marketLabel(true, 0, 1), `Mercado, en beta. ${wantedPhrase(1)}`)
  assert.match(source('WantedNotice.jsx'), /<h3 id="wanted-title">\{wantedPhrase\(fresh\.length\)\}<\/h3>/, 'el cartel arma su título por su cuenta')
  assert.match(source('MarketBell.jsx'), /const label = `Avisos\. \$\{wantedPhrase\(items\.length\)\}`/, 'la campana arma su frase por su cuenta')
  assert.equal(withoutComments(source('market-badge.js')).match(/cartas que te faltan/g).length, 1, 'la frase está escrita más de una vez')
})

test('cada aviso trae el color de su expansión, que es el de su cuadrito en la campana', () => {
  const real = Object.fromEntries(COLLECTIONS.map((c) => {
    const raw = JSON.parse(fs.readFileSync(new URL(`../public/${c.file}`, import.meta.url), 'utf8'))
    return [c.id, { ...raw, expansiones: raw.expansiones.map((e) => withVariants(e, raw)), condicion: raw.condicion !== false }]
  }))
  const gl2 = real.cromeros.expansiones.find((e) => e.id === 'gl-2')
  const other = gl2.cardNumbers.find((n) => n !== 1355)
  const [wanted] = wantedOnSale([{ id: 1, cardKey: 'gl-2:1355', at: 10, price: 100 }], real, { [`gl-2:${other}`]: 1 })
  assert.match(gl2.color, /^#[0-9a-f]{6}$/i)
  assert.equal(wanted.color, gl2.color)
  /* Una expansión sin color no deja el campo en `undefined`: el cuadrito cae al del acento. */
  const bare = { uno: { expansiones: [withVariants({ id: 'a', nombre: 'A', desde: 1, hasta: 3 }, { expansiones: [] })] } }
  assert.equal(wantedOnSale([{ id: 1, cardKey: 'a:2', at: 10, price: 100 }], bare, { 'a:1': 1 })[0].color, null)
})

/* EL CUADRITO SE TIENE QUE DESPEGAR DEL DESPLEGABLE, TAMBIÉN EN EL TEMA OSCURO (2026-12-14). Angel,
   al ver las capturas para el flyer: «arreglá el cuadrito oscuro en el tema oscuro». El cuadrito
   es el color de la expansión hecho vidrio sobre la superficie del tema, y en el oscuro un color
   oscuro mezclado con la noche da la noche: el de Guerreros Legendarios 1 de Leyenda (#152331)
   quedaba en 1,01 contra el desplegable, o sea invisible, y otros tres en 1,03 a 1,12.
   `tileOn` aclara el color lo justo hasta que el cuadrito se despegue. Se recorren los colores de
   TODOS los catálogos, que se editan sin recompilar: uno nuevo tiene que pasar solo. */
test('el cuadrito de cada expansión se distingue del desplegable en el tema oscuro, y en el claro es el de siempre', () => {
  const colors = new Map()
  for (const c of COLLECTIONS) {
    const raw = JSON.parse(fs.readFileSync(new URL(`../public/${c.file}`, import.meta.url), 'utf8'))
    for (const e of raw.expansiones) if (e.color) colors.set(e.color.toLowerCase(), `${c.id}/${e.id}`)
  }
  assert.ok(colors.size >= 20, 'no leí los colores de los catálogos')
  const DARK = 0.16 * 1.5
  let lifted = 0
  for (const [color, where] of colors) {
    /* Claro: exactamente el vidrio de siempre, con su tinta. */
    const light = tileOn(color, 0.16, SURFACE.light)
    assert.equal(light.background, tintOf(color, 0.16, SURFACE.light), `${where}: cambió el cuadrito del tema claro`)
    assert.equal(light.color, inkOn(color, light.background), `${where}: cambió el dibujo del tema claro`)
    /* Oscuro: se despega de la superficie, y el dibujo se lee sobre él. */
    const dark = tileOn(color, DARK, SURFACE.dark)
    const apart = contrastRatio(dark.background, SURFACE.dark)
    assert.ok(apart >= TILE_MIN_CONTRAST, `${where} (${color}): el cuadrito no se distingue del desplegable (${apart.toFixed(2)})`)
    assert.ok(contrastRatio(dark.color, dark.background) >= 4.5, `${where}: el dibujo no se lee sobre su cuadrito`)
    const plain = tintOf(color, DARK, SURFACE.dark)
    if (contrastRatio(plain, SURFACE.dark) >= TILE_MIN_CONTRAST) {
      /* El que ya se veía queda como estaba. */
      assert.equal(dark.background, plain, `${where}: se tocó un cuadrito que ya se despegaba`)
      assert.equal(dark.color, inkOn(color, plain), `${where}: se tocó el dibujo de un cuadrito que ya se despegaba`)
    } else {
      /* Y el que no, se aclara LO JUSTO: no salta a un gris cualquiera. */
      lifted++
      assert.ok(apart < TILE_MIN_CONTRAST + 0.1, `${where}: se aclaró de más (${apart.toFixed(2)})`)
    }
  }
  assert.ok(lifted >= 3, 'ningún color de los catálogos ejercita el caso oscuro: el test no estaría probando nada')
  assert.ok(TILE_MIN_CONTRAST >= 1.25, 'con un piso más bajo el cuadrito vuelve a perderse en el fondo')
  /* El que lo destapó se aclara; y el piso no sube tanto como para tocar a los que ya se veían:
     el azul de las 3D de Daima (1,27) es el más justo de ésos, y queda igual. */
  const gl1 = tileOn('#152331', DARK, SURFACE.dark)
  assert.notEqual(gl1.background, tintOf('#152331', DARK, SURFACE.dark))
  assert.equal(tileOn('#2f6bd0', DARK, SURFACE.dark).background, tintOf('#2f6bd0', DARK, SURFACE.dark), 'el piso subió: se tocan cuadritos que ya se despegaban')
  /* Y la campana lo arma con eso, no con la mezcla pelada. */
  const bell = withoutComments(source('MarketBell.jsx'))
  assert.match(bell, /tileOn\(color, 0\.16 \* tintBoost, surface\)/)
  assert.doesNotMatch(bell, /tintOf\(|inkOn\(/, 'la campana volvió a mezclar el color por su cuenta')
})

/* ------------------------------------------------------------ dónde está y de qué se arma */

test('la campana se arma UNA vez, con el mismo cruce del cartel, y va entre el tema y la cuenta en las tres barras', () => {
  const app = source('App.jsx')
  assert.equal(app.match(/<MarketBell\b/g).length, 1, 'la campana se arma en más de un lugar')
  assert.match(app, /<MarketBell items=\{wanted\} /, 'la campana tiene que leer el mismo cruce que el cartel y el número del botón')
  /* Sólo quien puede usar el Mercado: sin él no hay a dónde llevar. Y viaja con lo de la cuenta,
     que es lo que reciben las tres barras (y lo que no se dibuja sin sesión). */
  assert.match(app, /bell=\{account\.market \? marketBell : null\}/)
  const actions = source('AccountActions.jsx')
  assert.match(actions, /data-use="bar\.theme"[\s\S]*\n\s*\{bell\}\n[\s\S]*className="account-menu"/, 'el orden es el de la plantilla: tema, campana, cuenta')
})

test('abrir la campana es haberlas visto, igual que cerrar el cartel: lo anota una sola función', () => {
  const app = source('App.jsx')
  assert.match(app, /const dismissWanted = useCallback\(\(\) => markWantedSeen\(visibleWantedAt\.current\), \[markWantedSeen\]\)/)
  assert.match(app, /freshWantedAt\.current = freshWanted\.length \? Math\.max\(\.\.\.wanted\.map\(\(w\) => w\.at\)\) : 0\n/, 'sin nada nuevo, abrir la campana no tiene que pedirle nada al servidor')
  assert.match(app, /const seeBell = useCallback\(\(\) => markWantedSeen\(freshWantedAt\.current\), \[markWantedSeen\]\)/)
  assert.equal(app.match(/markMarketSeen\(/g).length, 1, '«ya lo vi» se anota en más de un lugar')
  assert.match(app, /onOpen=\{seeBell\}/)
})

test('un renglón abre SU publicación y «Ver todas» el Mercado con «Me faltan» puesto, también con el Mercado ya abierto', () => {
  const app = source('App.jsx')
  /* Una publicación: su dirección sale de `hrefFor`, el Mercado se entera por la señal, y no se
     empuja dos veces la que ya se está mirando. */
  assert.match(app, /const openListing = \(id\) => \{\n\s*const hash = `\$\{PANEL_HASH\.market\}\/p\/\$\{id\}`\n\s*if \(marketOpen && routeHash\(\) === hash\) return\n/)
  assert.match(app, /history\.pushState\(\{ dbzPanel: true, \.\.\.\(marketOpen \? \{ dbzMarketView: true \} : \{\}\) \}, '', hrefFor\(hash\)\)/,
    'desde afuera del Mercado la entrada no puede llevar `dbzMarketView`: «Volver al Mercado» haría back() y dejaría en las cartas')
  /* «Ver todas», estando ya en el feed: pone el check SIN empujar otra entrada igual. */
  assert.match(app, /if \(marketOpen && routeHash\(\) === PANEL_HASH\.market\) \{ setWantedRequest\(\(r\) => \(\{ on: true, n: r\.n \+ 1 \}\)\); return \}/)
  assert.match(app, /wantedRequest=\{wantedRequest\}/)
  /* El botón «Mercado» de siempre no pide nada: no toca el check que esté puesto. */
  assert.match(app, /const openMarket = \(\) => openMarketOn\(false\)\n/)
  const market = source('Market.jsx')
  assert.match(market, /const \[onlyWanted, setOnlyWanted\] = useState\(wantedRequest\.on\)\n/, 'al montarse')
  /* Y ya montado: sobre «Todas», con el check puesto y SOLO —un filtro que quedó de antes
     escondería alguna, y «Ver todas» mostraría menos que el número de la campana—. */
  /* Desde el 2026-12-29 es UNA función, `showWanted`, que comparte con el «Verlas» de la caja que
     recibe al entrar al Mercado. */
  assert.match(market, /const showWanted = \(\) => \{ setTab\('feed'\); setOnlyWanted\(true\); setCollection\('all'\); setKind\('all'\); setExpansion\('all'\) \}\n/, 'el check puesto y solo')
  assert.match(market, /useEffect\(\(\) => \{\n\s*if \(!wantedRequest\.on\) return\n\s*showWanted\(\)\n\s*\}, \[wantedRequest\]\)/, 'y ya montado')
})

test('la cuenta y la campana comparten UN mecanismo de desplegable', () => {
  for (const file of ['AccountActions.jsx', 'MarketBell.jsx']) {
    const code = withoutComments(source(file))
    assert.match(code, /usePopover\(/, `${file} no usa el desplegable compartido`)
    assert.doesNotMatch(code, /addEventListener|getBoundingClientRect/, `${file} volvió a armar su propio desplegable`)
  }
  const hook = withoutComments(source('popover.js'))
  /* Escape es del desplegable: en captura y cortado, o cierra también la pantalla de atrás. */
  assert.match(hook, /window\.addEventListener\('keydown', onKeyDown, true\)/)
  assert.match(hook, /e\.stopPropagation\(\)/)
  /* El scroll de la página lo cierra (es `fixed`: no la acompaña); el de su propia lista, no. */
  assert.match(hook, /if \(popover\.current\?\.contains\(e\.target\)\) return/)
})

test('la campana: globo sólo si hay algo, un botón por publicación, y sin nada lo dice', () => {
  const bell = source('MarketBell.jsx')
  assert.match(bell, /\{items\.length > 0 && <b className="bell-badge" aria-hidden="true">\{items\.length > 99 \? '99\+' : items\.length\}<\/b>\}/)
  assert.match(bell, /className="topbar-icon bell-button"/, 'el botón es uno más de los íconos de la barra')
  assert.match(bell, /aria-label=\{label\} title=\{label\}/, 'el globo no se lee: lo dice el rótulo')
  assert.match(bell, /data-use="bar\.bell\.item"[^>]*onClick=\{pick\(\(\) => onOpenListing\(item\.id\)\)\}/)
  assert.match(bell, /data-use="bar\.bell\.all"[^>]*onClick=\{pick\(onSeeAll\)\}/)
  assert.match(bell, /items\.length === 0 \? \(\n\s*<p className="bell-empty">/)
})

test('la hoja: el desplegable es fijo como el de la cuenta, nadie esconde la campana, y las hojas que viajan aparte no la nombran', () => {
  const css = source('styles.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const shared = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].split(',').map((s) => s.trim()).join() === '.account-popover,.bell-popover')
  assert.ok(shared, 'los dos desplegables no comparten su regla de base')
  assert.match(shared[2], /position:\s*fixed/)
  for (const sheet of ['styles.css', 'market.css', 'dashboard.css']) {
    const text = source(sheet).replace(/\/\*[\s\S]*?\*\//g, '')
    const hidden = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.bell-(menu|button)\b/.test(m[1]) && /display:\s*none/.test(m[2])).map((m) => m[1].trim())
    assert.deepEqual(hidden, [], `${sheet} esconde la campana`)
    if (sheet !== 'styles.css') assert.doesNotMatch(text, /\.bell-/, `${sheet} nombra clases de la campana, que vive en la hoja principal`)
  }
  /* El globo, con las medidas de la plantilla y los colores del acento. */
  const badge = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].trim() === '.bell-badge')?.[2] ?? ''
  assert.match(badge, /min-width:\s*20px/)
  assert.match(badge, /height:\s*20px/)
  assert.match(badge, /background:\s*var\(--accent\)/)
  assert.match(badge, /color:\s*var\(--on-accent\)/)
})

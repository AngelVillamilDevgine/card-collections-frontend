/* LA HOJA DEL PANEL NO PUEDE PISAR CLASES DE LA APP.
 *
 * `dashboard.css` se carga al abrir el panel y queda cargada: una regla suelta ahí con un
 * nombre que la app ya usa sigue pegándole a la app después de cerrar el panel. Pasó dos
 * veces, y ninguna la avisó el build:
 *
 *   · `.barra` del panel pisó la barrita de progreso de cada expansión;
 *   · `.pie` de la torta de aparatos (2026-09-30) le achicó el pie de página de la app a
 *     una caja de 180×180 — medido: 1265×202 antes de abrir el panel, 180×180 después.
 *   (Los nombres son los de entonces: desde el 2026-09-30 la hoja va en inglés, y esas dos
 *   clases de la app son `.bar` y `.footer`.)
 *
 * La regla: cada selector de `dashboard.css` va colgado de algo del panel (`.stats`,
 * `.panel-page`, `.panel-*`, `.periods`, `.devices-*`, `body:has(...)`), o su primera
 * clase no puede existir en `styles.css`. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/* Todas las clases que la app usa en su hoja. */
const appClasses = new Set(
  [...withoutComments(read('styles.css')).matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1])
)

/* Los selectores de nivel superior de la hoja del panel (los de adentro de un @media
   también: el `{` del @media se saltea porque su «selector» empieza con @). */
function selectors(css) {
  const out = []
  for (const m of withoutComments(css).matchAll(/([^{}]+)\{/g)) {
    const head = m[1].trim()
    if (!head || head.startsWith('@') || /^(from|to|\d+%)/.test(head)) continue
    for (const s of head.split(',')) out.push(s.trim())
  }
  return out
}

const SCOPED = /^(\.stats\b|\.panel-page\b|\.panel-|\.periods\b|\.devices-|body:has\()/

test('ninguna regla suelta de dashboard.css reusa una clase de la app', () => {
  const clashes = selectors(read('dashboard.css'))
    .filter((s) => !SCOPED.test(s))
    .map((s) => [s, s.match(/^\.([a-zA-Z][\w-]*)/)?.[1]])
    .filter(([, first]) => first && appClasses.has(first))
  assert.deepEqual(clashes, [], `estas reglas del panel pisan clases de la app: ${clashes.map(([s]) => s).join(' | ')}`)
})

/* Y LA MISMA COLISIÓN AL REVÉS, que es la que faltaba y pasó el 2026-10-15: el selector
   de álbum de la app se llamó `.collections` un rato, que es la clase del bloque «Las
   cartas» del panel (`.stats .group.collections`). `styles.css` la carga todo el mundo y
   el panel vive en el mismo documento, así que esa regla suelta le pegó adentro: apareció
   una pastilla blanca gigante sobre las barras de colección. La regla del panel no lo
   impide — es más específica, pero sólo gana en las propiedades que redefine, y no
   redefinía `display`, `background` ni `border-radius`.
 *
 * Así que una regla SUELTA de la app no puede llamarse como ninguna clase que el panel
 * nombre en sus selectores. Hoy la intersección es cero, así que el test exige cero. */
const panelClasses = new Set(
  [...withoutComments(read('dashboard.css')).matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1])
)

test('ninguna regla suelta de styles.css pisa una clase del panel', () => {
  const clashes = selectors(read('styles.css'))
    .map((s) => [s, s.match(/^\.([a-zA-Z][\w-]*)/)?.[1]])
    .filter(([, first]) => first && panelClasses.has(first))
  assert.deepEqual(clashes, [],
    `estas reglas de la app pisan clases del panel: ${clashes.map(([s]) => s).join(' | ')}`)
})

/* LA HOJA DEL MERCADO (2026-12-02) tiene el mismo problema que la del panel —viaja con su
   pedazo y queda cargada después de cerrarlo— y una regla más simple, que cierra las dos
   direcciones de una: en `market.css` TODO selector empieza con `.market-`, y nadie más usa
   ese prefijo. Así no hay forma de que le pegue a la app ni de que la app le pegue a ella. */
test('en market.css todo empieza con .market-, y ese prefijo no lo usa ninguna otra hoja', () => {
  const market = selectors(read('market.css'))
  assert.ok(market.length > 10, 'no leyó las reglas de market.css')
  const loose = market.filter((s) => !s.startsWith('.market-'))
  assert.deepEqual(loose, [], `estas reglas del Mercado no cuelgan de su prefijo: ${loose.join(' | ')}`)
  for (const sheet of ['styles.css', 'dashboard.css']) {
    const taken = [...withoutComments(read(sheet)).matchAll(/\.(market-[\w-]*)/g)].map((m) => m[1])
    assert.deepEqual(taken, [], `${sheet} usa clases del Mercado: ${taken.join(', ')}`)
  }
})

/* LA BARRA DE ARRIBA SE ALINEA CON EL CONTENIDO DE CADA PANTALLA (2026-12-02). `TopBar` es
   una sola para toda la app, pero cada pantalla le pasa el ancho y la canaleta de SU cuerpo:
   el fondo va de borde a borde y lo de adentro —«Volver», el título, el botón— arranca y
   termina donde arranca y termina el contenido de abajo. Ese par de números vive en dos
   lados que no se pueden importar uno al otro (un atributo en el JSX y una regla en la hoja
   de esa pantalla), y si se separan nada avisa: la barra queda unos píxeles corrida y listo.

   Ya pasó el día que se hizo: `.panel-body` bajaba su canaleta a 14 px en el teléfono y la
   barra seguía en 16. Por eso además se exige UNA sola regla por cuerpo: una segunda adentro
   de un `@media` es exactamente ese caso. */
const declarations = (css, selector) =>
  [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1].split(',').some((s) => s.trim() === selector))
    .map((m) => m[2])

function bodyBox(sheet, selector) {
  const blocks = declarations(read(sheet), selector)
  return {
    widths: blocks.flatMap((b) => [...b.matchAll(/max-width:\s*(\d+)px/g)].map((m) => Number(m[1]))),
    /* La canaleta es el relleno de los costados: `padding-inline`, o el segundo valor del
       atajo `padding` (el primero si viene uno solo). */
    gutters: blocks.flatMap((b) => [
      ...[...b.matchAll(/padding-inline:\s*(\d+)px/g)].map((m) => Number(m[1])),
      ...[...b.matchAll(/(?:^|[;\s])padding:\s*([^;]+)/g)].map((m) => {
        const parts = m[1].trim().split(/\s+/)
        return parseFloat(parts[1] ?? parts[0])
      }),
    ]),
  }
}

const topBars = (file) =>
  [...read(file).matchAll(/<TopBar\b[\s\S]{0,300}?width=\{(\d+)\}\s+gutter=\{(\d+)\}/g)].map((m) => [Number(m[1]), Number(m[2])])

test('la barra de arriba de cada pantalla mide lo mismo que el contenido de esa pantalla', () => {
  const bodies = {
    'el inicio': bodyBox('styles.css', '.column'),
    'el Mercado': bodyBox('market.css', '.market-body'),
    'el Panel': bodyBox('dashboard.css', '.panel-body'),
  }
  for (const [name, box] of Object.entries(bodies)) {
    assert.equal(box.widths.length, 1, `${name}: el cuerpo tiene que tener UN ancho máximo, y tiene ${box.widths.join(', ') || 'ninguno'}`)
    assert.equal(box.gutters.length, 1, `${name}: el cuerpo tiene que tener UNA canaleta para todos los anchos, y tiene ${box.gutters.join(', ') || 'ninguna'}`)
  }
  const pair = (name) => [bodies[name].widths[0], bodies[name].gutters[0]]
  /* `App.jsx` dibuja dos: la del inicio y la de la cáscara del panel, la que se ve mientras
     su pedazo todavía viaja. */
  assert.deepEqual(topBars('App.jsx'), [pair('el inicio'), pair('el Panel')])
  assert.deepEqual(topBars('Market.jsx'), [pair('el Mercado')])
  assert.deepEqual(topBars('Dashboard.jsx'), [pair('el Panel')])
  /* Y ninguna barra sin sus dos números: caería en los de fábrica del componente, que son
     los del Mercado, sin que nada lo diga. */
  for (const file of ['App.jsx', 'Market.jsx', 'Dashboard.jsx']) {
    assert.equal(read(file).match(/<TopBar\b/g).length, topBars(file).length, `${file}: hay una <TopBar> sin width y gutter`)
  }
})

test('y el lector de selectores ve las reglas de verdad (si no, el test de arriba no mira nada)', () => {
  const found = selectors(read('dashboard.css'))
  assert.ok(found.includes('.devices-pie'), 'no encontró .devices-pie')
  assert.ok(found.some((s) => s.startsWith('.stats ')), 'no encontró las reglas de .stats')
  assert.ok(appClasses.has('footer') && appClasses.has('bar'), 'no leyó las clases de la app')
})

/* EL PANEL TIENE DOS TEMAS (2026-12-03): el claro, que es el papel de la app, y el oscuro, que
   es la noche de la landing. Son dos bloques de variables `--p-*` con los MISMOS nombres, y
   todo lo demás de la hoja lee de ahí. Dos formas de romperlo que no avisan:
     · un color escrito a mano en una regla: ese pedazo no cambia de tema (un texto crema
       sobre una tarjeta blanca, o al revés);
     · una variable que está en un bloque y no en el otro: en ese tema hereda la del claro. */
test('en dashboard.css los colores viven en los dos bloques de variables, y los dos definen las mismas', () => {
  const css = withoutComments(read('dashboard.css'))
  const names = (block) => [...block.matchAll(/(--p-[\w-]+)\s*:/g)].map((m) => m[1]).sort()
  const light = css.match(/(?:^|\n)\.panel-page \{([^}]*)\}/)?.[1]
  const dark = css.match(/:root\[data-theme="dark"\] \.panel-page \{([^}]*)\}/)?.[1]
  assert.ok(light && dark, 'no encontré los dos bloques de variables')
  assert.ok(names(light).length >= 20, 'el bloque claro no tiene las variables')
  assert.deepEqual(names(dark), names(light), 'los dos temas no definen las mismas variables')
  const rest = css.replace(/--p-[\w-]+\s*:[^;]*;/g, '')
  const loose = rest.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? []
  assert.deepEqual(loose, [], `colores escritos a mano fuera de las variables: ${loose.join(' · ')}`)
})

/* EL SELECTOR DE ÁLBUM ESTÁ DOS VECES EN EL DOM Y SE VE UNO (2026-12-09). De escritorio para
   arriba va en la barra de arriba, donde estaba el logo; debajo, en el encabezado. No hay un
   `if` sobre el ancho: App.jsx lo dibuja en los dos lugares y la hoja enciende uno. Lo que lo
   rompe sin avisar es que los cortes se separen —se verían los dos, o ninguno—, y son cuatro
   reglas en tres bloques: la que lo muestra en la barra y la que lo esconde en el encabezado,
   el corte de la barra lateral (es cuando hay barra lateral que el logo deja la de arriba), y
   el de las páginas enteras, que debajo de ese ancho no llevan lo de la cuenta. */
function mediaBlocks(css) {
  const out = []
  const clean = withoutComments(css)
  for (const m of clean.matchAll(/@media\s*([^{]+)\{/g)) {
    let depth = 1, i = m.index + m[0].length
    for (; i < clean.length && depth > 0; i++) depth += clean[i] === '{' ? 1 : clean[i] === '}' ? -1 : 0
    out.push({ query: m[1].trim(), body: clean.slice(m.index + m[0].length, i - 1) })
  }
  return out
}
const ruleIn = (body, selector) => declarations(body, selector).join(';')

test('el selector de álbum se dibuja dos veces y la hoja enciende uno solo, con un mismo corte', () => {
  assert.equal(read('App.jsx').match(/\{albumSwitch\}/g)?.length, 2, 'App.jsx tiene que dibujar el selector en dos lugares: la barra y el encabezado')
  assert.match(read('TopBar.jsx'), /className="topbar-middle"/, 'la barra de arriba ya no tiene el lugar del selector')

  const css = read('styles.css')
  const blocks = mediaBlocks(css)
  const outside = blocks.reduce((rest, b) => rest.replace(b.body, ''), withoutComments(css))
  assert.match(ruleIn(outside, '.topbar-middle'), /display:\s*none/, 'fuera de escritorio el selector de la barra tiene que estar apagado')

  const desktop = blocks.filter((b) => /\.topbar-home \.topbar-middle\s*\{/.test(b.body))
  assert.equal(desktop.length, 1, 'el selector de la barra se enciende en UN solo bloque')
  assert.match(ruleIn(desktop[0].body, '.topbar-home .topbar-middle'), /display:\s*(?!none)\w/, 'ese bloque lo tiene que mostrar')
  assert.match(ruleIn(desktop[0].body, '.masthead .mark'), /display:\s*none/, 'y en el MISMO bloque se esconde el del encabezado: si no, se ven los dos')

  const minWidth = (b) => Number(b.query.match(/^\(min-width:\s*(\d+)px\)$/)?.[1])
  const cut = minWidth(desktop[0])
  assert.ok(cut > 0, `el bloque del selector tiene que ser un (min-width), y es «${desktop[0].query}»`)
  const sidebar = blocks.find((b) => /\.menu-button\s*\{\s*display:\s*none/.test(b.body))
  assert.equal(minWidth(sidebar), cut, 'el corte del selector es el de la barra lateral: el logo deja la barra de arriba cuando la lateral lo muestra')
  const pages = blocks.find((b) => /\.full-page \.topbar-account\s*\{\s*display:\s*none/.test(b.body))
  assert.equal(pages?.query, `(max-width: ${cut - 1}px)`, 'las páginas enteras dejan de llevar lo de la cuenta justo debajo de ese corte')
})

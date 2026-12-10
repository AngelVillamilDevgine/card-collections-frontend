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

/* DOS COSAS ESTÁN DOS VECES EN EL DOM Y SE VE UNA DE CADA PAR (2026-12-09): «te falta N» y
   «Exportar». No hay un `if` sobre el ancho: App.jsx dibuja las dos copias y la hoja enciende
   una. Son DOS cortes:
   · con la barra lateral (escritorio), «te falta N» pasa a la franja de los filtros; debajo
     está en el encabezado;
   · con la barra de abajo (teléfono), «Exportar» es un lugar de esa barra; fuera del teléfono
     va con los otros botones del avance, con su nombre.
   Lo que lo rompe sin avisar es que un par se prenda en un bloque y se apague en otro —se
   verían los dos, o ninguno—, o que su corte se separe del de la barra a la que acompaña: por
   eso cada par se prende y se apaga en el MISMO bloque, y ese bloque se compara con el de la
   barra lateral o el de la barra de abajo.

   EL SELECTOR DE ÁLBUM FUE EL TERCERO mientras vivió en la barra de arriba (las dos primeras
   vueltas de ese día). En la tercera volvió al contenido —Angel eligió «en el contenido, barra
   vacía»— y se dibuja UNA vez: una segunda copia sería un selector que no se ve y que los
   arneses y los lectores de pantalla encuentran primero. */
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
const outsideMedia = (css) => mediaBlocks(css).reduce((rest, b) => rest.replace(b.body, ''), withoutComments(css))
const minWidth = (b) => Number(b?.query.match(/^\(min-width:\s*(\d+)px\)$/)?.[1])

/* [qué es, el que se enciende de ese corte para arriba, el que se apaga ahí] */
const ALMOST = ['«te falta N»', '.toolbar .almost', '.masthead .almost']
const EXPORT = ['«Exportar»', '.progress-actions .export-here', '.toolbar .share']

test('lo que se dibuja dos veces se enciende una sola vez: «te falta N» con el corte de la barra lateral y «Exportar» con el de la barra de abajo; el selector de álbum se dibuja una vez', () => {
  const app = read('App.jsx')
  assert.equal(app.match(/\{albumSwitch\}/g)?.length, 1, 'App.jsx tiene que dibujar el selector de álbum UNA vez, en el encabezado')
  assert.equal(app.match(/\{almostButton\}/g)?.length, 2, 'App.jsx tiene que dibujar «te falta N» en dos lugares: el encabezado y la franja de los filtros')
  assert.equal(app.match(/className=\{`add-number export-here\b/g)?.length, 1, 'falta el «Exportar» que va con los otros botones')
  assert.equal(app.match(/className=\{`share\b/g)?.length, 1, 'falta el «Exportar» de la barra de abajo')

  const css = read('styles.css')
  const blocks = mediaBlocks(css)
  const outside = outsideMedia(css)
  /* Fuera de todo bloque, lo que se enciende por ancho está apagado. */
  for (const selector of ['.toolbar .almost', '.export-here'])
    assert.match(ruleIn(outside, selector), /display:\s*none/, `sin ningún @media, «${selector}» tiene que estar apagado`)

  const pairIn = (block, [name, on, off]) => {
    assert.match(ruleIn(block.body, on), /display:\s*(?!none)\w/, `${name}: ese bloque tiene que mostrar «${on}»`)
    assert.match(ruleIn(block.body, off), /display:\s*none/, `${name}: y en el MISMO bloque se esconde «${off}»: si no, se ven los dos`)
  }

  const desktop = blocks.filter((b) => /\.toolbar \.almost\s*\{/.test(b.body))
  assert.equal(desktop.length, 1, '«te falta N» se enciende en la franja de los filtros en UN solo bloque')
  pairIn(desktop[0], ALMOST)
  const cut = minWidth(desktop[0])
  assert.ok(cut > 0, `el bloque de «te falta N» tiene que ser un (min-width), y es «${desktop[0].query}»`)
  const sidebar = blocks.find((b) => /\.menu-button\s*\{\s*display:\s*none/.test(b.body))
  assert.equal(minWidth(sidebar), cut, 'el corte es el de la barra lateral: es el mismo ancho donde deja de haber botón de menú')
  /* Y en ese mismo corte el logo deja la barra de arriba (lo muestra la lateral): se recorta,
     no se apaga, porque es el h1 del inicio. */
  const brand = ruleIn(desktop[0].body, '.topbar-brand-home')
  assert.match(brand, /clip-path/, 'con la barra lateral a la vista, el logo de la barra de arriba se recorta')
  assert.doesNotMatch(brand, /display:\s*none/, 'el h1 del inicio se recorta, no se apaga: tiene que seguir para el lector de pantalla')

  const wide = blocks.filter((b) => /\.progress-actions \.export-here\s*\{/.test(b.body))
  assert.equal(wide.length, 1, '«Exportar» se enciende junto a los otros botones en UN solo bloque')
  pairIn(wide[0], EXPORT)
  const exportCut = minWidth(wide[0])
  assert.ok(exportCut > 0, `el bloque de «Exportar» tiene que ser un (min-width), y es «${wide[0].query}»`)
  const bottomBar = blocks.find((b) => /\.toolbar\s*\{[^}]*position:\s*fixed/.test(b.body))
  assert.equal(bottomBar?.query, `(max-width: ${exportCut - 1}px)`, 'el corte de «Exportar» es el de la barra de abajo: donde hay barra de abajo es un lugar de ella, y donde no, un botón con nombre')

  /* Donde los botones del avance suben al lado del selector, es sólo si HAY selector: con una
     sola colección a la vista la caja está vacía, y reordenar igual dejaba los botones solos en
     un renglón y el avance en otro. */
  const beside = blocks.filter((b) => /\.masthead \.mark[^{]*~ \.side \.progress-actions\s*\{/.test(b.body))
  assert.equal(beside.length, 1, 'los botones suben al lado del selector en UN solo bloque')
  assert.ok(minWidth(beside[0]) > cut, 'y ese bloque es más ancho que el de la barra lateral: a 1024 no entran')
  const reorder = [...beside[0].body.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim())
  assert.ok(reorder.length >= 3, 'no leí las reglas de ese bloque')
  for (const selector of reorder)
    assert.match(selector, /^\.masthead \.mark:not\(:empty\)/, `«${selector}» reordena el encabezado aunque no haya selector de álbum`)
})

/* LA BARRA DE ARRIBA ES LA DE LA PLANTILLA UKO, Y ES LA MISMA EN TODAS LAS PANTALLAS (tercera
   vuelta del 2026-12-09). Angel: «yo no sé de dónde estás sacando el estilo de la barra
   superior, estoy viendo la que está en el proyecto de casablanca por ejemplo y nada que ver».
   Lo que se midió allá y no puede volver atrás sin que nadie lo decida:
   · NO LLEVA TÍTULO NI NADA EN EL MEDIO: el título de cada pantalla vive en su cuerpo
     (`.page-title`). Él eligió «barra limpia».
   · NO ES UNA FRANJA: sin fondo, sin raya, sin sombra.
   · SIN `backdrop-filter`, aunque la plantilla lo lleva: un filtro en un ancestro lo vuelve
     el bloque contenedor de lo que es `position: fixed`, y el desplegable de la cuenta
     quedaría recortado por la barra de las páginas enteras (que lleva `overflow: hidden`).
   · LO DE LA CUENTA SE VE EN TODOS LOS ANCHOS Y EN TODAS LAS PANTALLAS: en las dos primeras
     vueltas el Mercado y el Panel lo escondían debajo de 1024 px, porque no entraba al lado
     del título. Sin título, entra. */
const withoutJsComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
/* Las props de cada <TopBar>, sin lo que va adentro de sus llaves: `<TopBar width={} start={}
   account={} brand={}>`. Una prop puede traer JSX adentro (el logo), así que la etiqueta no
   termina en el primer `>`: termina en el primero que está FUERA de toda llave. */
function topBarProps(source) {
  const out = []
  for (const m of source.matchAll(/<TopBar\b/g)) {
    let depth = 0, tag = ''
    for (let i = m.index; i < source.length; i++) {
      const c = source[i]
      if (c === '{') { if (depth === 0) tag += '{'; depth++; continue }
      if (c === '}') { depth--; if (depth === 0) tag += '}'; continue }
      if (depth > 0) continue
      tag += c
      if (c === '>') break
    }
    out.push(tag)
  }
  return out
}

test('la barra de arriba es la de la plantilla: sin título ni fondo ni raya ni desenfoque, y con lo de la cuenta en todas las pantallas y en todos los anchos', () => {
  const bar = withoutJsComments(read('TopBar.jsx'))
  assert.doesNotMatch(bar, /\btitle\b|titleRef|topbar-title|topbar-middle|\bmiddle\b|\bholo\b/, 'TopBar volvió a recibir un título o algo para el medio')
  for (const file of ['App.jsx', 'Market.jsx', 'Dashboard.jsx']) {
    const source = withoutJsComments(read(file))
    const bars = topBarProps(source)
    assert.equal(bars.length, source.match(/<TopBar\b/g)?.length, `${file}: no leí todas sus <TopBar>`)
    for (const tag of bars) {
      assert.doesNotMatch(tag, /\b(title|titleRef|tag|middle|holo|home)=/, `${file}: una <TopBar> volvió a recibir título, etiqueta o algo para el medio`)
      assert.match(tag, /\baccount=\{/, `${file}: hay una <TopBar> sin lo de la cuenta (\`account\`)`)
    }
    /* Y el título de la pantalla está en el cuerpo: es SU h1. */
    assert.match(source, /className="(page-title|topbar-brand topbar-brand-home)"/, `${file}: no encontré el título de la pantalla`)
  }

  const css = read('styles.css')
  const everywhere = withoutComments(css)
  const outside = outsideMedia(css)
  const rule = ruleIn(outside, '.topbar')
  assert.ok(rule.length > 0, 'no leí la regla de .topbar')
  assert.doesNotMatch(rule, /background|border|box-shadow/, 'la barra de arriba volvió a ser una franja: no lleva fondo, raya ni sombra')
  assert.doesNotMatch(everywhere, /backdrop-filter/, 'un backdrop-filter en la barra recorta el desplegable de la cuenta, que es position: fixed')
  assert.match(ruleIn(outside, '.account-popover'), /position:\s*fixed/, 'el desplegable de la cuenta tiene que ser fixed: la barra de las páginas enteras lleva overflow: hidden')
  /* Nada esconde lo de la cuenta, ni el tema, por ancho ni por pantalla. */
  for (const sheet of ['styles.css', 'market.css', 'dashboard.css']) {
    const hidden = [...withoutComments(read(sheet)).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => /\.(account-menu|account-button|topbar-icon|topbar-actions)\b/.test(m[1]) && /display:\s*none/.test(m[2]))
      .map((m) => m[1].trim())
    assert.deepEqual(hidden, [], `${sheet} esconde lo de la cuenta de la barra de arriba: ${hidden.join(' | ')}`)
  }
  /* Las medidas de la plantilla: 16 de aire y 40 de contenido (72), íconos de 40 sin borde, y
     la cuenta de 37 con el círculo de 35 adentro. */
  assert.match(ruleIn(outside, '.topbar-inner'), /padding:\s*16px /, 'la barra mide 72 px: 16 de aire arriba y abajo')
  const icon = declarations(outside, '.topbar-icon')[0] ?? ''
  assert.match(icon, /width:\s*40px/, 'los íconos de la barra miden 40')
  assert.match(icon, /border:\s*0/, 'y no llevan borde')
  assert.match(ruleIn(outside, '.account-button'), /width:\s*37px/, 'el botón de la cuenta mide 37')
  assert.match(ruleIn(outside, '.account-avatar'), /width:\s*35px/, 'y el círculo de adentro, 35')
})

/* LA BARRA DE ARRIBA NO LLEVA «VOLVER»: LO PRIMERO ES EL BOTÓN DEL MENÚ, EN TODAS (2026-12-09).
   Angel: «ese botón de volver que tiene la nav superior es horrible, dejá el botón de mostrar
   la navbar siempre». Cada pantalla arma su barra por separado —el inicio y la cáscara del
   panel en App.jsx, el Mercado y el Panel en sus archivos— y una que se quede sin `start`
   es una pantalla de la que, en un teléfono, no se puede abrir el menú: no hay «Volver» que la
   salve. Y el cajón tiene que abrirse POR ENCIMA de esas páginas, que en el teléfono tapan todo. */
test('todas las barras de arriba llevan el botón del menú, ninguna un «Volver», y el cajón se abre encima de las páginas enteras', () => {
  assert.doesNotMatch(read('TopBar.jsx'), /onBack|topbar-back/, 'la barra de arriba no tiene que volver a llevar «Volver»')
  assert.doesNotMatch(withoutComments(read('styles.css')), /\.topbar-back\b/, 'quedó la regla de un botón que ya no existe')
  for (const file of ['App.jsx', 'Market.jsx', 'Dashboard.jsx']) {
    const source = read(file)
    const bars = source.match(/<TopBar\b/g).length
    const withMenu = [...source.matchAll(/<TopBar\b[\s\S]{0,400}?\bstart=\{/g)].length
    assert.equal(withMenu, bars, `${file}: hay una <TopBar> sin el botón del menú (\`start\`)`)
    assert.doesNotMatch(source, /<TopBar\b[^\n]*\bonBack=/, `${file}: una <TopBar> volvió a recibir \`onBack\``)
  }

  const css = withoutComments(read('styles.css'))
  const z = (text, selector) => Number(ruleIn(text, selector).match(/z-index:\s*(\d+)/)?.[1])
  const narrow = mediaBlocks(read('styles.css')).find((b) => /\.sidebar-scrim\s*\{[^}]*position:\s*fixed/.test(b.body))
  assert.ok(narrow, 'no encontré el bloque del cajón')
  const pageZ = (sheet, selector) => {
    const clean = withoutComments(read(sheet))
    const outside = mediaBlocks(read(sheet)).reduce((rest, b) => rest.replace(b.body, ''), clean)
    return z(outside, selector)
  }
  const pages = Math.max(pageZ('market.css', '.market-page'), pageZ('dashboard.css', '.panel-page'))
  assert.ok(pages > 0, 'no leí el z-index de las páginas enteras')
  assert.ok(z(narrow.body, '.sidebar-scrim') > pages, 'el telón del cajón queda debajo del Mercado o del Panel')
  assert.ok(z(narrow.body, '.sidebar') > z(narrow.body, '.sidebar-scrim'), 'el cajón queda debajo de su propio telón')
  assert.ok(z(css, '.overlay.above-pages') > pages, '«Colecciones» se abre desde el cajón con una página entera en pantalla: su telón tiene que ir encima')
})

/* EN EL TELÉFONO, TOCAR UNA PÍLDORA DEL SELECTOR NO DEJA EL RECUADRO DEL NAVEGADOR (2026-12-10).
   Angel: «cuando cambio de colección aparece un recuadro azul en teléfono, horrible». Es el
   resaltado de toque de Android, y NO SE VE EN UN ESCRITORIO ni en las capturas de un navegador
   sin pantalla: si alguien saca la regla, lo único que lo dice es esto. */
test('las píldoras del selector de álbum no llevan el resaltado de toque del teléfono, ni se selecciona su texto al mantener apretado', () => {
  const pill = declarations(outsideMedia(read('styles.css')), '.album-pill').join(';')
  assert.match(pill, /-webkit-tap-highlight-color:\s*transparent/, 'vuelve el recuadro azul de Android al tocar una píldora')
  assert.match(pill, /(?:^|[;\s])user-select:\s*none/, 'mantener apretada una píldora selecciona su texto')
  assert.match(pill, /-webkit-touch-callout:\s*none/, 'mantener apretada una píldora abre el menú de iOS')
})

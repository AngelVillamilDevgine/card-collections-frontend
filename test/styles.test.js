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
 * `.panel-page`, `.panel-*`, `.devices-*`, `body:has(...)`), o su primera
 * clase no puede existir en `styles.css`. (`.periods` estuvo en esa lista hasta el
 * 2026-12-10: el filtro de período es hoy el selector de toda la app, `Segmented`.) */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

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

const SCOPED = /^(\.stats\b|\.panel-page\b|\.panel-|\.devices-|body:has\()/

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

/* EL MARCO DE TODAS LAS PANTALLAS ES UNO (2026-12-10). Angel: «hay algo raro entre cada
   pantalla, el ancho cambia (…) cuando voy del inicio, al mercado, al panel queda todo
   diferente». Había tres anchos y dos canaletas —1120 y 24 el inicio, 920 y 16 el Mercado,
   760 y 16 el Panel—, cada uno escrito en la hoja de su pantalla y repetido como prop de su
   barra de arriba; este test ataba cada par. Hoy hay DOS variables (`--page-width`,
   `--page-gutter`) y UNA regla que las usa, para la barra de arriba y para el cuerpo de las
   tres. Lo que lo rompería sin avisar es que una pantalla vuelva a tener el suyo: una segunda
   regla con un ancho máximo o una canaleta para alguna de esas cajas, o una barra que reciba
   un ancho. */
const declarations = (css, selector) =>
  [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1].split(',').some((s) => s.trim() === selector))
    .map((m) => m[2])
const rulesOf = (css) =>
  [...withoutComments(css).matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].split(',').map((s) => s.trim()), body: m[2] }))

const FRAME = ['.sheet', '.column', '.page-body', '.topbar-inner']
/* Las cajas del marco, y los nombres que tuvieron los cuerpos del Mercado y del Panel. */
const FRAME_BOX = /(\.sheet|\.column|\.page-body|\.topbar-inner|\.market-body|\.panel-body)(\[[^\]]*\])?$/
/* La barra de abajo del teléfono va de borde a borde: es la única que se sale, a propósito. */
const OUT_OF_FRAME = ['.toolbar .column']

test('el ancho y la canaleta del contenido están UNA vez: los usan la barra de arriba y el cuerpo de las tres pantallas, y nadie más les pone los suyos', () => {
  const css = read('styles.css')
  const root = declarations(outsideMedia(css), ':root')[0] ?? ''
  assert.match(root, /--page-width:\s*1120px/, 'el ancho de la app es el del inicio: lo eligió Angel')
  assert.match(root, /--page-gutter:\s*24px/, 'falta la canaleta')
  /* En el teléfono la canaleta baja, y el corte es el de la barra de abajo. */
  const blocks = mediaBlocks(css)
  const phone = blocks.filter((b) => /--page-gutter:/.test(b.body))
  assert.equal(phone.length, 1, 'la canaleta cambia en UN solo bloque')
  assert.match(phone[0].body, /:root\s*\{\s*--page-gutter:\s*16px/, 'en el teléfono la canaleta es 16')
  const bottomBar = blocks.find((b) => /\.toolbar\s*\{[^}]*position:\s*fixed/.test(b.body))
  assert.equal(phone[0].query, bottomBar?.query, 'y ese corte es el de la barra de abajo')
  assert.equal((withoutComments(css).match(/--page-width:/g) ?? []).length, 1, 'el ancho se define una sola vez, para todos los anchos')

  /* UNA regla, con las cuatro cajas. */
  const frame = rulesOf(css).filter((r) => /var\(--page-width\)/.test(r.body))
  assert.equal(frame.length, 1, 'el marco tiene que estar en UNA sola regla')
  assert.deepEqual([...frame[0].selectors].sort(), [...FRAME].sort(), 'las cajas del marco')
  assert.match(frame[0].body, /max-width:\s*var\(--page-width\)/)
  assert.match(frame[0].body, /padding-inline:\s*var\(--page-gutter\)/)
  assert.match(frame[0].body, /margin:\s*0 auto/)

  /* Y ninguna otra regla, en ninguna de las tres hojas, le pone ancho o canaleta a una de
     esas cajas (ni a los cuerpos con el nombre de antes). */
  for (const sheet of ['styles.css', 'market.css', 'dashboard.css']) {
    for (const rule of rulesOf(read(sheet))) {
      if (rule === frame[0] || /var\(--page-width\)/.test(rule.body)) continue
      for (const selector of rule.selectors) {
        if (!FRAME_BOX.test(selector) || OUT_OF_FRAME.includes(selector)) continue
        assert.doesNotMatch(rule.body, /max-width|padding-inline|padding-left|padding-right|(?:^|[;\s])padding:|(?:^|[;\s])margin:/,
          `${sheet}: «${selector}» le pone su propio ancho o su propia canaleta a una caja del marco`)
      }
    }
  }
  assert.ok(rulesOf(css).some((r) => r.selectors.includes('.toolbar .column') && /max-width:\s*none/.test(r.body)), 'no leí la excepción de la barra de abajo: ¿cambió?')

  /* La barra de arriba no recibe ningún ancho, y los cuerpos del Mercado y del Panel son
     `.page-body` adentro de `.page-scroll`, en una `.full-page`. */
  assert.doesNotMatch(withoutJsComments(read('TopBar.jsx')), /\bwidth\b|\bgutter\b|--topbar-/, 'TopBar volvió a recibir un ancho')
  for (const file of ['App.jsx', 'Market.jsx', 'Dashboard.jsx']) {
    const source = withoutJsComments(read(file))
    for (const tag of topBarProps(source)) assert.doesNotMatch(tag, /\b(width|gutter)=/, `${file}: una <TopBar> volvió a recibir su ancho`)
    const pages = (source.match(/full-page/g) ?? []).length
    assert.ok(pages >= 1, `${file}: no encontré su página entera`)
    assert.equal((source.match(/className="page-scroll\b/g) ?? []).length, pages, `${file}: cada página entera lleva su \`.page-scroll\``)
    assert.equal((source.match(/className="page-body\b/g) ?? []).length, pages, `${file}: y adentro, su \`.page-body\``)
  }
  /* La cáscara de la página entera está una vez, en la hoja principal. */
  assert.match(ruleIn(outsideMedia(css), '.full-page'), /position:\s*fixed/, 'la cáscara de las páginas enteras vive en styles.css')
  assert.match(ruleIn(outsideMedia(css), '.page-scroll'), /scrollbar-gutter:\s*stable/, 'lo que scrollea reserva el lugar de la barra de scroll, como la barra de arriba')
  for (const sheet of ['market.css', 'dashboard.css']) {
    const again = rulesOf(read(sheet)).filter((r) => r.selectors.some((s) => /^\.(market|panel)-(page|scroll)$/.test(s)) && /position:\s*fixed|overflow-y:\s*auto/.test(r.body))
    assert.deepEqual(again.map((r) => r.selectors.join(', ')), [], `${sheet} volvió a armar su propia cáscara de página`)
  }
})

/* EL ENCABEZADO DE CADA PANTALLA ES UN COMPONENTE, `PageHead` (2026-12-10). Angel: «siento que
   podría haber un poco más en común en el header de cada página de la app», y al preguntarle
   por el inicio: «unificá el componente, y que no se renderice si no hay dato; la aplicación
   tiene que parecer hecha por un mismo diseñador». Hasta ese día el Mercado y el Panel
   escribían a mano el enlace de volver y el renglón del título, y el inicio tenía otra cosa.
   Lo que no puede volver: una pantalla que arme el suyo, o dos dibujos de botón de encabezado. */
const HEAD_CLASSES = ['page-head', 'page-head-row', 'page-title', 'page-title-icon', 'page-title-text', 'page-tag', 'page-actions', 'page-head-holo', 'back-link']
test('el encabezado de cada pantalla es PageHead: nadie más escribe sus clases, y el botón de encabezado es uno', () => {
  const head = withoutJsComments(read('PageHead.jsx'))
  for (const name of HEAD_CLASSES) assert.match(head, new RegExp(`["' ]${name}["' ]`), `PageHead no dibuja «${name}»`)
  assert.match(head, /return null/, 'sin nada que mostrar, PageHead no dibuja nada')
  const files = readdirSync(new URL('../src/', import.meta.url)).filter((name) => name.endsWith('.jsx') && name !== 'PageHead.jsx')
  assert.ok(files.length > 15, 'no leí los archivos de la app')
  for (const file of files) {
    const source = withoutJsComments(read(file))
    const classes = [...source.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap((m) => (m[1] ?? m[2]).split(/[\s${}?:']+/))
    const own = HEAD_CLASSES.filter((name) => classes.includes(name))
    assert.deepEqual(own, [], `${file} arma a mano un pedazo del encabezado (${own.join(', ')}): va por <PageHead>`)
  }
  /* Las tres pantallas lo usan, y la cáscara del panel también (son dos en App.jsx). */
  const uses = (file) => (withoutJsComments(read(file)).match(/<PageHead\b/g) ?? []).length
  assert.equal(uses('App.jsx'), 2, 'App.jsx: el inicio y la cáscara del panel')
  assert.equal(uses('Market.jsx'), 1)
  assert.equal(uses('Dashboard.jsx'), 1)
  /* EL INICIO TIENE TÍTULO, como las otras. Unas horas no tuvo: en su lugar iba el selector de
     álbum (`lead`), y Angel: «el home quedó raro, ¿le podés agregar el título de Inicio?».
     El selector va debajo del encabezado —sin caja propia: el riel trae su aire—, y PageHead
     ya no acepta nada en el lugar del título. */
  const app = withoutJsComments(read('App.jsx'))
  const home = tagProps(app, 'PageHead')[0]
  assert.match(home, /\btitle="Inicio"/, 'el encabezado del inicio dice «Inicio»')
  assert.match(home, /\bicon="home"/, 'y lleva la casita del menú')
  assert.doesNotMatch(head, /\blead\b|page-lead/, 'PageHead volvió a aceptar algo en el lugar del título')
  const switchAt = app.search(/^\s*\{albumSwitch\}\s*$/m)
  assert.ok(switchAt > 0, 'el selector de álbum va suelto, en su renglón, debajo del encabezado')
  assert.ok(switchAt > app.indexOf('<PageHead') && switchAt < app.indexOf('className="progress"'), 'el selector va entre el encabezado y el avance')

  /* El renglón mide lo mismo haya o no botones, y envuelve: por eso no hay cortes por pantalla. */
  const css = read('styles.css')
  const outside = outsideMedia(css)
  assert.match(ruleIn(outside, '.page-head-row'), /min-height:\s*40px/)
  assert.match(ruleIn(outside, '.page-head-row'), /flex-wrap:\s*wrap/)
  assert.match(ruleIn(outside, '.page-head'), /margin:\s*0 0 16px/)
  /* EL INICIO TIENE UNA SOLA FORMA: nada lo reordena por ancho. Hubo tres, armadas con
     `order` y `display: contents` sobre un mismo JSX. */
  const reordered = rulesOf(css).filter((r) => r.selectors.some((s) => /\.(masthead|page-head|page-lead|page-actions|progress|tally)\b/.test(s)) && /(?:^|[;\s])order:|display:\s*contents/.test(r.body))
  assert.deepEqual(reordered.map((r) => r.selectors.join(', ')), [], 'el encabezado del inicio volvió a reordenarse por ancho')
  assert.doesNotMatch(ruleIn(outside, '.masthead'), /background|border/, 'el encabezado del inicio va sobre el papel, como el de las otras pantallas')

  /* UN botón de encabezado: `.page-action`, y `primary` el lleno. Los dos de antes no existen. */
  assert.match(ruleIn(outside, '.page-action'), /min-height:\s*36px/)
  assert.ok(declarations(outside, '.page-action.primary').length === 1, 'falta el botón lleno')
  for (const sheet of ['styles.css', 'market.css', 'dashboard.css'])
    assert.doesNotMatch(withoutComments(read(sheet)), /\.add-number\b|\.market-create\s*[{,:]|\.market-enter\b/, `${sheet}: quedó uno de los botones de encabezado de antes`)
  for (const file of ['App.jsx', 'Market.jsx']) {
    const source = withoutJsComments(read(file))
    assert.match(source, /className=(?:"|\{`)page-action\b/, `${file}: sus botones de encabezado son \`page-action\``)
    assert.doesNotMatch(source, /className=(?:"|\{`)(add-number|market-create)(?![\w-])/, `${file}: quedó un botón con la clase de antes`)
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
const ALMOST = ['«te falta N»', '.toolbar .almost', '.progress .almost']
const EXPORT = ['«Exportar»', '.page-actions .export-here', '.toolbar .share']

test('lo que se dibuja dos veces se enciende una sola vez: «te falta N» con el corte de la barra lateral y «Exportar» con el de la barra de abajo; el selector de álbum se dibuja una vez', () => {
  const app = read('App.jsx')
  assert.equal(app.match(/\{albumSwitch\}/g)?.length, 1, 'App.jsx tiene que dibujar el selector de álbum UNA vez, en el encabezado')
  assert.equal(app.match(/\{almostButton\}/g)?.length, 2, 'App.jsx tiene que dibujar «te falta N» en dos lugares: el encabezado y la franja de los filtros')
  assert.equal(app.match(/className=\{`page-action export-here\b/g)?.length, 1, 'falta el «Exportar» que va con los otros botones')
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

  const wide = blocks.filter((b) => /\.page-actions \.export-here\s*\{/.test(b.body))
  assert.equal(wide.length, 1, '«Exportar» se enciende junto a los otros botones en UN solo bloque')
  pairIn(wide[0], EXPORT)
  const exportCut = minWidth(wide[0])
  assert.ok(exportCut > 0, `el bloque de «Exportar» tiene que ser un (min-width), y es «${wide[0].query}»`)
  const bottomBar = blocks.find((b) => /\.toolbar\s*\{[^}]*position:\s*fixed/.test(b.body))
  assert.equal(bottomBar?.query, `(max-width: ${exportCut - 1}px)`, 'el corte de «Exportar» es el de la barra de abajo: donde hay barra de abajo es un lugar de ella, y donde no, un botón con nombre')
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
const topBarProps = (source) => tagProps(source, 'TopBar')
/* Lo mismo para cualquier componente: lo usa también el test de `<PageHead>`. */
function tagProps(source, name) {
  const out = []
  for (const m of source.matchAll(new RegExp(`<${name}\\b`, 'g'))) {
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
    assert.match(source, /<PageHead\b/, `${file}: no encontré el encabezado de la pantalla, que es donde va su título`)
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
  assert.match(ruleIn(outside, '.topbar-inner'), /padding-block:\s*16px/, 'la barra mide 72 px: 16 de aire arriba y abajo')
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
  /* La cáscara de las páginas enteras es una, en la hoja principal (`.full-page`). */
  const pages = z(outsideMedia(read('styles.css')), '.full-page')
  assert.ok(pages > 0, 'no leí el z-index de las páginas enteras')
  assert.ok(z(narrow.body, '.sidebar-scrim') > pages, 'el telón del cajón queda debajo del Mercado o del Panel')
  assert.ok(z(narrow.body, '.sidebar') > z(narrow.body, '.sidebar-scrim'), 'el cajón queda debajo de su propio telón')
  assert.ok(z(css, '.overlay.above-pages') > pages, '«Colecciones» se abre desde el cajón con una página entera en pantalla: su telón tiene que ir encima')
})

/* EN EL TELÉFONO, TOCAR UNA PÍLDORA DEL SELECTOR NO DEJA EL RECUADRO DEL NAVEGADOR (2026-12-10).
   Angel: «cuando cambio de colección aparece un recuadro azul en teléfono, horrible». Es el
   resaltado de toque de Android, y NO SE VE EN UN ESCRITORIO ni en las capturas de un navegador
   sin pantalla: si alguien saca la regla, lo único que lo dice es esto. */
test('los segmentos del selector de vista no llevan el resaltado de toque del teléfono, ni se selecciona su texto al mantener apretado', () => {
  const pill = declarations(outsideMedia(read('styles.css')), '.segment').join(';')
  assert.match(pill, /-webkit-tap-highlight-color:\s*transparent/, 'vuelve el recuadro azul de Android al tocar una píldora')
  assert.match(pill, /(?:^|[;\s])user-select:\s*none/, 'mantener apretada una píldora selecciona su texto')
  assert.match(pill, /-webkit-touch-callout:\s*none/, 'mantener apretada una píldora abre el menú de iOS')
})

/* LA CINTA Y EL DIBUJO SON DEL ENCABEZADO DE TODAS LAS PANTALLAS (2026-12-10). Angel: «me gusta
   que el panel tiene un título que dice los números y abajo una línea, esa línea la podrías poner
   en el componente del título así se ve en mercado y las otras pages también, y estaría bueno que
   el mismo ícono que tiene una sección en la navbar, por ejemplo el kiosquito en Mercado, esté
   también a la izquierda del título». Lo que no puede volver sin que nadie lo decida: la cinta
   como una opción que una pantalla puede no pedir, un título sin dibujo, o un dibujo «parecido»
   al del menú en vez del mismo. */
const SCREEN_ICONS = ['home', 'market', 'panel', 'users', 'buttons']
test('la cinta cierra el encabezado de todas las pantallas, y el título lleva EL MISMO dibujo con el que se ofrece esa pantalla', () => {
  const head = withoutJsComments(read('PageHead.jsx'))
  /* La cinta no es una opción de quien usa el componente, y se dibuja sin condición. */
  assert.doesNotMatch(head, /\bholo\s*[=,}&?]/, 'la cinta volvió a ser una opción de PageHead')
  const ribbon = head.split('\n').filter((line) => line.includes('page-head-holo'))
  assert.equal(ribbon.length, 1, 'PageHead dibuja la cinta en UN lugar')
  assert.doesNotMatch(ribbon[0], /&&/, 'la cinta se dibuja siempre que el encabezado dibuje algo')
  /* El dibujo se pide por NOMBRE al mismo lugar que lo pide el menú. */
  assert.match(head, /import \{ SectionIcon \} from '\.\/Sidebar'/)
  assert.match(head, /<SectionIcon section=\{icon\}/, 'el dibujo del título sale de SectionIcon')
  const side = withoutJsComments(read('Sidebar.jsx'))
  for (const section of ['home', 'market', 'panel'])
    assert.match(side, new RegExp(`<SectionIcon section="${section}" />`), `el menú no dibuja «${section}» con SectionIcon`)
  const menu = side.slice(side.indexOf('export default function Sidebar'))
  assert.ok(menu.length > 500, 'no leí el menú')
  assert.doesNotMatch(menu.replace('<Icon name="collections" />', ''), /<Icon\b|<MarketIcon\b/, 'un ítem de pantalla del menú volvió a dibujar su ícono por afuera de SectionIcon')
  const known = new Set(['market', ...[...side.matchAll(/^  (\w+): \(/gm)].map((m) => m[1])])
  for (const name of SCREEN_ICONS) assert.ok(known.has(name), `no existe el dibujo «${name}»`)

  /* Cada <PageHead> dice su dibujo, y ninguno pide ni apaga la cinta. */
  const named = []
  for (const file of ['App.jsx', 'Market.jsx', 'Dashboard.jsx']) {
    const source = withoutJsComments(read(file))
    const heads = tagProps(source, 'PageHead')
    assert.equal(heads.length, source.match(/<PageHead\b/g)?.length, `${file}: no leí todos sus <PageHead>`)
    for (const tag of heads) {
      assert.doesNotMatch(tag, /\bholo\b/, `${file}: un <PageHead> volvió a pedir la cinta: va siempre`)
      assert.match(tag, /\bicon=/, `${file}: hay un <PageHead> sin el dibujo de su pantalla (\`icon\`)`)
      const literal = tag.match(/\bicon="([^"]+)"/)
      if (literal) named.push(literal[1])
    }
    for (const m of source.matchAll(/<Door\b[^>]*\bicon="([^"]+)"/g)) named.push(m[1])
  }
  assert.ok(named.length >= 4, 'no leí los dibujos que piden las pantallas')
  for (const name of named) assert.ok(SCREEN_ICONS.includes(name), `«${name}» no es el dibujo de ninguna pantalla`)
  /* Las vistas del Panel: el dibujo del título es el de su puerta, y lo sabe también la cáscara
     de carga (por eso el mapa vive en App.jsx, al lado de los títulos). */
  const app = withoutJsComments(read('App.jsx'))
  assert.match(app, /const PANEL_ICONS = \{ numbers: 'panel', users: 'users', buttons: 'buttons' \}/)
  assert.equal(app.match(/icon=\{PANEL_ICONS\[panelView\]\}/g)?.length, 2, 'la cáscara de carga y el panel reciben el mismo dibujo')
  const panel = withoutJsComments(read('Dashboard.jsx'))
  assert.match(panel, /<Door name="Usuarios" icon="users"/)
  assert.match(panel, /<Door name="Botones" icon="buttons"/)
  assert.match(panel, /icon=\{icon \?\? 'panel'\}/)

  /* El cuadro del dibujo: 40 px (el alto del renglón), con los colores del ítem ELEGIDO del menú. */
  const outside = outsideMedia(read('styles.css'))
  const chip = ruleIn(outside, '.page-title-icon'), active = ruleIn(outside, '.sidebar-item.active')
  assert.match(chip, /width:\s*40px/)
  assert.match(chip, /height:\s*40px/)
  const paint = (rule) => [rule.match(/background:\s*([^;]+)/)?.[1].trim(), rule.match(/(?:^|[;\s])color:\s*([^;]+)/)?.[1].trim()]
  assert.ok(paint(chip)[0] && paint(chip)[1], 'no leí los colores del cuadro')
  assert.deepEqual(paint(chip), paint(active), 'el cuadro del dibujo lleva los colores del ítem elegido del menú')
  assert.match(ruleIn(outside, '.page-head-holo'), /height:\s*3px/)
  /* La etiqueta baja debajo del NOMBRE, no del dibujo: van en su caja. */
  assert.match(ruleIn(outside, '.page-title-text'), /flex-wrap:\s*wrap/)
  assert.doesNotMatch(ruleIn(outside, '.page-title'), /flex-wrap/)
})

/* EL TÍTULO DE UNA PANTALLA NO LLEVA RECUADRO (2026-12-15). Angel, con una captura del título
   «Mercado» adentro de un recuadro naranja: «por ahí se me selecciona esto que parece el aria
   label». El título recibe el foco al cambiar de vista —es lo que le anuncia el cambio a un lector
   de pantalla— y la hoja le dibujaba un aro con `:focus-visible`. El navegador decide que un foco
   puesto por código «se ve» cuando lo último que hizo la persona no fue un click: medido, salía al
   cargar la página ya en el Mercado (un enlace, un F5) y al volver con Escape, y con el mouse no.
   NO ES UN CONTROL —no se llega con Tab ni hace nada—, así que no lleva aro: el título de «no
   hay conexión» ya estaba así. */
test('el título de una pantalla recibe el foco sólo para el lector: no es un control y no lleva recuadro', () => {
  const css = ['styles.css', 'market.css', 'dashboard.css'].map((file) => withoutComments(read(file))).join('\n')
  /* Ninguna hoja le dibuja nada al título enfocado: ni con `:focus`, ni con `:focus-visible`. */
  const focused = [...css.matchAll(/([^{}]*\.page-title(?![\w-])[^{}]*:focus[^{}]*)\{([^}]*)\}/g)]
  for (const [, selector, body] of focused)
    assert.match(body, /^\s*outline:\s*none;\s*$/, `«${selector.trim()}» le dibuja algo al título enfocado`)
  /* Y el aro por omisión del navegador queda apagado (sin esta regla lo pone él). */
  assert.deepEqual(focused.map(([, selector]) => selector.trim()), ['.page-title:focus'])
  assert.match(css, /\.trouble h1:focus\s*\{\s*outline:\s*none;\s*\}/)
  /* No se llega con Tab: el foco lo pone el código (`tabIndex` -1, nunca 0). */
  const head = read('PageHead.jsx')
  assert.match(head, /<Title className="page-title" tabIndex=\{titleRef \? -1 : undefined\} ref=\{titleRef\}>/)
  assert.doesNotMatch(head, /tabIndex=\{0\}|tabIndex="0"/)
})

/* EL SELECTOR DE VISTA ES UNO (2026-12-10). Angel: «en el inicio hay un selector de colecciones
   y en el mercado un selector de "Todas, Mías, Por aprobar", son en esencia lo mismo pero
   diferentes visualmente; definí una visual unificada para ese componente así se vuelve
   reutilizable y eliminamos código duplicado». Eran tres —el riel de álbumes del inicio, las
   pestañas del Mercado y las píldoras de período del Panel—, cada uno con su marcado y sus
   reglas. Hoy es `Segmented`, con sus estilos en la hoja principal. Lo que no puede volver sin
   que nadie lo decida: una pantalla que arme el suyo a mano, una hoja de sección que lo pinte a
   su manera, o la pastilla ubicada con `transform` (el bug del teléfono que se ensanchaba y no
   volvía). */
const SEGMENT_CLASSES = ['segmented', 'segment', 'segment-label', 'segment-long', 'segment-short', 'segment-note']
const OLD_SWITCH_CLASSES = ['album-switch', 'album-pill', 'album-name', 'album-long', 'album-short', 'album-tally', 'album-bar', 'market-tabs', 'market-tab', 'periods']
test('el selector de vista es UNO (Segmented): lo usan el inicio, el Mercado y el Panel, nadie más escribe sus clases y ninguna hoja de sección lo pinta a su manera', () => {
  const component = withoutJsComments(read('Segmented.jsx'))
  for (const name of SEGMENT_CLASSES) assert.match(component, new RegExp(`["'\` ]${name}["'\`$ ]`), `Segmented no dibuja «${name}»`)
  assert.match(component, /role="group"/, 'el riel es un grupo con su nombre')
  assert.match(component, /aria-label=\{label\}/)
  assert.match(component, /aria-pressed=\{option\.id === value\}/, 'cuál está puesto se dice con aria-pressed')
  /* Las dos variables que ubican la pastilla: cuántos son y cuál está puesto. */
  assert.match(component, /'--segments': options\.length/)
  assert.match(component, /'--segment': index/)
  assert.doesNotMatch(component, /getBoundingClientRect|offsetWidth|offsetLeft|useLayoutEffect|ResizeObserver/, 'la pastilla se ubica con la hoja: nada se mide con JavaScript')

  /* Nadie más arma uno a mano, ni con las clases nuevas ni con las de los tres de antes. */
  const files = readdirSync(new URL('../src/', import.meta.url)).filter((name) => name.endsWith('.jsx') && name !== 'Segmented.jsx')
  assert.ok(files.length > 15, 'no leí los archivos de la app')
  for (const file of files) {
    const source = withoutJsComments(read(file))
    const classes = [...source.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap((m) => (m[1] ?? m[2]).split(/[\s${}?:']+/))
    const own = [...SEGMENT_CLASSES, ...OLD_SWITCH_CLASSES].filter((name) => classes.includes(name))
    assert.deepEqual(own, [], `${file} arma a mano un selector de vista (${own.join(', ')}): va por <Segmented>`)
  }
  const uses = (file) => (withoutJsComments(read(file)).match(/<Segmented\b/g) ?? []).length
  assert.equal(uses('App.jsx'), 1, 'App.jsx: las colecciones del inicio')
  assert.equal(uses('Market.jsx'), 1, 'Market.jsx: las pestañas')
  assert.equal(uses('Dashboard.jsx'), 1, 'Dashboard.jsx: los períodos')

  /* Los estilos están UNA vez, en la hoja principal. Las hojas de las secciones no lo nombran
     (ni colgado de una clase suya: `.panel-page .segment` pasaría el test de prefijos) y en
     ninguna quedan las reglas de los tres de antes. */
  const css = read('styles.css')
  for (const sheet of ['market.css', 'dashboard.css'])
    assert.doesNotMatch(withoutComments(read(sheet)), /\.segment/, `${sheet} le pone sus propios estilos al selector de vista`)
  for (const sheet of ['styles.css', 'market.css', 'dashboard.css']) {
    const left = OLD_SWITCH_CLASSES.filter((name) => new RegExp(`\\.${name}(?![\\w-])`).test(withoutComments(read(sheet))))
    assert.deepEqual(left, [], `${sheet}: quedaron reglas de un selector de antes (${left.join(', ')})`)
  }

  const outside = outsideMedia(css)
  const rail = ruleIn(outside, '.segmented')
  assert.match(rail, /display:\s*grid/)
  assert.match(rail, /grid-auto-columns:\s*minmax\(0,\s*1fr\)/, 'los segmentos miden todos lo mismo: si no, la pastilla no cae donde termina el de al lado')
  assert.match(rail, /margin:\s*0 0 16px/, 'el riel trae su aire de abajo: no necesita una caja alrededor')
  /* LA PASTILLA VA CON left Y width SOBRE EL RIEL, NUNCA CON transform. */
  const pill = ruleIn(outside, '.segmented::before')
  assert.match(pill, /left:\s*calc\([^;]*var\(--segment,[^;]*var\(--segments,/, 'la pastilla se ubica contando segmentos')
  assert.match(pill, /width:\s*calc\([^;]*var\(--segments,/)
  assert.doesNotMatch(pill, /transform/, 'la pastilla volvió a ubicarse con transform: al cambiar la cantidad de segmentos desborda la pantalla del teléfono')
  assert.match(pill, /transition:\s*left[^;]*,\s*width/, 'la pastilla viaja: no aparece del otro lado')
  assert.ok(mediaBlocks(css).some((b) => /prefers-reduced-motion/.test(b.query) && /\.segmented::before\s*\{\s*transition:\s*none/.test(b.body)), 'con «reducir movimiento» la pastilla se queda quieta')
  /* El elegido sale de aria-pressed (una sola verdad), y un segmento mide lo mismo con un
     renglón que con dos. */
  assert.equal(declarations(outside, '.segment[aria-pressed="true"]').length, 1, 'falta el color del elegido')
  assert.doesNotMatch(withoutComments(css), /\.segment\.active\b/, 'el elegido volvió a marcarse con una clase además de aria-pressed')
  assert.match(ruleIn(outside, '.segment'), /min-height:\s*40px/)
  /* En el teléfono ocupa el ancho, y el corte es el de la barra de abajo. */
  const blocks = mediaBlocks(css)
  const bottomBar = blocks.find((b) => /\.toolbar\s*\{[^}]*position:\s*fixed/.test(b.body))
  const wide = blocks.filter((b) => /\.segmented\s*\{\s*width:\s*auto/.test(b.body))
  assert.equal(wide.length, 1, 'el riel ocupa el ancho en UN bloque')
  assert.equal(wide[0].query, bottomBar?.query, 'y ese corte es el del teléfono (la barra de abajo)')
})

/* LA BARRA DE ABAJO DEL TELÉFONO: «MERCADO» VA ANTES DE «EXPORTAR», Y SIN RAYA (2026-12-14).
   Angel: «en la navbar hay como una línea gris entre exportar y mercado, cambiá esos dos items
   de lugar y sacá esa línea gris que tiene visualmente». El Mercado había entrado último y
   separado por una raya a su izquierda («es otra sección»); con el número de las cartas que te
   faltan pasó a ser un lugar que se mira seguido, y la raya se leía como un defecto. El orden es
   el del documento —no un order de la hoja—, para que Tab y el lector de pantalla vayan en el
   mismo orden que se ve. */
test('en la barra de abajo el Mercado va antes de Exportar, y ninguno de los dos lleva una raya al costado', () => {
  const app = withoutJsComments(read('App.jsx'))
  const market = app.indexOf('className={`to-market')
  const share = app.indexOf('className={`share')
  assert.ok(market > 0 && share > 0, 'no encontré los dos botones de la barra de abajo')
  assert.equal(app.split('className={`to-market').length, 2, 'el atajo al Mercado está más de una vez')
  assert.ok(market < share, '«Exportar» volvió a quedar antes que «Mercado» en la barra de abajo')
  for (const sheet of ['styles.css', 'market.css', 'dashboard.css']) {
    const places = [...withoutComments(read(sheet)).matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.(to-market|share)(?![\w-])/.test(m[1]))
    const lined = places.filter((m) => /border-(left|right|inline(-start|-end)?)\s*:\s*(?!0|none)/.test(m[2])).map((m) => m[1].trim())
    assert.deepEqual(lined, [], sheet + ': un lugar de la barra de abajo volvió a llevar una raya al costado')
    const reordered = places.filter((m) => /(^|[\s;])order\s*:/.test(m[2])).map((m) => m[1].trim())
    assert.deepEqual(reordered, [], sheet + ': el orden de la barra de abajo se cambió en la hoja y no en el documento')
  }
})

/* LOS LUGARES DE LA BARRA DE ABAJO MIDEN TODOS LO MISMO, HAYA LOS FILTROS QUE HAYA. Los filtros
   van adentro de un contenedor y el Mercado y Exportar son sus hermanos, así que el contenedor
   tiene que pesar tanto como filtros lleve. Estuvo fijo en 4 —de cuando los filtros eran
   siempre cuatro—, y «Repetidas» sólo existe si hay alguna: con tres (toda cuenta nueva) cada
   filtro medía 91 px y el Mercado y Exportar 69, a 412. Apareció el 2026-12-14 midiendo la
   barra con tres cuentas, no con una. La cuenta la pone el componente, que es quien la sabe. */
test('los lugares de la barra de abajo reparten el ancho parejo: el contenedor de los filtros pesa lo que filtros lleva', () => {
  const app = withoutJsComments(read('App.jsx'))
  assert.match(app, /<div className="filters" style=\{\{ '--filters': visibleFilters\.length \}\}>/, 'el contenedor de los filtros no dice cuántos lleva')
  const css = read('styles.css')
  const phone = mediaBlocks(css).find((b) => /\.toolbar\s*\{[^}]*position:\s*fixed/.test(b.body))
  assert.ok(phone, 'no encontré el bloque del teléfono (la barra de abajo)')
  assert.match(ruleIn(phone.body, '.toolbar .filters'), /flex:\s*var\(--filters,\s*4\)\s+1\s+0/, 'el reparto volvió a estar fijo: con tres filtros los lugares quedan desparejos')
  /* Y cada lugar —filtro, Mercado o Exportar— crece desde cero, en partes iguales. */
  for (const place of ['.filter', '.toolbar .share', '.toolbar .to-market'])
    assert.ok(mediaBlocks(css).some((b) => /flex:\s*1\s+1\s+0/.test(ruleIn(b.body, place))), place + ' no reparte en partes iguales')
})

/* ABRIR UNA EXPANSIÓN NO MUEVE A LAS DE AL LADO (2026-12-22). Angel: «cuando despliego una
   expansión se hace muy violentamente, y al volver se ve el salto de línea que hace una box de
   expansión para volver al inline muy bruscamente». Medido cuadro por cuadro a 768 px (dos
   columnas): el despliegue ocupa la fila entera y la grilla acomodaba a las bandas en orden
   SIN volver atrás, así que la de al lado de la que se abría saltaba de golpe a la fila de
   abajo —y todas las que seguían cambiaban de columna— y al cerrar volvía igual de golpe. Con
   `grid-auto-flow: dense` cada banda ocupa el casillero que ya tenía (son todas del mismo
   tamaño: no se reordena nada) y el despliegue cae en la fila siguiente. Y el aire entre filas
   es margen de la banda y no `row-gap`: con gap, la fila del despliegue sumaba 10 px de golpe al
   nacer y los sacaba de golpe al desmontarse, después de que la animación ya había terminado. */
test('abrir una expansión deja a las bandas de al lado donde estaban y nada salta de golpe: la grilla va densa y sin gap entre filas', () => {
  const css = read('styles.css')
  const grid = declarations(outsideMedia(css), '.expansions').join(' ')
  assert.match(grid, /grid-auto-flow:\s*(row\s+)?dense/, 'sin `dense`, la banda de al lado de la abierta salta a la fila de abajo')
  assert.match(grid, /(^|[\s;])gap:\s*0\s+\d+px|row-gap:\s*0(px)?(\s|;|$)/, 'un row-gap mete un salto de 10 px al nacer y al morir el despliegue')
  assert.match(grid, /margin-bottom:\s*-10px/, 'la grilla descuenta el margen de la última fila de bandas')
  const band = declarations(outsideMedia(css), '.expansions .band').join(' ')
  assert.match(band, /margin-bottom:\s*10px/, 'el aire entre filas es margen de la banda')
  const unfold = declarations(outsideMedia(css), '.expansions .unfold').join(' ')
  assert.match(unfold, /margin-bottom:\s*40px/, 'el aire debajo de una grilla abierta son 40 px (eran 30 más los 10 del gap)')
  for (const name of ['unfold', 'refold']) {
    const frames = withoutComments(css).match(new RegExp('@keyframes\\s+' + name + '\\s*\\{([\\s\\S]*?)\\}\\s*\\}'))?.[1] ?? ''
    assert.match(frames, /margin-bottom:\s*40px/, `@keyframes ${name}: el margen de la animación no es el de la regla`)
    assert.match(frames, /margin-bottom:\s*0(px)?\s*[;}]/, `@keyframes ${name}: no arranca (o termina) en 0`)
  }
})

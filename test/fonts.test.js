/* LA TIPOGRAFÍA DE LA APP ES UNA SOLA FAMILIA, Chakra Petch, Y SALE DE NUESTRO PROPIO SITIO.
 *
 * La eligió Angel el 2026-12-15, mirándola puesta sobre capturas de la app. Hasta ese día el
 * texto usaba la tipografía de cada aparato y los títulos «Arial Black» cursiva, que en los
 * teléfonos no existe; y el Panel, una tercera (Anton, la de la landing).
 *
 * Lo que este archivo ata son contratos entre piezas que NO se pueden importar unas a otras
 * —la hoja de estilos, los archivos de `public/fonts/`, el canvas de la planilla, las cabeceras
 * de Pages— y que fallan todas en silencio: un nombre de archivo mal escrito no rompe nada,
 * simplemente la app se sigue viendo con la tipografía del sistema. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')
const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const SHEETS = ['src/styles.css', 'src/market.css', 'src/dashboard.css']
const FAMILY = 'Chakra Petch'

/* Los cuatro archivos, con su huella. Se guardan un año en el aparato de cada persona
   (`immutable`, más abajo), así que UN ARCHIVO NO SE CAMBIA EN SU LUGAR: si cambia el contenido,
   cambia el nombre. Por eso la huella está escrita. */
const FILES = {
  'chakra-petch-400.woff2': '7d75be85dd1627e27ec151e9a3701e661bc4f8c2a93611bdd92f3a05d6bbd942',
  'chakra-petch-600.woff2': 'a5888696e9eb1b4bbbecc8eb3922b8369f49d4bddb72263e033cbd17f399be76',
  'chakra-petch-700.woff2': 'ce5095dc1cb200aaa939e38067a0677018d10e9f26ec38cdcf1557ac524fc775',
  'chakra-petch-700-italic.woff2': 'b0a5a6e73cf5f8ac40dcacd3eaaac1808039ae1b0ca7b949044fd4e801f3f460',
}
/* Qué cara es cada archivo. */
const FACES = [
  { weight: '400', style: 'normal', file: 'chakra-petch-400.woff2' },
  { weight: '600', style: 'normal', file: 'chakra-petch-600.woff2' },
  { weight: '700', style: 'normal', file: 'chakra-petch-700.woff2' },
  { weight: '700', style: 'italic', file: 'chakra-petch-700-italic.woff2' },
]

/* Los bloques `@font-face` de una hoja, como objetos. */
function fontFaces(css) {
  return [...withoutComments(css).matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => {
    const prop = (name) => m[1].match(new RegExp(`${name}\\s*:\\s*([^;]+);`))?.[1].trim()
    return {
      family: prop('font-family')?.replace(/['"]/g, ''),
      weight: prop('font-weight'),
      style: prop('font-style'),
      display: prop('font-display'),
      src: prop('src'),
    }
  })
}
/* El cuerpo de la regla de un selector exacto (la primera que lo declara fuera de un @media). */
function ruleOf(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return withoutComments(css).match(new RegExp(`(?:^|[}\\n])\\s*${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? null
}

test('los cuatro archivos de la tipografía están en public/fonts, son woff2 y son los de siempre', () => {
  let total = 0
  for (const [name, sha] of Object.entries(FILES)) {
    const url = new URL(`public/fonts/${name}`, root)
    assert.ok(existsSync(url), `falta public/fonts/${name}`)
    const bytes = readFileSync(url)
    assert.equal(bytes.subarray(0, 4).toString('latin1'), 'wOF2', `${name} no es un woff2`)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha,
      `${name} cambió de contenido: se guarda un año en cada aparato, así que un archivo distinto va con OTRO nombre`)
    total += bytes.length
  }
  /* Y nada de más: un peso que nadie declara es un archivo que nadie baja, o peor, uno que sí. */
  const present = readdirSync(new URL('public/fonts/', root)).filter((n) => n.endsWith('.woff2')).sort()
  assert.deepEqual(present, Object.keys(FILES).sort())
  /* El techo de lo que pesa: la app entera viaja en unos 100 KB, y esto se le suma la primera vez. */
  assert.ok(total <= 45 * 1024, `las tipografías pesan ${Math.round(total / 1024)} KB: el techo son 45`)
  /* Es libre (OFL), y la licencia pide que viaje con los archivos. */
  assert.match(read('public/fonts/OFL.txt'), /Chakra Petch Project Authors[\s\S]*SIL Open Font License, Version 1\.1/)
})

test('la hoja de la app declara esas cuatro caras, y ninguna hoja declara otra', () => {
  const faces = fontFaces(read('src/styles.css'))
  assert.equal(faces.length, FACES.length, 'styles.css declara exactamente las cuatro caras')
  for (const want of FACES) {
    const face = faces.find((f) => f.weight === want.weight && f.style === want.style)
    assert.ok(face, `falta la cara ${want.weight} ${want.style}`)
    assert.equal(face.family, FAMILY)
    /* `swap`: el texto se ve en el acto con la tipografía del aparato y cambia cuando llega la
       nuestra. Con `block` quedaría invisible hasta tres segundos en una conexión mala. */
    assert.equal(face.display, 'swap', `la cara ${want.weight} ${want.style} va con font-display: swap`)
    /* Desde nuestro propio sitio (la política de seguridad no deja otra cosa) y con la ruta
       desde la raíz, igual que la Anton de la landing. */
    assert.equal(face.src, `url('/fonts/${want.file}') format('woff2')`)
  }
  /* La del Panel era la Anton de la landing: desde que toda la app es una sola familia, el
     Panel no declara ninguna (y la landing, que es otro documento, tiene la suya en línea). */
  for (const sheet of ['src/market.css', 'src/dashboard.css']) {
    assert.deepEqual(fontFaces(read(sheet)), [], `${sheet} no declara tipografías`)
  }
})

test('todo el texto sale de esa familia: no queda otra escrita en ninguna hoja', () => {
  const body = ruleOf(read('src/styles.css'), 'body')
  assert.match(body, /font-family:\s*"Chakra Petch",\s*system-ui,\s*-apple-system,\s*"Segoe UI",\s*Roboto,\s*sans-serif;/,
    'el cuerpo pide Chakra Petch y, detrás, la del aparato (es lo que se ve mientras la nuestra llega)')
  /* Los controles no heredan la tipografía solos: sin esto un botón o un campo salen con la
     del sistema, que es justo la mezcla que se quiso sacar. */
  assert.match(withoutComments(read('src/styles.css')), /\bbutton,\s*input,\s*select,\s*textarea\s*\{\s*font:\s*inherit;/)
  /* Las únicas dos familias escritas en las tres hojas: la del cuerpo y la de ancho fijo del
     texto que se exporta (una lista de números, que se lee en columnas). */
  const declared = SHEETS.flatMap((sheet) => [...withoutComments(read(sheet)).matchAll(/font-family\s*:\s*([^;}]+)/g)]
    .map((m) => `${sheet}: ${m[1].trim()}`))
    .filter((d) => !/@font-face/.test(d) && !d.endsWith(`: '${FAMILY}'`))
  assert.deepEqual(declared, [
    'src/styles.css: "Chakra Petch", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    'src/styles.css: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  ])
  /* Y ninguna hoja usa el atajo `font:` con una familia adentro (sólo `font: inherit`). */
  for (const sheet of SHEETS) {
    const shorthands = [...withoutComments(read(sheet)).matchAll(/[;{\s]font\s*:\s*([^;}]+)/g)].map((m) => m[1].trim())
    assert.deepEqual(shorthands.filter((v) => v !== 'inherit'), [], `${sheet}: el atajo font sólo hereda`)
  }
})

test('los títulos van en la negrita cursiva de la misma familia, sin una tipografía aparte', () => {
  /* Eran «Arial Black» cursiva: una familia que en Android y en iPhone no existe. */
  const titles = [
    ['src/styles.css', '.tally .large'],
    ['src/styles.css', '.band h2'],
    ['src/styles.css', '.dialog h3'],
    ['src/market.css', '.market-crop-box h2'],
  ]
  for (const [sheet, selector] of titles) {
    const rule = ruleOf(read(sheet), selector)
    assert.ok(rule, `${sheet} tiene la regla ${selector}`)
    assert.doesNotMatch(rule, /font-family/, `${selector} hereda la familia`)
    assert.match(rule, /font-style:\s*italic;/, `${selector} va en cursiva`)
    /* 700 escrito: es el único peso que tiene cursiva de verdad. Con otro, el navegador la
       inventa inclinando la letra derecha. */
    assert.match(rule, /font-weight:\s*700;/, `${selector} va en 700, que es el peso con cursiva propia`)
  }
})

test('la imagen de la planilla se dibuja con la misma tipografía, y la espera', () => {
  const src = read('src/ExportDialog.jsx')
  /* UNA constante para todo el canvas, con el mismo nombre de familia que declara la hoja. */
  assert.match(src, /const SHEET_FONT = '"Chakra Petch", system-ui, sans-serif'/)
  const assigned = [...src.matchAll(/\.font = (.+)/g)].map((m) => m[1].trim())
  assert.ok(assigned.length >= 8, 'el canvas elige su tipografía en cada texto')
  for (const value of assigned) {
    assert.match(value, /^`(?:\d00 )?\d+px \$\{SHEET_FONT\}`$/, `«${value}»: cada texto del canvas usa SHEET_FONT`)
  }
  /* Un canvas no espera a nadie: si el peso no bajó todavía, dibuja con la del sistema y MIDE con
     la del sistema, y la imagen sale distinta de la vista previa. Se piden los tres pesos que usa
     antes de dibujar. */
  const weights = new Set(assigned.map((v) => v.match(/^`(\d00) /)?.[1] ?? '400'))
  assert.deepEqual([...weights].sort(), ['400', '600', '700'])
  const loader = src.match(/function loadSheetFonts\(\) \{[\s\S]*?\n\}/)?.[0] ?? ''
  for (const weight of weights) assert.match(loader, new RegExp(`\\b${weight}\\b`), `loadSheetFonts pide el peso ${weight}`)
  assert.match(loader, /document\.fonts\.load\(/)
  /* Si no hay con qué esperar (un navegador viejo) o la carga falla, la imagen sale igual. */
  assert.match(loader, /catch/)
  const build = src.match(/async function buildSheetBlob\(table\) \{[\s\S]*?\n  \}/)?.[0] ?? ''
  assert.match(build, /await Promise\.all\(\[loadSheetImages\(table\.cols\), loadSheetFonts\(\)\]\)/,
    'buildSheetBlob espera las fotos y la tipografía antes de dibujar')
})

test('Pages guarda las tipografías un año, y la política de seguridad las deja pasar', () => {
  const headers = read('public/_headers')
  /* Sin esto Pages las sirve con cuatro horas de caché: pasado ese rato el navegador vuelve a
     preguntar por cada una antes de usarla, y mientras tanto la app se ve con la tipografía del
     aparato y cambia a la vista. Con `immutable` no pregunta. */
  const block = headers.match(/^\/fonts\/\*\n((?:[ \t]+.*\n|\n)+)/m)?.[1] ?? ''
  const lines = block.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  assert.deepEqual(lines, ['Cache-Control: public, max-age=31536000, immutable'])
  /* `font-src 'self'`: nuestro sitio y nada más. Por eso los archivos no pueden venir de Google. */
  assert.match(headers, /Content-Security-Policy:[^\n]*\bfont-src 'self';/)
})

test('lo que la tipografía nueva partía o cortaba, y cómo quedó', () => {
  /* Chakra Petch es más ancha que la tipografía de un teléfono. Se barrió la app entera en 16
     anchos, con la de antes y con la nueva, y esto es lo que hubo que acomodar. Cada regla dice
     qué se partía; sacarla lo repone. */
  const app = withoutComments(read('src/styles.css')), market = withoutComments(read('src/market.css'))
  /* «Crear cuenta», en el llamador del Mercado sin sesión, se partía en dos renglones a 320 px:
     los dos botones medían lo mismo. Hoy cada uno mide lo que pide su rótulo, y no se parte. */
  assert.match(market, /\.market-callout-actions \.market-button \{ flex: 1 1 auto; min-width: 0; white-space: nowrap; \}/)
  /* «Elegir otras expansiones», al pie del texto exportado, se partía a 412 px, que es el ancho
     del teléfono más común: las dos salidas de un diálogo se repartían mitad y mitad. */
  assert.match(app, /\.dialog \.exits \.cancel \{ width: auto; flex: 1 1 auto; margin-top: 12px; \}/)
  /* «Buen estado», en el paso 3 de la carga masiva, quedaba con «Buen» en un renglón y «estado»
     en el otro. */
  assert.match(app, /\.dialog \.bulk-big b \{ white-space: nowrap; \}/)
  /* «Buen estado», en el desplegable del formulario de publicar, se cortaba a 320 px: en las
     pantallas angostas el desplegable cede aire de los costados. */
  assert.match(market, /@media \(max-width: 360px\) \{\s*\.market-field select \{ padding-left: 10px; padding-right: 30px; background-position: right 8px center; \}\s*\}/)
})

test('la landing conserva su tipografía y no baja la de la app', () => {
  /* Lo pidió Angel el mismo día del cambio: «fijate que esto no rompa la landing». La landing es
     OTRO documento: no carga la hoja ni el código de la app, así que nada de lo de arriba la toca.
     Esto lo deja atado para el día en que alguien quiera «unificar». */
  const landing = read('index.html')
  assert.doesNotMatch(landing, /chakra|\/fonts\//i, 'la landing no nombra la tipografía de la app')
  assert.doesNotMatch(landing, /<link[^>]+rel="stylesheet"/, 'la landing no carga ninguna hoja: su CSS va en línea')
  assert.doesNotMatch(landing, /<script[^>]+type="module"/, 'la landing no carga el código de la app')
  /* Su Anton: declarada en línea, pedida por adelantado y servida desde su propia carpeta. */
  assert.match(landing, /@font-face\s*\{\s*font-family:\s*'Anton';\s*src:\s*url\('\/landing\/anton\.woff2'\) format\('woff2'\);/)
  assert.match(landing, /<link rel="preload" as="font" type="font\/woff2" href="\/landing\/anton\.woff2" crossorigin \/>/)
  assert.match(landing, /\.display\s*\{\s*font-family:\s*Anton, 'Arial Narrow', system-ui, sans-serif;/)
  assert.ok(existsSync(new URL('public/landing/anton.woff2', root)), 'el archivo de la Anton sigue en public/landing')
})

test('los dos cascarones de la app no piden las tipografías por adelantado', () => {
  /* PEDIRLAS POR ADELANTADO (`preload`) SE MIDIÓ Y NO VA. Con la red y el procesador frenados
     como siempre (300 ms, 700 kbps, CPU 6 veces más lenta, caché vacía, 13 corridas por rama,
     alternadas, el build servido comprimido como en Pages):

       sin tipografías      primer pintado 1168 ms · grilla 4007 ms
       como quedó (swap)                   1212 ms ·        4077 ms   (U = 71,5 y 61: no se distinguen)
       con preload                         1588 ms ·        4508 ms   (U = 0 y 20)
       preload, prioridad baja             1572 ms ·        4523 ms   (U = 0 y 16)

     Por adelantado compiten con la hoja de estilos, que es la que frena el primer pintado: llega
     470 ms más tarde. Es lo mismo que pasó al adelantar los pedidos de la API. Si alguien las
     suma, que sea midiendo de nuevo. */
  for (const page of ['login.html', 'collection.html']) {
    assert.doesNotMatch(read(page), /rel="preload"[^>]*fonts\//, `${page} no pide las tipografías por adelantado`)
  }
})

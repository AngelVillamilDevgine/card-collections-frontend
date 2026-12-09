/* EL TEMA CLARO Y EL OSCURO (2026-12-03). Lo que se ve se prueba con un navegador —el contraste
 * de todo el texto, pantalla por pantalla—; acá va lo que se rompe en silencio:
 *
 *   · los tintes que se calculan en JavaScript (las bandas, el «te falta N») salen del color
 *     de cada expansión, que viene del catálogo en caliente: si la cuenta deja de aclarar sobre
 *     la noche, hay bandas con el texto ilegible y ninguna captura de hoy lo muestra mañana;
 *   · una variable de color que existe en el claro y falta en el oscuro hereda la del claro:
 *     un texto oscuro sobre fondo oscuro, sólo en esa pieza;
 *   · `early.js` pone el tema antes de pintar con la clave escrita a mano (es un script
 *     clásico, no puede importar): si se separa de `theme.js`, el oscuro parpadea en claro. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tintOf, inkOn, contrastRatio } from '../src/color.js'
import { THEME_STORAGE_KEY, SURFACE, readTheme } from '../src/theme.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const catalogColors = ['expansiones.json', 'leyenda.json', 'serie-dorada.json', 'daima.json']
  .flatMap((file) => JSON.parse(read(`public/data/${file}`)).expansiones.map((e) => e.color))
  .filter(Boolean)

test('tintOf mezcla contra el blanco si no se le dice otra cosa, y contra la superficie del tema si se le dice', () => {
  assert.equal(tintOf('#000000', 0.5), '#808080')
  assert.equal(tintOf('#f4a11d', 0), '#ffffff')
  assert.equal(tintOf('#f4a11d', 1), '#f4a11d')
  assert.equal(tintOf('#f4a11d', 0, SURFACE.dark), SURFACE.dark)
  assert.equal(tintOf('#f4a11d', 1, SURFACE.dark), '#f4a11d')
  assert.equal(tintOf('#ffffff', 0.5, '#000000'), '#808080')
})

test('el texto de CADA banda del catálogo pasa 4.5 sobre su tinte, en el claro y en el oscuro', () => {
  assert.ok(catalogColors.length >= 25, 'no leyó los colores de los catálogos')
  for (const color of new Set(catalogColors)) {
    /* Las mismas cuentas que hace App.jsx: la banda (16%) y el «te falta N» (13%), con el
       refuerzo del oscuro. */
    for (const [theme, boost] of [['light', 1], ['dark', 1.5]]) {
      for (const strength of [0.16, 0.13]) {
        const tint = tintOf(color, strength * boost, SURFACE[theme])
        const ink = inkOn(color, tint)
        assert.ok(contrastRatio(ink, tint) >= 4.5, `${color} en ${theme}: ${ink} sobre ${tint} da ${contrastRatio(ink, tint).toFixed(2)}`)
      }
    }
  }
})

test('sobre la noche el texto se ACLARA: no puede quedar más oscuro que el color del que sale', () => {
  const tint = tintOf('#1b3a7a', 0.24, SURFACE.dark)
  const ink = inkOn('#1b3a7a', tint)
  assert.ok(contrastRatio(ink, '#000000') > contrastRatio('#1b3a7a', '#000000'), `quedó en ${ink}`)
})

test('el tema por omisión es el claro, y la superficie del oscuro es la de la hoja', () => {
  assert.equal(readTheme(), 'light') // en Node no hay localStorage: es «nunca eligió»
  const dark = read('src/styles.css').match(/:root\[data-theme="dark"\] \{([^}]*)\}/)?.[1] ?? ''
  assert.equal(dark.match(/--white:\s*(#[0-9a-f]{6})/)?.[1], SURFACE.dark, 'SURFACE.dark no es el --white del tema oscuro')
})

test('el tema oscuro redefine todas las variables de color del claro, y ninguna de más', () => {
  const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const names = (block) => [...block.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])
  const light = names(css.match(/(?:^|\n):root \{([^}]*)\}/)?.[1] ?? '')
  const dark = names(css.match(/:root\[data-theme="dark"\] \{([^}]*)\}/)?.[1] ?? '')
  assert.ok(light.length >= 30 && dark.length >= 30, 'no encontré los dos bloques de variables')
  /* Lo que no es un color del tema: una medida, y el naranja vivo de la barra de avance, que
     es el mismo en los dos. */
  const same = new Set(['--sticky-bar', '--orange'])
  assert.deepEqual(light.filter((n) => !same.has(n) && !dark.includes(n)), [], 'faltan en el oscuro')
  assert.deepEqual(dark.filter((n) => !light.includes(n)), [], 'el oscuro define variables que el claro no tiene')
})

test('early.js pone el tema con la MISMA clave que theme.js, y antes que nada', () => {
  const early = read('public/early.js')
  assert.ok(early.includes(`'${THEME_STORAGE_KEY}'`), `early.js no usa ${THEME_STORAGE_KEY}`)
  assert.ok(early.includes(`setAttribute('data-theme', 'dark')`), 'early.js no pone el atributo del tema')
  /* Contra el `addEventListener` y no contra la palabra: el comentario de arriba del archivo ya
     la nombra. */
  const listener = early.indexOf(`addEventListener('beforeinstallprompt'`)
  assert.ok(listener > 0 && early.indexOf(`'${THEME_STORAGE_KEY}'`) < listener, 'el tema va primero: es lo que evita el fogonazo')
  for (const page of ['login.html', 'collection.html']) {
    assert.ok(/<script[^>]*early\.js/.test(read(page)), `${page} no carga early.js`)
  }
})

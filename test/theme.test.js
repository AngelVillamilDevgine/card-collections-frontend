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
import { THEME_STORAGE_KEY, SURFACE, readTheme, revealRadius, revealTheme } from '../src/theme.js'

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
  /* Lo que no es un color del tema: las medidas (el alto de la franja pegajosa y el marco de
     las pantallas), y el naranja vivo de la barra de avance, que es el mismo en los dos. */
  const same = new Set(['--sticky-bar', '--page-width', '--page-gutter', '--orange'])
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

/* EL TEMA NUEVO SE ABRE EN CÍRCULO DESDE SU BOTÓN (2026-12-10). Angel: «el tema claro/oscuro
   transiciona muy rápido, si transicionara desde el ícono hacia el resto de la pantalla sería
   genial». Cómo se ve se prueba con un navegador; acá va lo que se rompe sin que se note:
     · que el círculo no llegue a la esquina más lejana (queda un gajo del tema viejo hasta que
       la transición termina de golpe);
     · que en un navegador sin transiciones de vista, o con «reducir movimiento», el tema NO
       cambie, o cambie dos veces;
     · que la clase que apaga las otras transiciones quede puesta para siempre. */
test('el círculo del cambio de tema llega a la esquina más lejana, esté donde esté el botón', () => {
  assert.equal(revealRadius(0, 0, 300, 400), 500)
  assert.equal(revealRadius(300, 400, 300, 400), 500)
  assert.equal(revealRadius(300, 0, 300, 400), 500)
  assert.equal(revealRadius(150, 200, 300, 400), 250)
  /* El botón, arriba a la derecha de un teléfono: la esquina lejana es la de abajo a la izquierda. */
  assert.equal(revealRadius(372, 36, 412, 900), Math.hypot(372, 864))
})

function fakeEnv({ api = true, reduced = false, skipped = false } = {}) {
  const seen = { started: 0, animations: [], log: [] }
  const root = {
    classList: { add: (c) => seen.log.push(`+${c}`), remove: (c) => seen.log.push(`-${c}`) },
    animate: (frames, options) => { seen.log.push('animate'); seen.animations.push({ frames, options }) },
  }
  const document = { documentElement: root }
  const finishers = []
  if (api) {
    document.startViewTransition = (callback) => {
      seen.started++
      seen.log.push('start')
      const updated = Promise.resolve().then(callback)
      const ready = skipped ? updated.then(() => { throw new Error('la transición se salteó') }) : updated
      return { ready, finished: new Promise((resolve) => { finishers.push(resolve) }) }
    }
  }
  return { seen, finish: (i = finishers.length - 1) => finishers[i](), env: { document, innerWidth: 412, innerHeight: 900, matchMedia: () => ({ matches: reduced }) } }
}
const ORIGIN = { x: 372, y: 36 }
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

test('sin transiciones de vista, con «reducir movimiento» o sin saber de dónde sale, el tema cambia en el acto y una sola vez', () => {
  for (const [name, options, origin] of [
    ['un navegador sin la API', { api: false }, ORIGIN],
    ['reducir movimiento', { reduced: true }, ORIGIN],
    ['sin origen', {}, null],
  ]) {
    const { seen, env } = fakeEnv(options)
    let applied = 0
    const result = revealTheme(() => { applied++ }, origin, env)
    assert.equal(applied, 1, `${name}: el tema tiene que cambiar en el acto, una vez`)
    assert.equal(result, null, `${name}: no hay transición que devolver`)
    assert.equal(seen.started, 0, `${name}: no se arranca ninguna transición`)
    assert.deepEqual(seen.log, [], `${name}: no se toca la clase ni se anima nada`)
  }
})

test('con transiciones de vista, el tema cambia ADENTRO de la transición y el círculo sale del botón hasta la esquina más lejana', async () => {
  const { seen, env, finish } = fakeEnv()
  let applied = 0
  revealTheme(() => { applied++; seen.log.push('apply') }, ORIGIN, env)
  assert.equal(applied, 0, 'el cambio lo hace la transición, después de sacar la foto del tema viejo: no en el acto')
  await settle()
  assert.equal(applied, 1, 'el tema cambia una sola vez')
  assert.deepEqual(seen.log, ['+theme-switching', 'start', 'apply', 'animate'], 'la clase va ANTES de arrancar, y el círculo se anima con el tema ya cambiado')
  const [{ frames, options }] = seen.animations
  const radius = revealRadius(ORIGIN.x, ORIGIN.y, 412, 900)
  assert.deepEqual(frames.clipPath, ['circle(0px at 372px 36px)', `circle(${radius}px at 372px 36px)`])
  assert.equal(options.pseudoElement, '::view-transition-new(root)', 'lo que se recorta es la foto del tema NUEVO, que va encima de la del viejo')
  assert.ok(options.duration >= 400 && options.duration <= 800, `la duración (${options.duration} ms) tiene que alcanzar para verla sin hacer esperar`)
  finish(); await settle()
  assert.equal(seen.log.at(-1), '-theme-switching', 'al terminar se saca la clase que apagaba las otras transiciones')
})

test('si el navegador saltea la transición (la pestaña no se ve), el tema cambia igual, sin animar y sin dejar la clase puesta', async () => {
  const { seen, env, finish } = fakeEnv({ skipped: true })
  let applied = 0
  let unhandled = 0
  const onUnhandled = () => { unhandled++ }
  process.on('unhandledRejection', onUnhandled)
  try {
    revealTheme(() => { applied++ }, ORIGIN, env)
    await settle(); finish(); await settle(); await settle()
  } finally { process.off('unhandledRejection', onUnhandled) }
  assert.equal(applied, 1)
  assert.equal(seen.animations.length, 0, 'sin transición no hay círculo que animar')
  assert.equal(seen.log.at(-1), '-theme-switching')
  assert.equal(unhandled, 0, 'el rechazo de una transición salteada no puede quedar sin atender')
})

/* DOS CAMBIOS SEGUIDOS (dos toques rápidos al botón). El navegador termina de golpe la primera
   transición cuando arranca la segunda; si esa primera, al terminar, saca la clase, la segunda
   corre sin ella: con el fundido del navegador encima del círculo y las otras transiciones
   prendidas. */
test('con dos cambios de tema seguidos, la clase se queda puesta hasta que termina el ÚLTIMO', async () => {
  const { seen, env, finish } = fakeEnv()
  revealTheme(() => {}, ORIGIN, env)
  revealTheme(() => {}, ORIGIN, env)
  await settle()
  finish(0); await settle()
  assert.ok(!seen.log.includes('-theme-switching'), 'terminó la primera y la segunda sigue: la clase no se saca todavía')
  finish(1); await settle()
  assert.equal(seen.log.filter((entry) => entry === '-theme-switching').length, 1, 'se saca una vez, al terminar la última')
  assert.equal(seen.log.at(-1), '-theme-switching')
})

/* La clase la pone theme.js y la lee styles.css: son dos archivos que no se pueden importar uno
   al otro. Si se renombra en uno solo, la transición corre con el fundido del navegador encima
   del círculo y con las otras transiciones prendidas, y no falla nada. */
test('la hoja cuelga de la MISMA clase que pone theme.js las dos reglas que la transición necesita', () => {
  const js = read('src/theme.js')
  const css = read('src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const name = js.match(/classList\.add\('([\w-]+)'\)/)?.[1]
  assert.ok(name, 'no encontré la clase que pone theme.js')
  assert.ok(js.includes(`classList.remove('${name}')`), 'theme.js pone una clase y saca otra')
  const photos = new RegExp(`\\.${name}::view-transition-old\\(root\\),\\s*\\.${name}::view-transition-new\\(root\\)\\s*\\{[^}]*animation:\\s*none`)
  assert.match(css, photos, 'las dos fotos de la transición tienen que ir sin el fundido del navegador')
  const others = new RegExp(`\\.${name} \\*,[^{]*\\{[^}]*transition:\\s*none\\s*!important`)
  assert.match(css, others, 'las otras transiciones se apagan mientras dura')
  /* Y lo que la app le pasa: el centro del botón que se tocó, y el estado de React forzado. */
  const app = read('src/App.jsx')
  assert.match(app, /revealTheme\(\(\) => \{[\s\S]{0,200}flushSync\(/, 'el estado de React tiene que aplicarse con flushSync ADENTRO de la transición')
  assert.match(app, /currentTarget\?*\.getBoundingClientRect/, 'el círculo sale del botón que se tocó')
})

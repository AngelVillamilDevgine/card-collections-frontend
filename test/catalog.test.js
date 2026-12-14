// El catálogo: 1936 cartas, del 1 al 1936, sin duplicados ni huecos.
//
// `expansiones.json` se lee en caliente y se edita sin recompilar nada, que es cómodo y
// justamente por eso peligroso: no hay build que lo mire. La planilla original ya vino
// con dos errores de este tipo —un set entero de números repetidos, y otro que empezaba
// en un número que ya cerraba el set anterior— y se descubrieron a mano.
//
// Un número repetido no es un detalle estético: la clave de una carta es
// «expansión:número», así que dos entradas con el mismo número en sets distintos son dos
// cartas distintas para la base, pero la misma para quien mira el álbum. Y un hueco es
// una carta que existe en el álbum y no se puede marcar nunca.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
/* LA MISMA función que usa la app, importada y no copiada. Tenía una copia acá que
   aceptaba `exp.numeros` cuando la app no lo leía: los tests daban verde sobre un
   catálogo que la app no podía dibujar. */
import { numbersOf } from '../src/collections.js'

const TOTAL = 1936
const expansions = JSON.parse(
  fs.readFileSync(new URL('../public/data/expansiones.json', import.meta.url), 'utf8')
).expansiones

/* Dos expansiones quedan FUERA de la corrida a propósito. Las «Cartas Especiales» son
   trece cartas que repiten un número de la corrida: diez DISTINTAS sobre los números 504 a
   513 de Expansión 4 (la 504 común es «CONSEJOS PATERNOS», la especial «EL NUEVO GOHAN») y,
   desde el 2026-12-11, tres de Expansión 1 que salieron con el TÍTULO EQUIVOCADO (103, 109
   y 124: la de la corrida es la reimpresión, con el mismo dibujo y el título arreglado). Se
   rotulan con el sufijo E —
   el mismo trato que `leyenda.test.js` le da a las F: un duplicado deliberado y
   documentado no puede volver ciego al test que existe para cazar duplicados por error.
   Y los «Manuales» directamente no son cartas: sus números (1 a 10) son nuestros, no
   están impresos en ninguna corrida, y van con `contabiliza: false`. */
const SPECIALS_ID = 'especiales'
const MANUALS_ID = 'manuales'
const OUT_OF_RUN = new Set([SPECIALS_ID, MANUALS_ID])
const corrida = expansions.filter((e) => !OUT_OF_RUN.has(e.id))

const allNumbers = corrida.flatMap(numbersOf)

test('son 1936 cartas y ni una más', () => {
  assert.equal(allNumbers.length, TOTAL)
})

test('la corrida es exacta del 1 al 1936: sin duplicados y sin huecos', () => {
  const seenIn = new Map()
  const duplicates = []
  for (const exp of corrida) {
    for (const n of numbersOf(exp)) {
      if (seenIn.has(n)) duplicates.push(`${n} está en «${seenIn.get(n)}» y en «${exp.nombre}»`)
      else seenIn.set(n, exp.nombre)
    }
  }
  assert.deepEqual(duplicates, [], 'no puede haber un número en dos expansiones')

  const missing = []
  for (let n = 1; n <= TOTAL; n++) if (!seenIn.has(n)) missing.push(n)
  assert.deepEqual(missing, [], 'no puede faltar ningún número del 1 al 1936')
})

test('las Cartas Especiales: trece huecos más encima de la corrida, las tres del título equivocado y de la 504E a la 513E', () => {
  const e = expansions.find((x) => x.id === SPECIALS_ID)
  assert.ok(e, 'la expansión de las especiales tiene que existir')
  /* ES TODO LO QUE HAY. dragonball.center (colección 500, leída entera el 2026-12-11) lista
     1949 cartas sobre 1936 números, y los trece números con dos cartas son éstos: los tres
     de Expansión 1 que se reimprimieron con el título arreglado y las diez especiales de Expansión 4. Una decimocuarta pide
     una fuente. Va como lista ORDENADA: el primero y el último son lo que dice la banda. */
  assert.deepEqual(numbersOf(e), [103, 109, 124, 504, 505, 506, 507, 508, 509, 510, 511, 512, 513])
  /* Con `numeros`, un desde/hasta al lado sería un segundo dato que lo puede contradecir. */
  assert.equal(e.desde, undefined)
  assert.equal(e.hasta, undefined)
  /* Y CUENTAN (decisión de Angel, ese mismo día): Cromeros son 1936 + 13. */
  assert.notEqual(e.contabiliza, false)
  assert.notEqual(e.exporta, false)
  /* CADA UNA LLEVA SU TÍTULO (2026-12-11, Angel: «ponele título a las especiales»): la banda
     pasa a fichas, como las únicas de Leyenda. Es lo IMPRESO en la carta, leído en las fotos
     de dragonball.center una por una. En las tres de Expansión 1 es lo único que las separa de
     la carta de la corrida: sin título, nadie sabe cuál de las dos 109 es la 109E. Y si una
     expansión trae detalle, lo trae para TODAS: una ficha ancha con sólo un número adentro
     es peor que el cuadradito. */
  assert.deepEqual(Object.keys(e.detalle).map(Number).sort((a, b) => a - b), numbersOf(e))
  assert.deepEqual(numbersOf(e).map((n) => e.detalle[n].nombre), [
    /* LA «E» ES LA DEL TÍTULO EQUIVOCADO (Angel, 2026-12-14: «pusiste los títulos de las que
       están bien de la 103, 109 y 124, eran los otros títulos»). La 103E dice COOLER y el
       dibujo es Freezer; la 109E, HERMANO VS HERMANO, y son Vegeta y Goku; la 124E, SON GOTEN,
       y es Gohan. Los títulos arreglados («No me detendrán», «Egos enfrentados», «Los deberes
       de Gohan») son de la carta de la CORRIDA, que en la app no lleva título: acá no pueden
       volver. Del 2026-12-11 al 14 estuvieron acá, por una decisión de Claude. */
    'Cooler', 'Hermano vs hermano', 'Son Goten',
    'El nuevo Gohan', 'Picnic', 'Gato encerrado', 'Feliz cumple Gohan', 'Resaca',
    /* «NO SEAS REVELDE», con V: así está impreso en la 511E. No se corrige. */
    'El nuevo Kami Sama', 'El campeón mundial', 'No seas revelde', 'Regalo divino', 'Burla mundial',
  ])
  /* Sólo el título: la tirada no se sabe y la foto no se pidió. Nada inventado. */
  for (const n of numbersOf(e)) assert.deepEqual(Object.keys(e.detalle[n]), ['nombre'], `la ${n}E`)
  /* El sufijo es lo que separa «504E» de la 504 común en el diálogo, el lector de
     pantalla y el texto exportado: sin él, dos cartas distintas se llaman igual. */
  assert.equal(e.sufijo, 'E')
  /* Y cada número tiene que EXISTIR también en la corrida: si uno no está, esto ya no es
     «la segunda carta de un número repetido», es un rango mal tipeado. */
  const inRun = new Set(allNumbers)
  for (const n of numbersOf(e)) assert.ok(inRun.has(n), `la ${n} no existe en la corrida`)
})

test('los Manuales: diez huecos aparte que no contabilizan, Manual 1 a Manual 10', () => {
  const e = expansions.find((x) => x.id === MANUALS_ID)
  assert.ok(e, 'la expansión de los manuales tiene que existir')
  assert.deepEqual(numbersOf(e), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  /* El rótulo sale del prefijo: «Manual » + 3. Es lo que dicen la ficha, el diálogo, el
     lector de pantalla y el pie de lo no guardado. Fue «Manual v1.0» —el nombre que les
     da dragonball.center, que calza con lo impreso en las tapas— y Angel lo corrigió el
     mismo día: «esos títulos no me gusta, ponele manual 1, manual 2». */
  assert.equal(e.prefijo, 'Manual ')
  assert.equal(e.sufijo, undefined)
  /* Y el seguro del pedido de Angel: «que no contabilice en las cartas». Sin esta
     marca, los diez entran al «N de 1946» y a los filtros. */
  assert.equal(e.contabiliza, false)
  /* Y como no son cartas, tampoco se ofrecen al exportar. Desde el 2026-12-09 lo dice su
     propio campo: hay cosas que no cuentan y sí se exportan (las únicas de Leyenda). */
  assert.equal(e.exporta, false)

  /* El detalle: si una expansión lo trae, lo trae para TODAS sus cartas — la misma
     regla que `leyenda.test.js` le ata a las únicas, que allá no mira este catálogo. */
  assert.deepEqual(Object.keys(e.detalle).map(Number).sort((a, b) => a - b), numbersOf(e))
  /* Nueve tapas con foto; la del 6 no existe en dragonball.center ni en Google, así que
     su ficha va sin imagen A PROPÓSITO — si la tapa aparece, se agrega al json. Y SIN
     `nombre` ninguno: la ficha dice «Manual N» y muestra la tapa, nada más — los
     títulos impresos (REGLAS DE JUEGO, REGLAS REVISADAS N.0) los sacó Angel y quedaron
     documentados en la nota del json. */
  for (const n of numbersOf(e)) {
    assert.equal(!!e.detalle[n].imagen, n !== 6, `la foto del manual ${n}`)
    assert.equal(e.detalle[n].nombre, undefined, `el manual ${n} con un título que Angel sacó`)
  }
})

test('son 18 expansiones y cada una tiene lo que necesita para dibujarse', () => {
  assert.equal(expansions.length, 18)
  const ids = new Set()
  for (const exp of expansions) {
    assert.ok(exp.id, `una expansión sin id: ${JSON.stringify(exp).slice(0, 80)}`)
    assert.ok(!ids.has(exp.id), `el id «${exp.id}» está repetido`)
    ids.add(exp.id)
    assert.ok(exp.nombre, `«${exp.id}» sin nombre`)
    // El color pinta la banda, y de él sale por contraste el color del texto.
    assert.match(exp.color ?? '', /^#[0-9a-fA-F]{6}$/, `«${exp.id}» sin un color válido`)
    // La clave de cada carta es «id:numero», así que el id tiene que entrar en la
    // columna del servidor, que es VARCHAR(40) contando los dos puntos y el número.
    assert.ok(exp.id.length <= 34, `el id «${exp.id}» no entra en la clave`)
    assert.match(exp.id, /^[a-z0-9-]+$/, `el id «${exp.id}» tiene caracteres que la clave no acepta`)
  }
})

/* El patrón de 136 es la herramienta para detectar un rango mal cargado: los sets
   regulares son todos de 136, y las excepciones son cuatro y están documentadas. Si
   aparece una quinta, casi seguro es un error de carga y no una expansión nueva. */
test('los sets son de 136 cartas, salvo las cuatro excepciones conocidas', () => {
  const knownExceptions = { 129: 2, 6: 1, 88: 2 } // Expansión 1 y Especial GT, Ocultas, las dos de Batalla Final
  const unexpected = []
  for (const exp of corrida) {
    const n = numbersOf(exp).length
    if (n === 136) continue
    if (knownExceptions[n]) { knownExceptions[n]--; continue }
    unexpected.push(`«${exp.nombre}» tiene ${n}`)
  }
  assert.deepEqual(unexpected, [], 'un tamaño que no es 136 ni una de las excepciones conocidas')
})

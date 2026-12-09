/* EL CATÁLOGO DE DAIMA (Panini, 2026), la cuarta colección. Como los otros catálogos, se lee
   en caliente y no hay build que lo mire: lo único que frena un rango mal tipeado es esto.

   Lo que hay que sostener, que es lo que pidió Angel el 2026-12-09:
   - son 207 cartas numeradas, corrida exacta (lo dice la lista oficial de Panini);
   - sólo las 100 base tienen variantes, y son tres: Normal, Crystal Shard y Rainbow Spoke;
   - las paralelas no suman huecos;
   - las nueve limitadas se marcan pero NO cuentan para completar el álbum.

   Lo que interpreta el catálogo son las funciones de la app, importadas y no copiadas. */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  COLLECTIONS, withVariants, variantsFor, albumTally, countsInTally, isExportable, cardLabel, cardDetail,
  plainNumberRun, closestToComplete, completionBy, bulkTargets, bulkPlan, slotKey,
} from '../src/collections.js'

const raw = JSON.parse(fs.readFileSync(new URL('../public/data/daima.json', import.meta.url), 'utf8'))
const album = raw.expansiones.map((e) => withVariants(e, raw))
const byId = (id) => album.find((e) => e.id === id)
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

test('Daima es una colección de la app, sin estado', () => {
  assert.deepEqual(COLLECTIONS.find((c) => c.id === 'daima'), { id: 'daima', name: 'Daima', file: 'data/daima.json' })
  assert.equal(raw.condicion, false, 'como Leyenda: se pregunta la variante, no el estado')
})

test('207 cartas numeradas, corrida exacta del 1 al 207, en sus cuatro tramos', () => {
  assert.deepEqual(album.filter(countsInTally).map((e) => [e.id, e.cardNumbers[0], e.cardNumbers.at(-1), e.cardNumbers.length]), [
    ['dai-base', 1, 100, 100],
    ['dai-puzzle', 101, 135, 35],
    ['dai-episodios', 136, 198, 63],
    ['dai-3d', 199, 207, 9],
  ])
  const all = album.filter(countsInTally).flatMap((e) => e.cardNumbers)
  assert.deepEqual(all, range(1, 207), 'sin huecos ni repetidas')
  /* Un número pelado es UNA carta: las limitadas llevan prefijo y no entran. */
  assert.deepEqual(plainNumberRun(album), { min: 1, max: 207 })
})

test('las 100 base ofrecen Normal, Crystal Shard y Rainbow Spoke, y ninguna otra carta tiene variantes', () => {
  const base = byId('dai-base')
  for (const n of range(1, 100)) {
    assert.deepEqual(variantsFor(base, n).map((v) => [v.id, v.nombre]),
      [['nor', 'Normal'], ['cry', 'Crystal Shard'], ['rai', 'Rainbow Spoke']], `la ${n}`)
  }
  for (const exp of album.filter((e) => e.id !== 'dai-base')) {
    for (const n of exp.cardNumbers) assert.deepEqual(variantsFor(exp, n), [], `${exp.id}:${n} no tiene variantes`)
  }
  /* El corto son las tres primeras letras del nombre, como en Leyenda. */
  for (const v of base.variantes) assert.equal(v.corto, v.nombre.slice(0, 3).toUpperCase(), v.nombre)
})

test('las paralelas no suman huecos: el álbum son 207 y la misma carta en tres versiones cuenta una', () => {
  assert.deepEqual(albumTally(album, {}), { total: 207, owned: 0 })
  const quantities = {
    [slotKey('dai-base', 5, 'nor')]: 1, [slotKey('dai-base', 5, 'cry')]: 1, [slotKey('dai-base', 5, 'rai')]: 2,
    [slotKey('dai-puzzle', 101)]: 1,
  }
  assert.deepEqual(albumTally(album, quantities), { total: 207, owned: 2 })
})

test('las limitadas son nueve, LE1 a LE9, con su nombre', () => {
  const limited = byId('dai-limitadas')
  assert.deepEqual(limited.cardNumbers, range(1, 9))
  assert.equal(cardLabel(limited, 1), 'LE1')
  assert.equal(cardLabel(limited, 9), 'LE9')
  for (const n of limited.cardNumbers) {
    const detail = cardDetail(limited, n)
    assert.ok(detail?.nombre && detail.nombre.trim() === detail.nombre, `la LE${n} no tiene nombre`)
  }
  /* Una expansión con `detalle` lo trae para TODAS sus cartas, y para ninguna de más. */
  assert.deepEqual(Object.keys(limited.detalle).map(Number).sort((a, b) => a - b), range(1, 9))
})

test('las limitadas se marcan pero NO cuentan: ni en el avance, ni en el festejo, ni en el «te falta»', () => {
  const limited = byId('dai-limitadas')
  assert.equal(countsInTally(limited), false)
  /* No contar no las saca del exportar: son cartas que se cambian. */
  assert.ok(album.every(isExportable), 'en Daima todo se exporta, las limitadas incluidas')
  for (const exp of album.filter((e) => e.id !== 'dai-limitadas')) assert.equal(countsInTally(exp), true, exp.id)

  const allLimited = Object.fromEntries(limited.cardNumbers.map((n) => [slotKey(limited.id, n), 1]))
  assert.deepEqual(albumTally(album, allLimited), { total: 207, owned: 0 }, 'tenerlas todas no mueve el avance')

  /* Con ocho de nueve no hay «te falta 1 para completar Limitadas». */
  const eight = { ...allLimited }
  delete eight[slotKey(limited.id, 9)]
  assert.equal(closestToComplete(album, eight), null)

  /* Completarlas no festeja, y no tenerlas no frena el festejo del álbum. */
  const albumObject = { expansiones: album }
  assert.equal(completionBy(slotKey(limited.id, 9), eight, allLimited, albumObject), null)
  const everything = {}
  for (const exp of album.filter(countsInTally)) {
    for (const n of exp.cardNumbers) everything[slotKey(exp.id, n, exp.id === 'dai-base' ? 'nor' : undefined)] = 1
  }
  const lastKey = slotKey('dai-3d', 207)
  const before = { ...everything }
  delete before[lastKey]
  const done = completionBy(lastKey, before, everything, albumObject)
  assert.equal(done?.expansion.id, 'dai-3d')
  assert.equal(done?.album, true, 'las 207 completan el álbum sin ninguna limitada')
})

test('la carga masiva de todo el álbum marca las 107 sin variantes y se salta las 100 base y las limitadas', () => {
  const { targets, error } = bulkTargets(album, { scope: 'all' })
  assert.equal(error, undefined)
  assert.equal(targets.length, 207, 'sin las limitadas')
  const plan = bulkPlan(targets, {})
  assert.equal(plan.toMark.length, 107)
  assert.equal(plan.skipped.length, 100, 'las base preguntan cuál versión: se tocan una por una')
  assert.ok(plan.skipped.every((t) => t.exp.id === 'dai-base'))
})

test('las claves entran en la columna y ninguna puede confundirse con otra expansión', () => {
  /* El servidor acepta 34 caracteres + «:» + 5 dígitos, y la columna es VARCHAR(40). */
  for (const exp of album) {
    for (const v of [null, ...exp.variantes]) {
      const prefix = slotKey(exp.id, 1, v?.id).split(':')[0]
      assert.ok(prefix.length <= 34, `${prefix} no entra`)
      assert.match(prefix, /^[a-z0-9-]+$/)
      if (v) assert.ok(!album.some((e) => e.id === prefix), `${prefix} es también el id de una expansión`)
    }
  }
  /* Y contra los otros catálogos: ids disjuntos y ninguno prefijo de otro (el panel compara así). */
  const ids = COLLECTIONS.flatMap((c) =>
    JSON.parse(fs.readFileSync(new URL('../public/' + c.file, import.meta.url), 'utf8')).expansiones.map((e) => e.id))
  assert.equal(new Set(ids).size, ids.length)
  for (const a of ids) for (const b of ids) if (a !== b) assert.ok(!b.startsWith(a + '-'), `${a} es prefijo de ${b}`)
})

test('cada banda tiene nombre, color y un corto que la ubica desde otra colección', () => {
  for (const exp of album) {
    assert.ok(exp.nombre && exp.corto, exp.id)
    assert.match(exp.color, /^#[0-9a-f]{6}$/, `${exp.id}: el color va en hex de seis`)
  }
  assert.equal(new Set(album.map((e) => e.color)).size, album.length, 'un color por banda')
})

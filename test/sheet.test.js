/* LA PLANILLA DE VARIANTES COMO DATOS, Y «SÓLO LO QUE FALTA» (2026-12-16).
 *
 * Angel: «me gustaría que cuando se genera la imagen de variantes haya un check que sea
 * "reducido" o "resumido" o lo que sea para que oculte las filas y columnas que están 100%
 * completas. Por ejemplo, yo tengo todas las comunes de GL1, entonces podemos ocultar toda esa
 * columna, y si tuviera todas las variantes de la 1111, podríamos ocultar esa fila también».
 *
 * La tabla (filas: las cartas con variantes; columnas: los fondos declarados; celda: tildada,
 * vacía o «no existe») se arma en `sheet.js`, fuera del JSX, para poder probarla; y el modo
 * resumido saca las columnas donde tenés TODO lo que existe y las filas donde tenés todos sus
 * fondos, dejando los totales de la expansión como están. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { withVariants, variantsFor, slotKey } from '../src/collections.js'
import { buildSheet, condenseSheet, condensedNote, ALL_DONE } from '../src/sheet.js'

const source = (name) => fs.readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')
const raw = JSON.parse(fs.readFileSync(new URL('../public/data/leyenda.json', import.meta.url), 'utf8'))
const exps = raw.expansiones.map((e) => withVariants(e, raw))
const gl1 = exps.find((e) => e.id === 'ley-gl1')
const f = exps.find((e) => e.id === 'ley-f')
const inicial = exps.find((e) => e.id === 'ley-inicial')
/* Todo lo que ofrece una expansión en un fondo, marcado. */
const allOf = (exp, variantId, q = {}) => {
  for (const n of exp.cardNumbers) if (variantsFor(exp, n).some((v) => v.id === variantId)) q[slotKey(exp.id, n, variantId)] = 1
  return q
}
const allOfCard = (exp, n, q = {}) => { for (const v of variantsFor(exp, n)) q[slotKey(exp.id, n, v.id)] = 1; return q }
const colIds = (t) => t.cols.map((v) => v.id)

test('la tabla: una fila por carta con variantes, una columna por fondo declarado, y «no existe» donde ese fondo no sale', () => {
  const t = buildSheet(gl1, {})
  assert.deepEqual(colIds(t), gl1.variantes.map((v) => v.id))
  assert.equal(t.rows.length, gl1.cardNumbers.filter((n) => variantsFor(gl1, n).length).length, 'sólo las cartas que tienen variantes')
  for (const r of t.rows) {
    assert.equal(r.cells.length, t.cols.length)
    const offered = new Set(variantsFor(gl1, r.n).map((v) => v.id))
    r.cells.forEach((c, i) => assert.equal(c === null, !offered.has(t.cols[i].id), `la ${r.n} en ${t.cols[i].id}`))
  }
  assert.equal(t.ownedCells, 0)
  assert.equal(t.offeredCells, t.rows.reduce((a, r) => a + r.cells.filter(Boolean).length, 0))
  assert.equal(t.hiddenRows, 0); assert.equal(t.hiddenCols, 0)
  /* Una expansión sin variantes no tiene tabla. */
  assert.equal(buildSheet({ ...inicial, variantes: [] }, {}), null)
  /* El rótulo es el de siempre (con el prefijo), y el nombre donde el catálogo lo sabe. */
  assert.equal(buildSheet(f, {}).rows[0].label, 'F504')
  const unicas = buildSheet(exps.find((e) => e.id === 'ley-unicas'), {})
  assert.match(unicas.rows[0].label, /^Leyenda 1 · /)
})

test('una celda tildada es tener ESE fondo, y los totales cuentan celdas ofrecidas', () => {
  const q = { [slotKey(gl1.id, 1088, 'com')]: 2, [slotKey(gl1.id, 1088, 'roj')]: 0 }
  const t = buildSheet(gl1, q)
  const row = t.rows.find((r) => r.n === 1088)
  assert.equal(row.cells[colIds(t).indexOf('com')].owned, true)
  assert.equal(row.cells[colIds(t).indexOf('roj')].owned, false, 'cantidad 0 no es tenerla')
  assert.equal(t.ownedCells, 1)
})

test('«sólo lo que falta» saca la columna de un fondo que tenés en TODAS las cartas donde existe (las comunes de GL1)', () => {
  const full = buildSheet(gl1, allOf(gl1, 'com'))
  const t = condenseSheet(full)
  assert.ok(colIds(full).includes('com'))
  assert.ok(!colIds(t).includes('com'), 'la columna de las comunes se va')
  assert.equal(t.hiddenCols, 1)
  assert.equal(t.hiddenRows, 0, 'ninguna carta tiene sólo la común')
  assert.equal(t.rows.length, full.rows.length)
  for (const r of t.rows) assert.equal(r.cells.length, t.cols.length, 'cada fila pierde la misma celda')
  /* Los totales son los de la expansión entera, no los de lo que queda a la vista. */
  assert.equal(t.ownedCells, full.ownedCells); assert.equal(t.offeredCells, full.offeredCells)
  assert.equal(t.exp, full.exp)
})

test('«no existe en ese fondo» no impide que una columna esté completa: tenés todo lo que existe', () => {
  /* Arcoíris sale sólo en las de caja: con ésas, la columna está completa aunque el resto sea gris. */
  const full = buildSheet(gl1, allOf(gl1, 'arc'))
  assert.ok(full.rows.some((r) => r.cells[colIds(full).indexOf('arc')] === null), 'hay cartas sin Arcoíris')
  const t = condenseSheet(full)
  assert.ok(!colIds(t).includes('arc'))
  assert.equal(t.hiddenCols, 1)
})

test('un fondo declarado que ninguna carta ofrece no está «completo»: su columna se queda', () => {
  const odd = { ...gl1, variantes: [...gl1.variantes, { id: 'zzz', nombre: 'Zeta' }] }
  const full = buildSheet(odd, allOf(gl1, 'com'))
  assert.ok(full.rows.every((r) => r.cells[colIds(full).indexOf('zzz')] === null))
  const t = condenseSheet(full)
  assert.ok(colIds(t).includes('zzz'))
  assert.equal(t.hiddenCols, 1, 'sólo las comunes')
})

test('y saca la fila de una carta que tenés en todos sus fondos (la 1111 entera)', () => {
  const full = buildSheet(gl1, allOfCard(gl1, 1111, allOf(gl1, 'com')))
  const t = condenseSheet(full)
  assert.ok(full.rows.some((r) => r.n === 1111))
  assert.ok(!t.rows.some((r) => r.n === 1111), 'la 1111 se va')
  assert.equal(t.hiddenRows, 1)
  assert.equal(t.hiddenCols, 1)
  /* Lo que queda tiene, en cada fila y en cada columna, al menos una celda que falta. */
  for (const r of t.rows) assert.ok(r.cells.some((c) => c && !c.owned), `la ${r.n} quedó sin nada que falte`)
  t.cols.forEach((v, ci) => assert.ok(t.rows.some((r) => r.cells[ci] && !r.cells[ci].owned), `${v.id} quedó sin nada que falte`))
})

test('sin nada completo, resumida es la misma tabla; con todo completo, no queda nada y lo dice', () => {
  const none = condenseSheet(buildSheet(gl1, { [slotKey(gl1.id, 1088, 'com')]: 1 }))
  assert.equal(none.rows.length, buildSheet(gl1, {}).rows.length)
  assert.equal(none.cols.length, gl1.variantes.length)
  assert.deepEqual([none.hiddenRows, none.hiddenCols], [0, 0])
  let q = {}
  for (const n of f.cardNumbers) allOfCard(f, n, q)
  const all = condenseSheet(buildSheet(f, q))
  assert.deepEqual([all.rows, all.cols], [[], []])
  assert.equal(all.hiddenRows, f.cardNumbers.length)
  assert.equal(all.hiddenCols, f.variantes.length)
  assert.equal(all.ownedCells, all.offeredCells)
  /* Y con una sola que falte, queda esa fila y esa columna. */
  delete q[slotKey(f.id, 505, 'gli')]
  const one = condenseSheet(buildSheet(f, q))
  assert.deepEqual([one.rows.map((r) => r.n), colIds(one)], [[505], ['gli']])
})

test('la nota de la leyenda dice qué se escondió, sin inventar géneros', () => {
  assert.equal(condensedNote({ hiddenRows: 0, hiddenCols: 0 }), 'sólo lo que falta: todavía no tenés nada completo')
  assert.equal(condensedNote({ hiddenRows: 12, hiddenCols: 1 }), 'sólo lo que falta: sin lo que ya tenés completo (12 cartas, 1 fondo)')
  assert.equal(condensedNote({ hiddenRows: 1, hiddenCols: 0 }), 'sólo lo que falta: sin lo que ya tenés completo (1 carta)')
  assert.equal(condensedNote({ hiddenRows: 0, hiddenCols: 3 }), 'sólo lo que falta: sin lo que ya tenés completo (3 fondos)')
  assert.equal(ALL_DONE, 'Tenés todas las variantes de esta expansión ✓')
})

test('en la planilla: el check «Sólo lo que falta» va con los botones, y la vista previa y la imagen dicen lo mismo', () => {
  const src = source('ExportDialog.jsx')
  assert.match(src, /import \{ buildSheet, condenseSheet, condensedNote, ALL_DONE \} from '\.\/sheet'/)
  /* La tabla se arma afuera, una vez, y el modo resumido es la misma tabla filtrada. */
  assert.match(src, /const \[condensed, setCondensed\] = useState\(false\)\n/)
  assert.match(src, /const full = catalog\.map\(\(exp\) => buildSheet\(exp, quantities\)\)\.filter\(Boolean\)\n\s*const tables = condensed \? full\.map\(condenseSheet\) : full\n/)
  assert.doesNotMatch(src, /offeredCells\+\+|slotKey\(/, 'la tabla ya no se arma adentro del JSX')
  /* EL CHECK, en la barra, con los botones de la imagen (es lo que cambia lo que se copia o se descarga). */
  assert.match(src, /<div className="print-sheet-actions">\n\s*<label className="print-sheet-check">\n\s*<input type="checkbox" checked=\{condensed\} onChange=\{\(e\) => setCondensed\(e\.target\.checked\)\} \/>\n\s*<span>Sólo lo que falta<\/span>\n\s*<\/label>/)
  /* La leyenda lleva la nota en los dos lados: la vista previa y el canvas usan la misma función. */
  assert.match(src, /const legendParts = \(date, note = null\) => \['✓ la tenés', 'vacía: te falta', 'gris oscuro: no existe en ese fondo', \.\.\.\(note \? \[note\] : \[\]\), date\]/)
  assert.match(src, /const legendNote = \(table\) => \(condensed \? condensedNote\(table\) : null\)\n/)
  assert.match(src, /sheetImageCanvas\(table, legendDate, images, legendNote\(table\)\)/)
  assert.match(src, /legendParts\(legendDate, legendNote\(tables\[0\]\)\)/)
  /* Con todo completo, en vez de la grilla va la frase: en la vista previa y en la imagen. */
  assert.match(src, /rows\.length === 0\s*\? <p className="print-table-done">\{ALL_DONE\}<\/p>/)
  assert.match(src, /const empty = rows\.length === 0\n/)
  assert.match(src, /const gridH = empty \? 30 : headH \+ rows\.length \* rowH\n/)
  assert.match(src, /const legend = legendParts\(legendDate, note\)\n/)
  assert.match(src, /const legendLines = wrap\(legend\)\n/)
  /* Sin columnas no hay por qué dividir, y el ancho sigue siendo el del título; y ninguna parte de
     la leyenda —la nota es larga— puede quedar cortada en una tabla angosta. */
  assert.match(src, /const legendW = Math\.ceil\(Math\.max\(\.\.\.legend\.map\(\(part\) => probe\.measureText\(part\)\.width\)\)\)\n\s*const minW = Math\.max\(340, titleW \+ pad \* 2, legendW \+ pad \* 2\)\n/)
  assert.match(src, /if \(cols\.length && pad \* 2 \+ cardW \+ cols\.length \* colW < minW\)/)
  assert.match(src, /const w = Math\.max\(minW, pad \* 2 \+ cardW \+ cols\.length \* colW\)\n/)
  assert.match(src, /if \(empty\) \{\n\s*ctx\.fillStyle = '#1a1a1a'\n\s*ctx\.font = `600 13px \$\{SHEET_FONT\}`\n\s*ctx\.textAlign = 'left'\n\s*ctx\.fillText\(ALL_DONE, pad, top \+ 19\)\n\s*\} else \{/)
  /* El check lleva la caja de un control y no deja el recuadro azul del teléfono. */
  const css = source('styles.css')
  assert.match(css, /\n\.print-sheet-check \{[^}]*min-height: 44px;[^}]*cursor: pointer;[^}]*-webkit-tap-highlight-color: transparent;[^}]*\}/)
  assert.match(css, /\n\.print-sheet-actions \{ display: flex; align-items: center; gap: 14px; flex-wrap: wrap; \}/)
})

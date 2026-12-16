/* LA PLANILLA DE VARIANTES, COMO DATOS. La tabla de la verdad de una expansión con variantes
   —qué fondos existen para cada carta, cuáles tenés y cuáles te faltan— que `ExportDialog`
   dibuja en pantalla (la vista previa) y en un canvas (la imagen que se comparte). Vive acá y
   no adentro del JSX para poder probarla con los catálogos de verdad.

   Filas: sólo las cartas que tienen variantes ofrecidas (el resto no tiene nada que decir
   acá). Columnas: las variantes DECLARADAS de la expansión, en su orden. Celda: `{ owned }` si
   esa carta sale en ese fondo (tildada si lo tenés), `null` si no sale —que es un dato, no un
   hueco—. `offeredCells` y `ownedCells` son los totales de la expansión («29 de 30 variantes»). */
import { cardLabel, variantsFor, slotKey } from './collections.js'

export function buildSheet(exp, quantities) {
  const cols = exp.variantes ?? []
  if (!cols.length) return null
  const rows = []
  let offeredCells = 0
  let ownedCells = 0
  for (const n of exp.cardNumbers) {
    const offered = variantsFor(exp, n)
    if (!offered.length) continue
    const offeredIds = new Set(offered.map((v) => v.id))
    const cells = cols.map((v) => {
      if (!offeredIds.has(v.id)) return null
      offeredCells++
      const owned = (quantities[slotKey(exp.id, n, v.id)] ?? 0) > 0
      if (owned) ownedCells++
      return { owned }
    })
    /* El nombre de la carta va sólo donde el catálogo lo sabe (`detalle`, hoy las únicas);
       para las demás, el número con su prefijo, que es como se piden. */
    const name = exp.detalle?.[n]?.nombre ?? null
    rows.push({ n, label: cardLabel(exp, n) + (name ? ` · ${name}` : ''), cells })
  }
  if (!rows.length) return null
  return { exp, cols, rows, offeredCells, ownedCells, hiddenRows: 0, hiddenCols: 0 }
}

/* «SÓLO LO QUE FALTA» (2026-12-16). Angel: «un check que sea "reducido" o "resumido" o lo que
   sea para que oculte las filas y columnas que están 100% completas. Por ejemplo, yo tengo
   todas las comunes de GL1, entonces podemos ocultar toda esa columna, y si tuviera todas las
   variantes de la 1111, podríamos ocultar esa fila también».

   Una columna está completa cuando tenés ese fondo en TODAS las cartas donde existe (las
   celdas de «no existe» no cuentan en contra); una fila, cuando tenés la carta en todos sus
   fondos. Se sacan las dos cosas sobre la tabla entera, y lo que queda cierra solo: una fila
   que queda tiene alguna celda que falta, y la columna de esa celda no puede estar completa.
   Los totales no cambian: la expansión sigue siendo la misma. */
const complete = (cells) => cells.some(Boolean) && cells.every((c) => !c || c.owned)

export function condenseSheet(table) {
  const { cols, rows } = table
  const keepCol = cols.map((_, ci) => !complete(rows.map((r) => r.cells[ci])))
  const keptRows = rows.filter((r) => !complete(r.cells))
  return {
    ...table,
    cols: cols.filter((_, ci) => keepCol[ci]),
    rows: keptRows.map((r) => ({ ...r, cells: r.cells.filter((_, ci) => keepCol[ci]) })),
    hiddenRows: rows.length - keptRows.length,
    hiddenCols: cols.length - keepCol.filter(Boolean).length,
  }
}

/* Lo que la leyenda dice en modo resumido: qué se escondió. Sin género que concordar: «12
   cartas, 1 fondo» entre paréntesis, y «completo» va con «lo». */
export function condensedNote(table) {
  const { hiddenRows = 0, hiddenCols = 0 } = table ?? {}
  const parts = []
  if (hiddenRows) parts.push(`${hiddenRows} ${hiddenRows === 1 ? 'carta' : 'cartas'}`)
  if (hiddenCols) parts.push(`${hiddenCols} ${hiddenCols === 1 ? 'fondo' : 'fondos'}`)
  return parts.length
    ? `sólo lo que falta: sin lo que ya tenés completo (${parts.join(', ')})`
    : 'sólo lo que falta: todavía no tenés nada completo'
}

/* Con todo completo, resumida no tiene filas ni columnas: en vez de la grilla va esto. */
export const ALL_DONE = 'Tenés todas las variantes de esta expansión ✓'

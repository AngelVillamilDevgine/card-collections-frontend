// Una lista de texto para pegar donde quieras: qué me falta, qué me sobra, o las dos.
//
// Tres pasos, con el mismo diálogo que ya pregunta la condición de la carta:
// qué lista, de qué expansiones (se marcan varias), y el texto con el botón de copiar.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { trapFocus, useCloseOnEscape } from './dialog'
import { slotsOf, missingVariantsOf, cardLabel, variantsFor } from './collections'
import { buildSheet, condenseSheet, condensedNote, ALL_DONE } from './sheet'
import { CONDITIONS } from './conditions'
import { downloadBlob } from './api'
import { columnStyleOf, CELL_WASH } from './color'

const LIST_OPTIONS = [
  { id: 'missing',         label: 'Las que me faltan' },
  { id: 'duplicates',      label: 'Las repetidas' },
  { id: 'owned',           label: 'Las que ya tengo' },
  { id: 'missingVariants', label: 'Me faltan variantes', onlyWithVariants: true },
]

/* Cómo se lee cada condición adentro del título. No es el `label` del selector: ahí dice
   «Perfecta» porque califica a una carta, y acá tiene que caer después de «las que tengo».
   Son tres frases y viven al lado del título que las usa. */
const CONDITION_PHRASES = {
  bien: 'EN BUEN ESTADO',
  perfecta: 'PERFECTAS',
  reemplazar: 'PARA REEMPLAZAR',
}

/* Una carta que tenés sin condición cargada cuenta como «buen estado», que es lo mismo
   que hace `summary` en App.jsx con `conditionCounts[condition ?? 'bien']++`. Si no, las que vienen de
   una copia vieja —y todo Leyenda— no caerían en ningún cajón. */
const conditionOf = (e) => (CONDITIONS.some((x) => x.id === e) ? e : 'bien')

/* EL NÚMERO QUE SE IMPRIME LLEVA EL PREFIJO DE SU EXPANSIÓN, y sin eso el texto miente.
   En Leyenda, `ley-f` va de 504 a 513 y `ley-4` de 385 a 550: sin prefijo, dos cartas
   distintas salen con el mismo «504» en el mismo mensaje de WhatsApp, y el que lo lee no
   tiene cómo saber cuál le están pidiendo. Con prefijo son `F504` y `504`.

   Las cartas únicas no tienen número impreso —van con LOTE / EDICIÓN LIMITADA Nº /
   TOTAL— así que su prefijo es la palabra entera: «Leyenda 3».

   Desde el 2026-10-29 Cromeros tiene su propio caso: las «Cartas Especiales» repiten los
   números 504 a 513 de Expansión 4 y salen con `sufijo` — «504E» contra «504». Sus demás
   expansiones siguen sin prefijo y ese texto sale byte por byte igual que siempre.

   Vive en `collections.js` porque la grilla y el diálogo dicen lo mismo: cómo se llama una
   carta es una sola respuesta, y tenerla en dos lados es como se desincronizó `numbersOf`. */
const printedLabel = cardLabel

/* LAS DOS LISTAS SE ARMAN SOBRE LOS CASILLEROS DEL HUECO, NO SOBRE LA CLAVE BASE, y eso
   no es un detalle: leyendo sólo `${exp.id}:${n}`, **una carta que tenés en variante
   salía en «ME FALTAN»**. O sea que el texto que se pega en el grupo de WhatsApp pedía
   cartas que ya tenés, y las repetidas de una variante no salían nunca — justo las que
   sirven para cambiar. En Leyenda, que es donde hay variantes, eso es casi todo.

   La cuenta es la misma que hace `summary` en App.jsx, y tiene que serlo o los números
   del diálogo no coinciden con los de la barra de filtros:

   - **falta** el hueco entero: ningún casillero con cantidad mayor que cero;
   - **sobran** POR CASILLERO: la 551 mate una y la 551 estrellada una son cero sobrantes,
     que es la verdad — no te sobra nada, tenés las dos.

   En Cromeros no hay variantes, así que `slotsOf` devuelve el único casillero de siempre
   y el texto sale byte por byte igual que antes. */
function listMissing(exp, quantities, variants) {
  const numbers = exp.cardNumbers.filter((n) =>
    slotsOf(exp, n, variants ?? exp.variantes ?? [], quantities)
      .every((s) => !((quantities[s.cardKey] ?? 0) > 0))
  )
  return { entries: numbers.map((n) => printedLabel(exp, n)), total: numbers.length }
}

/* Y LAS REPETIDAS DICEN EN QUÉ VARIANTE SOBRAN. Una repetida existe para cambiarla, y con
   ocho fondos posibles «me sobra una 824» no le sirve a nadie: el fondo es justo lo que
   el otro necesita saber. Es la pregunta simétrica a la de los faltantes.

   EN CROMEROS EL TEXTO NO CAMBIA UNA LETRA. Ahí no hay variantes, así que `slotsOf`
   devuelve el único casillero de siempre, no hay ninguna variante en juego y sale el
   `504x2` de toda la vida. Son 28 personas que ya leen ese formato. */
function listDuplicates(exp, quantities, variants) {
  const entries = []
  let total = 0
  for (const n of exp.cardNumbers) {
    // Tener 3 es que me sobran 2. Es lo mismo que cuenta el contador de "repetidas"
    // de arriba, así que los números coinciden.
    const spareSlots = []
    let spares = 0
    for (const s of slotsOf(exp, n, variants ?? exp.variantes ?? [], quantities)) {
      const quantity = quantities[s.cardKey] ?? 0
      if (quantity < 2) continue
      spareSlots.push({ variant: s.variant, count: quantity - 1 })
      spares += quantity - 1
    }
    if (spares <= 0) continue
    total += spares
    if (!spareSlots.some((x) => x.variant)) {
      entries.push(spares > 1 ? `${printedLabel(exp, n)}x${spares}` : printedLabel(exp, n))
      continue
    }
    /* «sin variante» es el casillero base cuando la carta SÍ tiene variantes declaradas:
       una fila de antes de que el catálogo supiera en cuáles sale. No es una variante
       inventado, es decir que no sabemos cuál es. */
    entries.push(`${printedLabel(exp, n)} · ` + spareSlots
      .map((x) => `${x.variant ? x.variant.nombre.toLowerCase() : 'sin variante'}${x.count > 1 ? ` x${x.count}` : ''}`)
      .join(', '))
  }
  return { entries, total }
}

/* ME FALTAN VARIANTES: las que YA TENÉS pero no en todos los fondos en que salieron.
 *
 * Sin esto, esas cartas no aparecían en ninguna lista. «Me faltan» las deja afuera porque
 * algo tenés, y no había dónde decir que te faltan los otros seis — Angel: *«¿qué pasa si
 * marco una variante de una carta que me viene en 8 variantes cuando comparto mis
 * faltantes?»*. Medido sobre lo que tenía cargado: eran 13 cartas y 78 variantes,
 * invisibles en las dos listas.
 *
 * SON DOS PREGUNTAS DISTINTAS Y POR ESO SON DOS LISTAS. «Necesito la carta» y «necesito
 * ese fondo» las contesta gente distinta, y el que lee el mensaje en el grupo no tiene
 * otra forma de saber cuál le estás haciendo. Los dos conjuntos no se pisan: una carta
 * que no tenés en ninguna variante va en «me faltan» y no acá.
 *
 * `total` cuenta VARIANTES y no cartas, que es lo que se está pidiendo. */
function listMissingVariants(exp, quantities, drawable) {
  const entries = []
  let total = 0
  for (const n of exp.cardNumbers) {
    /* La cuenta vive en `missingVariantsOf`, compartida con el filtro «Faltan variantes»:
       si el chip y esta lista contaran distinto, los números no cerrarían entre sí. */
    const missingVariants = missingVariantsOf(exp, n, quantities, drawable)
    if (!missingVariants.length) continue
    total += missingVariants.length
    entries.push(`${printedLabel(exp, n)} · ${missingVariants.map((v) => v.nombre.toLowerCase()).join(', ')}`)
  }
  return { entries, total }
}

/* LAS QUE YA TENGO. Es la lista que se pega para ofrecer, no para pedir, así que lo que
   importa es poder acotarla por condición: nadie ofrece las que tiene para reemplazar
   junto con las perfectas.

   Un hueco entra si ALGUNO de sus casilleros tiene algo y pasa el filtro — la misma
   cuenta que `listMissing`, dada vuelta. `conditionFilter` en `null` es «todas», y es también lo
   que llega de una colección que no usa condición, como Leyenda. */
function listOwned(exp, quantities, variants, conditionFilter, conditions) {
  const entries = []
  for (const n of exp.cardNumbers) {
    const isOwned = slotsOf(exp, n, variants ?? exp.variantes ?? [], quantities).some((s) => {
      if (!((quantities[s.cardKey] ?? 0) > 0)) return false
      return !conditionFilter || conditionFilter.has(conditionOf(conditions?.[s.cardKey]))
    })
    if (isOwned) entries.push(printedLabel(exp, n))
  }
  return { entries, total: entries.length }
}

/* El título dice CUÁLES, porque el que lo lee no tiene forma de saberlo de otro modo. */
const ownedTitle = (conditionFilter) => {
  if (!conditionFilter) return 'LAS QUE TENGO'
  const phrases = CONDITIONS.filter((e) => conditionFilter.has(e.id)).map((e) => CONDITION_PHRASES[e.id])
  return `LAS QUE TENGO ${phrases.join(' Y ')}`
}

/* Una estrella a cada lado del titulo de cada bloque. El texto se pega en un grupo de
   WhatsApp o de Facebook, donde un muro de numeros sin nada que lo corte no se lee.

   Es la estrella U+2B50 a proposito y no una mas moderna: esta en Unicode desde 2008 y
   la dibujan todos los telefonos, incluidos los Android viejos, asi que no hay forma
   de que le llegue a alguien como un cuadradito. Y va con el tema: las esferas del
   dragon se cuentan por estrellas. */
const STAR = '⭐'

/* EL PIE, que es la única parte del texto que no habla de cartas.
   Este texto se pega en un grupo de WhatsApp o de Facebook, donde lo lee gente que no
   sabe que la app existe: el pie es lo único que se lo dice. Va solo, en su propio
   renglón y al final, para que no compita con los números — y sin ninguna frase
   alrededor, porque cualquier cosa que le agregue es publicidad y la dirección sola ya
   dice todo lo que hay que decir.

   VA CON `https://` Y NO PELADA, y eso lo midió Angel el 2026-09-28 mandándose el mensaje a
   sí mismo: acá decía que «WhatsApp la convierte en enlace sin hacerle nada» y es falso.
   Sin el esquema no queda tocable —o queda como texto suelto, o el cliente la resuelve como
   `http://` y se come un 301 antes de llegar, comprobado contra producción— y encima no se
   arma la tarjeta con el título y la imagen, que es justo lo que el pie existe para
   conseguir. Es más feo de leer y vale la pena igual: el pie no está para que se lea, está
   para que se toque.

   Esto CAMBIA el texto de Cromeros, que hasta ahora salía byte por byte como siempre.
   Lo pidió Angel y es a propósito: son 28 personas que ya leen ese formato y ahora
   además ven de dónde sale. */
const FOOTER_URL = 'https://www.cromeros.com.ar'
/* La misma dirección para el pie de la PLANILLA, sin el https:// — en una imagen no hay
   nada que clickear y el prefijo es ruido. Derivada y no escrita de nuevo: cómo se llama
   el sitio es una sola respuesta. */
const SITE_URL = FOOTER_URL.replace(/^https?:\/\//, '')

const SECTIONS = {
  missing:         [{ title: 'ME FALTAN', list: listMissing }],
  duplicates:      [{ title: 'REPETIDAS', list: listDuplicates }],
  owned:           [{ title: ownedTitle, list: listOwned }],
  /* Un renglón por carta: «821 · azul, dorado, ...» pegado con comas al lado del
     siguiente no se lee. Es la única lista que lo necesita. */
  missingVariants: [{ title: 'ME FALTAN VARIANTES', list: listMissingVariants, onePerLine: true,
                      note: 'éstas ya las tengo, me faltan estos fondos' }],
}

/* Para el paso 2: sólo las expansiones que tienen algo que listar, con cuántas. */
function expansionsWithItems(mode, catalog, quantities, variantsByExpansion, conditionFilter, conditions) {
  const result = []
  for (const exp of catalog) {
    let count = 0
    for (const s of SECTIONS[mode]) count += s.list(exp, quantities, variantsByExpansion?.[exp.id], conditionFilter, conditions).total
    if (count) result.push({ exp, count })
  }
  return result
}

/* Las cartas van una por una, sin agrupar en rangos: así se pega y se lee derecho. */
function buildText(mode, selectedExpansions, catalog, quantities, heading, variantsByExpansion, conditionFilter, conditions) {
  const blocks = []
  for (const s of SECTIONS[mode]) {
    const lines = []
    let total = 0
    for (const exp of catalog) {
      if (!selectedExpansions.has(exp.id)) continue
      const { entries, total: expansionTotal } = s.list(exp, quantities, variantsByExpansion?.[exp.id], conditionFilter, conditions)
      if (!entries.length) continue
      total += expansionTotal
      /* Un renglón por carta cuando el texto lleva variantes. Pegados con comas,
         «821 · plata x2, 845 · plata» se lee como si la 845 fuera parte de la 821.
         Se decide MIRANDO EL TEXTO y no la colección: así Cromeros, donde nunca hay
         variantes, sigue saliendo en un renglón corrido como siempre. */
      const onePerLine = s.onePerLine || entries.some((t) => t.includes(' · '))
      lines.push(onePerLine
        ? `${exp.nombre}\n${entries.map((t) => `  ${t}`).join('\n')}`
        : `${exp.nombre}: ${entries.join(', ')}`)
    }
    if (lines.length) {
      const title = typeof s.title === 'function' ? s.title(conditionFilter) : s.title
      /* Una línea que diga qué contesta la lista. Sin ella el que la lee sigue
         adivinando si estás pidiendo la carta o sólo un fondo. */
      const note = s.note ? `\n${s.note}` : ''
      blocks.push(`${STAR} ${title} (${total}) ${STAR}${note}\n${lines.join('\n')}`)
    }
  }
  if (!blocks.length) return 'No hay nada para listar.'
  /* Una línea al principio diciendo de qué álbum es. Hace falta desde que hay dos: «me
     falta la 551» no significa lo mismo en uno que en otro. Cromeros no la lleva — su
     texto tiene que salir idéntico al de siempre. */
  const body = blocks.join('\n\n')
  const withHeading = heading ? `${heading}\n\n${body}` : body
  return `${withHeading}\n\n${FOOTER_URL}`
}

/* LA PLANILLA COMO IMAGEN: la tabla dibujada a mano en un canvas y exportada como
   PNG — en WhatsApp una imagen se previsualiza en el chat. Sin librerías, como los
   fuegos del festejo: la planilla es una grilla perfectamente regular y dibujarla son
   cuatro bucles. Se dibuja a 2× para que no salga borrosa en pantallas densas. */
/* El rótulo de columna es el `corto` del catálogo («Nar», «Roj») — EL MISMO que la app
   muestra en la esquina de cada carta, no una tercera forma inventada: cómo se abrevia
   un acabado es una sola respuesta, el criterio de siempre de `cardLabel`. Lo pidió
   Angel el 2026-10-27 («en vez de Naranja, Nar»): con el rótulo corto el encabezado va
   horizontal y la planilla deja de ser alta por culpa de los nombres parados. Y van en
   TRES letras, no dos («no se entiende bien»): el id con la primera en mayúscula, la
   regla anotada en el propio catálogo. */
/* El gris de «no existe en ese fondo»: más oscuro que el Plateado (un #d9d9d9 se confundía con él) y SIN «—»; la leyenda lo dice con palabras. */
const ABSENT_GRAY = '#9a9a9a'
const variantShort = (v) => v.corto ?? v.id.toUpperCase()

/* La leyenda, por partes: la imagen y la vista previa dicen lo mismo, y en la imagen envuelve.
   SÓLO TILDES: un día (2026-11-30) la columna que tenías completa llevó una línea de punta a
   punta en vez de una tilde por celda, y Angel la mandó sacar al otro día — «sin la línea esa,
   que vuelvan los sólo tildes». No reintroducirla. */
/* Y en modo RESUMIDO (`note`, de `condensedNote`), qué se escondió: va antes de la fecha, en la
   vista previa y en la imagen. */
const legendParts = (date, note = null) => ['✓ la tenés', 'vacía: te falta', 'gris oscuro: no existe en ese fondo', ...(note ? [note] : []), date]

/* La columna de cada acabado lleva su foto o su color: `columnStyleOf`, en `color.js`. */
/* Las fotos del canvas: se cargan una vez por dirección y se guardan. Una que falla resuelve null y
   la columna cae al color — no tumba la imagen entera. Es el mismo origen que la página, así que el
   canvas no queda «contaminado» y `toBlob` anda. */
const finishImageCache = new Map()
function loadFinishImage(url) {
  if (!finishImageCache.has(url)) {
    finishImageCache.set(url, new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = url
    }))
  }
  return finishImageCache.get(url)
}
async function loadSheetImages(cols) {
  const images = new Map()
  await Promise.all(cols.filter((v) => v.foto).map(async (v) => {
    const img = await loadFinishImage(v.foto)
    if (img) images.set(v.id, img)
  }))
  return images
}

/* Lo mismo en la vista previa de pantalla, en CSS: la foto de fondo del encabezado y, en las celdas,
   la foto bajo el mismo velo blanco que el canvas. */
const headStyle = (s) => (s.photo
  ? { backgroundImage: `url("${s.photo}")`, backgroundSize: 'cover', backgroundPosition: 'center', color: s.headInk }
  : { background: s.head, color: s.headInk })
const cellStyle = (s) => (s.photo
  ? { backgroundImage: `linear-gradient(rgba(255,255,255,${CELL_WASH}), rgba(255,255,255,${CELL_WASH})), url("${s.photo}")`, backgroundSize: 'cover', backgroundPosition: 'center', color: s.cellInk }
  : { background: s.cell, color: s.cellInk })

/* LA TIPOGRAFÍA DEL CANVAS ES LA DE LA APP: la familia que declara styles.css, con la del aparato
   detrás. Una sola constante para todos los textos de la imagen. */
const SHEET_FONT = '"Chakra Petch", system-ui, sans-serif'

/* UN CANVAS NO ESPERA A NADIE: si un peso todavía no bajó, dibuja con la tipografía del aparato y
   además MIDE con ella, así que la imagen saldría distinta de la vista previa. Antes de dibujar se
   piden los tres pesos que usa. Si el navegador no tiene con qué esperar, o la carga falla, la
   imagen sale igual, con lo que haya. */
function loadSheetFonts() {
  if (typeof document === 'undefined' || !document.fonts?.load) return Promise.resolve()
  return Promise.all(['400', '600', '700'].map((weight) => document.fonts.load(`${weight} 12px ${SHEET_FONT}`)))
    .catch(() => {})
}

/* Dibuja la imagen llenando el rectángulo y recortando lo que sobra, sin deformarla. */
function drawCover(ctx, img, x, y, w, h) {
  const scale = Math.max(w / img.width, h / img.height)
  const sw = w / scale
  const sh = h / scale
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

function sheetImageCanvas(table, legendDate, images = new Map(), note = null) {
  const { exp, cols, rows, offeredCells, ownedCells } = table
  const styles = cols.map((v) => columnStyleOf(v, images.has(v.id)))
  /* Resumida y con todo completo no queda ni una fila: en el lugar de la grilla va la frase. */
  const empty = rows.length === 0

  /* Medición en un contexto descartable: el ancho de la columna de la carta lo manda el
     rótulo más largo (las únicas llevan nombre), y el de cada columna, su corto. */
  const probe = document.createElement('canvas').getContext('2d')
  probe.font = `12px ${SHEET_FONT}`
  const cardW = Math.ceil(Math.max(60, ...rows.map((r) => probe.measureText(r.label).width + 16)))
  probe.font = `600 10px ${SHEET_FONT}`
  probe.letterSpacing = '1px'
  let colW = Math.ceil(Math.max(26, ...cols.map((v) => probe.measureText(variantShort(v)).width + 12)))
  probe.letterSpacing = '0px'
  const headH = 24
  const rowH = 22
  const pad = 14
  /* UNA TABLA ANGOSTA NO PUEDE MANDAR EL ANCHO DE LA IMAGEN: las Cartas F son tres columnas y
     daban 202 px, con el título cortado contra el borde («29 de 30 variante») y la leyenda en
     cinco renglones. El piso es lo que mide el título (y 340 para la leyenda), y las columnas se
     estiran hasta llenarlo, como hace la tabla de la vista previa. */
  const title = `${exp.nombre} · ${ownedCells} de ${offeredCells} variantes`
  probe.font = `700 15px ${SHEET_FONT}`
  const titleW = Math.ceil(probe.measureText(title).width)
  /* Y NINGUNA PARTE DE LA LEYENDA PUEDE QUEDAR CORTADA: `wrap` sólo parte entre partes, y la
     nota de «sólo lo que falta» es más ancha que una tabla de una columna (las Cartas F
     resumidas). Se vio en el PNG, no en la vista previa, que envuelve sola. */
  probe.font = `11px ${SHEET_FONT}`
  const legend = legendParts(legendDate, note)
  const legendW = Math.ceil(Math.max(...legend.map((part) => probe.measureText(part).width)))
  const minW = Math.max(340, titleW + pad * 2, legendW + pad * 2)
  if (cols.length && pad * 2 + cardW + cols.length * colW < minW) colW = Math.ceil((minW - pad * 2 - cardW) / cols.length)
  const w = Math.max(minW, pad * 2 + cardW + cols.length * colW)

  /* La clave de los cortos — «NA Naranja · RO Rojo…» — envuelta al ancho de la tabla:
     el que recibe la imagen por WhatsApp no tiene otra forma de saber qué es «TU». */
  probe.font = `11px ${SHEET_FONT}`
  const wrap = (parts) => {
    const lines = []
    let line = ''
    for (const part of parts) {
      const joined = line ? `${line} · ${part}` : part
      if (line && probe.measureText(joined).width > w - pad * 2) { lines.push(line); line = part }
      else line = joined
    }
    if (line) lines.push(line)
    return lines
  }
  const keyLines = wrap(cols.map((v) => `${variantShort(v)} ${v.nombre}`))
  /* La leyenda también envuelve: en una tabla angosta (las Cartas F son tres columnas) se cortaba
     contra el borde derecho de la imagen. */
  const legendLines = wrap(legend)

  const titleH = 29 + (legendLines.length + keyLines.length) * 15
  /* El pie con la dirección, como en el texto exportado y por lo mismo: la imagen la ve
     gente que no sabe que la app existe, y el pie es lo único que se lo dice. */
  const footH = 26
  const gridH = empty ? 30 : headH + rows.length * rowH
  const h = titleH + gridH + footH

  const SCALE = 2
  const canvas = document.createElement('canvas')
  canvas.width = w * SCALE
  canvas.height = h * SCALE
  const ctx = canvas.getContext('2d')
  ctx.scale(SCALE, SCALE)

  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#1a1a1a'
  ctx.font = `700 15px ${SHEET_FONT}`
  ctx.fillText(title, pad, 21)
  ctx.fillStyle = '#555'
  ctx.font = `11px ${SHEET_FONT}`
  legendLines.forEach((k, i) => ctx.fillText(k, pad, 38 + i * 15))
  keyLines.forEach((k, i) => ctx.fillText(k, pad, 38 + (legendLines.length + i) * 15))

  const left = pad
  const top = titleH
  const gridBottom = top + gridH
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'

  if (empty) {
    ctx.fillStyle = '#1a1a1a'
    ctx.font = `600 13px ${SHEET_FONT}`
    ctx.textAlign = 'left'
    ctx.fillText(ALL_DONE, pad, top + 19)
  } else {
  /* Primero los fondos de columna, después los textos, y la grilla al final. */
  cols.forEach((v, i) => {
    const s = styles[i]
    const x = left + cardW + i * colW
    const img = s?.photo ? images.get(v.id) : null
    if (img) {
      /* El encabezado ES la foto; cada celda la lleva debajo de un velo blanco, para que la tilde se lea. */
      drawCover(ctx, img, x, top, colW, headH)
      for (let ri = 0; ri < rows.length; ri++) {
        const y = top + headH + ri * rowH
        drawCover(ctx, img, x, y, colW, rowH)
        ctx.fillStyle = `rgba(255, 255, 255, ${CELL_WASH})`
        ctx.fillRect(x, y, colW, rowH)
      }
    } else if (s) {
      ctx.fillStyle = s.head
      ctx.fillRect(x, top, colW, headH)
      ctx.fillStyle = s.cell
      ctx.fillRect(x, top + headH, colW, rows.length * rowH)
    }
    ctx.font = `600 10px ${SHEET_FONT}`
    ctx.letterSpacing = '1px'
    if (img) {
      /* Sobre una foto: blanco con contorno oscuro, sin chapita. */
      ctx.lineJoin = 'round'
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
      ctx.strokeText(variantShort(v), x + colW / 2, top + headH / 2 + 1)
      ctx.fillStyle = '#fff'
    } else {
      ctx.fillStyle = s ? s.headInk : '#1a1a1a'
    }
    ctx.fillText(variantShort(v), x + colW / 2, top + headH / 2 + 1)
    ctx.letterSpacing = '0px'
  })

  rows.forEach((r, ri) => {
    const y = top + headH + ri * rowH
    ctx.fillStyle = '#1a1a1a'
    ctx.font = `12px ${SHEET_FONT}`
    ctx.textAlign = 'left'
    ctx.fillText(r.label, left + 6, y + rowH / 2 + 1)
    ctx.textAlign = 'center'
    r.cells.forEach((cell, ci) => {
      const x = left + cardW + ci * colW
      if (!cell) {
        ctx.fillStyle = ABSENT_GRAY
        ctx.fillRect(x, y, colW, rowH)
      } else if (cell.owned) {
        ctx.fillStyle = styles[ci] ? styles[ci].cellInk : '#1a1a1a'
        ctx.font = `700 13px ${SHEET_FONT}`
        ctx.fillText('✓', x + colW / 2, y + rowH / 2 + 1)
      }
    })
    ctx.textAlign = 'left'
  })

  /* La grilla de líneas, al final para que pase por encima de los fondos. */
  ctx.strokeStyle = '#bbb'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 0; i <= cols.length + 1; i++) {
    const x = left + (i === 0 ? 0 : cardW + (i - 1) * colW)
    ctx.moveTo(x, top)
    ctx.lineTo(x, gridBottom)
  }
  for (let i = 0; i <= rows.length + 1; i++) {
    const y = top + (i === 0 ? 0 : headH + (i - 1) * rowH)
    ctx.moveTo(left, y)
    ctx.lineTo(left + cardW + cols.length * colW, y)
  }
  ctx.stroke()
  }

  ctx.fillStyle = '#555'
  ctx.font = `600 12px ${SHEET_FONT}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(SITE_URL, pad, gridBottom + 18)
  return canvas
}

/* LA PLANILLA DE VARIANTES: la tabla de la verdad de cada carta con variantes — qué
   fondos existen para ella, cuáles tenés y cuáles te faltan — como las planillas de
   papel que se marcan con cruces, pero armada con TUS datos. Sale como IMAGEN (PNG):
   copiada al portapapeles o descargada, que es lo que se pega en el chat. HUBO un
   camino de imprimir / guardar PDF y se sacó el 2026-10-27 a pedido de Angel («no
   quiero ningún pdf, quiero imagen»): no reintroducirlo.

   Filas: sólo las cartas que tienen variantes ofrecidas (el resto no tiene nada que
   decir acá). Columnas: las variantes DECLARADAS de la expansión, en su orden. Celda:
   tildada si tenés ese fondo, vacía si existe y te falta, gris con «—» si esa carta no
   sale en ese fondo — que es un dato, no un hueco. El nombre de la carta va sólo donde
   el catálogo lo sabe (`detalle`, hoy las nueve únicas); para las demás, el número con
   su prefijo, que es como se piden.

   Lo que se ve en pantalla es la vista previa de esa imagen. Va por PORTAL a body y no
   adentro del diálogo: es una página entera encima de todo, no una caja más adentro de
   la caja del diálogo, que tiene su propio alto y su propio scroll. */
function VariantsSheet({ catalog, quantities, heading, onClose }) {
  /* «SÓLO LO QUE FALTA» (2026-12-16, pedido de Angel): sin las columnas y las filas que ya
     tenés completas (`condenseSheet`, en sheet.js). Es de esta vista, no se recuerda: un
     toque, y la vista previa y la imagen cambian juntas. */
  const [condensed, setCondensed] = useState(false)
  const [imageStatus, setImageStatus] = useState(null)
  const imageTimerRef = useRef(null)
  const [copyStatus, setCopyStatus] = useState(null)
  const copyTimerRef = useRef(null)
  useEffect(() => () => {
    clearTimeout(imageTimerRef.current)
    clearTimeout(copyTimerRef.current)
  }, [])

  /* El botón DICE que descargó, como el «Copiar» de las listas: en el teléfono la
     descarga es una notificación silenciosa y, sin ninguna señal, el botón parece
     muerto y se lo vuelve a tocar. Pasó de verdad cuando convivía con el de PDF. */
  function downloadImage() {
    if (!tables.length) return
    buildSheetBlob(tables[0]).then((blob) => {
      downloadBlob(blob, `planilla-${tables[0].exp.id}.png`)
      setImageStatus('Descargada ✓')
      clearTimeout(imageTimerRef.current)
      imageTimerRef.current = setTimeout(() => setImageStatus(null), 4000)
    }).catch(() => {})
  }

  /* El PNG de una tabla, esperando antes a las fotos de sus acabados —dibujar con una que todavía no
     bajó la dejaría en blanco— y a la tipografía. Una promesa, así sirve también al portapapeles. */
  async function buildSheetBlob(table) {
    const [images] = await Promise.all([loadSheetImages(table.cols), loadSheetFonts()])
    const canvas = sheetImageCanvas(table, legendDate, images, legendNote(table))
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('sin blob'))), 'image/png'))
  }

  /* Copiar la imagen al portapapeles, para pegarla directo en el chat sin pasar por
     Descargas. EL BLOB VA COMO PROMESA ADENTRO DEL ClipboardItem, no esperado antes:
     toBlob es asíncrono y en Safari el permiso de escribir el portapapeles caduca con
     el gesto — esperar primero y escribir después falla justo ahí. */
  function copyImage() {
    if (!tables.length) return
    const blob = buildSheetBlob(tables[0])
    const note = (text) => {
      setCopyStatus(text)
      clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopyStatus(null), 4000)
    }
    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      .then(() => note('Copiada ✓'))
      .catch(() => note('No se pudo copiar'))
  }

  /* El botón existe sólo donde la API del portapapeles existe: uno que falla siempre
     es peor que ninguno. Donde no está (Firefox viejo, contexto no seguro), descargar
     pasa a ser la acción principal. */
  const canCopyImage = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write

  /* La tabla se arma una vez (sheet.js); resumida es la misma tabla sin lo completo. */
  const full = catalog.map((exp) => buildSheet(exp, quantities)).filter(Boolean)
  const tables = condensed ? full.map(condenseSheet) : full
  const legendDate = new Date().toLocaleDateString('es-AR')
  const legendNote = (table) => (condensed ? condensedNote(table) : null)

  return createPortal(
    /* El stopPropagation no es opcional: un portal burbujea por el árbol de REACT, así
       que un click acá adentro llegaba al onClick={onClose} del telón del diálogo. */
    <div className="print-sheet" onClick={(e) => e.stopPropagation()}>
      <div className="print-sheet-bar">
        <button data-use="export.sheet.back" className="secondary" onClick={onClose}>Volver</button>
        <div className="print-sheet-actions">
          <label className="print-sheet-check">
            <input type="checkbox" checked={condensed} onChange={(e) => setCondensed(e.target.checked)} />
            <span>Sólo lo que falta</span>
          </label>
          <button data-use="export.sheet.download" className={canCopyImage ? 'secondary' : 'primary'} onClick={downloadImage}>
            {imageStatus ?? 'Descargar imagen'}
          </button>
          {canCopyImage && (
            <button data-use="export.sheet.copy" className="primary" onClick={copyImage}>{copyStatus ?? 'Copiar imagen'}</button>
          )}
        </div>
      </div>
      <div className="print-sheet-body">
        <h1>{heading ? `${heading} · ` : ''}Planilla de variantes</h1>
        <p className="print-sheet-legend">
          {legendParts(legendDate, legendNote(tables[0])).join(' · ')}
        </p>
        {tables.map(({ exp, cols, rows, offeredCells, ownedCells }) => {
          const styles = cols.map((v) => columnStyleOf(v))
          return (
          <section key={exp.id} className="print-table">
            <h2>{exp.nombre} <span>{ownedCells} de {offeredCells} variantes</span></h2>
            {/* La clave de los cortos: en pantalla el `title` del encabezado también la
                da, pero la imagen que se comparte no tiene tooltips — misma línea acá
                y en el canvas, para que la vista previa no prometa de más. */}
            <p className="print-table-key">{cols.map((v) => `${variantShort(v)} ${v.nombre}`).join(' · ')}</p>
            {/* El scroll horizontal vive ACÁ y no en la página: con la página entera
                scrolleando de costado, la barra pegajosa de arriba —que sólo se fija en
                vertical— quedaba corrida, con el botón flotando sobre los encabezados.
                Resumida y con todo completo no hay grilla: va la frase, como en la imagen. */}
            {rows.length === 0
              ? <p className="print-table-done">{ALL_DONE}</p>
              : (
            <div className="print-table-scroll">
            <table>
              <thead>
                <tr>
                  <th className="card-col">Carta</th>
                  {cols.map((v, i) => (
                    <th
                      key={v.id}
                      title={v.nombre}
                      style={styles[i] ? headStyle(styles[i]) : undefined}
                    >
                      <span className={styles[i]?.photo ? 'on-photo' : undefined}>{variantShort(v)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ n, label, cells }) => (
                  <tr key={n}>
                    <td className="card-col">{label}</td>
                    {/* La celda ausente lleva un «—» DE TEXTO además del fondo gris,
                        igual que en la imagen: «no existe en ese fondo» es un dato y
                        tiene que leerse aunque el gris pase desapercibido. El gris le
                        gana al tinte de la columna a propósito: «no existe» es más
                        fuerte que «de qué color es». */}
                    {cells.map((c, i) => (
                      <td
                        key={cols[i].id}
                        className={c ? (c.owned ? 'owned' : '') : 'absent'}
                        title={c ? undefined : 'No existe en ese fondo'}
                        style={c && styles[i] ? cellStyle(styles[i]) : undefined}
                      >
                        {c ? (c.owned ? '✓' : '') : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
              )}
          </section>
          )
        })}
        <p className="print-sheet-url">{SITE_URL}</p>
      </div>
    </div>,
    document.body
  )
}

const Checkmark = ({ checked }) => (
  <span className={`check${checked ? ' on' : ''}`} aria-hidden="true">
    {checked && (
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 13l4 4L19 7" />
      </svg>
    )}
  </span>
)

export default function ExportDialog({ catalog, collectionData, variantsByExpansion, usesCondition, heading, onClose }) {
  const [mode, setMode] = useState(null)
  /* Arrancan las tres marcadas: lo más común es querer todo, y desmarcar es menos trabajo.
     `pickingConditions` es el paso de más que sólo tiene «las que ya tengo». */
  const [selectedConditions, setSelectedConditions] = useState(new Set(CONDITIONS.map((e) => e.id)))
  const [pickingConditions, setPickingConditions] = useState(false)
  const [selectedExpansions, setSelectedExpansions] = useState(new Set())
  const [showingText, setShowingText] = useState(false)
  /* La planilla hace elegir expansión SÍ O SÍ, y UNA como máximo (pedido de Angel):
     arranca sin ninguna y elegir otra reemplaza. Una por hoja, como las planillas de
     papel — y además la imagen es UN canvas a medida del contenido, que con varias
     expansiones se iría a cualquier largo. */
  const [sheetPicking, setSheetPicking] = useState(false)
  const [sheetExpansion, setSheetExpansion] = useState(null)
  const [showingSheet, setShowingSheet] = useState(false)
  const [copyStatus, setCopyStatus] = useState(null)
  const areaRef = useRef(null)
  /* El reloj del aviso de Copiar. Este diálogo se cierra con Escape, con el botón y
     tocando afuera, así que el timeout puede quedar corriendo con el diálogo ya
     desmontado — y entonces el setState no va a ninguna parte. */
  const copyTimerRef = useRef(null)
  const boxRef = useRef(null)
  /* Quién tenía el foco antes de abrir, leído en el render: para cuando corren los
     efectos, el autoFocus del diálogo ya se lo llevó. */
  const previousFocusRef = useRef(document.activeElement)

  useCloseOnEscape(onClose)

  /* Una sola vez, al abrir: si colgara de `onClose` —una flecha nueva en cada render—
     volvería a capturar el foco de antes y al cerrar lo devolvería acá adentro. */
  useEffect(() => trapFocus(boxRef.current, previousFocusRef.current), [])
  useEffect(() => () => clearTimeout(copyTimerRef.current), [])

  const { cantidades: quantities, estados: conditions } = collectionData
  const hasVariants = catalog.some((e) => (e.grupos?.length ?? 0) > 0 || (e.variantes?.length ?? 0) > 0)

  /* `null` es «todas»: cuando están las tres marcadas, y siempre en una colección que no
     usa condición. Así el título no aclara algo que no acota nada. */
  const conditionFilter = mode === 'owned' && usesCondition && selectedConditions.size < CONDITIONS.length
    ? selectedConditions
    : null

  const expansions = mode && !pickingConditions
    ? expansionsWithItems(mode, catalog, quantities, variantsByExpansion, conditionFilter, conditions)
    : []
  const checkedExpansions = expansions.filter(({ exp }) => selectedExpansions.has(exp.id))
  const checkedTotal = checkedExpansions.reduce((a, e) => a + e.count, 0)
  const text = showingText
    ? buildText(mode, selectedExpansions, catalog, quantities, heading, variantsByExpansion, conditionFilter, conditions)
    : ''

  /* Cuántos huecos hay en cada condición, para que el selector no sea a ciegas. */
  const countOwnedWith = (id) => {
    const only = new Set([id])
    let n = 0
    for (const exp of catalog) n += listOwned(exp, quantities, variantsByExpansion?.[exp.id], only, conditions).total
    return n
  }

  /* Al elegir la lista arrancan todas marcadas: lo más común es querer todo, y
     desmarcar las que sobran es menos trabajo que marcar quince. */
  /* Al elegir las expansiones arrancan todas marcadas. Se calcula con las MISMAS
     variantes y el mismo filtro con que se va a dibujar la lista; sin eso, una expansión
     cuyas cartas tenés sólo en variante arrancaba desmarcada. */
  const selectAllWithItems = (id, nextFilter) =>
    setSelectedExpansions(new Set(
      expansionsWithItems(id, catalog, quantities, variantsByExpansion, nextFilter, conditions).map((e) => e.exp.id)
    ))

  function pickMode(id) {
    setMode(id)
    /* «Las que ya tengo» pregunta primero en qué condición — pero sólo si la colección
       tiene condición. En Leyenda no la hay: preguntar tendría una sola respuesta. */
    if (id === 'owned' && usesCondition) {
      setPickingConditions(true)
      return
    }
    setPickingConditions(false)
    selectAllWithItems(id, null)
  }

  function toggleCondition(id) {
    setSelectedConditions((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function confirmConditions() {
    const nextFilter = selectedConditions.size < CONDITIONS.length ? selectedConditions : null
    setPickingConditions(false)
    selectAllWithItems('owned', nextFilter)
  }

  function toggleExpansion(id) {
    setSelectedExpansions((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allChecked = expansions.length > 0 && checkedExpansions.length === expansions.length
  const toggleAll = () =>
    setSelectedExpansions(allChecked ? new Set() : new Set(expansions.map((e) => e.exp.id)))

  async function copyText() {
    // Se selecciona primero: si los dos caminos fallan, al menos queda listo para
    // copiar a mano en vez de un botón que no hace nada.
    areaRef.current?.focus()
    areaRef.current?.select()
    try {
      await navigator.clipboard.writeText(text)
      setCopyStatus('Copiado')
    } catch {
      // El portapapeles moderno pide pestaña con foco y sitio seguro. Donde no se
      // puede, el de toda la vida todavía anda.
      setCopyStatus(document.execCommand?.('copy') ? 'Copiado' : 'Apretá Ctrl+C')
    }
    clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => setCopyStatus(null), 2000)
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className={`dialog${showingText ? ' wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Exportar"
        ref={boxRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>Exportar</h3>

        {!mode && !sheetPicking && (
          <>
            <p>¿Qué lista querés?</p>
            {/* «Me faltan variantes» sólo aparece donde hay variantes. En Cromeros sería un
                botón que siempre contesta «no hay nada para listar». */}
            {LIST_OPTIONS.filter((o) => !o.onlyWithVariants || hasVariants).map((o, i) => (
              <button data-use={`export.list.${o.id.toLowerCase()}`} key={o.id} className="option simple" onClick={() => pickMode(o.id)} autoFocus={i === 0}>
                {o.label}
              </button>
            ))}
            {/* La planilla no es una lista de texto: es la tabla de fondos, que sale
                como imagen. Sólo donde hay variantes, que es lo único que cuenta. */}
            {hasVariants && (
              <button data-use="export.list.sheet"
                className="option simple"
                onClick={() => {
                  setSheetExpansion(null)
                  setSheetPicking(true)
                }}
              >
                La planilla de variantes
                <b>como imagen, para compartir</b>
              </button>
            )}
            <button data-use="export.list.cancel" className="cancel" onClick={onClose}>Cancelar</button>
          </>
        )}

        {sheetPicking && (
          <>
            <p>¿De qué expansión? Es una por planilla, como las de papel.</p>
            <div className="options">
              {catalog
                .map((exp) => ({ exp, count: exp.cardNumbers.filter((n) => variantsFor(exp, n).length > 0).length }))
                .filter(({ count }) => count > 0)
                .map(({ exp, count }, i) => {
                  const checked = sheetExpansion === exp.id
                  return (
                    <button data-use="export.sheet.expansion"
                      key={exp.id}
                      className={`option simple selectable${checked ? ' checked' : ''}`}
                      onClick={() => setSheetExpansion(exp.id)}
                      aria-pressed={checked}
                      autoFocus={i === 0}
                    >
                      <Checkmark checked={checked} />
                      {exp.nombre}
                      <b>{count}</b>
                    </button>
                  )
                })}
            </div>
            <button data-use="export.sheet.show" className="show" onClick={() => setShowingSheet(true)} disabled={!sheetExpansion}>
              {sheetExpansion ? 'Ver la planilla' : 'Marcá una'}
            </button>
            <div className="exits">
              <button data-use="export.sheet.other" className="cancel" onClick={() => setSheetPicking(false)}>Elegir otra lista</button>
              <button data-use="export.sheet.close" className="cancel" onClick={onClose}>Cerrar</button>
            </div>
          </>
        )}

        {pickingConditions && (
          <>
            <p>¿En qué estado? Tocá para marcar y desmarcar.</p>
            <div className="options">
              {CONDITIONS.map((e, i) => {
                const checked = selectedConditions.has(e.id)
                return (
                  <button data-use="export.condition.toggle"
                    key={e.id}
                    className={`option simple selectable${checked ? ' checked' : ''}`}
                    onClick={() => toggleCondition(e.id)}
                    aria-pressed={checked}
                    autoFocus={i === 0}
                  >
                    <Checkmark checked={checked} />
                    {e.label}
                    <b>{countOwnedWith(e.id)}</b>
                  </button>
                )
              })}
            </div>
            <button data-use="export.condition.next" className="show" onClick={confirmConditions} disabled={!selectedConditions.size}>
              {selectedConditions.size ? 'Seguir' : 'Marcá al menos uno'}
            </button>
            <div className="exits">
              <button data-use="export.condition.other" className="cancel" onClick={() => { setPickingConditions(false); setMode(null) }}>
                Elegir otra lista
              </button>
              <button data-use="export.condition.close" className="cancel" onClick={onClose}>Cerrar</button>
            </div>
          </>
        )}

        {mode && !pickingConditions && !showingText && (
          <>
            <p>¿De qué expansiones? Tocá para marcar y desmarcar.</p>
            {expansions.length ? (
              <>
                <div className="options">
                  <button data-use="export.expansions.all"
                    className={`option simple selectable${allChecked ? ' checked' : ''}`}
                    onClick={toggleAll}
                    aria-pressed={allChecked}
                    autoFocus
                  >
                    <Checkmark checked={allChecked} />
                    Todas
                  </button>
                  {expansions.map(({ exp, count }) => {
                    const checked = selectedExpansions.has(exp.id)
                    return (
                      <button data-use="export.expansions.toggle"
                        key={exp.id}
                        className={`option simple selectable${checked ? ' checked' : ''}`}
                        onClick={() => toggleExpansion(exp.id)}
                        aria-pressed={checked}
                      >
                        <Checkmark checked={checked} />
                        {exp.nombre}
                        <b>{count}</b>
                      </button>
                    )
                  })}
                </div>
                <button data-use="export.expansions.show" className="show" onClick={() => setShowingText(true)} disabled={!checkedExpansions.length}>
                  {checkedExpansions.length ? `Ver la lista · ${checkedTotal} cartas` : 'Marcá al menos una'}
                </button>
              </>
            ) : (
              <p className="nothing">No hay ninguna para listar.</p>
            )}
            <div className="exits">
              <button data-use="export.expansions.other"
                className="cancel"
                onClick={() => (mode === 'owned' && usesCondition ? setPickingConditions(true) : setMode(null))}
              >
                {mode === 'owned' && usesCondition ? 'Elegir otro estado' : 'Elegir otra lista'}
              </button>
              <button data-use="export.expansions.close" className="cancel" onClick={onClose}>Cerrar</button>
            </div>
          </>
        )}

        {showingText && (
          <>
            <p>Copiala y pegala donde quieras.</p>
            <textarea
              className="list"
              readOnly
              value={text}
              ref={areaRef}
              onFocus={(e) => e.target.select()}
            />
            <button data-use="export.text.copy" className="option copy" onClick={copyText} autoFocus>
              {copyStatus ?? 'Copiar'}
            </button>
            <div className="exits">
              <button data-use="export.text.other" className="cancel" onClick={() => setShowingText(false)}>Elegir otras expansiones</button>
              <button data-use="export.text.close" className="cancel" onClick={onClose}>Cerrar</button>
            </div>
          </>
        )}
      </div>
      {showingSheet && (
        <VariantsSheet
          catalog={catalog.filter((exp) => exp.id === sheetExpansion)}
          quantities={quantities}
          heading={heading}
          onClose={() => setShowingSheet(false)}
        />
      )}
    </div>
  )
}

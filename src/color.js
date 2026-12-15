/* Las cuentas de color del proyecto, compartidas entre la app y la planilla de
   variantes. Vivían en App.jsx; se mudaron acá cuando ExportDialog las necesitó —
   importar App desde ExportDialog sería un ciclo, porque App importa ExportDialog. */

const LIGHT_TEXT = '#ffffff'
const DARK_TEXT = '#1f1c19'

/* Luminancia relativa (WCAG). */
function relativeLuminance(hex) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a, b) {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (lighter + 0.05) / (darker + 0.05)
}

/* Se elige el que mida más contraste, no el que caiga de un lado de un umbral:
   con umbral fijo, el naranja de Expansión 1 quedaba con texto blanco a 2.47. */
export function textColorOn(background) {
  return contrastRatio(background, LIGHT_TEXT) >= contrastRatio(background, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT
}

/* Un color del catálogo mezclado con blanco: el tinte «vidrioso» del aviso de completar.
   Se mezcla EN JS y no con el color-mix() del CSS, que un Android viejo no entiende — y
   los colores vienen del catálogo en caliente, así que una variable por color tampoco
   alcanzaba. `strength` es cuánto color queda: 0.13 es un vidrio apenas teñido. */
/* `base` es contra qué se mezcla: el blanco en el tema claro y la superficie del oscuro
   (`SURFACE` en theme.js). Sin decirlo es el blanco, que es lo que fue siempre. */
export function tintOf(hex, strength, base = '#ffffff') {
  const n = parseInt(hex.slice(1), 16)
  const m = parseInt(base.slice(1), 16)
  return '#' + [16, 8, 0]
    .map((shift) => {
      const v = (n >> shift) & 255
      const w = (m >> shift) & 255
      return Math.round(w - (w - v) * strength).toString(16).padStart(2, '0')
    })
    .join('')
}

/* El color de la expansión vuelto TINTA: oscurecido lo justo hasta leerse sobre el tinte.
   Los colores del catálogo son fondos de banda, no textos — el turquesa de Cartas
   Ocultas sobre casi blanco da alrededor de 2:1 — así que usarlos crudos como texto es
   exactamente el error que la auditoría de contraste ya pagó una vez. Se baja de a 8%
   hasta pasar 4.5, que contra un fondo tan claro siempre llega: el tope del bucle es por
   prolijidad, no porque haga falta. */
export function inkOn(hex, background) {
  const n = parseInt(hex.slice(1), 16)
  let rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const toHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
  let out = toHex(rgb)
  /* SOBRE UN FONDO OSCURO SE ACLARA en vez de oscurecerse (el tema oscuro, 2026-12-03): el
     mismo paso de a 8%, hacia el blanco. El corte es la luminancia del fondo: los tintes del
     claro andan arriba de 0.7 y los del oscuro abajo de 0.1, así que no hay zona gris. */
  const lighten = relativeLuminance(background) < 0.18
  for (let i = 0; i < 40 && contrastRatio(out, background) < 4.5; i++) {
    rgb = rgb.map((v) => (lighten ? v + (255 - v) * 0.08 : v * 0.92))
    out = toHex(rgb)
  }
  return out
}

/* UN CUADRITO TEÑIDO de un color del catálogo, con su tinta: el de cada renglón de la campana.
   Es el vidrio de siempre (`tintOf` + `inkOn`) con una garantía más: QUE SE DESPEGUE DE LA
   SUPERFICIE DONDE VA. Angel, 2026-12-14, mirando la campana en oscuro: «arreglá el cuadrito
   oscuro en el tema oscuro». Un color oscuro mezclado con la noche da la noche: el de Guerreros
   Legendarios 1 de Leyenda (#152331) quedaba en 1,01 contra el desplegable —invisible— y otros
   seis colores de los catálogos entre 1,03 y 1,21.

   Sobre una superficie oscura, si la mezcla no llega al piso se ACLARA el color de a 8% (el
   mismo paso de `inkOn`) y se vuelve a mezclar, hasta que llegue: sale el mismo tono, apenas
   levantado, y no un gris cualquiera. El que ya se despegaba queda EXACTAMENTE como estaba, y
   sobre una superficie clara no se toca nada (ahí el más pálido es un amarillo en 1,05 que se
   distingue por el tono, y nadie lo marcó). El piso sale de medir los colores de los cuatro
   catálogos en oscuro: hay un salto natural entre los que no se ven (hasta 1,21) y los que sí
   (desde 1,27). Con cualquier fuerza de 0,2 para arriba el piso se alcanza siempre: mezclando
   blanco puro a 0,24 da 2,3. */
export const TILE_MIN_CONTRAST = 1.25
export function tileOn(hex, strength, surface) {
  const n = parseInt(hex.slice(1), 16)
  let rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  let tone = hex
  let background = tintOf(tone, strength, surface)
  if (relativeLuminance(surface) < 0.18) {
    for (let i = 0; i < 40 && contrastRatio(background, surface) < TILE_MIN_CONTRAST; i++) {
      rgb = rgb.map((v) => v + (255 - v) * 0.08)
      tone = '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
      background = tintOf(tone, strength, surface)
    }
  }
  return { background, color: inkOn(tone, background) }
}

/* LA COLUMNA DE UN ACABADO EN LA PLANILLA, igual que la guía de acabados (pedido de Angel, 2026-11-08):
   si el acabado tiene FOTO —Holográfica, Tornasolado, Matrix…— el encabezado es la foto y las celdas la
   llevan tenue de fondo; si es un color liso, el tinte de siempre (encabezado al 50%, celdas al 15%,
   tinta oscurecida hasta pasar 4.5:1). La foto manda sobre el color cuando hay las dos, que es el orden
   de la guía. Una foto que no cargó (`loaded === false`) o un catálogo sin `fotos` cae al color, y sin
   color queda sin teñir (Común, Glitter círculos).

   `loaded` se compara con `false` y no es «verdadero/falso»: esto se llamó una vez con `cols.map(
   columnStyleOf)`, que le pasa el ÍNDICE como segundo argumento, y la primera columna (el 0) caía al
   color en silencio. Sobre la foto el texto va en tinta oscura: el rótulo en una chapita clara y las
   tildes sobre un fondo que es casi blanco, así se lee con cualquiera sin medirlas una por una. */
export const CELL_WASH = 0.72
export function columnStyleOf(v, loaded = true) {
  if (v.foto && loaded !== false) return { photo: v.foto, headInk: '#1a1a1a', cellInk: '#1a1a1a' }
  if (!v.color) return null
  const head = tintOf(v.color, 0.5)
  const cell = tintOf(v.color, 0.15)
  return { head, cell, headInk: inkOn(v.color, head), cellInk: inkOn(v.color, cell) }
}

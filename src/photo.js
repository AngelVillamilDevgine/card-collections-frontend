/* LAS FOTOS SE ACHICAN EN EL TELÉFONO ANTES DE SUBIRLAS. La cámara de cualquier celular saca
 * cuatro o cinco megas por foto; una publicación lleva hasta cuatro y se sube con datos
 * móviles. Achicada a 1280 px de lado y en JPEG queda en unos 200 KB, que es lo que el
 * servidor espera (su techo de 800 KB es para una que llegue sin achicar, no el tamaño normal).
 *
 * De paso se le va todo lo que la cámara le pega adentro —la ubicación, sobre todo—: lo que
 * sale del canvas son sólo los píxeles.
 *
 * Y SE PUEDEN RECORTAR (2026-12-02, pedido de Angel: «que las imágenes que se cargan se
 * puedan recortar, vos sabrás las convenciones»). La convención que se eligió es la de
 * cualquier app que muestra fotos en una grilla: UN CUADRO FIJO, y lo que se mueve y se
 * acerca es la foto de abajo. El cuadro tiene la forma de la foto en el feed: lo que queda
 * adentro es exactamente lo que va a salir, sin sorpresas. El recorte es opcional; una foto
 * que nadie tocó se sube entera, como antes.
 *
 * EL CUADRO ES VERTICAL, DE 3 A 4, DESDE EL 2026-12-14 (fue cuadrado hasta ese día): es la
 * proporción de una carta y la de la foto de la tarjeta nueva del feed (`.market-card-photo`
 * en market.css). Las dos cosas se cambiaron juntas; un test las ata, con la miniatura del
 * formulario.
 *
 * El recorte se guarda EN PÍXELES DE LA FOTO (ya girada): { x, y, size }, donde `size` es el
 * ANCHO del cuadro; el alto sale de la proporción (`cropHeight`). Puede salirse de la foto
 * —cuando se aleja para que entre entera—, y lo que queda afuera sale blanco. Toda la cuenta
 * de acá abajo es pura y está probada en `listing.test.js`. */

export const PHOTO_MAX_SIDE = 1280
/* El mismo techo que el servidor (PHOTO_MAX_BYTES en market.js). */
export const PHOTO_MAX_BYTES = 800 * 1024
const PREVIEW_SIDE = 320
/* Lo más cerca que se puede llegar: el cuadro no baja de este ANCHO, en píxeles de la foto.
   Más cerca, lo que se sube es un pedacito borroso. */
const MIN_CROP_SIDE = 320
const MAX_ZOOM = 4
/* La forma del cuadro: ancho sobre alto. Es la de la foto de la tarjeta del feed. */
export const CROP_ASPECT = 3 / 4
/* El alto del cuadro, dado su ancho. */
export const cropHeight = (size) => size / CROP_ASPECT

/* Las medidas que entran en un cuadrado de `maxSide` sin deformar. Nunca agranda. */
export function fitInside(width, height, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/* LA FOTO EN GRANDE, DE CERCA (`PhotoZoom`, en Market.jsx): cuánto mide de ancho al acercarla.
   Es EL DOBLE de como se veía entera, medido en ese momento: lo que entra en su escenario —sin el
   relleno del botón, que está en la hoja (`.market-zoom-photo`) y un test compara— con la
   proporción de la foto. Con un ancho fijo en la hoja (fue `min(220vw, 1280px)`), en una pantalla
   grande una foto apaisada «de cerca» quedaba más CHICA que entera. Una foto que todavía no
   cargó no dice su proporción: se la toma por 3 a 4, que es la de casi todas. */
const ZOOM_PADDING = 12
const NEAR_SCALE = 2
export function nearWidth(stage) {
  if (!stage) return null
  const img = stage.querySelector('img')
  const ratio = img?.naturalWidth && img?.naturalHeight ? img.naturalWidth / img.naturalHeight : CROP_ASPECT
  const fit = Math.min(stage.clientWidth - 2 * ZOOM_PADDING, (stage.clientHeight - 2 * ZOOM_PADDING) * ratio)
  return Math.round(NEAR_SCALE * fit)
}

/* --- La cuenta del recorte ------------------------------------------------------------ */

/* Cuánto mide la foto después de girarla `turns` cuartos de vuelta. */
export const turnedSize = (width, height, turns) =>
  (turns % 2 ? { width: height, height: width } : { width, height })

/* El ancho del cuadro que llena la foto (el más grande que entra en ella) y el del cuadro en
   el que entra entera (el más chico que la contiene). */
const coverWidth = (width, height) => Math.min(width, height * CROP_ASPECT)
const wholeWidth = (width, height) => Math.max(width, height * CROP_ASPECT)
const centered = (size, width, height) => ({ x: (width - size) / 2, y: (height - cropHeight(size)) / 2, size })

/* El cuadro que LLENA: el más grande que entra en la foto, centrado. Es lo que el feed ya
   muestra de una foto sin recortar, y por eso es donde arranca el recorte. */
export const coverCrop = (width, height) => centered(coverWidth(width, height), width, height)

/* El cuadro en el que entra la foto ENTERA, con blanco a los costados o arriba y abajo. */
export const wholeCrop = (width, height) => centered(wholeWidth(width, height), width, height)

/* Entre qué tamaños puede estar el cuadro: del que deja entrar la foto entera al más
   cercano. El más cercano es cuatro veces lo que llena, sin bajar de MIN_CROP_SIDE; en una
   foto chiquita, que ya está por debajo de eso, no se puede acercar más que hasta llenar. */
export function cropLimits(width, height) {
  const cover = coverWidth(width, height)
  return { min: Math.min(cover, Math.max(MIN_CROP_SIDE, cover / MAX_ZOOM)), max: wholeWidth(width, height) }
}

/* Que el cuadro quede en un lugar que tenga sentido: en cada eje, si la foto alcanza a
   cubrirlo no puede asomar blanco de un solo lado (se corre hasta el borde y ahí frena); y
   si no alcanza, la foto va centrada. */
export function clampCrop(crop, width, height) {
  const { min, max } = cropLimits(width, height)
  const size = Math.min(max, Math.max(min, crop.size))
  /* `span` es lo que mide el cuadro en ese eje: su ancho, o su alto. */
  const along = (start, length, span) => (span >= length ? (length - span) / 2 : Math.min(length - span, Math.max(0, start)))
  return { x: along(crop.x, width, size), y: along(crop.y, height, cropHeight(size)), size }
}

/* Mover: `dx` y `dy` son cuánto se arrastró la FOTO, en píxeles de la foto. Arrastrarla a la
   derecha es mirar más a su izquierda, por eso resta. */
export const panCrop = (crop, dx, dy, width, height) =>
  clampCrop({ x: crop.x - dx, y: crop.y - dy, size: crop.size }, width, height)

/* Acercar (`factor` > 1) o alejar, dejando quieto un punto del cuadro: `fx`, `fy` van de 0 a
   1 y son dónde están los dedos o el cursor. Por omisión, el centro. */
export function zoomCrop(crop, factor, width, height, fx = 0.5, fy = 0.5) {
  const { min, max } = cropLimits(width, height)
  const size = Math.min(max, Math.max(min, crop.size / factor))
  return clampCrop({ x: crop.x + (crop.size - size) * fx, y: crop.y + (cropHeight(crop.size) - cropHeight(size)) * fy, size }, width, height)
}

/* LA BARRA de acercar: de 0 (entra entera) a 1 (lo más cerca). Va en escala logarítmica
   para que cada tramo de la barra acerque lo mismo, se esté lejos o cerca. */
export function sizeAt(position, width, height) {
  const { min, max } = cropLimits(width, height)
  return max * (min / max) ** Math.min(1, Math.max(0, position))
}
export function positionOf(size, width, height) {
  const { min, max } = cropLimits(width, height)
  if (min >= max) return 0
  return Math.min(1, Math.max(0, Math.log(size / max) / Math.log(min / max)))
}

/* --- Del archivo a los píxeles -------------------------------------------------------- */

/* `createImageBitmap` respeta cómo estaba girado el teléfono (la orientación EXIF) y no pasa
   por un `<img>`. Donde no está —Safari viejo— se cae a un `<img>` con la foto como `data:`,
   y NO como `blob:`: la política de seguridad del sitio (`public/_headers`) deja cargar
   imágenes `data:` y no `blob:`, y no vale la pena abrirla para esto. */
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* cae al camino de abajo */ }
  }
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('no es una imagen'))
    image.src = dataUrl
  })
}

/* La foto lista para dibujar: `{ source, width, height, close }`. Tira si el archivo no es
   una foto que el navegador sepa leer. Quien la pide la cierra cuando termina. */
export async function loadPhoto(file) {
  const source = await decode(file)
  return {
    source,
    width: source.naturalWidth ?? source.width,
    height: source.naturalHeight ?? source.height,
    close: () => source.close?.(),
  }
}

/* DIBUJAR UN RECORTE en un cuadro de `side` píxeles de ANCHO (el alto sale de la proporción).
   Es UNA sola función para lo que se ve mientras se recorta y para lo que se sube: si fueran
   dos, lo que se ve y lo que sale podrían no coincidir. El fondo va blanco: es lo que asoma
   cuando la foto entra entera, y de paso un PNG con transparencia no queda negro al pasarlo
   a JPEG. */
export function drawCrop(context, photo, edit, side) {
  const turned = turnedSize(photo.width, photo.height, edit.turns)
  const scale = side / edit.crop.size
  context.save()
  context.fillStyle = '#fff'
  context.fillRect(0, 0, side, Math.ceil(cropHeight(side)))
  context.imageSmoothingQuality = 'high'
  context.scale(scale, scale)
  context.translate(-edit.crop.x, -edit.crop.y)
  /* Desde acá las coordenadas son las de la foto ya girada: se la gira alrededor de su centro. */
  context.translate(turned.width / 2, turned.height / 2)
  context.rotate((edit.turns * Math.PI) / 2)
  context.drawImage(photo.source, -photo.width / 2, -photo.height / 2)
  context.restore()
}

function canvasOf(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/* Cuánto mide lo que sale de un recorte de `size` píxeles de ancho: vertical, con el lado
   largo —el alto— sin pasar de `maxSide`. Nunca se agranda: un recorte muy cercano sale del
   tamaño que tiene. Y nunca un lado en cero. */
export function cropOutput(size, maxSide) {
  const width = Math.max(1, Math.min(Math.round(maxSide * CROP_ASPECT), Math.round(size)))
  return { width, height: Math.max(1, Math.round(cropHeight(width))) }
}

/* La foto como se va a subir, o su miniatura: entera si nadie la recortó, y si no el cuadro
   elegido. */
function render(photo, edit, maxSide) {
  if (edit) {
    const { width, height } = cropOutput(edit.crop.size, maxSide)
    const canvas = canvasOf(width, height)
    drawCrop(canvas.getContext('2d'), photo, edit, width)
    return canvas
  }
  const { width, height } = fitInside(photo.width, photo.height, maxSide)
  const canvas = canvasOf(width, height)
  const context = canvas.getContext('2d')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(photo.source, 0, 0, width, height)
  return canvas
}

const toJpeg = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))

/* De la foto cargada a lo que se sube: `{ blob, preview }`. `edit` es `{ turns, crop }`, o
   null para subirla entera. `preview` es una miniatura `data:` para el formulario. */
export async function exportPhoto(photo, edit = null) {
  const canvas = render(photo, edit, PHOTO_MAX_SIDE)
  const preview = render(photo, edit, PREVIEW_SIDE).toDataURL('image/jpeg', 0.7)
  /* Casi siempre alcanza la primera. Las otras dos son para la foto rara que con mucho
     detalle se pasa del techo: antes que rechazarla, se la comprime más. */
  for (const quality of [0.82, 0.68, 0.5]) {
    const blob = await toJpeg(canvas, quality)
    if (blob && blob.size <= PHOTO_MAX_BYTES) return { blob, preview }
  }
  throw new Error('la foto pesa demasiado')
}

/* Del archivo elegido a lo que se sube, de una. */
export async function preparePhoto(file, edit = null) {
  const photo = await loadPhoto(file)
  try {
    return await exportPhoto(photo, edit)
  } finally {
    photo.close()
  }
}

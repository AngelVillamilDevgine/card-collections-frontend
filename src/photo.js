/* LAS FOTOS SE ACHICAN EN EL TELÉFONO ANTES DE SUBIRLAS. La cámara de cualquier celular saca
 * cuatro o cinco megas por foto; una publicación lleva hasta cuatro y se sube con datos
 * móviles. Achicada a 1280 px de lado y en JPEG queda en unos 200 KB, que es lo que el
 * servidor espera (su techo de 800 KB es para una que llegue sin achicar, no el tamaño normal).
 *
 * De paso se le va todo lo que la cámara le pega adentro —la ubicación, sobre todo—: lo que
 * sale del canvas son sólo los píxeles. */

export const PHOTO_MAX_SIDE = 1280
/* El mismo techo que el servidor (PHOTO_MAX_BYTES en market.js). */
export const PHOTO_MAX_BYTES = 800 * 1024
const PREVIEW_SIDE = 320

/* Las medidas que entran en un cuadrado de `maxSide` sin deformar. Nunca agranda. */
export function fitInside(width, height, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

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

function draw(source, maxSide) {
  const sourceWidth = source.naturalWidth ?? source.width
  const sourceHeight = source.naturalHeight ?? source.height
  const { width, height } = fitInside(sourceWidth, sourceHeight, maxSide)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  /* Un PNG con transparencia pasado a JPEG queda con el fondo NEGRO si no se pinta antes. */
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(source, 0, 0, width, height)
  return canvas
}

const toJpeg = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))

/* De un archivo elegido a lo que se sube: `{ blob, preview }`. `preview` es una miniatura
   `data:` para mostrarla en el formulario mientras la de verdad todavía no subió. Tira si
   el archivo no es una foto que el navegador sepa leer. */
export async function preparePhoto(file) {
  const source = await decode(file)
  try {
    const canvas = draw(source, PHOTO_MAX_SIDE)
    const preview = draw(source, PREVIEW_SIDE).toDataURL('image/jpeg', 0.7)
    /* Casi siempre alcanza la primera. Las otras dos son para la foto rara que con mucho
       detalle se pasa del techo: antes que rechazarla, se la comprime más. */
    for (const quality of [0.82, 0.68, 0.5]) {
      const blob = await toJpeg(canvas, quality)
      if (blob && blob.size <= PHOTO_MAX_BYTES) return { blob, preview }
    }
    throw new Error('la foto pesa demasiado')
  } finally {
    source.close?.()
  }
}

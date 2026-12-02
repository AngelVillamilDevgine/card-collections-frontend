/* `/p/<id>`: LA DIRECCIÓN QUE SE COMPARTE de una publicación del Mercado. Es una función de
 * Cloudflare Pages —lo único de este sitio que no es un archivo estático— y existe para una
 * sola cosa: que WhatsApp muestre la foto de portada, el título y el precio en la vista previa.
 * El porqué y el HTML, en `src/share-page.js`.
 *
 * Le pregunta a la API por esa publicación (una ruta pública que devuelve sólo lo que ya está
 * a la vista) y contesta la página. Si la publicación no existe, no está publicada o la API no
 * contesta, la página es la genérica del Mercado: nunca un error, que en una vista previa se
 * ve como un enlace roto.
 *
 * SÓLO `/p/*` pasa por acá: lo dice `public/_routes.json`. Sin eso, cada archivo del sitio
 * contaría contra el cupo diario de funciones. */
import { sharePage, SHARE_HEADERS } from '../../src/share-page.js'

const API = 'https://api.cromeros.com.ar'

export async function onRequestGet({ params }) {
  const id = String(params.id ?? '')
  let listing = null
  /* Lo que no tiene forma de número ni viaja a la API. */
  if (/^[1-9]\d{0,9}$/.test(id)) {
    try {
      const response = await fetch(`${API}/api/market/share/${id}`, { headers: { accept: 'application/json' } })
      if (response.ok) listing = await response.json()
    } catch { /* sin API, la tarjeta genérica */ }
  }
  return new Response(sharePage(listing), { headers: SHARE_HEADERS })
}

/* `/p/<id>`: LA PRIMERA FORMA del enlace de una publicación del Mercado. Hoy el enlace es
 * `/p?n=<id>` (lo atiende `index.js`, acá al lado; el porqué del cambio está en
 * `src/share-page.js`), pero ésta SIGUE ANDANDO: hay enlaces con esta forma ya compartidos, y
 * un enlace que alguien mandó por WhatsApp no se puede corregir.
 *
 * Es una función de Cloudflare Pages —junto con `index.js`, lo único de este sitio que no es
 * un archivo estático— y existe para una sola cosa: que WhatsApp muestre la foto de portada,
 * el título y el precio en la vista previa.
 *
 * SÓLO `/p` y `/p/*` pasan por funciones: lo dice `public/_routes.json`. Sin eso, cada archivo
 * del sitio contaría contra el cupo diario de funciones. */
import { shareResponse } from '../../src/share-page.js'

export const onRequestGet = ({ params }) => shareResponse(params.id)

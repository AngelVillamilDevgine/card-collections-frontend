/* `/p?n=<id>`: LA DIRECCIÓN DE UNA PUBLICACIÓN del Mercado. Es la que muestra la barra del
 * navegador mientras se la mira y la que arma el botón «Compartir», así que es la que termina
 * pegada en un chat; esta función le contesta al robot de WhatsApp la foto de portada, el
 * título y el precio, y a la persona la manda a la publicación adentro de la app.
 *
 * Qué contesta y por qué la dirección tiene esta forma, en `src/share-page.js`. */
import { shareResponse } from '../../src/share-page.js'

export const onRequestGet = ({ request }) => shareResponse(new URL(request.url).searchParams.get('n'))

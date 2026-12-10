/* LA PÁGINA QUE VE EL ROBOT cuando alguien comparte una publicación del Mercado (2026-12-02).
 * Angel: «quiero que cuando yo comparta la url me use la imagen de portada el preview, al
 * menos en WhatsApp».
 *
 * WhatsApp —y cualquier otro que arme una vista previa— pide la dirección y lee las etiquetas
 * `og:` del HTML que le llega. No ejecuta JavaScript y nunca ve lo que va después de un `#`,
 * así que la dirección de la app (`/collection#mercado/p/12`) le muestra la tarjeta genérica
 * del sitio. Por eso lo que se comparte es `/p?n=12`, y esa dirección contesta ESTO: una página
 * mínima con la foto de portada, el título y el precio en sus etiquetas, que a la persona la
 * manda derecho a la publicación adentro de la app.
 *
 * La contestan dos funciones de Cloudflare Pages (`functions/p/`) con lo que les da la API.
 * Vive acá, y sin importar nada, para poder probarla con `node --test`: es HTML armado con
 * texto que escribió un usuario, y que quede bien escapado es lo que hay que poder demostrar.
 *
 * La redirección es un `<meta http-equiv="refresh">` y no un script: la página va sin una
 * línea de JavaScript, así que su política de seguridad puede prohibirlo todo.
 *
 * LA DIRECCIÓN ES `/p?n=12`, Y ES LA QUE MUESTRA LA BARRA DEL NAVEGADOR mientras se mira una
 * publicación (2026-12-02). Angel compartió lo que tenía en la barra —`/collection#mercado/p/1`—
 * y la vista previa salió genérica: es lo que hace cualquiera, y con un `#` no tiene arreglo.
 * Así que la app deja en la barra una dirección que el servidor SÍ puede leer (ver `routes.js`).
 *
 * Va con `?n=` y no como `/p/12`, que fue la primera forma y sigue andando para los enlaces
 * que ya salieron: la app nunca se recarga, así que esa dirección pasa a ser la del documento,
 * y contra ella se resuelve todo lo relativo —`./logo.png`, las fotos de los catálogos, el
 * manifest—. Desde `/p/12` eso sería `/p/logo.png`; desde `/p?n=12` sigue siendo la raíz,
 * igual que desde `/collection`. Con un solo tramo de ruta no hay nada que auditar. */

export const SITE = 'https://cromeros.com.ar'
const API = 'https://api.cromeros.com.ar'
const FALLBACK_IMAGE = `${SITE}/icono-512.png`

/* El enlace de una publicación, entero. */
export const shareLink = (id) => `${SITE}/p?n=${id}`
/* Y el del catálogo de un vendedor (2026-12-02): todo lo suyo que está a la vista, en una
   dirección. Misma forma y misma función; cambia la letra. */
export const sellerLink = (id) => `${SITE}/p?v=${id}`
const ID = /^[1-9]\d{0,9}$/

/* Todo lo que viene de afuera pasa por acá antes de tocar el HTML. */
export const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/* «$ 12.000», a mano y sin `Intl`: esto corre en el borde de Cloudflare, y no vale la pena
   depender de qué idiomas trae ese motor para poner tres puntos. */
export const pesos = (price) => `$ ${String(Math.trunc(Number(price) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`

/* Sólo se acepta como portada una dirección https: lo que llegue con otra forma no se pone en
   la página, y va el ícono del sitio. */
const safeImage = (url) => (typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/.test(url) ? url : FALLBACK_IMAGE)

/* LA PÁGINA, que es una sola para todo lo que se comparte: cambia qué dice la tarjeta y a
   dónde manda. TODO lo que entra pasa por `escapeHtml` acá, en un solo lugar: quien arma una
   tarjeta nueva no puede olvidarse de escapar. */
function page({ title, description, image, url, target, alt, open }) {
  const e = escapeHtml
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Cromeros · Mercado">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${e(url)}">
<meta property="og:image" content="${e(image)}">
<meta property="og:image:alt" content="${e(alt)}">
<meta name="twitter:card" content="${image !== FALLBACK_IMAGE ? 'summary_large_image' : 'summary'}">
<meta http-equiv="refresh" content="0; url=${e(target)}">
</head>
<body>
<p><a href="${e(target)}">Abrir ${e(open)} en la app</a></p>
</body>
</html>
`
}

/* Sin nada que mostrar —la publicación no está a la vista, el vendedor no tiene ninguna, la API
   no contesta— la tarjeta es la del Mercado, y la persona cae en el feed. */
const marketPage = () => page({
  title: 'Mercado de Cromeros',
  description: 'Cartas, lotes y sobres de Dragon Ball Z, publicados por coleccionistas.',
  image: FALLBACK_IMAGE,
  url: `${SITE}/collection`,
  target: '/collection#mercado',
  alt: 'Cromeros',
  open: 'el Mercado',
})

/* `listing` es lo que contesta `GET /api/market/share/:id` —{ id, title, price, negotiable,
   sold, cover }— o null si esa publicación no está a la vista.
   UNA VENDIDA CONSERVA SU TARJETA (2026-12-10): sigue a la vista, así que su enlace se sigue
   abriendo, y la tarjeta lo dice adelante de todo («Vendido · …»). Sólo con un `true` de
   verdad: una API de antes, que no manda el campo, da la tarjeta de siempre. */
export function sharePage(listing) {
  const id = listing && Number.isInteger(listing.id) && listing.id > 0 ? listing.id : null
  if (!id) return marketPage()
  const sold = listing.sold === true
  return page({
    title: sold
      ? `Vendido · ${listing.title} · ${pesos(listing.price)}`
      : `${listing.title} · ${pesos(listing.price)}${listing.negotiable ? ' (negociable)' : ''}`,
    description: sold
      ? 'Esta publicación ya se vendió. Mirá lo que hay en el Mercado de cromeros.com.ar: cartas, lotes y sobres de Dragon Ball Z.'
      : 'Mirá esta publicación en el Mercado de cromeros.com.ar: cartas, lotes y sobres de Dragon Ball Z.',
    image: safeImage(listing.cover),
    url: shareLink(id),
    target: `/collection#mercado/p/${id}`,
    alt: listing.title,
    open: 'la publicación',
  })
}

/* EL CATÁLOGO DE UN VENDEDOR (2026-12-02). `listings` es lo que contesta
   `GET /api/market/public/listings?seller=<id>`: lo que ese vendedor tiene a la vista, cada
   una con `seller: { id, name, province }` y sus fotos. De ahí sale todo —cómo se llama, de
   dónde es, cuántas tiene y la portada de la más nueva—: no hay una ruta de «perfil», así que de
   quien no tiene nada publicado no se puede armar ninguna tarjeta.

   Sólo cuentan las que dicen ser de ESE vendedor: si la API contestara el feed entero —una
   versión vieja que no conoce el filtro—, la tarjeta sería la del Mercado y no «Publicaciones
   de Fulano» con las cartas de todos. */
export function sellerPage(sellerId, listings) {
  const id = ID.test(String(sellerId ?? '')) ? Number(sellerId) : null
  const own = id && Array.isArray(listings) ? listings.filter((l) => l?.seller?.id === id) : []
  if (!own.length) return marketPage()
  const text = (value) => (typeof value === 'string' ? value.trim() : '')
  const who = text(own[0].seller.name) || 'un coleccionista'
  const where = text(own[0].seller.province)
  /* La portada es la de la más nueva que está EN VENTA: desde que lo vendido sigue a la vista,
     la más nueva puede ser una vendida, y no es lo que hay que mostrar primero. Si son todas
     vendidas, la más nueva. */
  const front = own.find((l) => l.status !== 'sold') ?? own[0]
  return page({
    title: `Publicaciones de ${who}${where ? ` · ${where}` : ''}`,
    description: `${own.length === 1 ? '1 publicación' : `${own.length} publicaciones`} en el Mercado de cromeros.com.ar: cartas, lotes y sobres de Dragon Ball Z.`,
    image: safeImage(front.photos?.[0]?.url),
    url: sellerLink(id),
    target: `/collection#mercado/v/${id}`,
    alt: `Publicaciones de ${who}`,
    open: 'sus publicaciones',
  })
}

/* Las cabeceras de esa página. `_headers` NO se aplica a lo que contesta una función, así que
   la política de seguridad va acá: nada de scripts, nada de nada salvo la imagen. Cinco
   minutos de caché: lo que tarda en dejar de verse una publicación que se pausó. */
export const SHARE_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'content-security-policy': "default-src 'none'; img-src https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
  'referrer-policy': 'strict-origin-when-cross-origin',
}

/* LO QUE CONTESTAN LAS DOS FUNCIONES (`functions/p/index.js` para `/p?n=12` y
   `functions/p/[id].js` para `/p/12`): le preguntan a la API por esa publicación —una ruta
   pública que devuelve sólo lo que ya está a la vista— y arman la página. Si no existe, no
   está publicada o la API no contesta, sale la tarjeta genérica del Mercado: nunca un error,
   que en una vista previa se ve como un enlace roto. Lo que no tiene forma de número ni viaja
   a la API. Vive acá y no en las funciones para que las dos no puedan contestar distinto. */
export async function shareResponse(rawId) {
  const id = String(rawId ?? '')
  let listing = null
  if (ID.test(id)) {
    try {
      const response = await fetch(`${API}/api/market/share/${id}`, { headers: { accept: 'application/json' } })
      if (response.ok) listing = await response.json()
    } catch { /* sin API, la tarjeta genérica */ }
  }
  return new Response(sharePage(listing), { headers: SHARE_HEADERS })
}

/* Lo mismo para el catálogo de un vendedor: una sola pregunta a la API, por la ruta pública
   del feed con su filtro. Lo que falle, la tarjeta del Mercado. */
export async function sellerResponse(rawId) {
  const id = String(rawId ?? '')
  let listings = []
  if (ID.test(id)) {
    try {
      const response = await fetch(`${API}/api/market/public/listings?seller=${id}`, { headers: { accept: 'application/json' } })
      if (response.ok) listings = (await response.json())?.listings ?? []
    } catch { /* sin API, la tarjeta genérica */ }
  }
  return new Response(sellerPage(id, listings), { headers: SHARE_HEADERS })
}

/* QUÉ CONTESTA `/p` SEGÚN LO QUE TRAE LA DIRECCIÓN: con `n`, una publicación; con `v` (y sin
   `n`), el catálogo de un vendedor; sin ninguno, la tarjeta del Mercado. Es UNA sola pregunta a
   la API por pedido, nunca dos: si vienen los dos manda la publicación, igual que en `routes.js`. */
export const linkResponse = (query) =>
  (!query.has('n') && query.has('v') ? sellerResponse(query.get('v')) : shareResponse(query.get('n')))

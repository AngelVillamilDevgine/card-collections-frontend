/* LA PÁGINA QUE VE EL ROBOT cuando alguien comparte una publicación del Mercado (2026-12-02).
 * Angel: «quiero que cuando yo comparta la url me use la imagen de portada el preview, al
 * menos en WhatsApp».
 *
 * WhatsApp —y cualquier otro que arme una vista previa— pide la dirección y lee las etiquetas
 * `og:` del HTML que le llega. No ejecuta JavaScript y nunca ve lo que va después de un `#`,
 * así que la dirección de la app (`/collection#mercado/p/12`) le muestra la tarjeta genérica
 * del sitio. Por eso lo que se comparte es `/p/12`, y esa dirección contesta ESTO: una página
 * mínima con la foto de portada, el título y el precio en sus etiquetas, que a la persona la
 * manda derecho a la publicación adentro de la app.
 *
 * La arma `functions/p/[id].js` (una función de Cloudflare Pages) con lo que le da la API. Vive
 * acá, y sin importar nada, para poder probarla con `node --test`: es HTML armado con texto
 * que escribió un usuario, y que quede bien escapado es lo que hay que poder demostrar.
 *
 * La redirección es un `<meta http-equiv="refresh">` y no un script: la página va sin una
 * línea de JavaScript, así que su política de seguridad puede prohibirlo todo. */

export const SITE = 'https://cromeros.com.ar'
const FALLBACK_IMAGE = `${SITE}/icono-512.png`

/* Todo lo que viene de afuera pasa por acá antes de tocar el HTML. */
export const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/* «$ 12.000», a mano y sin `Intl`: esto corre en el borde de Cloudflare, y no vale la pena
   depender de qué idiomas trae ese motor para poner tres puntos. */
export const pesos = (price) => `$ ${String(Math.trunc(Number(price) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`

/* Sólo se acepta como portada una dirección https: lo que llegue con otra forma no se pone en
   la página, y va el ícono del sitio. */
const safeImage = (url) => (typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/.test(url) ? url : FALLBACK_IMAGE)

/* `listing` es lo que contesta `GET /api/market/share/:id` —{ id, title, price, negotiable,
   cover }— o null si esa publicación no está a la vista. Sin publicación la tarjeta es la del
   Mercado, y la persona cae en el feed. */
export function sharePage(listing) {
  const id = listing && Number.isInteger(listing.id) && listing.id > 0 ? listing.id : null
  const target = id ? `/collection#mercado/p/${id}` : '/collection#mercado'
  const title = id
    ? `${listing.title} · ${pesos(listing.price)}${listing.negotiable ? ' (negociable)' : ''}`
    : 'Mercado de Cromeros'
  const description = id
    ? 'Mirá esta publicación en el Mercado de cromeros.com.ar: cartas, lotes y sobres de Dragon Ball Z.'
    : 'Cartas, lotes y sobres de Dragon Ball Z, publicados por coleccionistas.'
  const image = id ? safeImage(listing.cover) : FALLBACK_IMAGE
  const url = id ? `${SITE}/p/${id}` : `${SITE}/collection`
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
<meta property="og:image:alt" content="${e(id ? listing.title : 'Cromeros')}">
<meta name="twitter:card" content="${id && image !== FALLBACK_IMAGE ? 'summary_large_image' : 'summary'}">
<meta http-equiv="refresh" content="0; url=${e(target)}">
</head>
<body>
<p><a href="${e(target)}">Abrir ${id ? 'la publicación' : 'el Mercado'} en la app</a></p>
</body>
</html>
`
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

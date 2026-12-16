/* LAS PUBLICACIONES DEL MERCADO, la parte que no necesita pantalla: cómo se llama una, cuánto
 * sale, en qué estado está y qué se puede hacer con ella. Vive aparte de `Market.jsx` para
 * poder probarla con `node --test`, que es como se prueba toda la lógica de esta app.
 *
 * Los límites de acá son los MISMOS que valida el servidor (`backend/src/market.js`). No se
 * pueden importar de un repo al otro: si se toca uno, se toca el otro. El servidor dice la
 * última palabra; esto existe para avisar al lado del campo, sin viaje. */
import { cardName, numbersOf, parseSlotKey, slotKey, variantsFor } from './collections.js'
import { CONDITIONS } from './conditions.js'
import { formatPrice } from './money.js'
import { SITE, shareLink, sellerLink } from './share-page.js'

/* Los tres tipos de publicación. El id es lo que se guarda; el rótulo, lo que se lee. */
export const LISTING_KINDS = [
  { id: 'card', label: 'Carta' },
  { id: 'lot', label: 'Lote' },
  { id: 'sealed', label: 'Sellado' },
]
export const kindLabel = (id) => LISTING_KINDS.find((k) => k.id === id)?.label ?? ''

export const TITLE_MAX = 80
export const DESCRIPTION_MAX = 1000
export const PRICE_MAX = 99_999_999
export const MAX_PHOTOS = 4

/* El precio se escribe igual acá y en el aviso de la app: `money.js`. */
export { formatPrice }

/* EL PRECIO SE TIPEA COMO SALGA —«12.000», «$ 12000», «12 000»— y vale lo que dicen sus
   dígitos, en pesos enteros. Lo único que se mira antes es una cola de centavos («,50» o
   «.5»): sin sacarla, «12.000,50» serían un millón doscientos mil. Un punto seguido de TRES
   dígitos no es eso: es el separador de miles de acá. */
export function parsePrice(text) {
  const digits = String(text ?? '').trim().replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '')
  if (!digits) return null
  const price = Number(digits)
  return price >= 1 && price <= PRICE_MAX ? price : null
}

/* EL TÍTULO DE UNA CARTA LO ARMA LA APP, no la persona (decisión de Angel: «se elige del
   catálogo»). Así todas las publicaciones de la misma carta se llaman igual y se pueden
   cruzar con lo que le falta a cada uno.

   El número sale de `cardLabel`, que es la única respuesta a «cómo se llama esta carta»
   (504E, F504, Manual 1). Adelante va «Carta» salvo que el rótulo ya sea una palabra:
   «Carta Manual 1» o «Carta Leyenda 3» no lo dice nadie. Ese primer tramo lo arma `cardName`
   (en `collections.js`), que es también el renglón del aviso de «se vende una carta que te
   falta». Si con la colección no entra en el ancho que acepta el servidor, la colección se
   cae: la expansión ya la identifica. */
export function cardTitle(collectionName, exp, n, variant = null) {
  const named = cardName(exp, n, variant)
  const full = `${named} · ${exp.nombre} · ${collectionName}`
  if (full.length <= TITLE_MAX) return full
  const short = `${named} · ${exp.nombre}`
  return short.length <= TITLE_MAX ? short : `${short.slice(0, TITLE_MAX - 1)}…`
}

/* DE LO QUE SE ELIGIÓ EN EL FORMULARIO A LO QUE VIAJA. Devuelve `{ payload }` o
   `{ error, field }` — el campo, para poder decirlo al lado y llevar el foco ahí.

   `form`: { kind, collection, expansionId, number, variantId, condition, title,
             description, price, negotiable }, todo como sale de los controles (texto).
   `catalogs` es el mapa de álbumes cargados y `collections` la lista con sus nombres. */
export function buildListing(form, catalogs, collections) {
  if (!LISTING_KINDS.some((k) => k.id === form.kind)) return { error: 'Elegí qué estás publicando.', field: 'kind' }

  let title
  let collection = null
  let cardKey = null
  let condition = null

  if (form.kind === 'card') {
    const album = catalogs?.[form.collection]
    const name = collections.find((c) => c.id === form.collection)?.name
    if (!album || !name) return { error: 'Elegí de qué colección es.', field: 'collection' }
    const exp = album.expansiones.find((e) => e.id === form.expansionId)
    if (!exp) return { error: 'Elegí de qué expansión es.', field: 'expansion' }
    const digits = String(form.number ?? '').replace(/\D/g, '')
    const n = digits ? Number(digits) : NaN
    if (!(exp.cardNumbers ?? numbersOf(exp)).includes(n))
      return { error: 'Ese número no es de esa expansión.', field: 'number' }
    /* Con variantes hay más de una respuesta posible, así que se pregunta — la regla de
       siempre de la app. Y sólo vale una de las que esa carta ofrece. */
    const offered = variantsFor(exp, n)
    const variant = offered.find((v) => v.id === form.variantId) ?? null
    if (offered.length && !variant) return { error: 'Elegí en qué variante es.', field: 'variant' }
    /* El estado sólo existe en los álbumes que lo usan (Leyenda marca por variante). */
    if (album.condicion) {
      if (!CONDITIONS.some((c) => c.id === form.condition)) return { error: 'Elegí en qué estado está.', field: 'condition' }
      condition = form.condition
    }
    collection = form.collection
    cardKey = slotKey(exp.id, n, variant?.id)
    title = cardTitle(name, exp, n, variant)
  } else {
    title = String(form.title ?? '').trim().replace(/\s+/g, ' ')
    if (!title) return { error: 'Ponele un título.', field: 'title' }
    if (title.length > TITLE_MAX) return { error: `El título no puede pasar de ${TITLE_MAX} letras.`, field: 'title' }
    /* «Varias» es no decir ninguna: un lote puede mezclar colecciones. */
    if (form.collection) {
      if (!collections.some((c) => c.id === form.collection)) return { error: 'Esa colección no existe.', field: 'collection' }
      collection = form.collection
    }
  }

  const description = String(form.description ?? '').replace(/\r\n/g, '\n').trim()
  if (description.length > DESCRIPTION_MAX)
    return { error: `La descripción no puede pasar de ${DESCRIPTION_MAX} letras.`, field: 'description' }

  const price = parsePrice(form.price)
  if (price === null) return { error: 'Poné el precio en pesos, sin centavos.', field: 'price' }

  return { payload: { kind: form.kind, title, description, price, negotiable: form.negotiable === true, collection, cardKey, condition } }
}

/* DE UNA PUBLICACIÓN GUARDADA AL FORMULARIO (2026-12-15): con qué arranca el formulario cuando
   se EDITA. Es el camino inverso de `buildListing`, y lo que hay que sostener es que abrir y
   guardar sin tocar nada no cambie nada: lo ata un test que recorre los catálogos.

   La carta sale de su clave. La parte de la expansión no se puede partir por guion —los ids
   llevan guiones y el sufijo de variante también—, así que la resuelve `parseSlotKey`, la misma
   que usa el resto de la app. SI EL CATÁLOGO YA NO CONOCE ESA CARTA (o esa variante), NO SE
   INVENTA: queda por elegir, y `buildListing` no deja guardar hasta que se elija. */
export function formFromListing(listing, catalogs) {
  const form = {
    kind: listing.kind, collection: listing.collection ?? '', expansionId: '', number: '', variantId: '',
    condition: listing.condition ?? 'bien', title: '', description: listing.description ?? '',
    price: String(listing.price), negotiable: listing.negotiable === true,
  }
  if (listing.kind !== 'card') return { ...form, title: listing.title }
  const slot = parseSlotKey(listing.cardKey, catalogs)
  const collection = slot?.exp ? Object.keys(catalogs ?? {}).find((id) => catalogs[id]?.expansiones?.includes(slot.exp)) : null
  if (!collection || !(slot.exp.cardNumbers ?? numbersOf(slot.exp)).includes(slot.n)) return form
  const offered = variantsFor(slot.exp, slot.n).some((v) => v.id === slot.variantId)
  return { ...form, collection, expansionId: slot.exp.id, number: String(slot.n), variantId: offered ? slot.variantId : '' }
}

/* AL GUARDAR UNA EDICIÓN LAS FOTOS VAN DE A UNA —las que se sacaron y las nuevas—, y el servidor
   no deja que una publicación que ya salió se quede sin fotos ni que pase de `MAX_PHOTOS`. Así
   que el orden importa: cambiar la única foto es «primero subo la nueva», y con cuatro y
   cambiando una es «primero saco». En vez de pensar cada caso, se decide EL PASO QUE SIGUE
   mirando cuántas hay ahora: se saca mientras quede más de una, y si no, se sube.
   `count`: las que el servidor tiene en este momento; `toRemove` y `toUpload`: cuántas faltan
   sacar y subir. Devuelve 'remove', 'upload' o null cuando no queda nada por hacer. */
export function nextPhotoStep(count, toRemove, toUpload) {
  if (toRemove > 0 && count > 1) return 'remove'
  if (toUpload > 0 && count < MAX_PHOTOS) return 'upload'
  return null
}

/* --- La tarjeta del feed -------------------------------------------------------------- */

/* LA TARJETA NO MUESTRA EL TÍTULO DE CORRIDO (2026-12-14): lo parte en renglones, que es lo
   que deja leer veinte cartas parecidas de un vistazo. Arriba la colección (`eyebrow`),
   grande el número con su variante (`title`) y debajo la expansión (`sub`). `state` es el
   estado de la carta, con la clase de sus colores, o null.

   El título de una carta lo armó `cardTitle` con « · » entre las partes: partirlo por ahí es
   desarmar lo que esa función armó, y un test recorre todas las cartas de todos los catálogos
   para que las dos no se separen. El de un lote o un sellado lo escribió una persona: va
   entero, tenga lo que tenga adentro.

   La colección sale de la lista de la app; si esta versión no la conoce —una pestaña abierta
   de antes de que se sumara—, del propio título. */
export function cardParts(listing, collections = []) {
  const collection = collections.find((c) => c.id === listing.collection)?.name ?? null
  const condition = CONDITIONS.find((c) => c.id === listing.condition)
  const state = condition ? { label: condition.label, css: condition.css } : null
  if (listing.kind !== 'card') {
    return { eyebrow: [kindLabel(listing.kind), collection].filter(Boolean).join(' · '), title: listing.title, sub: null, state }
  }
  const [head, expansion = null, named = null] = String(listing.title).split(' · ')
  return { eyebrow: collection ?? named ?? kindLabel('card'), title: head, sub: expansion, state }
}

/* --- Cómo estás con la carta de una publicación -------------------------------------- */

/* LO QUE DICE LA PUBLICACIÓN ABIERTA SOBRE ESA CARTA Y TU COLECCIÓN (2026-12-15). La regla —si te
   falta, si la tenés, en qué variante— la da `cardStanding` (en `collections.js`); acá sólo se
   escribe. Una frase fuerte (`title`) y, debajo, el detalle (`detail`, o null).
     · `tone`: cómo se pinta el bloque. «call» LLAMA —te falta, o la que se vende está mejor que
       la tuya—; «have», ya la tenés; «plain», ni una ni otra (no empezaste esa expansión).
     · `tile`: los colores del cuadrito con el número, que son los de esa carta en TU álbum
       (`missing`, o la clase de su estado, o `owned` donde no hay estado).
   EL ESTADO EN QUE LA TENÉS (lo eligió Angel por el formulario): «La tenés para reemplazar», y
   si la que se vende está en MEJOR estado que la tuya, lo dice y llama: es para lo que sirve
   anotar una carta como «para reemplazar». */
const CONDITION_RANK = { reemplazar: 0, bien: 1, perfecta: 2 }
const HELD_ONE = { bien: 'en buen estado', perfecta: 'perfecta', reemplazar: 'para reemplazar' }
const HELD_MANY = { bien: 'en buen estado', perfecta: 'perfectas', reemplazar: 'para reemplazar' }
/* «Azul», «Azul y Rojo», «Común, Azul y Rojo»; con más de tres, las dos primeras y cuántas más. */
const listNames = (names) => (names.length <= 1 ? names[0] ?? ''
  : names.length <= 3 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
    : `${names.slice(0, 2).join(', ')} y ${names.length - 2} más`)

export function standingText(standing, listing) {
  if (!standing) return null
  const { kind, count, condition, variant, heldIn, expansion } = standing
  if (kind === 'missing') return { tone: 'call', tile: 'missing', title: 'Te falta', detail: 'Es de una expansión que estás juntando.' }
  if (kind === 'unstarted') return { tone: 'plain', tile: 'missing', title: 'No la tenés', detail: `Todavía no empezaste ${expansion}.` }
  if (kind === 'variant') {
    return { tone: 'call', tile: 'missing', title: 'Te falta esta variante',
      detail: heldIn.length ? `La tenés en ${listNames(heldIn)}.` : 'La tenés, pero no en esta variante.' }
  }
  if (condition) {
    const mine = count > 1 ? `Tenés ${count}, ${HELD_MANY[condition] ?? HELD_MANY.bien}.` : `La tenés ${HELD_ONE[condition] ?? HELD_ONE.bien}.`
    const better = CONDITION_RANK[listing?.condition] > (CONDITION_RANK[condition] ?? CONDITION_RANK.bien)
    return { tone: better ? 'call' : 'have', tile: CONDITIONS.find((c) => c.id === condition)?.css ?? 'good', title: 'Ya la tenés',
      detail: better ? `${mine} Ésta está ${HELD_ONE[listing.condition]}.` : mine }
  }
  /* Donde no hay estado, lo que se junta son las variantes: en cuál la tenés. */
  const detail = variant ? (count > 1 ? `Tenés ${count} en ${variant}.` : `La tenés en ${variant}.`)
    : heldIn.length ? `La tenés en ${listNames(heldIn)}.`
      : count > 1 ? `Tenés ${count}.` : null
  return { tone: 'have', tile: 'owned', title: 'Ya la tenés', detail }
}

/* --- En qué anda una publicación ------------------------------------------------------ */

const STATUS_LABELS = {
  draft: 'Borrador',
  pending: 'En revisión',
  approved: 'Publicada',
  paused: 'Pausada',
  sold: 'Vendido',
  rejected: 'No aprobada',
}

/* NADA VENCE (2026-12-14). Angel: «¿por qué después de 30 días se borran? eso no está bien».
   Hubo un estado más que no se guardaba, el de una publicada a la que se le había pasado el
   plazo de 30 días: el servidor dejaba de mostrarla y a su dueño se le ofrecía volver a
   ponerla. Hoy una publicación en venta sigue a la vista hasta que su dueño la pausa, la vende
   o la borra, y el estado es el que está guardado.
   El cartel de una vendida dice «VENDIDO», no «Vendida» como los otros (que hablan de la
   publicación): es lo que se vendió —una carta, un lote, una caja—, es el único que ven todos,
   y es la palabra que pidió Angel. */
export function statusOf(listing) {
  return { id: listing.status, label: STATUS_LABELS[listing.status] ?? listing.status }
}

/* EL FILTRO POR EXPANSIÓN DEL FEED (2026-12-15). Angel: «cuando selecciono una colección que se
   renderice otro filtro (nuevo) que sea por expansión». Lo aplica el servidor —el feed llega de
   a páginas— y acá se decide qué se ofrece y cuál vale:
     · se ofrecen las expansiones de la colección ELEGIDA, todas y en el orden del catálogo, con
       el nombre de su banda. Sin colección elegida, o con su catálogo todavía viajando, ninguna:
       el desplegable no se dibuja;
     · la elegida vale sólo si es de esa colección (`null` es «no filtra»).
   Trae sólo CARTAS: un lote o algo sellado no es de ninguna expansión. */
export const expansionChoices = (catalogs, collection) =>
  (catalogs?.[collection]?.expansiones ?? []).map((e) => ({ id: e.id, name: e.nombre }))
export const chosenExpansion = (choices, expansion) => (choices.some((e) => e.id === expansion) ? expansion : null)

/* SE EDITA MIENTRAS ESTÁ VIVA (2026-12-15): borrador, en revisión, publicada o pausada. Una
   vendida es un estado final, y una que no se aprobó se borra. Es la misma lista que
   `EDITABLE` en el backend (market.js), que es quien dice la última palabra. */
const EDITABLE = ['draft', 'pending', 'approved', 'paused']
export const canEdit = (listing) => EDITABLE.includes(listing.status)

/* Lo que su dueño puede hacer, en el orden en que se ofrece. Son los movimientos que el
   servidor acepta (OWNER_MOVES y EDITABLE en market.js); lo que no está acá, el servidor lo
   rechaza. Un borrador sin fotos no se puede publicar: se lo edita para agregarle una. */
export function ownerActions(listing) {
  const status = statusOf(listing).id
  if (status === 'draft') return listing.photos.length ? ['publish', 'edit', 'delete'] : ['edit', 'delete']
  if (status === 'pending') return ['edit', 'delete']
  if (status === 'approved') return ['pause', 'edit', 'sold', 'delete']
  if (status === 'paused') return ['resume', 'edit', 'sold', 'delete']
  return ['delete']
}

export const conditionName = (id) => CONDITIONS.find((c) => c.id === id)?.label ?? null

/* El WhatsApp al vendedor, con el mensaje ya escrito y diciendo de dónde viene: quien lo
   recibe puede tener diez publicaciones y no sabe por cuál le escriben.

   LLEVA EL ENLACE DE ESA PUBLICACIÓN (2026-12-15), y no la dirección del sitio. Angel, que es
   quien más vende: «para marcarla como vendida tengo que hacer un quilombo» — recibía el
   título y tenía que salir a buscar cuál era entre las suyas. Con el enlace, la toca y cae en
   su publicación, con «Marcar como vendido» ahí. Es el mismo de «Compartir» (`shareLink`).
   Va SOLO EN EL ÚLTIMO RENGLÓN Y ES LA ÚNICA DIRECCIÓN DEL MENSAJE: WhatsApp arma la vista
   previa con la primera que encuentra, y con «www.cromeros.com.ar» adelante mostraba la
   tarjeta del sitio en lugar de la foto de la publicación. */
export const contactUrl = (listing) =>
  `https://wa.me/${listing.seller.whatsapp}?text=${encodeURIComponent(
    `¡Hola! Vi tu publicación «${listing.title}». ¿Sigue disponible?\n${shareLink(listing.id)}`
  )}`

/* EL ENLACE PARA COMPARTIR una publicación (2026-12-02). Angel: «quiero que cuando yo comparta la
   url me use la imagen de portada el preview, al menos en WhatsApp».

   NO puede ser una dirección con `#` (`/collection#mercado/p/12`): lo que va después del `#`
   nunca viaja al servidor, así que el robot que arma la vista previa pediría `/collection` y
   mostraría la tarjeta genérica del sitio. Es `/p?n=12`, que atiende una función de Pages
   (`functions/p/index.js`): contesta una página mínima con la foto, el título y el precio para
   el robot, y a la persona la manda a la publicación adentro de la app.

   ES LA MISMA DIRECCIÓN QUE QUEDA EN LA BARRA mientras se mira esa publicación (`routes.js`):
   copiar la barra y tocar «Compartir» dan el mismo enlace. Sale de `shareLink`, en
   `share-page.js`, que es la que usa la página para decir cuál es su dirección. */
export const SHARE_ORIGIN = SITE
export const shareUrl = (listing) => shareLink(listing.id)
export const shareText = (listing) => `${listing.title} · ${formatPrice(listing.price)}`
/* EL CATÁLOGO DE UN VENDEDOR (2026-12-02): la dirección que muestra todo lo suyo que está a la
   vista. Es la que queda en la barra mirando ese catálogo y la que dan los botones de compartir;
   sale de `sellerLink`, igual que la de una publicación sale de `shareLink`. */
export const sellerUrl = (sellerId) => sellerLink(sellerId)
export const sellerTitle = (seller, mine = false) =>
  (mine ? 'Mis publicaciones' : `Publicaciones de ${seller?.name?.trim() || 'un coleccionista'}`)
export const sellerShareText = (seller, mine = false) => `${sellerTitle(seller, mine)} en el Mercado de Cromeros`
/* Sólo se ofrece compartir lo que está EN VENTA: el enlace de una pausada no muestra nada, y
   el de una vendida sí se abre —con su tarjeta, que dice «Vendido»—, pero el botón es para
   vender. */
export const canShare = (listing) => listing.status === 'approved'

/* LO VENDIDO SIGUE A LA VISTA (2026-12-10). Angel: «cuando marco algo como vendido no quiero que
   deje de mostrarse, sólo que se agregue un chip que diga vendido sobre la miniatura de la card
   en la parte de la imagen». Hasta ese día una vendida salía del feed, como una pausada. Hoy el
   servidor la sigue mandando —en el feed, en el catálogo de su vendedor y por su enlace, con
   sesión y sin ella— y acá se la reconoce por su estado.
   `isOnView` es lo que ve cualquiera: la misma regla que `ON_VIEW` en el backend (market.js). */
export const isSold = (listing) => listing.status === 'sold'
export const isOnView = (listing) => isSold(listing) || canShare(listing)

/* «LAS MÍAS» ES EL CATÁLOGO PROPIO (2026-12-16). Angel: «quiero que el botón "Las mías" me mande
   directamente ahí». Un catálogo (`v/<número>`) es el propio cuando su número es el de la cuenta,
   que llega de /api/yo: sin número (un servidor de antes, o sin sesión) ningún catálogo es el
   propio, ni comparando «nada» con «nada». */
export const isOwnCatalog = (sellerId, accountId) => Number.isInteger(accountId) && sellerId === accountId
/* Qué se lista: fuera de un catálogo, la pestaña elegida; en el propio, «Las mías» (el servidor
   manda TODO lo propio, con sus estados); en el de otro, lo publicado, como en «Todas». */
export const catalogTab = (sellerId, accountId, tab) =>
  (sellerId === null ? tab : isOwnCatalog(sellerId, accountId) ? 'mine' : 'feed')
/* Lo que la cabecera del catálogo propio le dice a su dueño: quien abre su enlace ve sólo lo
   publicado y lo vendido, y si entre lo cargado hay algo que no lo está, lo aclara. Mira la lista
   que llegó y no cuenta: el feed llega de a páginas, y un número podía quedar corto. */
export const ownCatalogNote = (listings) => (listings.some((l) => !isOnView(l))
  ? 'Quien abre tu enlace ve las publicadas y las vendidas. Las demás las ves sólo vos.'
  : 'Así las ve quien abre tu enlace.')

/* «2 dic»: el día en que salió. Con el año cuando no es de éste: desde que nada vence, una
   publicación puede llevar más de uno a la vista, y «2 dic» a secas diría que es de ayer. */
export function publishedOn(listing, now = new Date()) {
  const date = new Date(listing.published ?? listing.created)
  if (Number.isNaN(date.getTime())) return ''
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}

/* EL FEED VA DE A PÁGINAS (2026-12-14). Angel: «¿por qué no tiene un auto scroll el feed?». El
   servidor traía las 60 más nuevas y ahí se terminaba. Ahora la pantalla pide una página y, al
   llegar abajo, la siguiente (`Market.jsx`). Acá va la cuenta, que no necesita pantalla.
     · `FEED_PAGE`: 24, que cierra el renglón con la grilla de a 2, de a 3 y de a 4.
     · `WANTED_PAGE`: «Me faltan» pide las suyas POR NÚMERO, y de a esta cantidad: es lo más
       que el servidor entrega así de una vez (`IDS_MAX`, en market.js).
     · `RELOAD_MAX`: el techo de un pedido en el servidor (`PAGE_MAX`). No se pueden importar
       de un repo al otro: los ata `listing.test.js`, con el número escrito. */
export const FEED_PAGE = 24
export const WANTED_PAGE = 60
const RELOAD_MAX = 300

/* Una página más, pegada a lo que ya había. Va con salto (`offset`) y no con un cursor, así que
   si entre dos páginas alguien publicó, la segunda repite la última de la primera: la que ya
   está no se agrega de nuevo —ni se reemplaza: sigue siendo el mismo objeto, y su tarjeta no
   se vuelve a dibujar—. */
export function mergePage(loaded, incoming) {
  const have = new Set(loaded.map((listing) => listing.id))
  const fresh = incoming.filter((listing) => !have.has(listing.id))
  return fresh.length ? [...loaded, ...fresh] : loaded
}

/* Releer la MISMA lista (después de pausar, vender o borrar): de una vez todo lo que ya estaba
   en pantalla, para que la lista no se acorte debajo de quien la estaba mirando. */
export const reloadSize = (loaded) => Math.min(Math.max(loaded, FEED_PAGE), RELOAD_MAX)

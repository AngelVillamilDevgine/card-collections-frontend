// La colección vive en el servidor, en la cuenta del usuario. Acá sólo queda el token
// de la sesión: es lo único que el navegador necesita recordar entre visitas.
//
// Antes esto hacía malabares — unir el archivo con localStorage, marcas de migrado,
// una guarda contra StrictMode — porque el dueño del archivo era el dev server de Vite
// y no había usuarios. Con cuentas de verdad nada de eso hace falta.
/* Se exporta para que `App.jsx` pueda escuchar el evento `storage` y darse cuenta de
   que en OTRA pestaña entraron con otra cuenta. Ver el efecto que la usa. */
export const TOKEN_STORAGE_KEY = 'dbz-cromeros-token'

// En desarrollo se usa el proxy de Vite, así el navegador ve un solo origen y no hay
// CORS que arreglar. En producción se le pega directo a la API, que vive en el mismo
// dominio que la app. Si algún día cambia, se cambia acá (o se pisa con VITE_API_URL).
/* `?? {}` para que el módulo se pueda CARGAR fuera de Vite. Sin eso, `import.meta.env`
   es undefined en Node y leerle `.DEV` revienta al importar — o sea que la función que
   decide si un archivo te borra la colección no se podía ni probar. */
const ENV = import.meta.env ?? {}
const API = ENV.DEV ? '' : 'https://api.cromeros.com.ar'
const API_BASE = (ENV.VITE_API_URL ?? API).replace(/\/$/, '') + '/api'

import { isStandalone } from './platform.js'

export class ApiError extends Error {}

/* Si está corriendo como app instalada, se lo cuenta al servidor. Va como parámetro y
   no como cabecera para que no haga falta un pedido de permiso previo (preflight), que
   en un teléfono con datos es un viaje de ida y vuelta al pedo. */
const appQuery = () => (isStandalone() ? '?app=1' : '')

export function token() {
  try { return localStorage.getItem(TOKEN_STORAGE_KEY) } catch { return null }
}

/* El pulso de la pasarela: un contador anónimo del panel — sin IPs, sin cookies, sin
   identificadores. El cuerpo va en texto plano para que el POST sea un pedido simple
   (sin OPTIONS previo, el mismo viaje de más del maxAge del CORS), y por `sendBeacon`
   porque no hay que esperar nada: si el navegador no lo tiene o falla, no pasó nada. */
/* El visitante anónimo de la landing: lo crea y lo guarda resume.js, y acá se lee. La clave
   es la MISMA en los dos archivos (lo ata pages.test.js). */
export const VISITOR_STORAGE_KEY = 'dbz-cromeros-vid'

/* El pulso va con el visitante, si lo hay: así el servidor cuenta PERSONAS y no cargas, y
   recargar la página no suma dos (lo pidió Angel). Sin visitante —modo privado, o quien
   nunca pasó por la landing— va la clave sola, como siempre. */
export function pulse(key) {
  let vid = ''
  try { vid = localStorage.getItem(VISITOR_STORAGE_KEY) ?? '' } catch { /* modo privado */ }
  const body = /^[a-f0-9]{16}$/.test(vid) ? `${key}|${vid}` : key
  try { navigator.sendBeacon?.(`${API_BASE}/pulse`, body) } catch { /* es una estadística */ }
}

/* LA TANDA DE TOQUES DE LOS BOTONES (ver uses.js). Va por su propio `fetch` y NO por `request`,
   a propósito, por tres cosas:
     · un 401 acá no puede echar a nadie ni borrar el token: es una estadística, y `request`
       trata el 401 como «se venció la sesión»;
     · sale con el token que había cuando se juntaron los toques (`sessionToken`), que puede no
       ser el de ahora;
     · va con `keepalive`, porque la última tanda sale cuando la página se está yendo.
   Si el pedido no sale (no hay red) la promesa se RECHAZA y quien llama guarda los toques para
   la próxima; si el servidor contesta, lo que sea, no se insiste. */
export const sendUses = (counts, sessionToken) =>
  fetch(`${API_BASE}/uses`, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken}` },
    body: JSON.stringify(counts),
  }).then(() => true)

function storeToken(t) {
  try { t ? localStorage.setItem(TOKEN_STORAGE_KEY, t) : localStorage.removeItem(TOKEN_STORAGE_KEY) }
  catch { /* modo privado: la sesión dura lo que dure la pestaña */ }
}

/* Corte para un pedido que queda COLGADO — que no es lo mismo que uno que falla. Sin
   esto, una conexión que se queda esperando deja el guardado de esa carta en el aire
   para siempre y, como los envíos de una misma carta van encadenados, congela en
   silencio todos los guardados siguientes de esa carta. */
const REQUEST_TIMEOUT_MS = 15000

async function request(path, options = {}) {
  const t = token()
  let r
  const controller = new AbortController()
  /* `timeout` es para lo único que tarda más a propósito: subir una foto. */
  const timer = setTimeout(() => controller.abort(), options.timeout ?? REQUEST_TIMEOUT_MS)
  try {
    r = await fetch(API_BASE + path, {
      signal: controller.signal,
      ...options,
      headers: {
        ...(options.json !== undefined && { 'Content-Type': 'application/json' }),
        ...(t && { Authorization: `Bearer ${t}` }),
        ...options.headers,
      },
      ...(options.json !== undefined && { body: JSON.stringify(options.json) }),
    })
  } catch {
    throw new ApiError('Sin conexión con el servidor.')
  } finally {
    clearTimeout(timer)
  }

  /* UN 401 NO SIEMPRE ES «se venció la sesión». En las tres rutas donde las credenciales
     van en el cuerpo —entrar, registrarse y cambiar la clave— el 401 habla de lo que la
     persona acaba de escribir, y el servidor manda el motivo exacto.

     Tratarlos a todos igual rompía dos cosas distintas:

     - Escribir mal la clave en la pantalla de entrada contestaba «Tenés que entrar de
       nuevo», que en la pantalla de entrar no dice nada. El mensaje bueno —«Usuario o
       clave incorrectos»— existía en el servidor y se tiraba a la basura acá.
     - Y equivocarse la clave ACTUAL en «Cambiar mi clave» te echaba de una sesión que
       estaba perfecta: borraba el token, tiraba la cola de guardados pendientes —o sea
       que un toque de carta se perdía sin salir a la red— y te mandaba a entrar de nuevo
       con la misma clave sobre la que la app te acababa de hacer dudar. */
  if (r.status === 401 && !options.credentialsInBody) {
    // El token venció o lo revocaron: no sirve de nada guardarlo.
    storeToken(null)
    // Marcado, porque quien lo reciba tiene que hacer algo muy distinto que con un
    // error de red: no hay nada que reintentar, hay que volver a entrar.
    const expiredError = new ApiError('Tenés que entrar de nuevo.')
    expiredError.sessionExpired = true
    throw expiredError
  }
  if (!r.ok) {
    const data = await r.json().catch(() => null)
    /* El código viaja en el error porque es lo único que dice DÓNDE se cortó: un 521 es
       Cloudflare sin poder llegar al servidor, un 500 es la app. No se le muestra a nadie;
       va adentro del WhatsApp de la pantalla de «no hay conexión». */
    const failed = new ApiError(data?.error ?? 'No se pudo completar la operación.')
    failed.status = r.status
    /* Algunos rechazos dicen además QUÉ falta, para que la pantalla lo pida ahí mismo en vez
       de mostrar un error: publicar sin WhatsApp ni provincia contesta `code: 'profile'`. */
    if (data?.code) failed.code = data.code
    throw failed
  }
  /* UN 200 QUE NO ES JSON TAMPOCO PUEDE MOSTRAR EL ERROR CRUDO. El `!r.ok` de arriba ya
     lo contempla; acá faltaba, así que el mensaje que veía la persona era literalmente
     «Unexpected token '<', "<!doctype "... is not valid JSON».

     No es un caso de laboratorio: es lo que contesta un portal cautivo —el wifi del bar
     que primero te pide entrar— y también lo que contestaba la API durante el blip de
     cada deploy, que era la página HTML de error de Cloudflare. Apareció en una captura
     del perfil y por eso se arregla. */
  if (r.status === 204) return null
  try { return await r.json() }
  catch { throw new ApiError('El servidor contestó algo inesperado. Probá de nuevo en un momento.') }
}

/* ------------------------------------ sesión ----------------------------------- */

// Devuelve la cuenta, no el nombre a secas: el front necesita saber además si es
// administrador, para mostrarle el panel de números.
async function authenticate(path, username, password, extra = {}) {
  const data = await request(path + appQuery(), { method: 'POST', json: { usuario: username, clave: password, ...extra }, credentialsInBody: true })
  storeToken(data.token)
  /* LA CUENTA ENTERA SALE DE /api/yo, TAMBIÉN AL ENTRAR (2026-12-02). Lo que contestan /sesion
     y /registro es lo mínimo —quién sos, si sos admin, si la clave es provisoria—, y con eso
     se armaba la cuenta: sin `market`, sin el aviso pendiente, sin la salud. O sea que desde
     que se lanzó el Mercado, a quien entraba o se registraba el botón le decía «Pronto» hasta
     que recargaba la página — justo en el primer rato, que es donde se decide todo. No lo vio
     ninguna prueba porque todas ponían el token a mano y cargaban; apareció la primera vez que
     una entró por el formulario (para ver que entrar desde una publicación volviera a ella).

     Pidiéndola acá hay UNA sola forma de armar la cuenta, la de `fetchAccount`: el próximo
     campo de /api/yo no puede quedar a medias otra vez. Cuesta un viaje más al entrar. Si ese
     viaje falla, o el navegador no deja guardar el token (`fetchAccount` devuelve null), se
     entra igual con lo mínimo, que es lo que había: la próxima carga lo completa. */
  // `mustChange`: entró con una clave provisoria y tiene que elegir la suya.
  const minimal = { username: data.usuario, admin: !!data.admin, mustChange: !!data.mustChange }
  return (await fetchAccount().catch(() => null)) ?? minimal
}

/* El alta dice además por qué camino llegó la página al formulario (`signupArrival`, en
   routes.js): el servidor lo guarda para partir los registros del panel. Entrar no lo manda. */
export const signup = (username, password, from) => authenticate('/registro', username, password, from ? { from } : {})
export const login = (username, password) => authenticate('/sesion', username, password)

/* Cambiar la clave. Devuelve cuántas OTRAS sesiones se cerraron, que es lo que el
   diálogo le dice al usuario: sin ese número, «listo» no cuenta si echó a alguien. */
export const changePassword = (currentPassword, newPassword) =>
  request('/clave', { method: 'PUT', json: { actual: currentPassword, nueva: newPassword }, credentialsInBody: true })

/* «Mi perfil»: nombre, segundo nombre, apellido, WhatsApp y ciudad, todo opcional. El
   PUT manda los cinco campos siempre —el servidor reemplaza el perfil entero— y contesta
   con cómo quedó guardado. */
export const getProfile = () => request('/profile')
export const saveProfile = (profile) => request('/profile', { method: 'PUT', json: profile })

/* La clave provisoria de otra cuenta, desde el panel. Sólo el admin: a otro le da 404. */
export const resetUserPassword = (username) =>
  request('/admin/reset-password', { method: 'POST', json: { usuario: username } })

/* EL GRUPO DE WHATSAPP: anotar que a una cuenta ya se la invitó (`invited`) o que ya está
   adentro (`member`). Sólo viaja la marca que cambia; contesta cómo quedó. Va con `keepalive`
   porque tocar «Invitar» abre WhatsApp en ese mismo instante, y en el teléfono eso saca la
   página de adelante: el pedido tiene que terminar igual, o la invitación quedaría sin anotar
   y esa persona volvería a figurar como «para invitar». */
export const setGroupState = (username, change) =>
  request('/admin/group', { method: 'POST', json: { usuario: username, ...change }, keepalive: true })

/* LOS AVISOS. Cerrar uno lo deja anotado en la cuenta; publicarlos es sólo del admin (a otro
   el servidor le contesta 404). Las tres acciones del admin devuelven la lista actualizada. */
export const markNoticeSeen = (id) => request('/notice/seen', { method: 'POST', json: { id } })
/* «Se vende una carta que te falta»: cerrar ese cartel deja anotado en la cuenta hasta cuándo
   se le avisó (`at`: el instante, en segundos, de la publicación más nueva que vio). */
export const markMarketSeen = (at) => request('/market/seen', { method: 'POST', json: { at } })
export const fetchNotices = () => request('/admin/notices')
export const publishNotice = (notice) => request('/admin/notices', { method: 'POST', json: notice })
export const repeatNotice = (id) => request(`/admin/notices/${id}/repeat`, { method: 'POST', json: {} })
export const turnOffNotice = (id) => request(`/admin/notices/${id}/off`, { method: 'POST', json: {} })

/* EL MERCADO. Una publicación nace como borrador, se le suben las fotos de a una y recién
   ahí se publica (el porqué, en `backend/src/market.js`). A quien todavía no lo tiene
   habilitado, el servidor le contesta 404 en todas. */
/* `seller`: el catálogo de un vendedor, que es el feed con un filtro más (su número de cuenta).
   DE A PÁGINAS desde el 2026-12-14: `limit` es cuántas y `offset` desde dónde, y la respuesta
   trae `more` (si queda otra). `ids` son publicaciones por su número: las que pide «Me faltan»,
   que con el feed de a páginas ya no puede filtrar «la lista cargada». Una lista de números
   VACÍA viaja igual (`ids=`), y el servidor contesta vacío: si no viajara, traería el feed. */
export function listingsQuery({ collection, kind, expansion, mine, seller, offset, limit, ids } = {}) {
  const query = new URLSearchParams()
  if (collection) query.set('collection', collection)
  if (kind) query.set('kind', kind)
  if (expansion) query.set('expansion', expansion)
  if (seller) query.set('seller', String(seller))
  if (mine) query.set('mine', '1')
  if (ids) query.set('ids', ids.join(','))
  if (limit) query.set('limit', String(limit))
  if (offset) query.set('offset', String(offset))
  const text = query.toString()
  return text ? `?${text}` : ''
}
export const fetchListings = (filters) => request(`/market/listings${listingsQuery(filters)}`)
/* Una sola, por su número: a donde llega quien abrió un enlace compartido, cuando esa
   publicación no está en la lista que se está mirando. */
export const fetchListing = (id) => request(`/market/listings/${id}`)
/* SIN SESIÓN (2026-12-02): el Mercado se puede mirar sin cuenta, y esas dos lecturas van por
   rutas propias. Traen lo que está a la vista SIN el WhatsApp del vendedor —contactar pide
   entrar—; lo decide el servidor, no esta pantalla. Sin token no llevan `Authorization`, así
   que son pedidos simples: no hay consulta previa de permisos antes de cada uno. */
/* Sin sesión no hay «las mías»: `mine` ni viaja. */
export const fetchPublicListings = ({ mine, ...filters } = {}) => request(`/market/public/listings${listingsQuery(filters)}`)
export const fetchPublicListing = (id) => request(`/market/public/listings/${id}`)
export const createListing = (listing) => request('/market/listings', { method: 'POST', json: listing })
/* EDITAR (2026-12-15): los mismos datos que al crear, sobre una que ya existe. Contesta
   `{ listing }` como quedó; la de una cuenta común puede haber vuelto a revisión. */
export const updateListing = (id, listing) => request(`/market/listings/${id}`, { method: 'PUT', json: listing })
export const removeListingPhoto = (id, photoId) => request(`/market/listings/${id}/photos/${photoId}`, { method: 'DELETE' })
/* La foto viaja PELADA, como el archivo que es, con su tipo en la cabecera: una por pedido.
   Un minuto y no los quince segundos de siempre: son unos 200 KB subiendo por datos móviles. */
export const uploadListingPhoto = (id, blob) =>
  request(`/market/listings/${id}/photos`, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type }, timeout: 60000 })
export const publishListing = (id) => request(`/market/listings/${id}/publish`, { method: 'POST', json: {} })
export const setListingStatus = (id, status) => request(`/market/listings/${id}/status`, { method: 'POST', json: { status } })
export const deleteListing = (id) => request(`/market/listings/${id}`, { method: 'DELETE' })
/* La revisión a mano, que es del admin. Las dos devuelven lo que sigue esperando. */
export const fetchPendingListings = () => request('/admin/market/pending')
export const moderateListing = (id, approve) =>
  request(`/admin/market/listings/${id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', json: {} })

export async function logout() {
  await request('/sesion', { method: 'DELETE' }).catch(() => {})
  storeToken(null)
}

// Al abrir: ¿el token guardado sigue sirviendo? Si no, se muestra la pantalla de entrada.
export async function fetchAccount() {
  if (!token()) return null
  /* LA CUENTA SE ARMA A MANO, y cada campo nuevo de /api/yo hay que DEJARLO PASAR acá.
     No pasaba `salud`: el punto rojo del botón «Panel» —el aviso de que la copia de la
     base está vieja, lo único que Angel pidió que le avise— lee `account.health`, y desde
     que existe (2026-09-28) nunca pudo encenderse. Se descubrió el 2026-09-30 agregando
     `mustChange`, que sin este cambio tampoco llegaba. Hay test en pages.test.js. */
  return request('/yo' + appQuery())
    .then((d) => ({
      username: d.usuario,
      admin: !!d.admin,
      mustChange: !!d.mustChange,
      /* El nombre y el apellido de «Mi perfil», si los cargó (2026-12-09): lo que muestran el
         desplegable de la cuenta y el pie de la barra lateral. Un servidor de antes no los
         manda, y entonces va el mail, como siempre. Ver `identity.js`. */
      ...(typeof d.firstName === 'string' && d.firstName ? { firstName: d.firstName } : {}),
      ...(typeof d.lastName === 'string' && d.lastName ? { lastName: d.lastName } : {}),
      /* EL NÚMERO DE LA CUENTA (2026-12-16): arma la dirección del catálogo propio (`/p?v=<n>`),
         adonde lleva «Las mías». Un servidor de antes no lo manda, y entonces «Las mías» es la
         lista de siempre, sin dirección. */
      ...(Number.isInteger(d.id) ? { id: d.id } : {}),
      /* Si esta cuenta puede usar el Mercado. Desde el 2026-12-02 el servidor se lo manda a
         todas (está en beta); mientras estuvo en construcción, sólo al admin. */
      market: !!d.market,
      /* Sólo al admin: cuántas publicaciones esperan que las revise. Es el número que le
         muestra el botón del Mercado, para que se entere sin entrar a mirar. */
      ...(typeof d.marketPending === 'number' ? { marketPending: d.marketPending } : {}),
      /* «SE VENDE UNA CARTA QUE TE FALTA» (2026-12-14): las cartas que están en venta —la app
         las cruza con la colección, ver `wantedOnSale`— y hasta cuándo ya se le avisó a esta
         cuenta. Van SIEMPRE, vacías si el servidor no las manda (uno de antes, o una consulta
         que falló): así quien las lee no tiene que preguntar si están. Lo que no tiene forma
         de carta en venta se descarta acá, una sola vez. */
      marketCards: (Array.isArray(d.marketCards) ? d.marketCards : []).filter((c) =>
        Number.isInteger(c?.id) && typeof c.cardKey === 'string' && Number.isFinite(c.at) && Number.isFinite(c.price)),
      marketSeen: Number.isFinite(d.marketSeen) ? d.marketSeen : 0,
      ...(d.salud ? { health: d.salud } : {}),
      /* El aviso que a esta cuenta le falta ver, si hay alguno. */
      ...(d.notice ? { notice: d.notice } : {}),
    }))
    /* `null` quiere decir UNA sola cosa: no hay sesión, andá al formulario. Antes se
       tragaba cualquier error y devolvía null igual, así que el servidor caído, un
       deploy a medio terminar o el teléfono sin datos te mandaban al mismo lugar que
       una sesión vencida: parecía que había que volver a escribir la clave, cuando lo
       único que hacía falta era esperar. Lo demás sube, y la app lo muestra como lo
       que es, con un botón de reintentar. */
    .catch((e) => { if (e?.sessionExpired) return null; throw e })
}

// Los números de toda la app. A quien no es administrador el servidor le contesta
// 404, así que el botón ni se dibuja.
/* `expansionIdsByCollection` es {idDeColeccion: [ids de sus expansiones]}. Va en la dirección y no en
   el cuerpo porque esto es un GET, y el catálogo lo conoce el front: el servidor no puede
   saber qué prefijo es de qué colección sin que se lo digan. Si no se manda, el panel
   contesta igual pero sin partir por colección.

   `uncountedIds` son las expansiones que se marcan pero no cuentan (los manuales, las únicas
   de Leyenda, las limitadas de Daima): van en `aparte` para que el servidor no las sume al
   porcentaje. Un servidor de antes ignora el parámetro. */
export const fetchAdminSummary = (expansionIdsByCollection, uncountedIds = []) =>
  request('/admin/resumen' + (expansionIdsByCollection
    ? `?cols=${encodeURIComponent(JSON.stringify(expansionIdsByCollection))}` +
      (uncountedIds.length ? `&aparte=${encodeURIComponent(JSON.stringify(uncountedIds))}` : '')
    : ''))

/* ---------------------------------- colección ---------------------------------- */

/* Cuánto se usa cada botón, para el panel. Aparte del resumen: sólo se pide al abrir esa
   pantalla. */
export const fetchButtonUses = () => request('/admin/uses')

export const fetchCollection = () => request('/coleccion')

// Un toque manda sólo la carta que cambió, no las 1936.
// keepalive deja que el pedido termine aunque se cierre la pestaña: se usa para
// vaciar lo que todavía no salió cuando te vas.
export const saveCard = (cardKey, quantity, condition, options = {}) =>
  request(`/cartas/${encodeURIComponent(cardKey)}`, {
    method: 'PUT',
    json: { cantidad: quantity, estado: condition ?? null },
    ...options,
  })

/* Varias cartas en un solo pedido y una sola transacción: la carga masiva. Entra todo o no
   entra nada. Sólo agrega o cambia lo que manda (cantidad 0 saca la carta); no es el reemplazo. */
export const saveBatch = (cards) => request('/cartas/lote', { method: 'POST', json: { cartas: cards } })

export const replaceCollection = (collection) =>
  request('/coleccion', { method: 'PUT', json: collection })

/* ------------------------------- copias en disco ------------------------------- */

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  /* El <a> tiene que estar EN el documento, y la URL no se puede soltar en el mismo
     instante del click: revocarla ahí es una carrera con el navegador, que todavía no
     empezó a bajar nada. Antes andaba en Chrome por suerte y no por diseño — es el
     patrón que falla en Firefox —, y en headless directamente no bajaba nada.

     Ahora de esto depende la copia de seguridad que se baja antes de reemplazar la
     colección, así que no puede andar por suerte. */
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  /* Un minuto, no un segundo. Se midió con el navegador: con un segundo, la descarga
     empieza, recibe los bytes y el navegador la CANCELA — la URL se soltó antes de que
     terminara de escribir el archivo. La memoria de un blob de dos kilobytes no es
     problema; perder la copia de seguridad, sí. */
  setTimeout(() => {
    a.remove()
    URL.revokeObjectURL(url)
  }, 60000)
}

export function downloadJson(data, filename = 'mi-coleccion-dbz.json') {
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), filename)
}

/* Qué cuenta como una copia de la colección, y qué no.

   Esto ANTES no fallaba nunca: cualquier cosa que no entendiera —un `null`, una lista,
   un `{}`, el json de otra cosa— se convertía en una colección VACÍA perfectamente
   válida, el servidor la aceptaba y te borraba todo contestando 200. Sin preguntar y sin
   avisar. Era el único camino de la app que borraba en masa, y el que menos validaba.

   Ahora, lo que no se reconoce se rechaza. Sigue entendiendo las dos formas anteriores
   del archivo, porque un respaldo puede ser viejo. Devuelve `null` si no es una copia. */
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)

/* La forma de una clave de carta, para reconocer la forma más vieja del archivo.

   34 Y NO 40, que es lo que aceptaba: tiene que ser la misma que `isValidCardKey` del
   servidor, que son 34 + `:` + 5 dígitos = los 40 justos de la columna. Con 40 acá, un
   archivo con claves de entre 35 y 40 caracteres pasaba por copia válida, el front
   preguntaba «vas a perder N» y recién el servidor lo rechazaba con un 400 — en el único
   camino de la app que se usa para RECUPERAR algo. Es la misma clase de desacuerdo que ya
   costó un 500: la validación tiene que cerrar con el ancho de la columna. */
const CARD_KEY_PATTERN = /^[a-z0-9-]{1,34}:\d{1,5}$/

export function normalizeBackup(data) {
  if (!isPlainObject(data)) return null

  // La forma de hoy: { estados, cantidades }.
  if (isPlainObject(data.cantidades))
    return { estados: isPlainObject(data.estados) ? data.estados : {}, cantidades: data.cantidades }

  // Una anterior: { estados, repetidas }.
  if (isPlainObject(data.estados)) {
    const quantities = {}
    for (const cardKey of Object.keys(data.estados))
      quantities[cardKey] = 1 + (data.repetidas?.[cardKey] ?? 0)
    return { estados: data.estados, cantidades: quantities }
  }

  // La más vieja: un mapa de estados suelto. Se reconoce porque TODAS sus claves tienen
  // forma de carta; si alguna no, es otro archivo cualquiera y no se toca nada.
  const keys = Object.keys(data)
  if (keys.length && keys.every((c) => CARD_KEY_PATTERN.test(c))) {
    const quantities = {}
    for (const cardKey of keys) quantities[cardKey] = 1
    return { estados: data, cantidades: quantities }
  }

  return null
}

export function readBackupFile(file) {
  return file.text().then((t) => {
    let raw
    try {
      raw = JSON.parse(t)
    } catch {
      throw new ApiError('Ese archivo no es un .json válido.')
    }
    const backup = normalizeBackup(raw)
    if (!backup) throw new ApiError('Ese archivo no parece una copia de tu colección.')
    return backup
  })
}

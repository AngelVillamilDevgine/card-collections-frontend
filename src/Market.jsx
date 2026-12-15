import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useCloseOnEscape } from './dialog'
import { MarketIcon } from './MarketIcon'
import {
  fetchListings, fetchListing, fetchPublicListings, fetchPublicListing, fetchPendingListings,
  setListingStatus, deleteListing, publishListing, moderateListing,
} from './api'
import {
  LISTING_KINDS, kindLabel, formatPrice, statusOf, ownerActions, conditionName, contactUrl, publishedOn,
  shareUrl, shareText, canShare, sellerUrl, sellerTitle, sellerShareText, isSold, isOnView, cardParts,
  mergePage, reloadSize, FEED_PAGE, WANTED_PAGE, canEdit, expansionChoices, chosenExpansion,
} from './listing'
import MarketForm from './MarketForm'
import TopBar from './TopBar'
import PageHead from './PageHead'
import Segmented from './Segmented'
import { routeHash, hrefFor } from './routes'
import './market.css'

/* EL MERCADO. Abierto a todas las cuentas, en beta, desde el 2026-12-02.
 *
 * Y SE PUEDE MIRAR SIN SESIÓN (`guest`), desde esa misma noche. Angel: «me gustaría que el market
 * se pueda ver sin iniciar sesión, no te deja hacer nada más que compartir (…) atrae mucho más un
 * llamador a iniciar sesión ahí mismo si no estás logeado». Quien abría un enlace compartido sin
 * tener cuenta caía en el formulario de entrada, sin ver lo que le habían mandado. Sin sesión
 * es esta misma pantalla con menos cosas: el feed con sus filtros y una publicación con
 * «Compartir»; no hay pestañas, ni crear, ni el WhatsApp de nadie (el servidor ni lo manda), y
 * donde iría el contacto va el llamador a entrar (`JoinCall`).
 *
 * La forma la dio Angel: «una vez que entrás tiene que ser un feed de publicaciones, con
 * filtros arriba y un botón de crear». Los filtros son los que él eligió: colección y tipo.
 *
 * Es una PÁGINA y no un diálogo, como el panel: ocupa la pantalla, vive en el hash
 * (`#mercado`) para que Atrás la cierre, y no atrapa el foco — lo mueve al título al entrar,
 * para que un lector de pantalla anuncie el cambio de vista.
 *
 * LAS VISTAS DE ADENTRO TAMBIÉN VIVEN EN EL HASH (`#mercado/nueva`, `#mercado/p/12`), y no
 * con `useCloseOnBack` como los diálogos. No es gusto: ese gancho cierra con CUALQUIER
 * `popstate`, y acá puede haber un diálogo de la app encima —«Mi perfil», que se abre desde
 * el formulario o desde la barra lateral—. Cerrar ese diálogo saca su entrada del historial
 * con un `back()`, o sea un `popstate`: con el gancho, se llevaba puesto el formulario a
 * medio llenar. Con el hash, ese `popstate` vuelve a leer la misma dirección y no pasa nada.
 *
 * Viaja aparte (`React.lazy` en App.jsx) con su hoja `market.css`, donde TODAS las clases
 * empiezan con `market-`: la hoja queda cargada después de cerrar, y un nombre suelto le
 * pegaría a la app (ya pasó tres veces con el panel; lo ata `styles.test.js`). */

/* Sin sesión, o si la app todavía no cruzó nada, a nadie le falta ninguna. */
const NOT_WANTED = new Set()
const NO_REQUEST = { on: false, n: 0 }
const MARKET_HASH = '#mercado'
/* EL HASH SE LEE CON `routeHash()` Y SE ESCRIBE CON `hrefFor()`, los dos de `routes.js`:
   mirando una publicación la barra dice `/p?n=12` —una dirección que el servidor puede leer,
   para que el enlace copiado de la barra dé vista previa en WhatsApp— y eso vale por
   `#mercado/p/12`. Acá adentro no cambia nada: la vista sigue siendo `p/12`. */
const readRoute = () => {
  const hash = routeHash()
  return hash.startsWith(`${MARKET_HASH}/`) ? hash.slice(MARKET_HASH.length + 1) : ''
}

/* '' es el feed; 'nueva', el formulario; 'p/<id>', una publicación; 'editar/<id>', esa
   publicación en el formulario (2026-12-15). Lo que no sea ninguna se trata como el feed: una
   dirección mal escrita no deja media pantalla en blanco. */
/* El recorte de una foto (`nueva/recorte`, `editar/<id>/recorte`) existe sólo mientras el
   formulario tiene esa foto en memoria. Si se llega con esa dirección ya escrita —un F5— no hay
   nada que recortar: se corrige en el lugar y se arranca en el formulario. */
const CROP_TAIL = '/recorte'
function readInitialRoute() {
  const route = readRoute()
  if (!route.endsWith(CROP_TAIL)) return route
  const form = route.slice(0, -CROP_TAIL.length)
  history.replaceState(history.state, '', hrefFor(`${MARKET_HASH}/${form}`))
  return form
}

function useMarketRoute(signal) {
  const [route, setRoute] = useState(readInitialRoute)
  /* La app puede cambiar la dirección por su cuenta —«Mercado» en la barra lateral, mirando una
     publicación, empuja la del feed— y `pushState` no dispara ningún evento: avisa con un
     número que cambia, y acá se vuelve a leer. */
  useEffect(() => { setRoute(readRoute()) }, [signal])
  useEffect(() => {
    const sync = () => setRoute(readRoute())
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
    }
  }, [])
  /* `pushState` no dispara ningún evento: el estado se prende a mano, igual que al abrir el panel. */
  const go = (next) => {
    history.pushState({ dbzPanel: true, dbzMarketView: true }, '', hrefFor(`${MARKET_HASH}/${next}`))
    setRoute(next)
  }
  /* Volver al feed. Si a esta vista se llegó desde el feed, es deshacer esa entrada; si se
     llegó con la dirección ya escrita (un F5, un enlace) no hay a dónde volver, y se
     corrige la dirección en el lugar para no dejar una entrada de más. */
  const back = () => {
    if (history.state?.dbzMarketView) { history.back(); return }
    history.replaceState(history.state, '', hrefFor(MARKET_HASH))
    setRoute('')
  }
  /* Pasar a otra vista SIN dejar una entrada: para salir de una a la que se llegó con la
     dirección ya escrita, cuando el destino no es el feed (de editar, a esa publicación). */
  const replace = (next) => {
    history.replaceState(history.state, '', hrefFor(`${MARKET_HASH}/${next}`))
    setRoute(next)
  }
  return [route, go, back, replace]
}

/* Qué le dice cada estado a su dueño. A los demás no les hace falta: sólo ven las publicadas
   y las vendidas, y de una vendida se les dice que se vendió (ver `ListingDetail`). */
const OWNER_NOTES = {
  draft: 'Es un borrador: sólo vos lo ves.',
  pending: 'Está esperando revisión. Cuando se apruebe aparece en el Mercado.',
  approved: 'Está a la vista de todos.',
  paused: 'Está pausada: nadie más la ve hasta que la vuelvas a publicar.',
  sold: 'Lo marcaste como vendido: sigue a la vista de todos, con el cartel «Vendido». Si no querés que se vea más, borrala.',
  rejected: 'No se aprobó. Podés borrarla y publicarla de nuevo.',
}

const ACTION_LABELS = {
  publish: 'Publicar',
  edit: 'Editar',
  pause: 'Pausar',
  resume: 'Volver a publicar',
  sold: 'Marcar como vendido',
  delete: 'Borrar',
  approve: 'Aprobar',
  reject: 'No aprobar',
}

/* Lo que no tiene vuelta atrás pregunta antes, diciendo qué va a pasar. */
const CONFIRMATIONS = {
  delete: { question: '¿Borrar esta publicación? Se va con sus fotos y no se puede deshacer.', yes: 'Sí, borrar' },
  sold: { question: '¿Ya lo vendiste? Sigue a la vista con el cartel «Vendido», y no se puede volver a poner en venta.', yes: 'Sí, lo vendí' },
  reject: { question: '¿No aprobarla? Su dueño la va a ver como «No aprobada».', yes: 'No aprobar' },
}

/* SIN SESIÓN: EL LLAMADOR A ENTRAR. Va donde la persona se topa con lo que no puede hacer —en
   una publicación, en el lugar del WhatsApp del vendedor; en el feed, arriba— y dice qué gana
   entrando, no sólo que tiene que hacerlo. Dos botones porque quien llega por un enlace puede
   no tener cuenta o tenerla y no haber entrado en ese navegador: a cada uno, su formulario. */
function JoinCall({ children, onLogin }) {
  return (
    <div className="market-callout market-join">
      <p className="market-callout-text">{children} Crearla es gratis.</p>
      <div className="market-callout-actions">
        <button data-use="market.join.login" type="button" className="market-button market-button-primary" onClick={() => onLogin(false)}>Entrar</button>
        <button data-use="market.join.signup" type="button" className="market-button" onClick={() => onLogin(true)}>Crear cuenta</button>
      </div>
    </div>
  )
}

/* COMPARTIR. Donde el sistema tiene su hoja de compartir —cualquier teléfono— se usa ésa:
   la persona elige WhatsApp y el enlace llega con su vista previa. Donde no, se copia el
   enlace y el botón lo dice; y si ni eso se puede, el enlace queda a la vista para copiarlo
   a mano. Cancelar la hoja no es un error: no se dice nada. Lo usan una publicación y el
   catálogo de un vendedor: el mismo gesto con otro enlace. */
function useShare() {
  const [shared, setShared] = useState(null) // null | 'copied' | 'shown'
  async function share({ url, title, text }) {
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title, text, url }); return } catch (e) {
        if (e?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setShared('copied')
    } catch {
      setShared('shown')
    }
  }
  return [shared, share]
}

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
    <path d="M8.6 10.7l6.8-4M8.6 13.3l6.8 4" />
  </svg>
)

/* El globito de «dónde está», al lado de la provincia en la tarjeta. Dibujo y no emoji. */
const PinIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
  </svg>
)

/* EL CATÁLOGO DE UN VENDEDOR (2026-12-02). Angel: «me gustaría que cada vendedor tenga su propio
   compartir catálogo (…) un listado de /collection#mercado invisible en los selectores». Es el
   feed de siempre con un filtro que no está en los desplegables: todo lo que ESA cuenta tiene a
   la vista. Su dirección es `/p?v=<número>`, que da vista previa en WhatsApp con su nombre y la
   foto de la publicación más nueva (ver `routes.js` y `share-page.js`).

   Ésta es su cabecera: de quién es lo de abajo, y el botón que comparte esa misma dirección.
   A su dueño se le dice que así lo ve cualquiera — de sus borradores y las que esperan
   revisión acá no hay nada: ésas siguen en «Las mías». */
function SellerHead({ seller, mine }) {
  const [shared, share] = useShare()
  const url = sellerUrl(seller.id)
  return (
    <div className="market-callout market-seller-head">
      <div className="market-callout-text market-seller-who">
        <h2>{mine ? 'Tus publicaciones' : <>Publicaciones de <b>{seller.name || 'un coleccionista'}</b></>}</h2>
        {(mine || seller.province) && <p>{mine ? 'Así las ve quien abre tu enlace.' : seller.province}</p>}
      </div>
      <div className="market-callout-actions">
        <button data-use="market.catalog.share" type="button" className="market-button market-catalog-share"
                onClick={() => share({ url, title: sellerTitle(seller, mine), text: sellerShareText(seller, mine) })}>
          <ShareIcon />
          {shared === 'copied' ? 'Enlace copiado' : 'Compartir'}
        </button>
      </div>
      {/* Región viva siempre puesta, para que «se copió» se anuncie. */}
      <p className="market-share-note" role="status">
        {shared === 'copied' && 'Pegalo donde quieras: sale con el nombre y una foto.'}
        {shared === 'shown' && <>Copiá este enlace: <b>{url}</b></>}
      </p>
    </div>
  )
}

/* Y EN «LAS MÍAS», EL PROPIO: el mismo enlace, a mano donde el vendedor maneja lo suyo, y
   «Verlo» para mirar lo que va a encontrar quien lo abra. Sólo aparece si tiene algo a la
   vista: el enlace de un catálogo vacío no muestra nada. */
function CatalogCall({ seller, onView }) {
  const [shared, share] = useShare()
  const url = sellerUrl(seller.id)
  return (
    <div className="market-callout market-catalog">
      <p className="market-callout-text"><b>Tu catálogo.</b> Todo lo que tenés a la vista, en un solo enlace para pasar.</p>
      <div className="market-callout-actions">
        <button data-use="market.mine.share" type="button" className="market-button market-button-primary market-catalog-share"
                onClick={() => share({ url, title: sellerTitle(seller, true), text: sellerShareText(seller, true) })}>
          <ShareIcon />
          {shared === 'copied' ? 'Enlace copiado' : 'Compartir'}
        </button>
        <button data-use="market.mine.view" type="button" className="market-button market-catalog-view" onClick={onView}>Verlo</button>
      </div>
      <p className="market-share-note" role="status">
        {shared === 'copied' && 'Pegalo donde quieras: se ven todas tus publicaciones a la vista.'}
        {shared === 'shown' && <>Copiá este enlace: <b>{url}</b></>}
      </p>
    </div>
  )
}

/* LA TARJETA DE UNA PUBLICACIÓN (la segunda forma, 2026-12-14). Angel, con una captura de la
   primera: «¿me podrías tirar una propuesta más piola de card?». Eligió la que se le mostró
   sobre las publicaciones de verdad, y lo que hay que sostener es:
     · la foto es VERTICAL, 3 a 4, la proporción de una carta: el cuadrado le cortaba arriba y
       abajo a casi todas (23 de las 25 publicadas ese día eran verticales);
     · el título va partido en renglones (`cardParts`): la colección, el número, la expansión;
     · el precio y la provincia, juntos al pie;
     · lo vendido se apaga: la foto y el precio en gris. */
function ListingCard({ listing, collections, showStatus, wanted = false, onOpen }) {
  const status = statusOf(listing)
  const cover = listing.photos[0]?.url
  const sold = isSold(listing)
  const { eyebrow, title, sub, state } = cardParts(listing, collections)
  const showsStatus = showStatus || sold
  return (
    <button data-use="market.card" className={`market-card${sold ? ' market-card-sold' : ''}`} onClick={() => onOpen(listing)}>
      <span className="market-card-photo">
        {cover ? <img src={cover} alt="" loading="lazy" /> : <MarketIcon size={28} />}
        {/* LOS CARTELES VAN TODOS EN EL MISMO LUGAR, arriba a la izquierda de la foto. Angel:
            «el chip de vendido y el de estado los pondría en el mismo lugar, así cuando una
            persona mira las cards siempre mira al mismo lugar para ver info extra».
            «VENDIDO» VA SIEMPRE, EN CUALQUIER LISTA (2026-12-10: «cuando marco algo como vendido
            no quiero que deje de mostrarse, sólo que se agregue un chip que diga vendido sobre
            la miniatura»). Los otros estados de la publicación sólo le importan a su dueño, y
            por eso van sólo en «Las mías» y en la revisión (`showStatus`). Después, el estado
            de la carta.
            «TE FALTA» (2026-12-14) va en esa misma caja, entre los dos: es de quien mira —la
            carta le falta y es de una expansión que está juntando, ver `wantedOnSale`— y es lo
            primero que quiere saber de esa publicación. */}
        {(showsStatus || wanted || state) && (
          <span className="market-card-chips">
            {showsStatus && <em className={`market-status market-status-${status.id}`}>{status.label}</em>}
            {wanted && <em className="market-status market-wanted">Te falta</em>}
            {state && <em className={`market-status market-state-${state.css}`}>{state.label}</em>}
          </span>
        )}
      </span>
      <span className="market-card-text">
        <span className="market-card-what">
          <span className="market-card-eyebrow">{eyebrow}</span>
          <span className="market-card-title">{title}</span>
          {sub && <span className="market-card-sub">{sub}</span>}
        </span>
        <span className="market-card-foot">
          <span className="market-card-price">
            <b>{formatPrice(listing.price)}</b>
            {listing.negotiable && <small>Negociable</small>}
          </span>
          {listing.seller.province && (
            <span className="market-card-place"><PinIcon /><span>{listing.seller.province}</span></span>
          )}
        </span>
      </span>
    </button>
  )
}

function ListingDetail({ listing, admin, collections, busy, problem, onAct, onEdit, onEditProfile, guest, onLogin, onSeller, wanted = false, wantedVariant = false, note = '' }) {
  const [shown, setShown] = useState(0)
  const [confirming, setConfirming] = useState(null)
  const status = statusOf(listing)
  const sold = isSold(listing)
  const photo = listing.photos[shown] ?? listing.photos[0]
  const facts = [
    kindLabel(listing.kind),
    collections.find((c) => c.id === listing.collection)?.name,
    conditionName(listing.condition),
  ].filter(Boolean)

  /* Qué botones van. El dueño maneja la suya; el admin decide las que esperan y puede borrar
     cualquiera (es su herramienta de moderación); el resto, contactar. */
  const reviewing = admin && listing.status === 'pending'
  const actions = [
    ...(reviewing ? ['approve', 'reject'] : []),
    ...(listing.mine ? ownerActions(listing) : admin ? ['delete'] : []),
  ]
  /* Se le escribe al vendedor por lo que está EN VENTA. Por una vendida no: el botón le
     mandaría un «¿sigue disponible?» por algo que ya dijo que vendió. */
  const canContact = !listing.mine && listing.status === 'approved' && !!listing.seller.whatsapp

  const [shared, share] = useShare()

  /* «Editar» no le pide nada al servidor: abre el formulario con esta publicación. */
  const run = (action) => {
    if (action === 'edit') onEdit(listing)
    else if (CONFIRMATIONS[action]) setConfirming(action)
    else onAct(listing, action)
  }

  return (
    <article className="market-detail">
      <div className="market-detail-media">
        <div className="market-detail-photo">
          {photo?.url ? <img src={photo.url} alt={`Foto ${shown + 1} de ${listing.photos.length}`} /> : <MarketIcon size={40} />}
        </div>
        {listing.photos.length > 1 && (
          <div className="market-thumbs">
            {listing.photos.map((p, i) => (
              <button data-use="market.listing.photo" key={p.id} className="market-thumb" aria-pressed={i === shown}
                      aria-label={`Ver la foto ${i + 1}`} onClick={() => setShown(i)}>
                <img src={p.url} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="market-detail-info">
        {/* Recién editada: que se guardó, y si con eso volvió a revisión. */}
        <p className="market-flash" role="status">{note}</p>
        {/* EN QUÉ ANDA: a su dueño (y al admin que revisa) siempre. A los demás, sólo si se
            vendió, que es lo único de su estado que les cambia algo: el mismo cartel de la
            miniatura, y una línea que lo dice. */}
        {/* Y a quien le falta esa carta, se lo dice: el mismo cartel de la miniatura. Si la carta
            la tiene y lo que le falta es ESTA variante (`wantedVariant`, 2026-12-15), dice eso:
            «es de una expansión que estás juntando» no explica por qué le avisan de una que tiene. */}
        {wanted && !listing.mine && !sold && (
          <p className="market-detail-state">
            <em className="market-status market-wanted">Te falta</em>
            <span>{wantedVariant ? 'Ya tenés esta carta, pero no en esta variante.' : 'Es de una expansión que estás juntando.'}</span>
          </p>
        )}
        {(listing.mine || reviewing || sold) && (
          <p className="market-detail-state">
            <em className={`market-status market-status-${status.id}`}>{status.label}</em>
            {listing.mine ? <span>{listing.status === 'draft' && !listing.photos.length
              ? 'Quedó sin fotos, así que no se puede publicar: editala para agregarle una, o borrala.'
              : OWNER_NOTES[status.id]}</span>
              : sold && <span>Esta publicación ya se vendió.</span>}
          </p>
        )}
        <h2>{listing.title}</h2>
        <p className="market-detail-price">
          {formatPrice(listing.price)}
          {listing.negotiable && <small>Negociable</small>}
        </p>
        <ul className="market-facts">
          {facts.map((fact) => <li key={fact}>{fact}</li>)}
        </ul>
        {listing.description && (
          <div className="market-description">
            {listing.description.split(/\n+/).map((line, i) => <p key={i}>{line}</p>)}
          </div>
        )}
        <p className="market-seller">
          Publica <b>{listing.mine ? 'vos' : listing.seller.name || 'un coleccionista'}</b>
          {listing.seller.province && <> · {listing.seller.province}</>}
          {publishedOn(listing) && <> · {publishedOn(listing)}</>}
          {listing.seller.account && <><br />Cuenta: {listing.seller.account}</>}
        </p>
        {/* A todo lo que ese vendedor tiene a la vista: su catálogo. En una ajena que está a
            la vista —publicada o vendida: de una vendida es justo lo que sirve, ver qué más
            tiene—; la propia se maneja desde «Las mías», y de una que espera revisión no hay
            catálogo que mostrar todavía. */}
        {onSeller && !listing.mine && isOnView(listing) && (
          <button data-use="market.listing.seller" type="button" className="market-link" onClick={() => onSeller(listing.seller)}>
            Ver todo lo que publica
          </button>
        )}

        {/* Sin sesión, el llamador a entrar va por lo que está en venta: en una vendida,
            entrar no da a quién escribirle. */}
        {guest && !sold && (
          <JoinCall onLogin={onLogin}><b>¿Te interesa?</b> Entrá a tu cuenta para escribirle al vendedor.</JoinCall>
        )}

        {(canContact || canShare(listing)) && (
          <div className="market-reach">
            {canContact && (
              <a data-use="market.listing.contact" className="market-contact" href={contactUrl(listing)} target="_blank" rel="noopener noreferrer">
                Escribirle por WhatsApp
              </a>
            )}
            {canShare(listing) && (
              <button data-use="market.listing.share" type="button" className="market-button market-share"
                      onClick={() => share({ url: shareUrl(listing), title: listing.title, text: shareText(listing) })}>
                <ShareIcon />
                {shared === 'copied' ? 'Enlace copiado' : 'Compartir'}
              </button>
            )}
            {/* Región viva siempre puesta, para que «se copió» se anuncie. */}
            <p className="market-share-note" role="status">
              {shared === 'copied' && 'Pegalo donde quieras: sale con la foto y el precio.'}
              {shared === 'shown' && <>Copiá este enlace: <b>{shareUrl(listing)}</b></>}
            </p>
          </div>
        )}

        {actions.length > 0 && (confirming ? (
          <div className="market-confirm">
            <p>{CONFIRMATIONS[confirming].question}</p>
            <div className="market-actions">
              <button data-use={`market.confirm.${confirming}`} className="market-button market-button-danger" disabled={busy}
                      onClick={() => { const action = confirming; setConfirming(null); onAct(listing, action) }}>
                {CONFIRMATIONS[confirming].yes}
              </button>
              <button data-use="market.confirm.cancel" className="market-button" onClick={() => setConfirming(null)}>Cancelar</button>
            </div>
          </div>
        ) : (
          <div className="market-actions">
            {actions.map((action, i) => (
              <button data-use={`market.action.${action}`} key={action} disabled={busy} onClick={() => run(action)}
                      className={`market-button${i === 0 && action !== 'delete' ? ' market-button-primary' : ''}`}>
                {ACTION_LABELS[action]}
              </button>
            ))}
          </div>
        ))}

        {/* Región viva siempre puesta: lo que cambia es el texto de adentro, que sí se lee. */}
        <div className="market-problem" role="alert">
          {problem && <p>{problem.text}</p>}
          {problem?.profile && (
            <button data-use="market.listing.profile" className="market-button" onClick={onEditProfile}>Completar mi perfil</button>
          )}
        </div>
      </div>
    </article>
  )
}

export default function Market({
  onClose, collections, catalogs, admin = false, covered = false, profileOpen = false,
  onEditProfile, onSessionExpired, onPending, guest = false, onLogin, topbarAccount, topbarStart, routeSignal = 0,
  wanted = NOT_WANTED, wantedRequest = NO_REQUEST, wantedVariants = NOT_WANTED,
}) {
  const page = useRef(null)
  const title = useRef(null)
  const [route, go, back, replace] = useMarketRoute(routeSignal)
  const [tab, setTab] = useState('feed')
  const [collection, setCollection] = useState('all')
  const [kind, setKind] = useState('all')
  /* POR EXPANSIÓN (2026-12-15): un tercer filtro, que existe sólo con una colección elegida.
     Qué se ofrece y cuál vale lo dice `listing.js`; el filtro lo aplica el servidor. */
  const [expansion, setExpansion] = useState('all')
  const expansions = expansionChoices(catalogs, collection)
  const activeExpansion = chosenExpansion(expansions, expansion)
  /* «ME FALTAN» ES UN FILTRO MÁS, UN CHECK (2026-12-15). Angel: «agregá un check en el mercado de
     "Me faltan" con los filtros». Fue una pestaña, que existía sólo si había alguna; como check
     está siempre a mano, se combina con los otros filtros y vale también adentro del catálogo
     de un vendedor —«de lo de éste, qué me falta»—, donde no hay pestañas.
     `wantedRequest`: quien llega desde el cartel o la campana de «se vende una carta que te
     falta» lo quiere PUESTO, y solo —un filtro que quedó de antes le escondería alguna, y vería
     menos que el número de la campana—: al montarse y, con el Mercado ya abierto (la campana
     está también en su barra), cada vez que el pedido cambia. Un pedido sin eso (el botón
     «Mercado» de siempre) no toca nada. */
  const [onlyWanted, setOnlyWanted] = useState(wantedRequest.on)
  useEffect(() => {
    if (!wantedRequest.on) return
    setTab('feed'); setOnlyWanted(true); setCollection('all'); setKind('all'); setExpansion('all')
  }, [wantedRequest])
  const [list, setList] = useState(null) // la lista de la pestaña activa; null mientras llega
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)
  const [pendingCount, setPendingCount] = useState(null)
  const [opened, setOpened] = useState(null)
  const [missing, setMissing] = useState(null) // el número de la que se pidió y no está
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [flash, setFlash] = useState('')
  /* Lo que se le dice a quien acaba de editar, sobre ESA publicación: { id, text }. */
  const [savedNote, setSavedNote] = useState(null)

  /* `nueva/recorte` sigue siendo el formulario, con el recorte abierto encima: es la misma
     vista, así que el formulario no se desmonta y lo escrito no se pierde. */
  /* Sin sesión no hay formulario: `#mercado/nueva` muestra el feed, y como la dirección no se
     toca, quien entra desde ahí cae en el formulario que venía a buscar. */
  const wantsForm = route === 'nueva' || route === 'nueva/recorte'
  /* EDITAR (2026-12-15): `editar/<id>` es el formulario de publicar arrancando con esa
     publicación, que se carga igual que para mirarla (`openId`). Con `/recorte` es la misma
     vista con el recorte encima. Sin sesión no hay nada que editar: cae en el feed. */
  const editRoute = guest ? null : /^editar\/([1-9]\d{0,9})(\/recorte)?$/.exec(route)
  const view = wantsForm && !guest ? 'form' : editRoute ? 'edit' : /^p\/\d+$/.test(route) ? 'detail' : 'feed'
  const openId = view === 'detail' ? Number(route.slice(2)) : view === 'edit' ? Number(editRoute[1]) : null

  /* EL CATÁLOGO DE UN VENDEDOR: `v/<número>` es el feed con un filtro que no está en los
     desplegables. Es la MISMA vista —la grilla y los dos filtros—, con la cabecera del vendedor
     (`SellerHead`) en el lugar de las pestañas.
     `listSeller` es el vendedor de la lista que está cargada, y NO cambia mientras se mira una
     publicación: así, al volver de ella la lista no se pide de nuevo ni se pierde el lugar. */
  const routeSeller = /^v\/[1-9]\d{0,9}$/.test(route) ? Number(route.slice(2)) : null
  const sellerMode = view === 'feed' && routeSeller !== null
  const lastSeller = useRef(null)
  if (view === 'feed') lastSeller.current = routeSeller
  const listSeller = lastSeller.current
  /* Mirando un catálogo no hay pestañas: lo que se lista es lo publicado, como en «Todas». */
  const shownTab = listSeller !== null ? 'feed' : tab
  /* «ME FALTAN» (2026-12-14): las publicaciones de cartas que a quien mira le faltan, de las
     expansiones que está juntando. `wanted` son sus números, y los arma la app (`wantedOnSale`)
     con lo que el servidor le mandó al arrancar: es el MISMO conjunto del que salen el número del
     botón «Mercado», la campana y el cartelito «Te falta», así que con el check puesto se ven
     justo las que llevan ese cartelito, y todos dicen lo mismo.
     EL CHECK VALE SOBRE LO PUBLICADO —«Todas» y el catálogo de un vendedor— y con sesión: sin
     ella no hay colección con la que cruzar, y entre las propias nunca hay una que te falte. */
  const wantedOn = onlyWanted && !guest && shownTab === 'feed'

  /* Escape: con un diálogo de la app encima no es para acá (los dos escuchan en `window` y
     un Escape cerraría ambos). En el formulario no hace nada: tirar por una tecla lo que
     alguien venía escribiendo es peor que no tener atajo. */
  useCloseOnEscape(() => {
    if (covered || view === 'form' || view === 'edit') return
    if (view === 'detail' || sellerMode) back()
    else onClose?.() // sin sesión el feed no tiene a dónde volver: no hay app debajo
  })

  /* Al cambiar de vista el foco va al título —lo que anuncia el cambio— y el scroll, arriba.
     Al volver a una lista se repone donde estaba: perder el lugar obliga a buscar de nuevo.
     Se guarda al SALIR de ella (`leaveList`), antes de que cambie nada, y POR LISTA: el feed y
     el catálogo de cada vendedor son listas distintas, y con un solo lugar guardado, pasar por
     el catálogo de alguien le pisaba el suyo al feed. */
  const feedScroll = useRef({})
  const scrollKey = (seller) => String(seller ?? 'feed')
  const previousView = useRef(view)
  const previousSeller = useRef(routeSeller)
  useLayoutEffect(() => {
    const otherList = view === 'feed' && previousSeller.current !== routeSeller
    if ((previousView.current !== view || otherList) && page.current)
      page.current.scrollTop = view === 'feed' ? feedScroll.current[scrollKey(routeSeller)] ?? 0 : 0
    previousView.current = view
    if (view === 'feed') previousSeller.current = routeSeller
  }, [view, routeSeller])
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [view, routeSeller])

  const leaveList = () => {
    if (view === 'feed') feedScroll.current[scrollKey(routeSeller)] = page.current?.scrollTop ?? 0
  }
  const openView = (next) => {
    leaveList()
    setProblem(null)
    setSavedNote(null)
    go(next)
  }
  /* SALIR DE EDITAR ES VOLVER A ESA PUBLICACIÓN. Si se llegó desde ella —el botón «Editar»—,
     deshaciendo ese paso; con la dirección ya escrita no hay paso que deshacer, y se cambia en
     el lugar. */
  const leaveEdit = () => {
    if (history.state?.dbzMarketView) history.back()
    else replace(`p/${openId}`)
  }
  /* Al catálogo de un vendedor se llega desde una publicación suya («Ver todo lo que publica»)
     o desde «Las mías» («Verlo»). Lo que ya se sabe de él se guarda: si la lista llega vacía
     por un filtro, la cabecera igual puede decir de quién es. */
  const knownSeller = useRef(null)
  const openSeller = (seller, mine = false) => {
    knownSeller.current = { ...seller, mine }
    openView(`v/${seller.id}`)
  }

  /* LA LISTA de la pestaña activa, DE A PÁGINAS (2026-12-14). Angel: «¿por qué no tiene un auto
     scroll el feed?». Traía las 60 más nuevas y ahí se terminaba. Ahora llega una página y, al
     acercarse al final, se pide la siguiente (más abajo, `loadMore` y su observador).

     Al cambiar de pestaña o de filtro se vacía mientras llega la nueva; al releer la misma
     (después de pausar, borrar…) se deja la que está, para que la pantalla no parpadee a
     «Cargando…» por un cambio que ya se ve — y se pide DE UNA VEZ todo lo que ya estaba en
     pantalla (`reloadSize`), para que la lista no se acorte debajo de quien la miraba.

     `fetchPage` es UNA página de la lista que se está mirando, sea cual sea:
       · lo que espera revisión llega entero, como siempre (es del admin y sale de la cola);
       · con «ME FALTAN» puesto se piden las suyas POR NÚMERO (`ids`): con el feed de a páginas
         no se puede filtrar «la lista cargada», porque la carta que te falta puede estar en la
         quinta. Los otros filtros van encima, el del vendedor incluido;
       · las demás —todas, las mías, el catálogo de un vendedor, con sesión o sin ella— van
         con `limit` y `offset`. */
  const listKey = `${shownTab}|${wantedOn ? 'wanted' : ''}|${collection}|${kind}|${activeExpansion ?? ''}|${listSeller ?? ''}`
  const loadedKey = useRef(null)
  const [more, setMore] = useState(false) // ¿queda otra página?
  const [moreState, setMoreState] = useState('idle') // la carga de la que sigue: idle, loading o error
  const listRef = useRef(null)
  listRef.current = list
  /* Cada lectura de la lista tiene su número: lo que llega de una lectura anterior —otra
     pestaña, otro filtro, antes de releer— se descarta. */
  const listRun = useRef(0)
  /* Hasta dónde se pidió: cuántas publicaciones salteó el servidor o, en «Me faltan», cuántos
     números ya se le pasaron (alguno puede no volver: se vendió, o no pasa el filtro). */
  const cursor = useRef(0)
  /* Los números de las que le faltan, en el orden en que llegaron: lo más nuevo primero. */
  const wantedIds = useMemo(() => [...wanted], [wanted])
  const fetchPage = (offset, limit) => {
    if (shownTab === 'review') return fetchPendingListings().then(({ listings }) => ({ listings, more: false }))
    const filters = { collection: collection === 'all' ? null : collection, kind: kind === 'all' ? null : kind, expansion: activeExpansion, seller: listSeller }
    if (wantedOn) {
      const ids = wantedIds.slice(offset, offset + limit)
      if (!ids.length) return Promise.resolve({ listings: [], more: false })
      return fetchListings({ ...filters, ids })
        .then(({ listings }) => ({ listings, more: offset + limit < wantedIds.length }))
    }
    return (guest ? fetchPublicListings : fetchListings)({ ...filters, mine: shownTab === 'mine', offset, limit })
  }
  useEffect(() => {
    let alive = true
    listRun.current += 1
    const same = loadedKey.current === listKey
    if (!same) { setList(null); setMore(false) }
    setError(null)
    setMoreState('idle')
    const size = wantedOn ? WANTED_PAGE : same ? reloadSize(listRef.current?.length ?? 0) : FEED_PAGE
    fetchPage(0, size)
      .then((page) => {
        if (!alive) return
        loadedKey.current = listKey
        cursor.current = wantedOn ? size : page.listings.length
        setList(page.listings)
        setMore(page.more === true)
        if (shownTab === 'review') setPendingCount(page.listings.length)
      })
      .catch((e) => {
        if (!alive) return
        if (e?.sessionExpired) return onSessionExpired()
        setError(e.message)
      })
    return () => { alive = false }
  }, [listKey, reload])

  /* LA PÁGINA QUE SIGUE. La pide el observador de más abajo cuando el final de la lista se
     acerca, o el botón «Ver más publicaciones». Una por vez; lo que llega se pega sin repetir
     (`mergePage`), y si el servidor dice que hay más pero no manda nada, no se sigue pidiendo. */
  const loadMore = () => {
    if (!more || moreState === 'loading' || list === null) return
    const run = listRun.current
    const size = wantedOn ? WANTED_PAGE : FEED_PAGE
    setMoreState('loading')
    fetchPage(cursor.current, size)
      .then((page) => {
        if (run !== listRun.current) return
        cursor.current += wantedOn ? size : page.listings.length
        setList((current) => mergePage(current ?? [], page.listings))
        setMore(page.more === true && (wantedOn || page.listings.length > 0))
        setMoreState('idle')
      })
      .catch((e) => {
        if (run !== listRun.current) return
        if (e?.sessionExpired) return onSessionExpired()
        setMoreState('error')
      })
  }
  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore

  /* Cuántas esperan revisión, para el admin: es lo que le dice que tiene algo que mirar. */
  useEffect(() => {
    if (!admin) return
    fetchPendingListings().then(({ listings }) => setPendingCount(listings.length)).catch(() => {})
  }, [admin])

  /* Y ese número sube a la app: es el que muestra el botón del Mercado, afuera de acá. */
  useEffect(() => { if (pendingCount !== null) onPending?.(pendingCount) }, [pendingCount])

  /* LA PUBLICACIÓN ABIERTA se guarda aparte de la lista: pausar la propia la saca del feed
     al releer, y la pantalla que la está mostrando no puede quedarse sin nada que mostrar. */
  useEffect(() => {
    if (openId === null) { setOpened(null); setMissing(null); return undefined }
    if (opened?.id === openId) return undefined
    const found = list?.find((l) => l.id === openId)
    if (found) { setOpened(found); setMissing(null); return undefined }
    /* YA SE LA PIDIÓ Y NO ESTÁ: que llegue otra lista que tampoco la trae no cambia nada. Sin
       esto, «ya no está a la vista» aparecía, volvía a «Cargando…» cuando llegaba el feed —se
       la pedía de nuevo— y aparecía otra vez: el botón «Ir al Mercado» se iba de abajo del dedo.
       Por eso `missing` guarda el NÚMERO y no un sí/no. */
    if (missing === openId) return undefined
    /* NO ESTÁ EN LA LISTA QUE SE ESTÁ MIRANDO: se la pide por su número. Es lo normal para
       quien llega por un enlace compartido —el feed llega de a páginas, y la compartida
       puede estar en una que no se cargó— y para una propia mirada desde otra pestaña. Sin esto, un enlace
       bueno contestaba «ya no está a la vista». */
    let alive = true
    ;(guest ? fetchPublicListing : fetchListing)(openId)
      .then(({ listing }) => { if (alive) setOpened(listing) })
      .catch((e) => {
        if (!alive) return
        if (e?.sessionExpired) return onSessionExpired()
        setMissing(openId)
      })
    return () => { alive = false }
  }, [openId, list])

  async function act(listing, action) {
    setBusy(true)
    setProblem(null)
    try {
      if (action === 'delete') {
        await deleteListing(listing.id)
        setFlash('La publicación se borró.')
        if (listing.status === 'pending') setPendingCount((n) => (n ? n - 1 : n))
        setReload((n) => n + 1)
        back()
      } else if (action === 'approve' || action === 'reject') {
        const { listings } = await moderateListing(listing.id, action === 'approve')
        setPendingCount(listings.length)
        setFlash(action === 'approve' ? 'Aprobada: ya está a la vista de todos.' : 'No se aprobó.')
        setReload((n) => n + 1)
        back()
      } else {
        let next
        if (action === 'publish') next = await publishListing(listing.id)
        else if (action === 'pause') next = await setListingStatus(listing.id, 'paused')
        else if (action === 'sold') next = await setListingStatus(listing.id, 'sold')
        else next = await setListingStatus(listing.id, 'approved')
        setOpened((o) => (o?.id === listing.id ? { ...o, status: next.status } : o))
        setReload((n) => n + 1)
      }
    } catch (e) {
      if (e?.sessionExpired) return onSessionExpired()
      setProblem({ text: e.message, profile: e.code === 'profile' })
      /* Lo que falló pudo haber cambiado algo igual (otra pestaña, otro aparato): se relee. */
      setReload((n) => n + 1)
    }
    setBusy(false)
  }

  /* GUARDADA UNA EDICIÓN, se vuelve a la publicación, que ya muestra lo nuevo (`saved` es como
     la dejó el servidor). Si con eso volvió a revisión, se dice ahí: es lo único que cambió sin
     que la persona lo pidiera. La lista se relee: el título, el precio o el estado cambiaron. */
  function edited(status, saved) {
    const backToReview = status === 'pending' && opened?.status !== 'pending' && opened?.status !== 'draft'
    setOpened(saved)
    setSavedNote({
      id: saved.id,
      text: backToReview
        ? 'Se guardó, y volvió a revisión: cuando se apruebe aparece de nuevo en el Mercado.'
        : 'Se guardaron los cambios.',
    })
    setReload((n) => n + 1)
    leaveEdit()
  }

  /* Recién publicada, se la muestra entre las propias: una que quedó en revisión no está
     en el feed, y volver ahí sería no encontrarla. */
  function published(status) {
    setFlash(status === 'approved'
      ? 'Listo: tu publicación ya está a la vista.'
      : 'Listo: quedó en revisión. Cuando se apruebe aparece en el Mercado.')
    if (status === 'pending') setPendingCount((n) => (n === null ? n : n + 1))
    setTab('mine')
    setReload((n) => n + 1)
    feedScroll.current = {}
    back()
  }

  const changeTab = (next) => { setFlash(''); setTab(next) }
  const tabs = [
    { id: 'feed', label: 'Todas' },
    { id: 'mine', label: 'Las mías' },
    /* Al admin, cuántas esperan: es el segundo renglón de su segmento, como el «faltan N» de
       cada álbum en el inicio. Fue «Por aprobar (3)» en un solo rótulo, que en un tercio del
       riel de un teléfono no entra. */
    ...(admin ? [{ id: 'review', label: 'Por aprobar', note: pendingCount ? (pendingCount === 1 ? '1 espera' : `${pendingCount} esperan`) : null }] : []),
  ]
  const filtered = collection !== 'all' || kind !== 'all' || activeExpansion !== null
  const emptyText = shownTab === 'review'
    ? 'No hay nada esperando revisión.'
    : filtered ? 'No hay publicaciones con esos filtros.'
      : wantedOn ? `De las expansiones que estás juntando, ${sellerMode ? 'este vendedor no tiene' : 'no hay en venta'} ninguna carta que te falte.`
        : sellerMode ? 'Este vendedor no tiene publicaciones a la vista.'
          : shownTab === 'mine' ? 'Todavía no publicaste nada.' : 'Todavía no hay publicaciones.'
  /* Lo que se dibuja: con «Me faltan» puesto, de lo que se pidió por número quedan las que siguen
     en el conjunto, en venta y no son propias (entre el cruce y este pedido alguna pudo venderse). */
  const isWanted = (listing) => wanted.has(listing.id) && !listing.mine && !isSold(listing)
  const visible = wantedOn ? list?.filter(isWanted) ?? null : list

  /* AL LLEGAR ABAJO SE TRAE MÁS, SOLO. Un observador mira el final de la lista (`sentinel`)
     ADENTRO de lo que scrollea —`page`, no la ventana: el Mercado es una página con su propio
     scroll—, con 600 px de margen para pedir la página antes de que se vea el final. Se arma
     de nuevo cada vez que llega una: si con la nueva el final sigue a la vista (una pantalla
     alta, o una página de la que el filtro dejó poco), pide la que sigue. Con una carga que
     falló NO se arma: ahí manda el botón «Reintentar», que si no quedaría pidiendo sin parar.
     Donde no hay observador (un navegador viejo) queda el botón «Ver más publicaciones». */
  const sentinel = useRef(null)
  const shownCount = visible?.length ?? 0
  useEffect(() => {
    const node = sentinel.current
    if (!node || !more || moreState !== 'idle' || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current() },
      { root: page.current, rootMargin: '0px 0px 600px 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [more, moreState, shownCount, view, listKey])

  /* DE QUIÉN ES EL CATÁLOGO que se está mirando. Sale de la lista —cada publicación trae a su
     vendedor— y, si la lista vino vacía por un filtro, de lo que se sabía al llegar. De una
     cuenta que no tiene nada a la vista no se sabe nada, y entonces no hay cabecera: el
     servidor no tiene una ruta que cuente quién es. */
  const sellerListing = sellerMode ? list?.find((l) => l.seller.id === routeSeller) : null
  if (sellerListing) knownSeller.current = { ...sellerListing.seller, mine: sellerListing.mine }
  const seller = sellerMode && knownSeller.current?.id === routeSeller ? knownSeller.current : null
  /* En «Las mías», el enlace del catálogo propio: hace falta tener algo a la vista. */
  const ownShared = !guest && !sellerMode && view === 'feed' && shownTab === 'mine' ? list?.find((l) => l.mine && isOnView(l)) : null

  return (
    <div className={`market-page full-page${guest ? ' market-guest' : ''}`}>
      {/* LA BARRA DE ARRIBA es la de toda la app (`TopBar`), y es IGUAL a la del inicio y a la
          del Panel (2026-12-09), en el mismo marco (2026-12-10): el botón del menú
          (`topbarStart`, que se dibuja debajo de 1024 px) y, a la derecha, el tema y la cuenta
          (`topbarAccount`), que arma la app. El título y «Crear publicación» viven en el
          cuerpo, más abajo: la barra de la plantilla no lleva título.
          SIN SESIÓN no hay menú ni cuenta: a la izquierda va el logo —es la única marca en
          pantalla para quien llegó por un enlace— y a la derecha, «Entrar». */}
      <TopBar start={guest ? null : topbarStart} account={guest ? null : topbarAccount}
              brand={guest ? <div className="topbar-brand"><img src="./logo.png" alt="Dragon Ball Z" width="660" height="168" /></div> : null}>
        {guest && <button data-use="market.bar.login" className="page-action primary" onClick={() => onLogin(false)}>Entrar</button>}
      </TopBar>

      {/* Lo que scrollea es ESTO y no la página: la barra queda quieta arriba, de borde a borde.
          La cáscara (`full-page`, `page-scroll`, `page-body`) es la de toda la app. */}
      <div className="page-scroll" ref={page}>
      <div className="page-body market-body">
        {/* EL ENCABEZADO ES EL DE TODAS LAS PANTALLAS (`PageHead`, 2026-12-10):
              · PARA SALIR DE UNA VISTA DE ADENTRO: de una publicación o del formulario, al
                Mercado; del catálogo de un vendedor, al Mercado entero. Era el «Volver» de la
                barra de arriba, que Angel mandó sacar («es horrible»); acá dice a dónde lleva.
                Deshace UN paso (`back`), igual que Atrás.
              · EL TÍTULO recibe el foco al cambiar de vista —es lo que anuncia el cambio a un
                lector de pantalla—, y por eso existe también en una publicación, donde no se
                ve (`titleHidden`): ahí el título a la vista es el de la publicación. El
                cartelito «Beta» (Angel, al lanzarlo) va pegado al nombre. A su izquierda, el
                puesto con toldo: el mismo dibujo del Mercado en el menú (`icon`).
              · «CREAR PUBLICACIÓN» va a su derecha, en el feed. */}
        <PageHead
          backLabel={view === 'edit' ? 'Volver a la publicación'
            : view !== 'feed' || sellerMode ? (sellerMode ? 'Todo el Mercado' : 'Volver al Mercado') : null}
          onBack={view === 'edit' ? leaveEdit : back} backUse="market.back"
          title={view === 'detail' ? 'Publicación' : view === 'form' ? 'Publicar' : view === 'edit' ? 'Editar' : 'Mercado'}
          titleHidden={view === 'detail'}
          icon="market"
          tag={view === 'feed' ? 'Beta' : null}
          titleRef={title}
          actions={!guest && view === 'feed' ? (
            <button data-use="market.create" className="page-action primary" aria-label="Crear publicación" onClick={() => openView('nueva')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              {/* En angosto queda «Crear»: entero, a 320 px no entra al lado del título (el
                  nombre completo lo sigue diciendo el aria-label). */}
              <span>Crear<span className="market-create-rest"> publicación</span></span>
            </button>
          ) : null}
        />
        {view === 'form' && (
          <MarketForm collections={collections} catalogs={catalogs} profileOpen={profileOpen}
                      onEditProfile={onEditProfile} onSessionExpired={onSessionExpired}
                      onDone={published} onCancel={back}
                      cropping={route === 'nueva/recorte'} onOpenCrop={() => go('nueva/recorte')} onCloseCrop={back} />
        )}

        {/* MIRAR UNA PUBLICACIÓN Y EDITARLA dependen de lo mismo: de que esa publicación haya
            llegado (`opened`). Mientras llega, o si no está, las dos dicen lo mismo. */}
        {(view === 'detail' || view === 'edit') && opened?.id !== openId && (
          missing !== openId
            ? <p className="market-loading" role="status">Cargando…</p>
            : (
              <div className="market-empty">
                <MarketIcon size={34} />
                <p>Esa publicación ya no está a la vista.</p>
                <button data-use="market.missing.feed" className="market-button" onClick={back}>Ir al Mercado</button>
              </div>
            )
        )}

        {view === 'detail' && opened?.id === openId && (
          <ListingDetail key={opened.id} listing={opened} admin={admin} collections={collections}
                         busy={busy} problem={problem} onAct={act} onEdit={(l) => openView(`editar/${l.id}`)}
                         onEditProfile={onEditProfile} guest={guest} onLogin={onLogin} onSeller={openSeller}
                         wanted={isWanted(opened)} wantedVariant={wantedVariants.has(opened.id)}
                         note={savedNote?.id === opened.id ? savedNote.text : ''} />
        )}

        {/* EDITAR: sólo la propia y sólo mientras se puede —con la dirección escrita a mano no
            alcanza, y el servidor igual lo rechazaría—. El formulario espera a los catálogos:
            de ahí saca qué carta es. */}
        {view === 'edit' && opened?.id === openId && (
          !(opened.mine && canEdit(opened))
            ? (
              <div className="market-empty">
                <MarketIcon size={34} />
                <p>Esta publicación no se puede editar.</p>
                <button data-use="market.edit.back" className="market-button" onClick={leaveEdit}>Volver a la publicación</button>
              </div>
            )
            : !catalogs
              ? <p className="market-loading" role="status">Cargando…</p>
              : <MarketForm key={`edit-${opened.id}`} listing={opened} admin={admin}
                            collections={collections} catalogs={catalogs} profileOpen={profileOpen}
                            onEditProfile={onEditProfile} onSessionExpired={onSessionExpired}
                            onDone={edited} onCancel={leaveEdit}
                            cropping={!!editRoute[2]} onOpenCrop={() => go(`editar/${openId}/recorte`)} onCloseCrop={back} />
        )}

        {view === 'feed' && (
          <>
            {/* Siempre en el DOM y vacía hasta que hay algo que decir: así el cambio se anuncia. */}
            <p className="market-flash" role="status">{flash}</p>

            {/* Sin sesión hay una sola lista —lo publicado—, así que no hay pestañas: en su
                lugar va el llamador a entrar, que dice para qué sirve la cuenta.
                En el catálogo de un vendedor tampoco: va su cabecera, y para entrar quedan el
                «Entrar» de la barra de arriba y el llamador de cada publicación. */}
            {sellerMode ? (
              seller && <SellerHead key={seller.id} seller={seller} mine={!!seller.mine} />
            ) : guest ? (
              <JoinCall onLogin={onLogin}>Para publicar o escribirle a un vendedor, entrá a tu cuenta.</JoinCall>
            ) : (
              /* LAS PESTAÑAS son el selector de vista de toda la app (`Segmented`): el mismo
                 riel de las colecciones del inicio y de los períodos del Panel. */
              <Segmented label="Qué publicaciones ver" use="market.tab." value={tab} onChange={changeTab} options={tabs} />
            )}

            {ownShared && (
              <CatalogCall key={ownShared.seller.id} seller={ownShared.seller} onView={() => openSeller(ownShared.seller, true)} />
            )}

            {shownTab !== 'review' && (
              <div className="market-filters">
                <label className="market-filter">
                  <span>Colección</span>
                  <select value={collection} onChange={(e) => { setCollection(e.target.value); setExpansion('all') }}>
                    <option value="all">Todas</option>
                    {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <label className="market-filter">
                  <span>Tipo</span>
                  <select value={kind} onChange={(e) => setKind(e.target.value)}>
                    <option value="all">Todos</option>
                    {LISTING_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                  </select>
                </label>
                {/* Va TERCERO para que los otros dos no se muevan cuando aparece. */}
                {expansions.length > 0 && (
                  <label className="market-filter market-filter-wide">
                    <span>Expansión</span>
                    <select value={activeExpansion ?? 'all'} onChange={(e) => setExpansion(e.target.value)}>
                      <option value="all">Todas</option>
                      {expansions.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </label>
                )}
                {/* «ME FALTAN»: el último, en la misma fila que los desplegables y con su misma
                    caja. Sólo sobre lo publicado y con sesión (`wantedOn`): en «Las mías» no
                    filtraría nada. */}
                {!guest && shownTab === 'feed' && (
                  <label className="market-check market-filter-check">
                    <input type="checkbox" checked={onlyWanted} onChange={(e) => setOnlyWanted(e.target.checked)} />
                    <span>Me faltan</span>
                  </label>
                )}
              </div>
            )}

            {error ? (
              <div className="market-empty" role="alert">
                <p>No se pudieron cargar las publicaciones. {error}</p>
                <button data-use="market.retry" className="market-button" onClick={() => setReload((n) => n + 1)}>Reintentar</button>
              </div>
            ) : visible === null || (visible.length === 0 && more) ? (
              /* Vacía pero con más por traer (una tanda de «Me faltan» de la que no quedó
                 ninguna): todavía no se sabe si hay algo, así que no se dice que no hay. */
              <p className="market-loading" role="status">Cargando…</p>
            ) : visible.length === 0 ? (
              <div className="market-empty">
                <MarketIcon size={34} />
                <p>{emptyText}</p>
                {sellerMode && !filtered && !wantedOn && <button data-use="market.empty.feed" className="market-button" onClick={back}>Ir al Mercado</button>}
              </div>
            ) : (
              <ul className="market-grid">
                {visible.map((listing) => (
                  <li key={listing.id}>
                    <ListingCard listing={listing} collections={collections} wanted={isWanted(listing)}
                                 showStatus={shownTab === 'mine' || shownTab === 'review'}
                                 onOpen={(l) => { setOpened(l); openView(`p/${l.id}`) }} />
                  </li>
                ))}
              </ul>
            )}

            {/* EL FINAL DE LA LISTA, cuando queda más: es lo que mira el observador, y lleva
                SIEMPRE un botón —para el navegador que no lo tiene y para cuando la carga
                falló—. */}
            {more && !error && visible !== null && (
              <div className="market-more" ref={sentinel}>
                {moreState === 'error' ? (
                  <>
                    <p role="alert">No se pudieron cargar más publicaciones.</p>
                    <button data-use="market.more.retry" className="market-button" onClick={loadMore}>Reintentar</button>
                  </>
                ) : (
                  <button data-use="market.more" className="market-button" disabled={moreState === 'loading'} onClick={loadMore}>
                    {moreState === 'loading' ? 'Cargando más…' : 'Ver más publicaciones'}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
      </div>
    </div>
  )
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCloseOnEscape } from './dialog'
import { MarketIcon } from './MarketIcon'
import {
  fetchListings, fetchListing, fetchPublicListings, fetchPublicListing, fetchPendingListings,
  setListingStatus, deleteListing, publishListing, moderateListing,
} from './api'
import {
  LISTING_KINDS, kindLabel, formatPrice, statusOf, ownerActions, conditionName, contactUrl, publishedOn,
  shareUrl, shareText, canShare,
} from './listing'
import MarketForm from './MarketForm'
import TopBar from './TopBar'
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

const MARKET_HASH = '#mercado'
/* EL HASH SE LEE CON `routeHash()` Y SE ESCRIBE CON `hrefFor()`, los dos de `routes.js`:
   mirando una publicación la barra dice `/p?n=12` —una dirección que el servidor puede leer,
   para que el enlace copiado de la barra dé vista previa en WhatsApp— y eso vale por
   `#mercado/p/12`. Acá adentro no cambia nada: la vista sigue siendo `p/12`. */
const readRoute = () => {
  const hash = routeHash()
  return hash.startsWith(`${MARKET_HASH}/`) ? hash.slice(MARKET_HASH.length + 1) : ''
}

/* '' es el feed; 'nueva', el formulario; 'p/<id>', una publicación. Lo que no sea ninguna
   de las tres se trata como el feed: una dirección mal escrita no deja media pantalla en blanco. */
/* El recorte de una foto (`nueva/recorte`) existe sólo mientras el formulario tiene esa foto
   en memoria. Si se llega con esa dirección ya escrita —un F5— no hay nada que recortar: se
   corrige en el lugar y se arranca en el formulario. */
function readInitialRoute() {
  const route = readRoute()
  if (route !== 'nueva/recorte') return route
  history.replaceState(history.state, '', hrefFor(`${MARKET_HASH}/nueva`))
  return 'nueva'
}

function useMarketRoute() {
  const [route, setRoute] = useState(readInitialRoute)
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
  return [route, go, back]
}

/* Qué le dice cada estado a su dueño. A los demás no les hace falta: sólo ven las publicadas. */
const OWNER_NOTES = {
  draft: 'Es un borrador: sólo vos lo ves.',
  pending: 'Está esperando revisión. Cuando se apruebe aparece en el Mercado.',
  approved: 'Está a la vista de todos durante 30 días.',
  expired: 'Pasaron los 30 días y ya no se muestra. Renovala para que vuelva.',
  paused: 'Está pausada: nadie más la ve hasta que la vuelvas a publicar.',
  sold: 'La marcaste como vendida. Ya no se muestra.',
  rejected: 'No se aprobó. Podés borrarla y publicarla de nuevo.',
}

const ACTION_LABELS = {
  publish: 'Publicar',
  pause: 'Pausar',
  resume: 'Volver a publicar',
  renew: 'Renovar 30 días',
  sold: 'Marcar como vendida',
  delete: 'Borrar',
  approve: 'Aprobar',
  reject: 'No aprobar',
}

/* Lo que no tiene vuelta atrás pregunta antes, diciendo qué va a pasar. */
const CONFIRMATIONS = {
  delete: { question: '¿Borrar esta publicación? Se va con sus fotos y no se puede deshacer.', yes: 'Sí, borrar' },
  sold: { question: '¿Ya la vendiste? Deja de mostrarse y no se puede volver a publicar.', yes: 'Sí, la vendí' },
  reject: { question: '¿No aprobarla? Su dueño la va a ver como «No aprobada».', yes: 'No aprobar' },
}

/* SIN SESIÓN: EL LLAMADOR A ENTRAR. Va donde la persona se topa con lo que no puede hacer —en
   una publicación, en el lugar del WhatsApp del vendedor; en el feed, arriba— y dice qué gana
   entrando, no sólo que tiene que hacerlo. Dos botones porque quien llega por un enlace puede
   no tener cuenta o tenerla y no haber entrado en ese navegador: a cada uno, su formulario. */
function JoinCall({ children, onLogin }) {
  return (
    <div className="market-join">
      <p>{children} Crearla es gratis.</p>
      <div className="market-join-actions">
        <button type="button" className="market-button market-button-primary" onClick={() => onLogin(false)}>Entrar</button>
        <button type="button" className="market-button" onClick={() => onLogin(true)}>Crear cuenta</button>
      </div>
    </div>
  )
}

function ListingCard({ listing, showStatus, onOpen }) {
  const status = statusOf(listing)
  const cover = listing.photos[0]?.url
  return (
    <button className="market-card" onClick={() => onOpen(listing)}>
      <span className="market-card-photo">
        {cover ? <img src={cover} alt="" loading="lazy" /> : <MarketIcon size={28} />}
        {showStatus && <em className={`market-status market-status-${status.id}`}>{status.label}</em>}
      </span>
      <span className="market-card-text">
        <span className="market-card-title">{listing.title}</span>
        <span className="market-card-price">
          {formatPrice(listing.price)}
          {listing.negotiable && <small>Negociable</small>}
        </span>
        <span className="market-card-meta">
          {[kindLabel(listing.kind), listing.seller.province].filter(Boolean).join(' · ')}
        </span>
      </span>
    </button>
  )
}

function ListingDetail({ listing, admin, collections, busy, problem, onAct, onEditProfile, guest, onLogin }) {
  const [shown, setShown] = useState(0)
  const [confirming, setConfirming] = useState(null)
  const status = statusOf(listing)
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
  const canContact = !listing.mine && listing.status === 'approved' && !!listing.seller.whatsapp

  /* COMPARTIR. Donde el sistema tiene su hoja de compartir —cualquier teléfono— se usa ésa:
     la persona elige WhatsApp y el enlace llega con su vista previa. Donde no, se copia el
     enlace y el botón lo dice; y si ni eso se puede, el enlace queda a la vista para copiarlo
     a mano. Cancelar la hoja no es un error: no se dice nada. */
  const [shared, setShared] = useState(null) // null | 'copied' | 'shown'
  async function share() {
    const url = shareUrl(listing)
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: listing.title, text: shareText(listing), url }); return } catch (e) {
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

  const run = (action) => {
    if (CONFIRMATIONS[action]) setConfirming(action)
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
              <button key={p.id} className="market-thumb" aria-pressed={i === shown}
                      aria-label={`Ver la foto ${i + 1}`} onClick={() => setShown(i)}>
                <img src={p.url} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="market-detail-info">
        {(listing.mine || reviewing) && (
          <p className="market-detail-state">
            <em className={`market-status market-status-${status.id}`}>{status.label}</em>
            {listing.mine && <span>{listing.status === 'draft' && !listing.photos.length
              ? 'Quedó sin fotos, así que no se puede publicar. Borrala y creala de nuevo.'
              : OWNER_NOTES[status.id]}</span>}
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

        {guest && (
          <JoinCall onLogin={onLogin}><b>¿Te interesa?</b> Entrá a tu cuenta para escribirle al vendedor.</JoinCall>
        )}

        {(canContact || canShare(listing)) && (
          <div className="market-reach">
            {canContact && (
              <a className="market-contact" href={contactUrl(listing)} target="_blank" rel="noopener noreferrer">
                Escribirle por WhatsApp
              </a>
            )}
            {canShare(listing) && (
              <button type="button" className="market-button market-share" onClick={share}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
                     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                  <path d="M8.6 10.7l6.8-4M8.6 13.3l6.8 4" />
                </svg>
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
              <button className="market-button market-button-danger" disabled={busy}
                      onClick={() => { const action = confirming; setConfirming(null); onAct(listing, action) }}>
                {CONFIRMATIONS[confirming].yes}
              </button>
              <button className="market-button" onClick={() => setConfirming(null)}>Cancelar</button>
            </div>
          </div>
        ) : (
          <div className="market-actions">
            {actions.map((action, i) => (
              <button key={action} disabled={busy} onClick={() => run(action)}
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
            <button className="market-button" onClick={onEditProfile}>Completar mi perfil</button>
          )}
        </div>
      </div>
    </article>
  )
}

export default function Market({
  onClose, collections, catalogs, admin = false, covered = false, profileOpen = false,
  onEditProfile, onSessionExpired, onPending, guest = false, onLogin,
}) {
  const page = useRef(null)
  const title = useRef(null)
  const [route, go, back] = useMarketRoute()
  const [tab, setTab] = useState('feed')
  const [collection, setCollection] = useState('all')
  const [kind, setKind] = useState('all')
  const [list, setList] = useState(null) // la lista de la pestaña activa; null mientras llega
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)
  const [pendingCount, setPendingCount] = useState(null)
  const [opened, setOpened] = useState(null)
  const [missing, setMissing] = useState(false) // se la pidió por su número y no está
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const [flash, setFlash] = useState('')

  /* `nueva/recorte` sigue siendo el formulario, con el recorte abierto encima: es la misma
     vista, así que el formulario no se desmonta y lo escrito no se pierde. */
  /* Sin sesión no hay formulario: `#mercado/nueva` muestra el feed, y como la dirección no se
     toca, quien entra desde ahí cae en el formulario que venía a buscar. */
  const wantsForm = route === 'nueva' || route === 'nueva/recorte'
  const view = wantsForm && !guest ? 'form' : /^p\/\d+$/.test(route) ? 'detail' : 'feed'
  const openId = view === 'detail' ? Number(route.slice(2)) : null

  /* Escape: con un diálogo de la app encima no es para acá (los dos escuchan en `window` y
     un Escape cerraría ambos). En el formulario no hace nada: tirar por una tecla lo que
     alguien venía escribiendo es peor que no tener atajo. */
  useCloseOnEscape(() => {
    if (covered || view === 'form') return
    if (view === 'detail') back()
    else onClose?.() // sin sesión el feed no tiene a dónde volver: no hay app debajo
  })

  /* Al cambiar de vista el foco va al título —lo que anuncia el cambio— y el scroll, arriba.
     Al volver al feed se repone donde estaba: es una lista, y perder el lugar obliga a
     buscar de nuevo. Se guarda al SALIR del feed (en `openView`), antes de que cambie nada. */
  const feedScroll = useRef(0)
  const previousView = useRef(view)
  useLayoutEffect(() => {
    if (previousView.current !== view && page.current)
      page.current.scrollTop = view === 'feed' ? feedScroll.current : 0
    previousView.current = view
  }, [view])
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [view])

  const openView = (next) => {
    feedScroll.current = page.current?.scrollTop ?? 0
    setProblem(null)
    go(next)
  }

  /* LA LISTA de la pestaña activa. Al cambiar de pestaña o de filtro se vacía mientras llega
     la nueva; al releer la misma (después de pausar, borrar…) se deja la que está, para
     que la pantalla no parpadee a «Cargando…» por un cambio que ya se ve. */
  const listKey = `${tab}|${collection}|${kind}`
  const loadedKey = useRef(null)
  useEffect(() => {
    let alive = true
    if (loadedKey.current !== listKey) setList(null)
    setError(null)
    const filters = { collection: collection === 'all' ? null : collection, kind: kind === 'all' ? null : kind }
    const request = tab === 'review'
      ? fetchPendingListings()
      : guest ? fetchPublicListings(filters) : fetchListings({ ...filters, mine: tab === 'mine' })
    request
      .then(({ listings }) => {
        if (!alive) return
        loadedKey.current = listKey
        setList(listings)
        if (tab === 'review') setPendingCount(listings.length)
      })
      .catch((e) => {
        if (!alive) return
        if (e?.sessionExpired) return onSessionExpired()
        setError(e.message)
      })
    return () => { alive = false }
  }, [listKey, reload])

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
    if (openId === null) { setOpened(null); setMissing(false); return undefined }
    if (opened?.id === openId) return undefined
    const found = list?.find((l) => l.id === openId)
    if (found) { setOpened(found); setMissing(false); return undefined }
    /* NO ESTÁ EN LA LISTA QUE SE ESTÁ MIRANDO: se la pide por su número. Es lo normal para
       quien llega por un enlace compartido —el feed trae las 60 más nuevas, y la compartida
       puede ser más vieja— y para una propia mirada desde otra pestaña. Sin esto, un enlace
       bueno contestaba «ya no está a la vista». */
    let alive = true
    setMissing(false)
    ;(guest ? fetchPublicListing : fetchListing)(openId)
      .then(({ listing }) => { if (alive) setOpened(listing) })
      .catch((e) => {
        if (!alive) return
        if (e?.sessionExpired) return onSessionExpired()
        setMissing(true)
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
        else {
          /* Renovar una vencida es pausarla y volver a publicarla: retomar es lo que le
             renueva el plazo en el servidor. */
          if (action === 'renew') await setListingStatus(listing.id, 'paused')
          next = await setListingStatus(listing.id, 'approved')
        }
        setOpened((o) => (o?.id === listing.id ? { ...o, status: next.status, expired: false } : o))
        setReload((n) => n + 1)
      }
    } catch (e) {
      if (e?.sessionExpired) return onSessionExpired()
      setProblem({ text: e.message, profile: e.code === 'profile' })
      /* Renovar son dos pasos: si falló el segundo quedó pausada, y hay que mostrarlo. */
      setReload((n) => n + 1)
    }
    setBusy(false)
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
    feedScroll.current = 0
    back()
  }

  const changeTab = (next) => { setFlash(''); setTab(next) }
  const tabs = [
    { id: 'feed', label: 'Todas' },
    { id: 'mine', label: 'Las mías' },
    ...(admin ? [{ id: 'review', label: pendingCount ? `Por aprobar (${pendingCount})` : 'Por aprobar' }] : []),
  ]
  const filtered = collection !== 'all' || kind !== 'all'
  const emptyText = tab === 'review'
    ? 'No hay nada esperando revisión.'
    : filtered ? 'No hay publicaciones con esos filtros.'
      : tab === 'mine' ? 'Todavía no publicaste nada.' : 'Todavía no hay publicaciones.'

  return (
    <div className={`market-page full-page${guest ? ' market-guest' : ''}`}>
      {/* LA BARRA DE ARRIBA es la de toda la app (`TopBar`), alineada a la columna de este
          contenido. Títulos de una palabra: «Nueva publicación» se partía en dos renglones a
          320 px. El cartelito «Beta» (Angel, al lanzarlo) va pegado al nombre y sólo en el
          feed; si no entra al lado, baja debajo del título en vez de empujar nada.
          SIN SESIÓN el feed no lleva «Volver» —no hay app debajo a la que volver— y a la
          derecha, en las dos vistas, va «Entrar» en lugar de «Crear publicación». */}
      <TopBar onBack={view !== 'feed' ? back : guest ? undefined : onClose} titleRef={title} width={920} gutter={16}
              title={view === 'form' ? 'Publicar' : view === 'detail' ? 'Publicación' : 'Mercado'}
              tag={view === 'feed' ? 'Beta' : null}>
        {guest && (
          <button className={`market-create market-enter${view === 'detail' ? ' market-enter-detail' : ''}`}
                  onClick={() => onLogin(false)}>Entrar</button>
        )}
        {!guest && view === 'feed' && (
          <button className="market-create" aria-label="Crear publicación" onClick={() => openView('nueva')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            {/* En angosto queda «Crear»: entero, a 320 px pisaba el título (el nombre completo
                lo sigue diciendo el aria-label). */}
            <span>Crear<span className="market-create-rest"> publicación</span></span>
          </button>
        )}
      </TopBar>

      {/* Lo que scrollea es ESTO y no la página: la barra queda quieta arriba, de borde a borde. */}
      <div className="market-scroll" ref={page}>
      <div className="market-body">
        {view === 'form' && (
          <MarketForm collections={collections} catalogs={catalogs} profileOpen={profileOpen}
                      onEditProfile={onEditProfile} onSessionExpired={onSessionExpired}
                      onDone={published} onCancel={back}
                      cropping={route === 'nueva/recorte'} onOpenCrop={() => go('nueva/recorte')} onCloseCrop={back} />
        )}

        {view === 'detail' && (
          opened?.id === openId
            ? <ListingDetail key={opened.id} listing={opened} admin={admin} collections={collections}
                             busy={busy} problem={problem} onAct={act} onEditProfile={onEditProfile}
                             guest={guest} onLogin={onLogin} />
            : !missing
              ? <p className="market-loading" role="status">Cargando…</p>
              : (
                <div className="market-empty">
                  <MarketIcon size={34} />
                  <p>Esa publicación ya no está a la vista.</p>
                  <button className="market-button" onClick={back}>Ir al Mercado</button>
                </div>
              )
        )}

        {view === 'feed' && (
          <>
            {/* Siempre en el DOM y vacía hasta que hay algo que decir: así el cambio se anuncia. */}
            <p className="market-flash" role="status">{flash}</p>

            {/* Sin sesión hay una sola lista —lo publicado—, así que no hay pestañas: en su
                lugar va el llamador a entrar, que dice para qué sirve la cuenta. */}
            {guest ? (
              <JoinCall onLogin={onLogin}>Para publicar o escribirle a un vendedor, entrá a tu cuenta.</JoinCall>
            ) : (
              <div className="market-tabs" role="group" aria-label="Qué publicaciones ver">
                {tabs.map((t) => (
                  <button key={t.id} className="market-tab" aria-pressed={tab === t.id} onClick={() => changeTab(t.id)}>
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            {tab !== 'review' && (
              <div className="market-filters">
                <label className="market-filter">
                  <span>Colección</span>
                  <select value={collection} onChange={(e) => setCollection(e.target.value)}>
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
              </div>
            )}

            {error ? (
              <div className="market-empty" role="alert">
                <p>No se pudieron cargar las publicaciones. {error}</p>
                <button className="market-button" onClick={() => setReload((n) => n + 1)}>Reintentar</button>
              </div>
            ) : list === null ? (
              <p className="market-loading" role="status">Cargando…</p>
            ) : list.length === 0 ? (
              <div className="market-empty">
                <MarketIcon size={34} />
                <p>{emptyText}</p>
              </div>
            ) : (
              <ul className="market-grid">
                {list.map((listing) => (
                  <li key={listing.id}>
                    <ListingCard listing={listing} showStatus={tab !== 'feed'}
                                 onOpen={(l) => { setOpened(l); openView(`p/${l.id}`) }} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      </div>
    </div>
  )
}

// Los números para decidir qué hacer con la app. Sólo los ve quien esté en DBZ_ADMINS.
//
// Está ordenado por la pregunta que importa, que no es cuánta gente entró sino cuánta
// vuelve: arriba el embudo de "se anotó" a "volvió otro día", y recién después el
// detalle. Si alguna vez se cobra algo, se le cobra a los que vuelven.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCloseOnEscape, useCloseOnBack, trapFocus } from './dialog'
import { fetchAdminSummary, fetchButtonUses, resetUserPassword, setGroupState } from './api'
import { inviteHref, groupStatus, groupRank, canInvite, applyGroupChange, localDay, GROUP_STATES } from './group'
import { rankUses, USE_ZONES } from './use-labels'
import { funnelStations, SOURCE_NAMES } from './funnel'
import { albumPercent } from './collections'
import { isStale, isStorageLow, storageUse, uploadsUse, STORAGE_WARN } from './health'
import NoticesAdmin from './NoticesAdmin'
import TopBar from './TopBar'
import PageHead from './PageHead'
import Segmented from './Segmented'
import { SectionIcon } from './Sidebar'
import { displayInternational, whatsappLink } from './phone'
import './dashboard.css'

const formatDayMonth = (f) => (f ? f.slice(8, 10) + '/' + f.slice(5, 7) : '—')

/* Hace cuánto, en palabras. El panel no tiene que hacer cuentas con husos: el servidor
   manda los minutos. */
function timeAgo(minutes) {
  if (minutes == null) return 'nunca'
  if (minutes < 90) return `hace ${Math.max(1, Math.round(minutes))} min`
  if (minutes < 60 * 36) return `hace ${Math.round(minutes / 60)} h`
  return `hace ${Math.round(minutes / 60 / 24)} días`
}

/* Cómo anda lo que corre FUERA de la app: el respaldo diario y el despliegue.

   Va arriba de todo y en silencio cuando está bien, porque sólo importa cuando está
   mal. Existe porque cuando esas dos cosas fallan no se entera nadie: el correo del
   servidor no sale —rebota antes de llegar a Gmail— y nadie mira los logs del server. La
   base es el único canal que ven los dos lados, así que ellos anotan ahí y esto lo lee.

   Si algo deja de correr, la fecha se pone vieja sola. Esa fecha vieja ES el aviso. */
/* «1,2 GB», «340 MB»: el tamaño como se dice, con la coma de acá. */
function sizeText(bytes) {
  const decimals = (n, digits) => n.toLocaleString('es-AR', { maximumFractionDigits: digits })
  if (bytes >= 1024 ** 3) return `${decimals(bytes / 1024 ** 3, 2)} GB`
  if (bytes >= 1024 ** 2) return `${decimals(bytes / 1024 ** 2, 1)} MB`
  return `${Math.round(bytes / 1024)} KB`
}

function HealthStatus({ health }) {
  if (!health) return null
  const r = health.respaldo
  const a = health.respaldo_afuera
  const d = health.despliegue
  const p = health.restauracion
  const f = health.fotos
  const use = storageUse(f)
  const uploads = uploadsUse(f)

  const checks = [
    {
      label: 'Copia de la base',
      isBad: isStale(r, 'respaldo'),
      detail: r
        ? `${timeAgo(r.hace)} · ${Math.round((r.valor?.bytes ?? 0) / 1024)} KB · ${r.valor?.copias ?? '?'} guardadas`
        : 'nunca se anotó ninguna',
    },
    {
      /* LA COPIA DE AFUERA (2026-12-02). El renglón de arriba dice que hay copia EN el
         server; éste, que esa misma copia está además en otro lado —un bucket de R2—,
         comprobada contra el MD5 del archivo local. Es lo único que cubre perder el server
         entero. `dbz-respaldo.sh` anota SÓLO cuando lo que quedó arriba coincide, así que
         si deja de subir, esto envejece y se pone rojo solo. */
      label: 'Copia fuera del server',
      isBad: isStale(a, 'respaldo_afuera'),
      detail: a
        ? `${timeAgo(a.hace)} · ${Math.round((a.valor?.bytes ?? 0) / 1024)} KB · en R2`
        : 'nunca se subió ninguna',
    },
    {
      /* TENER COPIAS NO ES LO MISMO QUE PODER RESTAURARLAS, y ése es el renglón que
         faltaba. El de arriba dice que el archivo se escribió; éste dice que se
         restauró de verdad, en una base aparte, con todas sus tablas y ninguna vacía.

         El timer es semanal, así que el umbral son 10 días: uno saltado no alarma, dos
         sí. Y `dbz-probar-restauracion.sh` anota SÓLO cuando la prueba pasa — si falla,
         no toca la fecha, así que esto se pone rojo solo. Un fracaso anotado con la
         fecha de hoy dejaría el panel en verde con una copia que no sirve. */
      label: 'Se restaura de verdad',
      isBad: isStale(p, 'restauracion'),
      detail: p
        ? `${timeAgo(p.hace)} · ${p.valor?.tablas ?? '?'} tablas · ${(p.valor?.cartas ?? 0).toLocaleString('es-AR')} cartas`
        : 'nunca se probó',
    },
    {
      label: 'Último despliegue',
      /* CUALQUIER estado que no sea «ok» va en rojo, y no sólo «descartado».
         `dbz-despliegue.sh` escribe cuatro estados y acá se miraba uno: un
         `dockerfile-sin-aprobar` —que es el portón puesto para que el Dockerfile de un
         commit no corra como root en el servidor sin que nadie lo mire— se dibujaba en gris,
         idéntico a un deploy que salió bien. Y el correo del servidor no sale, así que
         este bloque es el único aviso que llega. Lista blanca y no negra: lo que no
         conocemos es sospechoso, no correcto. */
      isBad: !!d && d.valor?.estado !== 'ok',
      detail: d
        ? `${timeAgo(d.hace)} · ${d.valor?.estado && d.valor.estado !== 'ok' ? `${d.valor.estado.toUpperCase()} ${d.valor?.commit ?? ''}`.trim() : d.valor?.commit ?? 'ok'}`
        : 'todavía no se anotó ninguno',
    },
    /* LAS FOTOS DEL MERCADO: cuánto llevan ocupado del techo que les pone el servidor (8 GB,
       para no pasarse de los 10 que entran gratis en el bucket). Al llegar al techo el
       servidor deja de aceptar fotos; esto se pone rojo antes, al 80%. El renglón no se
       dibuja si el servidor todavía no manda el dato. El porcentaje va sin capar, como todos
       los de este panel. */
    ...(use == null ? [] : [{
      label: 'Fotos del Mercado',
      isBad: isStorageLow(f),
      detail: `${sizeText(f.valor.bytes)} de ${sizeText(f.valor.tope)} · ${Math.round(use * 100)}%`
        + (use >= 1 ? ' · LLENO: no se pueden subir más fotos' : use >= STORAGE_WARN ? ' · falta poco para el techo' : '')
        /* Y las subidas de hoy contra su tope diario, que es lo que delata a un bot. */
        + (uploads == null ? '' : ` · hoy ${f.valor.subidas.toLocaleString('es-AR')} de ${f.valor.topeSubidas.toLocaleString('es-AR')} subidas`
          + (uploads >= 1 ? ' · TOPE DEL DÍA: hoy no se suben más' : uploads >= STORAGE_WARN ? ' · son muchas para un día' : '')),
    }]),
  ]

  return (
    <div className={`health${checks.some((c) => c.isBad) ? ' alert' : ''}`}>
      {checks.map((c) => (
        <span key={c.label} className={c.isBad ? 'bad' : undefined}>
          <b>{c.label}:</b> {c.detail}
        </span>
      ))}
    </div>
  )
}

/* UN CUADRO. Lo pidió Angel: «los contadores son unos textos, deberían ser unos cuadros o
   algo». El número primero y grande, el rótulo abajo explicándolo, y sólo si hay
   denominador un medidor fino con el «de N» — porque «7» no dice nada sin saber de cuántos.

   Sin gradiente, sin ícono y sin un color por métrica: eso es lo que hacía que la primera
   versión de la app gritara «hecho con IA». Desde el 2026-12-03 los cuadros de una sección
   van juntos en UNA tarjeta, separados por una línea punteada (ver `.panel-card` en
   dashboard.css): la caja y su sombra son de la tarjeta, no de cada cuadro. */
function StatTile({ value, label, outOf, footnote, small }) {
  const meterPercent = outOf ? Math.min(100, (value / outOf) * 100) : null
  return (
    <div className={`tile${small ? ' small' : ''}`}>
      <b>{value.toLocaleString('es-AR')}</b>
      <span className="tile-label">{label}</span>
      {meterPercent != null && (
        <>
          {/* `min-width` para que «1 de 40» se vea: sin eso, una raya de 2.5% no se dibuja
              y el cuadro parece vacío. El relleno va en `--accent` y no en `--orange`
              porque contra el riel tiene que llegar a 3:1, que es lo que pide un elemento
              no textual que informa. */}
          <span className="meter"><span style={{ width: `${meterPercent}%` }} /></span>
          <span className="tile-foot">de {outOf.toLocaleString('es-AR')}</span>
        </>
      )}
      {footnote && meterPercent == null && <span className="tile-foot">{footnote}</span>}
    </div>
  )
}

/* ACÁ VIVIÓ «DÍA POR DÍA» (el ritmo: las series diarias alineadas) Y SE EXTINGUIÓ el
   2026-09-30, por pedido de Angel: con el filtro de período más el «antes» espejo de
   cada estación, la serie diaria era la forma de ver ventanas de cuando no había
   ventanas. El servidor sigue mandando `actividad`, `porDia` y `visitors.days` — sacar
   un campo de la respuesta es un cambio en dos pasos y éste es el primero. */

/* Cómo se llama cada aparato. La clasificación gruesa la hace el servidor sobre el
   User-Agent (sin guardarlo crudo); acá sólo se le pone nombre. */
/* «Sin identificar» y no «Otro»: es lo que pasó de verdad — el servidor no pudo decir
   qué aparato era. Desde el 2026-09-30 el clasificador reconoce Linux, ChromeOS, TV y
   consolas, saca a los robots, y deja en el log de la API el UA de lo que no reconozca,
   así que este renglón debería quedar vacío o casi. Los tres primeros sin identificar
   son anteriores a eso y no hay registro de qué fueron. */
const DEVICE_NAMES = {
  iphone: 'iPhone', android: 'Android', windows: 'Windows', mac: 'Mac', ipad: 'iPad',
  linux: 'Linux', chromeos: 'ChromeOS', tv: 'Smart TV', consola: 'Consola',
  otro: 'Sin identificar',
}

/* Un color FIJO por aparato, no por posición: así Android es el mismo en «Hoy» y en «Mes
   pasado» aunque cambie el orden. LOS COLORES VIVEN EN LA HOJA (`--p-dev-*` en
   dashboard.css), un juego por tema: los de la noche son pasteles que sobre una tarjeta
   blanca no se ven. Todos pasan 3:1 contra la tarjeta de su tema (el gris de «Otro» es el
   más justo). El color no es el único canal: la leyenda lleva nombre, número y porcentaje. */
const deviceColor = (device) => `var(--p-dev-${device in DEVICE_NAMES ? device : 'otro'})`

/* LA TORTA — una dona en SVG con el truco del `stroke-dasharray`: con r = 15.9155 la
   circunferencia mide 100, así que cada tramo se dibuja con su porcentaje tal cual. Sin
   librería de gráficos: son veinte líneas y el panel viaja en su propio chunk. Arranca
   arriba (offset 25) y gira en el sentido del reloj. Entre tramos queda una ranura de
   0.8 para que dos colores vecinos no se fundan; con un solo aparato, círculo entero. */
function DonutChart({ rows, total }) {
  const R = 15.9155
  const gap = rows.length > 1 ? 0.8 : 0
  let acc = 0
  const segs = rows.map((r) => {
    const pct = (r.n / total) * 100
    const seg = { ...r, len: Math.max(0.4, pct - gap), offset: 25 - acc }
    acc += pct
    return seg
  })
  const summary = rows.map((r) => `${DEVICE_NAMES[r.device] ?? r.device} ${r.n}`).join(', ')
  return (
    <svg className="devices-pie" viewBox="0 0 42 42" role="img"
         aria-label={`${total} visitantes: ${summary}`}>
      <circle cx="21" cy="21" r={R} fill="none" stroke="var(--p-rail)" strokeWidth="6" />
      {segs.map((t) => (
        <circle key={t.device} cx="21" cy="21" r={R} fill="none"
                stroke={deviceColor(t.device)} strokeWidth="6"
                strokeDasharray={`${t.len} ${100 - t.len}`} strokeDashoffset={t.offset} />
      ))}
      <text x="21" y="21" className="devices-pie-total" textAnchor="middle" dominantBaseline="central">{total}</text>
    </svg>
  )
}

/* EL MODAL DE LOS APARATOS. Lo pidió Angel: «Ver dispositivos» en el subtítulo de la
   primera estación, que abre la torta — y el bloque de barras del cuerpo desaparece.

   Es un diálogo DE VERDAD encima de una página, así que lleva lo que llevan los de la
   app (`dialog.js`): Atrás lo cierra sin cerrar el panel (`useCloseOnBack` empuja una entrada
   sin tocar el hash, así que `#panel` sigue en pie), el foco queda adentro y vuelve al
   botón al cerrar, y Escape cierra. El Escape del PANEL mira si hay un modal abierto y
   se hace a un lado — si no, un Escape cerraba los dos. Tocar el telón también cierra.

   La torta reparte los visitantes ÚNICOS del período —todos, no sólo los nuevos—, y por
   eso cuelga de la estación que cuenta a esos mismos: colgada de la de los nuevos decía
   «1» arriba y «2» en el modal. El subtítulo dice cuántos y que son de la landing: los
   logueados entran directo a sus cartas y no tienen aparato — fue la confusión de la
   vez anterior. */
/* EL ARMAZÓN DE LOS MODALES DEL PANEL — hoy los aparatos y la ficha de un usuario. Todo
   lo que hace de un modal un diálogo de verdad vive acá una sola vez: Atrás lo cierra sin
   cerrar el panel (`useCloseOnBack`), el foco queda adentro y vuelve al botón, Escape y el
   telón cierran. El Escape del PANEL se hace a un lado cuando hay un `.panel-modal`. */
function PanelModal({ titleId, title, sub, onClose, children }) {
  const box = useRef(null)
  const prevFocus = useRef(document.activeElement)
  useCloseOnEscape(onClose)
  useCloseOnBack(true, onClose)
  useEffect(() => trapFocus(box.current, prevFocus.current), [])
  return (
    <div className="panel-modal-backdrop" onClick={onClose}>
      <div className="panel-modal" ref={box} role="dialog" aria-modal="true"
           aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="panel-modal-close" onClick={onClose} aria-label="Cerrar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h2 id={titleId}>{title}</h2>
        {sub && <p className="panel-modal-sub">{sub}</p>}
        {children}
      </div>
    </div>
  )
}

function DevicesModal({ rows, total, periodLabel, onClose }) {
  return (
    <PanelModal titleId="devices-modal-title" title="Visitantes por aparato" onClose={onClose}
                sub={`${periodLabel} · ${total} ${total === 1 ? 'visitante único' : 'visitantes únicos'} de la landing`}>
      <DonutChart rows={rows} total={total} />
      <ul className="devices-legend">
        {rows.map((r) => (
          <li key={r.device}>
            <span className="swatch" style={{ background: deviceColor(r.device) }} />
            <span>{DEVICE_NAMES[r.device] ?? r.device}</span>
            <b>{r.n}</b>
            <i>{Math.round((r.n / total) * 100)}%</i>
          </li>
        ))}
      </ul>
    </PanelModal>
  )
}

/* DE DÓNDE VIENEN, desde el 2026-12-14: el segundo enlace del primer renglón del embudo. Una
   tabla y no una torta: lo que se viene a leer es, de cada origen, cuántos tocaron «anotarse»,
   y eso son dos números por renglón. Cuenta a los que VIERON la landing en el período (el que
   pasa con sesión no viene a anotarse) y sólo desde que se anota el origen: si el período
   empezó antes, el subtítulo dice desde cuándo. */
function SourcesModal({ rows, periodLabel, since, from, onClose }) {
  const partial = since && from && since > from
  return (
    <PanelModal titleId="sources-modal-title" title="De dónde vienen" onClose={onClose}
                sub={`${periodLabel} · los que vieron la landing${partial ? ` · se anota desde el ${formatDayMonth(since)}` : ''}`}>
      <table className="sources-table">
        <thead>
          <tr><th scope="col">Origen</th><th scope="col">Visitantes</th><th scope="col">Tocaron anotarse</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.source}>
              <th scope="row">{SOURCE_NAMES[r.source] ?? r.source}</th>
              <td>{r.n}</td>
              <td>{r.clicked}{r.n > 0 && <i>{Math.round((r.clicked / r.n) * 100)}%</i>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sources-note">
        «Directo» es escribir la dirección, un marcador… y también WhatsApp, que no avisa de dónde viene el toque.
      </p>
    </PanelModal>
  )
}

/* LA FICHA DE UN USUARIO, al tocar su cuenta en la lista. Lo pidió Angel: un botón para
   sacarle la clave provisoria a quien se la olvidó — y como la ficha ya existe, muestra
   también su perfil, que es lo que hace falta para contactarlo.

   EL BOTÓN PIDE CONFIRMACIÓN, y no es ceremonia: la clave actual de esa persona deja de
   andar en el acto, y un toque de más en una lista de doscientas cuentas le cambiaría la
   clave a alguien que no pidió nada. La confirmación dice exactamente eso.

   La provisoria se muestra UNA vez, grande y con «Copiar»: el servidor no la guarda en
   claro en ningún lado, así que si se cierra la ficha sin copiarla hay que generar otra. */
/* EL LOGO DE WHATSAPP, para «Invitar». Un SVG y no un emoji, por lo de siempre; el color lo
   pone la hoja (`--p-wa`), que tiene uno por tema. */
function WhatsAppLogo({ size = 16 }) {
  return (
    <svg className="panel-wa" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  )
}

/* «INVITAR»: abre el chat de esa persona con la invitación al grupo ya escrita (`inviteHref`) y
   deja anotado que se la invitó. Es un ENLACE de verdad y no un `window.open`: en el teléfono
   abre la app de WhatsApp, y un bloqueador de ventanas no lo frena. El click del medio abre lo
   mismo, así que también anota. */
function InviteLink({ person, link, onInvite, className, children = 'Invitar' }) {
  return (
    <a className={className} href={inviteHref(person.profile.whatsapp, person.profile.firstName, link)}
       target="_blank" rel="noopener noreferrer"
       onClick={() => onInvite(person)} onAuxClick={(e) => { if (e.button === 1) onInvite(person) }}>
      <WhatsAppLogo />
      {children}
    </a>
  )
}

/* Lo que dice la ficha de una cuenta sobre el grupo, en una frase. */
function groupNote(person, link) {
  const status = groupStatus(person)
  const invited = person.group?.invited ? ` Se le mandó la invitación el ${formatDayMonth(person.group.invited)}.` : ''
  if (status === 'member') return `Ya está en el grupo.${invited}`
  if (status === 'invited') return `${invited.trim()} Todavía no figura en el grupo.`
  if (status === 'none') return 'No dejó su WhatsApp: no hay a dónde mandarle la invitación.'
  return link
    ? 'Dejó su WhatsApp y todavía no se le mandó la invitación.'
    : 'Dejó su WhatsApp y todavía no se le mandó la invitación. Falta el enlace del grupo en el servidor (DBZ_GRUPO_URL): sin eso no se puede armar el mensaje.'
}

/* La celda «Grupo» de cada renglón: el botón para quien falta invitar y, para el resto, en qué
   está. Qué es cada estado lo dice `groupStatus`, la misma cuenta del filtro y de la ficha. */
function GroupCell({ person, link, onInvite }) {
  const status = groupStatus(person)
  if (status === 'member') return <span className="panel-group in">En el grupo</span>
  if (status === 'invited') return <span className="panel-group">Invitado {formatDayMonth(person.group.invited)}</span>
  if (status === 'none') return '—'
  return canInvite(person, link)
    ? <InviteLink person={person} link={link} onInvite={onInvite} className="panel-invite" />
    : <span className="panel-group">Sin invitar</span>
}

function UserModal({ user, onClose, onSessionExpired, group }) {
  const [step, setStep] = useState('idle') // idle | confirm | working | done
  const [temp, setTemp] = useState(null)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)
  const pr = user.profile ?? {}
  const fullName = [pr.firstName, pr.middleName, pr.lastName].filter(Boolean).join(' ')

  async function generate() {
    setStep('working')
    setError(null)
    try {
      const r = await resetUserPassword(user.usuario)
      setTemp(r.temp)
      setStep('done')
    } catch (e) {
      if (e?.sessionExpired) return onSessionExpired?.()
      setError(e.message)
      setStep('confirm')
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(temp)
      setCopied(true)
    } catch { /* sin permiso de portapapeles: la clave está a la vista igual */ }
  }

  const rows = [
    ['Nombre', fullName],
    /* El número entero para leer, y tocarlo abre el chat: para eso se pidió. */
    ['WhatsApp', pr.whatsapp && (
      <a href={whatsappLink(pr.whatsapp)} target="_blank" rel="noopener noreferrer">
        {displayInternational(pr.whatsapp)}
      </a>
    )],
    ['Provincia', pr.province],
    ['Alta', formatDayMonth(user.alta)],
    ['Última vez', formatDayMonth(user.ultima)],
    ['Cartas', user.cartas?.toLocaleString('es-AR')],
  ]

  return (
    <PanelModal titleId="user-modal-title" title="Usuario" sub={user.usuario} onClose={onClose}>
      <dl className="user-facts">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || '—'}</dd>
          </div>
        ))}
      </dl>
      {user.mustChange && step !== 'done' && (
        <p className="user-note">Tiene una clave provisoria que todavía no cambió.</p>
      )}

      {/* EL GRUPO DE WHATSAPP: en qué está esta cuenta y las marcas a mano. La lista sólo
          invita; acá además se dice que ya está adentro, o se saca una marca puesta de más.
          El renglón de estado es una región viva que está siempre: lo que cambia es su texto. */}
      {group && (
        <div className="user-group">
          <h3>Grupo de WhatsApp</h3>
          <p className="user-note" role="status">{groupNote(user, group.link)}</p>
          {group.error && <p className="user-error">{group.error.text}</p>}
          <div className="user-buttons">
            {canInvite(user, group.link) && (
              <InviteLink person={user} link={group.link} onInvite={(p) => group.onChange(p, { invited: true })}
                          className="panel-invite big">
                {user.group?.invited ? 'Invitar de nuevo' : 'Invitar'}
              </InviteLink>
            )}
            <button type="button" className="user-button quiet" disabled={group.busy}
                    onClick={() => group.onChange(user, { member: !user.group?.member })}>
              {user.group?.member ? 'No está en el grupo' : 'Ya está en el grupo'}
            </button>
            {user.group?.invited && !user.group?.member && (
              <button type="button" className="user-button quiet" disabled={group.busy}
                      onClick={() => group.onChange(user, { invited: false })}>
                Quitar la invitación
              </button>
            )}
          </div>
        </div>
      )}

      {/* Una región viva siempre en el DOM: la confirmación, el resultado y los errores
          cambian el texto de adentro, que es lo que un lector de pantalla anuncia. */}
      <div className="user-action" role="status">
        {step === 'idle' && (
          <button type="button" className="user-button" onClick={() => setStep('confirm')}>
            Generar clave provisoria
          </button>
        )}
        {(step === 'confirm' || step === 'working') && (
          <>
            <p className="user-note">
              Su clave actual deja de andar ya, y al entrar con la provisoria la app le va a
              pedir que elija una nueva. Sus cartas no se tocan.
            </p>
            {error && <p className="user-error">{error}</p>}
            <div className="user-buttons">
              <button type="button" className="user-button" onClick={generate} disabled={step === 'working'}>
                {step === 'working' ? 'Un segundo…' : 'Sí, generarla'}
              </button>
              <button type="button" className="user-button quiet" onClick={() => setStep('idle')}
                      disabled={step === 'working'}>
                Cancelar
              </button>
            </div>
          </>
        )}
        {step === 'done' && (
          <>
            <p className="user-note">Clave provisoria — dictásela, se muestra una sola vez:</p>
            <p className="user-temp">{temp}</p>
            <button type="button" className="user-button" onClick={copy}>
              {copied ? 'Copiada' : 'Copiar'}
            </button>
          </>
        )}
      </div>
    </PanelModal>
  )
}

/* EL VIAJE: la historia del panel contada como UNA línea — de la puerta al álbum. Lo
   pidió Angel el 2026-09-29: «que sea más como un storytelling, para darle seguimiento
   visual rápido a todo». Antes esto eran dos grillas de cuadros (el embudo histórico y
   la pasarela) que contaban la misma historia partida en dos.

   Siete estaciones sobre una espina dorada, cada una con su conversión respecto del paso
   anterior — SIN capar, como manda la regla del panel. Y con una COSTURA honesta en el
   medio: las tres primeras se miden desde que existe la pasarela (29/09) y las cuatro
   últimas son las cuentas de todas las épocas. Mezclar esos denominadores daría
   conversiones absurdas, así que la costura se dice, no se disimula: el nodo «Tienen
   cuenta» arranca la segunda escala y lo aclara. */
function HistoricFunnel({ f, u, title }) {
  const v = f?.visitors
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null)
  const nodes = []
  if (f && v) {
    nodes.push({ n: v.total, label: 'Pasaron por la puerta', note: `personas distintas, con o sin cuenta · desde el ${formatDayMonth(f.since)}` })
    nodes.push({ n: f.toSignup, label: 'Salieron a anotarse', note: 'tocaron «Anotá tus faltantes»', conv: pct(f.toSignup, v.total) })
    nodes.push({ n: f.signups ?? 0, label: 'Se anotaron', note: 'cuentas nuevas desde que se mide la puerta', conv: pct(f.signups ?? 0, f.toSignup) })
  }
  nodes.push({ n: u.total, label: 'Tienen cuenta', note: `todas las épocas${u.altas7 ? ` · +${u.altas7} esta semana` : ''}`, section: nodes.length > 0 ? 'Totales históricos' : undefined })
  nodes.push({ n: u.conCartas, label: 'Cargaron cartas', conv: pct(u.conCartas, u.total), ofAccounts: true })
  nodes.push({ n: u.volvieron, label: 'Volvieron otro día', conv: pct(u.volvieron, u.total), ofAccounts: true })
  nodes.push({ n: u.conApp, label: 'La instalaron', note: 'el paso que más hace volver', conv: pct(u.conApp, u.total), ofAccounts: true })

  return <Spine nodes={nodes} title={title} />
}

/* La espina compartida: la dibujan el embudo histórico (cuando el back no manda
   períodos) y el del período. CADA TRAMO ES UNA TARJETA con su título: el primero lleva el
   que le pasan (`title`) y un nodo con `section` CORTA la lista y abre la tarjeta
   siguiente. Las dos con el mismo `h4` — la primera versión dibujaba el corte como un
   renglón adentro del nodo, corrido a la derecha, y Angel lo enterró con razón: un cambio
   de sección se marca como todas las demás secciones, no con un injerto. */
function Spine({ nodes, title = null }) {
  const segments = [{ title, items: [] }]
  for (const x of nodes) {
    if (x.section) segments.push({ title: x.section, items: [] })
    segments[segments.length - 1].items.push(x)
  }
  /* DOS TRAMOS VAN LADO A LADO donde hay ancho (2026-12-10): desde que el cuerpo del panel
     mide lo que el de toda la app, dos tarjetas de una espina cada una, apiladas, dejaban
     media pantalla vacía a la derecha. En el teléfono siguen una debajo de la otra. */
  const cards = segments.map((s, i) => (
    <section className="panel-card" key={s.title ?? i}>
      {s.title && <h4>{s.title}</h4>}
      <ol className="journey">
        {s.items.map((x) => (
          <li key={x.label}>
            <b>{x.n.toLocaleString('es-AR')}</b>
            {/* Título y subtítulo, y NADA colgado a la derecha: la conversión va en el
                renglón de abajo, donde el ojo ya está — lo marcó Angel («es como si
                siempre algo tuviera que estar lejos»). */}
            <div className="journey-body">
              <span className="journey-label">{x.label}</span>
              {(x.conv != null || x.note) && (
                <span className="journey-note">
                  {x.conv != null && <i className="journey-conv">{x.conv}%{x.ofAccounts ? ' de las cuentas' : ''}</i>}
                  {x.conv != null && x.note ? ' · ' : ''}
                  {x.note}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  ))
  return cards.length > 1 ? <div className="panel-pair">{cards}</div> : cards
}

/* EL VIAJE DEL PERÍODO — y acá la costura vieja DESAPARECE: con el filtro puesto, todas
   las estaciones se miden en la MISMA ventana y la historia queda en una sola escala,
   que era justo lo que el viaje histórico no podía tener. Queda una costura más suave
   («adentro, mientras tanto»): las dos primeras poblaciones son el flujo de afuera y las
   dos últimas la vida adentro — no son el mismo río, y decirlo evita leer «usaron la
   app» como si fuera un paso del embudo de conversión.

   Cada estación lleva su «antes»: el período equivalente anterior (ayer, la semana
   previa, el MISMO TRAMO del mes pasado), que calcula el servidor. */
/* Acá hubo un «antes» espejo por estación (ayer / sem. anterior / mismo seg…) y lo
   sacó Angel el 2026-09-30: «no quiero gastar procesamiento al pedo» — eran cuatro
   paquetes extra de COUNT(DISTINCT) por apertura. El back deja de calcularlos en el
   paso dos; este front ya no los lee. */
function PeriodFunnel({ p, periodLabel, title }) {
  const [showDevices, setShowDevices] = useState(false)
  const [showSources, setShowSources] = useState(false)
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null)
  const devices = p.devices ?? []
  const sources = p.sources ?? []
  /* Rótulos de DATO, no de relato — Angel: «quiero datos puros, es un dashboard».

     ARRIBA VAN DOS: los visitantes únicos de la landing en el período y, de ésos, los NUEVOS
     (primera vez de ese navegador), que son los que entran al embudo. Hasta el
     2026-10-05 estaba sólo la de los nuevos —«4 / 4 nuevos» era el mismo número dicho
     dos veces, y Angel lo bajó—, pero desde que hay gente que VUELVE ya no son el mismo
     número, y el «Ver dispositivos» colgaba de los nuevos mientras la torta reparte a
     todos: «1» en la estación y «2» en el modal. Angel: «capaz falta visitantes totales
     además de visitantes únicos». Los nuevos no pueden pasar a los totales: el que llega
     por primera vez queda anotado en su día (medido en producción: cero sin anotar).

     SE LLAMA «DE LA LANDING» Y NO «TOTALES», aunque Angel lo pidió con esa palabra: sólo
     cuenta a quien pasa por `/` (el beacon de resume.js), y quien entra directo a sus
     cartas no aparece. Con «totales», hoy decía «2 Visitantes únicos totales» y cuatro
     renglones más abajo «4 Usaron la página», que sí cuenta a esos. Y en este panel
     «totales» ya quiere decir «de todas las épocas» («Totales históricos»). Es además
     lo mismo que dice el subtítulo de la torta.

     El subtítulo de arriba era «N cargas» y Angel lo bajó («al pedo»): ahora es el botón
     que abre el reparto por aparato. Sin visitantes en el período no hay torta que
     mostrar, así que el botón no aparece — un modal vacío es peor que no ofrecerlo. */
  /* LAS ESTACIONES DE LA CONVERSIÓN —de la landing a «cargaron más de 20»— salen de
     `funnelStations` (funnel.js), que es donde se decide sobre qué se calcula cada porcentaje
     y donde está el porqué de cada una; acá se les ponen los enlaces del primer renglón.

     «Cargaron más de 20 cartas» lo pidió Angel —«si carga 1 o ninguna no me interesa»— después
     de ver que 5 de los 9 registros de una semana no habían marcado ni una. */
  const LINKS = {
    devices: ['Ver dispositivos', () => setShowDevices(true)],
    sources: ['Ver de dónde vienen', () => setShowSources(true)],
  }
  const nodes = [
    ...funnelStations(p, formatDayMonth).map(({ links, ...station }) => (links?.length
      ? {
          ...station,
          note: (
            <span className="journey-links">
              {links.map((id) => (
                <button type="button" className="journey-link" key={id} onClick={LINKS[id][1]}>{LINKS[id][0]}</button>
              ))}
            </span>
          ),
        }
      : station)),
    /* El uso, partido por dónde entraron — lo pidió Angel: «usuarios que usaron la
       página, y abajo uno nuevo que diga usuarios que usaron la app». La bandera es por
       día, así que web y app pueden solaparse y no tienen por qué sumar el total; la
       conversión de abajo sigue siendo contra el total de activos (`usedApp`). Con un
       back viejo sin el desglose, queda la estación única de antes. */
    ...(p.usedWeb != null
      ? [
          { n: p.usedWeb, label: 'Usaron la página', section: 'Actividad en la app' },
          { n: p.usedInstalled, label: 'Usaron la app instalada' },
        ]
      : [{ n: p.usedApp, label: 'Usuarios activos', section: 'Actividad en la app' }]),
    {
      n: p.moved.gente, label: 'Movieron cartas',
      note: `${p.moved.cartas.toLocaleString('es-AR')} ${p.moved.cartas === 1 ? 'carta' : 'cartas'}`,
      conv: pct(p.moved.gente, p.usedApp),
    },
  ]
  return (
    <>
      <Spine nodes={nodes} title={title} />
      {/* El total de la torta es la SUMA DE SUS TRAMOS y no `p.visitors`: hoy son
          iguales (cada navegador tiene un solo aparato, y el número es el de la
          estación de arriba), pero si alguna vez divergieran, la dona mostraría un hueco
          sin explicación y los porcentajes no cerrarían. */}
      {showDevices && (
        <DevicesModal rows={devices} total={devices.reduce((a, r) => a + r.n, 0)}
                      periodLabel={periodLabel} onClose={() => setShowDevices(false)} />
      )}
      {showSources && (
        <SourcesModal rows={sources} periodLabel={periodLabel} since={p.sourcesSince} from={p.desde}
                      onClose={() => setShowSources(false)} />
      )}
    </>
  )
}

function BarRow({ label, value, max, note, thin }) {
  return (
    <div className={`row${thin ? ' thin' : ''}`}>
      <span className="row-label">{label}</span>
      <span className="rail">
        <span className="fill" style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
      </span>
      <b>{value}</b>
      <span className="row-note">{note ?? ''}</span>
    </div>
  )
}

/* `collections` llega del catálogo que la app ya tiene cargado, no del servidor: cada una
   con su nombre, cuántos huecos tiene y qué prefijos de clave son suyos. El catálogo se
   edita sin recompilar nada, así que el servidor no puede saberlo — antes acá hubo un
   1936 escrito a mano y por eso se sacó.

   Se le mandan los prefijos al servidor para que parta los números por colección. Angel:
   «el panel está para la verga desde el punto que no me diferencia los datos de cromeros y
   leyenda» — y tenía razón hasta el fondo: la columna «Álbum» dividía las filas de cada
   persona por la suma de los DOS catálogos, así que tener Cromeros entero se dibujaba
   como 64%. */
/* Los cuatro períodos del filtro. El id es el del campo `periodos` del servidor. */
/* [id, nombre, nombre corto]. El corto va en el teléfono, donde los cuatro comparten un riel
   (`Segmented`) y «Mes pasado» no entra en un cuarto. */
const PERIODS = [['hoy', 'Hoy'], ['semana', '7 días'], ['mes', 'Este mes'], ['mesPasado', 'Mes pasado', 'Anterior']]
const PERIOD_OPTIONS = PERIODS.map(([id, label, shortLabel]) => ({ id, label, shortLabel }))
const PERIOD_KEY = 'dbz-cromeros-panel-period'

export default function Dashboard({ onClose, onSessionExpired, collections, view = 'numbers', title, icon, onOpenView, onBackToNumbers, covered = false, topbarAccount, topbarStart }) {
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState(null)
  /* El período elegido se recuerda en el aparato, como las expansiones plegadas: es una
     preferencia de ESTE dispositivo, no un dato. Sin nada guardado (o con un valor
     inventado) arranca en HOY — lo pidió Angel: el panel se abre para ver qué está
     pasando ahora. */
  const [period, setPeriod] = useState(() => {
    try {
      const g = localStorage.getItem(PERIOD_KEY)
      return PERIODS.some(([id]) => id === g) ? g : 'hoy'
    } catch { return 'hoy' }
  })
  const pick = (id) => {
    setPeriod(id)
    try { localStorage.setItem(PERIOD_KEY, id) } catch { /* modo privado */ }
  }
  const titleRef = useRef(null)
  /* Quién tenía el foco antes de abrir, leído en el render: para cuando corren los
     efectos, el autoFocus del diálogo ya se lo llevó. */
  const prevFocusRef = useRef(document.activeElement)

  useEffect(() => {
    // Un 401 acá tiene que mandar a entrar de nuevo, igual que en el resto de la app,
    // y no pintar el error adentro del panel.
    const expansionIdsByCollection = collections?.length
      ? Object.fromEntries(collections.map((c) => [c.id, c.expansionIds]))
      : null
    /* Y cuáles de esas expansiones se marcan pero no cuentan, para que el servidor no las sume
       al porcentaje de nadie: ver `panelCollections`. */
    fetchAdminSummary(expansionIdsByCollection, (collections ?? []).flatMap((c) => c.uncountedIds ?? []))
      .then(setSummary)
      .catch((e) => (e?.sessionExpired ? onSessionExpired?.() : setError(e.message)))
  }, [])

  /* UN CAMBIO EN UNA CUENTA DE LA LISTA (hoy, las marcas del grupo de WhatsApp) SE GUARDA ACÁ,
     en el resumen, y no en la pantalla de cuentas: esa pantalla se desmonta al volver a los
     números, y con las marcas adentro una cuenta recién invitada volvía a ofrecer «Invitar»
     —que es justo escribirle dos veces a alguien—. */
  const patchPerson = (username, patch) =>
    setSummary((s) => s && { ...s, gente: s.gente.map((g) => (g.usuario === username ? { ...g, ...patch } : g)) })

  /* Con un modal abierto encima (los aparatos), Escape es SUYO: los dos escuchan en
     `window`, y sin esta guarda un Escape cerraba el modal Y el panel — dos
     `history.back()` seguidos. Se mira el DOM y no un estado porque el modal vive
     adentro de otro componente; este listener se registró antes, así que corre primero
     y todavía encuentra el modal en pantalla. */
  /* Y con una vista de adentro abierta, Escape vuelve A ELLA y no cierra el panel entero:
     Escape deshace un paso, igual que Atrás. Si cerrara todo, salir de la lista te
     devolvería a las cartas y habría que volver a abrir el panel para ver los números. */
  useCloseOnEscape(() => {
    /* Con un diálogo de la APP encima —«Mi perfil» o «Colecciones», que desde que el panel
       deja la barra lateral a la vista se pueden abrir sin salir de acá— el Escape es de ese
       diálogo: los dos escuchan en `window`, y sin esto cerraba el diálogo Y el panel. */
    if (covered) return
    if (document.querySelector('.panel-modal')) return
    if (view !== 'numbers') { onBackToNumbers?.(); return }
    onClose()
  })

  /* UNA PÁGINA NO ATRAPA EL FOCO, un diálogo sí. Esto era un `.dialog` y usaba
     `trapFocus`, que cicla el Tab adentro — correcto para algo que flota encima de otra
     cosa, y molesto para algo que ES la pantalla. Lo que sí hace falta es mover el foco al
     título, para que un lector de pantalla anuncie que cambió de vista, y devolverlo al
     botón de donde vino al cerrar. */
  /* El foco al título va en CADA vista y no sólo al abrir: cambiar de vista es un cambio
     de pantalla, y sin esto un lector de pantalla no anuncia nada — el foco se queda en
     el botón que ya no existe y se cae al `body`. */
  useEffect(() => { titleRef.current?.focus() }, [view])

  /* CADA VISTA SE ACUERDA DE SU SCROLL, y hace falta porque `.panel-page` —que es el que
     scrollea— NO se desmonta al cambiar de vista: sólo se reemplaza lo de adentro. Así
     que entrar a la lista desde el fondo del panel, que es donde está su botón, la abría
     ya scrolleada con el buscador y los filtros arriba, fuera de pantalla — justo lo que
     esa pantalla vino a dar. Y al volver pasaba al revés.

     SE GUARDA MIENTRAS SCROLLEÁS y no en el cleanup del efecto, aunque eso último sea lo
     que uno escribe primero: el cleanup corre DESPUÉS de que React pintó el contenido de
     la vista nueva, y si ese contenido es más corto el navegador ya recortó el scrollTop
     — se guardaba un cero. Medido: 316 al entrar, 0 al volver. */
  const pageRef = useRef(null)
  const scrollByView = useRef({})
  useEffect(() => {
    const el = pageRef.current
    if (!el) return
    const remember = () => { scrollByView.current[view] = el.scrollTop }
    el.addEventListener('scroll', remember, { passive: true })
    el.scrollTop = scrollByView.current[view] ?? 0
    return () => el.removeEventListener('scroll', remember)
  }, [view])
  /* Devolverlo al botón de donde vino es de DESMONTAR, así que va en su propio efecto:
     metido en el de arriba se dispararía en cada cambio de vista y le robaría el foco al
     título que se acaba de enfocar. */
  useEffect(() => {
    const opener = prevFocusRef.current
    return () => { if (opener?.isConnected) opener.focus() }
  }, [])

  /* PÁGINA Y NO POPUP. Era un `.dialog` centrado con techo de alto encima de las 1936
     cartas, y en un teléfono eso es lo peor posible: una tabla de siete columnas metida en
     una caja de 620 px con scroll propio adentro de otro scroll. Angel: «ese pop up me
     tiene cansado, me corta todo en celular».

     LA RUTA NO CAMBIA: sigue siendo el hash `#panel`, porque el argumento de siempre sigue
     en pie — Atás tiene que cerrarlo, y eso ya anda. Lo que cambia es que ocupa la
     pantalla entera y scrollea como una página, sin techo y sin ancho de diálogo. */
  const isUsers = view === 'users'
  const isButtons = view === 'buttons'
  return (
    <div className="panel-page full-page">
      {/* LA BARRA DE ARRIBA es la de toda la app (`TopBar`), igual a la del inicio y a la del
          Mercado: el botón del menú (debajo de 1024 px) y, a la derecha, el tema y la cuenta.
          No lleva título ni «Volver» (2026-12-09): el título vive en el cuerpo, con la cinta
          de colores de la landing debajo; de la lista de cuentas se vuelve a los números con
          el enlace del cuerpo, y a las cartas, con «Inicio». */}
      <TopBar start={topbarStart} account={topbarAccount} />
      {/* Lo que scrollea es esto y no la página: la barra queda quieta arriba. La cáscara
          (`full-page`, `page-scroll`, `page-body`) es la de toda la app. */}
      <div className="page-scroll panel-scroll" ref={pageRef}>
      <div className="page-body stats">
        {/* EL ENCABEZADO ES EL DE TODAS LAS PANTALLAS (`PageHead`, 2026-12-10): de una vista de
            adentro (las cuentas, los botones) se vuelve a los números con su enlace, que deshace
            UN paso, igual que Atrás; el título recibe el foco al cambiar de vista, que es lo que
            anuncia el cambio a un lector de pantalla; a su izquierda va el dibujo de esa vista
            (el del Panel en el menú, o el de su puerta), y debajo la cinta de colores de la
            landing, que nació acá y hoy cierra el encabezado de todas. Lo usa también la
            cáscara que se ve mientras este pedazo todavía viaja, y por eso el título y el
            dibujo llegan por prop. */}
        <PageHead backLabel={view !== 'numbers' ? 'Volver a los números' : null} onBack={onBackToNumbers}
                  title={title ?? 'Los números'} icon={icon ?? 'panel'} titleRef={titleRef} />
        {/* EL FILTRO DE PERÍODO, PRIMERO EN EL CUERPO y NO en la cabecera — lo marcó
            Angel: un filtro no comparte estructura con un título y un botón de volver.
            Sólo aparece si el back ya manda los períodos.

            En la lista de cuentas NO va: esa pantalla no muestra nada por período —cada
            renglón es una cuenta con sus totales de siempre— y dejarlo ahí prometería un
            recorte que no existe. Sus filtros son los suyos. */}
        {(isButtons || (summary?.periodos && !isUsers)) && (
          /* Es el selector de vista de toda la app: el riel de las colecciones del inicio y de
             las pestañas del Mercado. Sin `use`: los botones del panel no se cuentan. */
          <Segmented label="Período" value={period} onChange={pick} options={PERIOD_OPTIONS} />
        )}
        {/* LOS BOTONES NO ESPERAN AL RESUMEN: piden lo suyo (`/api/admin/uses`) y se dibujan
            con eso, llegue o no lo otro. */}
        {isButtons
          ? <ButtonsPage period={period} periodLabel={PERIODS.find(([id]) => id === period)?.[1] ?? ''}
                         onSessionExpired={onSessionExpired} />
          : (
            <>
              {error && <p className="nothing">{error}</p>}
              {!summary && !error && <p className="nothing">Buscando…</p>}
              {summary && (isUsers
                ? <UsersPage d={summary} collections={collections ?? []} onSessionExpired={onSessionExpired} onPatchPerson={patchPerson} />
                : <DashboardBody d={summary} collections={collections ?? []} period={period}
                                 onOpenUsers={() => onOpenView?.('users')}
                                 onOpenButtons={() => onOpenView?.('buttons')}
                                 onSessionExpired={onSessionExpired} />)}
            </>
          )}
      </div>
      </div>
    </div>
  )
}

/* CUÁNTO SE USA CADA BOTÓN (2026-12-10). Angel: «¿vos podés poner en cada botón un contador de
   cuántas veces se usa, para saber cuáles son los más usados y cuáles los menos usados?». Los
   cuenta `uses.js` (un oyente para toda la app) y acá se leen: un ranking, del más usado al
   menos usado, con los que nadie tocó al final. Tocando «Veces» se da vuelta, y entonces lo
   primero que se ve son justamente los que no usa nadie.

   LAS DOS COLUMNAS HACEN FALTA. «Veces» sola engaña: un botón con doscientos toques de una
   sola cuenta no es un botón popular. «Personas» son cuentas distintas.

   LOS QUE ESTÁN EN CERO SALEN DE LA LISTA DEL FRONT (`use-labels.js`), no del servidor, que
   sólo sabe de lo que recibió. Y un cero de antes de que se empezara a contar no quiere decir
   «nadie lo usa»: por eso la nota dice desde cuándo se cuenta.

   Se pide aparte del resumen (`/api/admin/uses`), al abrir esta pantalla y no en cada
   apertura del panel. */
function ButtonsPage({ period, periodLabel, onSessionExpired }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [zone, setZone] = useState('')
  const [leastFirst, setLeastFirst] = useState(false)

  useEffect(() => {
    let alive = true
    fetchButtonUses()
      .then((d) => { if (alive) setData(d) })
      .catch((e) => {
        if (e?.sessionExpired) onSessionExpired?.()
        else if (alive) setError(e.message)
      })
    return () => { alive = false }
  }, [])

  const rows = useMemo(() => rankUses(data?.periodos?.[period]?.usos ?? []), [data, period])
  /* Las zonas del desplegable: las de la lista, en su orden, y detrás cualquier otra que haya
     llegado del servidor (un botón de una versión que este panel no conoce). */
  const zones = useMemo(() => {
    const present = new Set(rows.map((r) => r.zone))
    return [...Object.keys(USE_ZONES).filter((z) => present.has(z)), ...[...present].filter((z) => !(z in USE_ZONES))]
  }, [rows])
  /* Si la zona elegida dejó de existir en este período, se muestra todo: un desplegable con
     un valor que no está entre sus opciones no deja ver qué filtro hay puesto. */
  const activeZone = zones.includes(zone) ? zone : ''
  const list = useMemo(() => (activeZone ? rows.filter((r) => r.zone === activeZone) : rows), [rows, activeZone])
  /* Al revés, los ceros primero y después de menos a más. El orden de adentro de cada grupo
     no cambia (`sort` es estable). */
  const shown = useMemo(() => (leastFirst ? [...list].sort((a, b) => a.times - b.times) : list), [list, leastFirst])

  if (error) return <p className="nothing">{error}</p>
  if (!data) return <p className="nothing">Buscando…</p>

  const used = list.filter((r) => r.times > 0).length
  const touches = list.reduce((sum, r) => sum + r.times, 0)
  return (
    <>
      <section className="panel-card">
        <h4>{periodLabel}</h4>
        <div className="tiles small three">
          <StatTile value={used} label="Botones con algún toque" outOf={list.length} />
          <StatTile value={list.length - used} label="Sin ningún toque" />
          <StatTile value={touches} label="Toques" />
        </div>
        <p className="summary-table">
          {data.desde
            ? <>Se cuenta desde el <b>{formatDayMonth(data.desde)}</b>: un cero de antes no quiere decir que nadie lo use. </>
            : <>Todavía no llegó ningún toque: empieza a contar cuando cada persona abre la versión nueva de la app. </>}
          No entran los toques de las cuentas admin ni las cartas, que ya están en «Movieron cartas».
          Lo que alguien toca sin sesión cuenta sólo si después entra.
        </p>
      </section>

      <section className="panel-card">
        <div className="panel-selects one">
          <label className="panel-select">
            <span>Dónde</span>
            <select value={activeZone} className={activeZone ? 'on' : undefined} onChange={(e) => setZone(e.target.value)}>
              <option value="">Toda la app ({rows.length})</option>
              {zones.map((z) => (
                <option key={z} value={z}>{USE_ZONES[z] ?? z} ({rows.filter((r) => r.zone === z).length})</option>
              ))}
            </select>
          </label>
        </div>
        <div className="board">
          <table className="people uses">
            <thead>
              <tr>
                <th>Botón</th>
                <th aria-sort={leastFirst ? 'ascending' : 'descending'}>
                  <button type="button" className="sort" onClick={() => setLeastFirst((v) => !v)}
                          title={leastFirst ? 'Ver primero los más usados' : 'Ver primero los menos usados'}>
                    Veces<span aria-hidden="true">{leastFirst ? ' ↑' : ' ↓'}</span>
                  </button>
                </th>
                <th title="Cuentas distintas que lo tocaron">Personas</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className={r.times ? undefined : 'dim'}>
                  <td className="use-name">
                    <span>{r.label}</span>
                    <small>{USE_ZONES[r.zone] ?? r.zone}</small>
                  </td>
                  <td>{r.times.toLocaleString('es-AR')}</td>
                  <td>{r.people.toLocaleString('es-AR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

/* Cada colección con lo que trajo el servidor. `porColeccion` puede venir en null si el
   back es más viejo que el front: entonces no se dibuja nada partido, que es mejor que
   dibujar ceros. Lo miran los dos lados —los bloques de colecciones y las columnas de la
   tabla—, así que vive una sola vez. */
function collectionsWithTotals(d, collections) {
  const totals = d.porColeccion
  if (!totals) return null
  return collections.map((c) => ({
    ...c,
    ...(totals.find((t) => t.col === c.id) ?? { cartas: 0, repetidas: 0, huecos: 0, personas: 0 }),
  }))
}

/* LA TABLA DE CUENTAS, UNA POR RENGLÓN. Vivía al fondo del panel de números y desde el
   2026-10-15 tiene su propia pantalla, porque Angel la quiso con filtros: «tengo una
   lista de usuarios, lo cual es medio falopa; me gustaría que me redirija a otra
   pantalla así puedo agregarle filtros». Acá queda el dibujo y el orden; QUIÉN entra en
   la lista lo decide quien la usa, que es lo que deja filtrarla sin tocar esto. */
function PeopleTable({ people, byCollection, onSelectUser, sort, sortBy, group }) {
  /* LAS COLUMNAS SE ORDENAN, y cada una sabe de qué sacar su valor. Una sola lista para el
     encabezado y para el criterio: si se separaran, agregar una columna dejaría un botón
     que ordena por otra cosa. Lo pidió Angel.

     Arranca por la columna de la primera colección, de mayor a menor, que es como venía
     ordenada del servidor: la tabla no cambia de aspecto hasta que la tocás. */
  const columns = useMemo(() => [
    { id: 'username', label: 'Cuenta', getValue: (g) => g.usuario.toLowerCase(), isText: true },
    /* EL GRUPO DE WHATSAPP VA SEGUNDO, pegado a la cuenta: en el teléfono la tabla scrollea de
       costado, y es donde más se usa «Invitar» —abre WhatsApp ahí mismo—. Al final de la fila
       había que correrla para cada persona y la cuenta quedaba fuera de pantalla. Ordenando por
       esta columna quedan arriba los que falta invitar. Sin `group` (un servidor de antes) no
       hay columna. */
    ...(group ? [{ id: 'group', label: 'Grupo', hint: 'El grupo de WhatsApp', left: true, getValue: groupRank }] : []),
    { id: 'signup', label: 'Alta', getValue: (g) => g.alta ?? '' },
    { id: 'lastSeen', label: 'Última', getValue: (g) => g.ultima ?? '' },
    { id: 'days', label: 'Días', hint: 'Días distintos en que usó la app', getValue: (g) => g.dias },
    ...(byCollection
      ? byCollection.map((c) => ({
          id: `col:${c.id}`, label: c.name, hint: `De ${c.total} huecos`,
          /* Se ordena por HUECOS, que es lo que muestra el porcentaje; si no, la flecha
             ordenaría por un número distinto del que se está mirando. */
          getValue: (g) => g.porColeccion?.[c.id]?.huecos ?? g.porColeccion?.[c.id]?.cartas ?? 0,
        }))
      : [{ id: 'cards', label: 'Cartas', getValue: (g) => g.cartas }, { id: 'album', label: 'Álbum', getValue: () => 0 }]),
    { id: 'duplicates', label: 'Repes', getValue: (g) => g.repetidas },
  ], [byCollection, !!group])

  /* EL ORDEN ELEGIDO ES DE QUIEN USA LA TABLA, no de la tabla, y por eso llega por prop.
     Viviendo acá se perdía en el peor momento: filtrando, cualquier combinación que
     dejara la lista en cero —escribir «ga» y que la siguiente letra no coincida con
     nadie— desmontaba la tabla con su estado adentro, y al aflojar el filtro volvía en
     el orden del servidor, sin flecha y sin que nada lo dijera. */

  const sortedPeople = useMemo(() => {
    if (!sort.column) return people
    const c = columns.find((x) => x.id === sort.column)
    if (!c) return people
    const sign = sort.desc ? -1 : 1
    /* Copia: `people` viene del servidor y ordenar en el lugar lo dejaría revuelto para
       cualquier otra cosa que lo mire. Y el desempate por nombre es lo que hace que dos
       renglones con el mismo valor no salten de lugar en cada render. */
    return [...people].sort((a, b) => {
      const va = c.getValue(a), vb = c.getValue(b)
      if (va < vb) return -1 * sign
      if (va > vb) return 1 * sign
      return a.usuario.localeCompare(b.usuario)
    })
  }, [people, sort, columns])

  return (
      <div className="board">
        <table className="people large">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.id} title={c.hint} className={c.left ? 'left' : undefined}
                    aria-sort={sort.column === c.id ? (sort.desc ? 'descending' : 'ascending') : undefined}>
                  <button type="button" className="sort" onClick={() => sortBy(c.id)}>
                    {c.label}
                    {/* La flecha sólo en la columna por la que se está ordenando: una en
                        cada encabezado es ruido y no dice cuál manda. */}
                    <span aria-hidden="true">{sort.column === c.id ? (sort.desc ? ' ↓' : ' ↑') : ''}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedPeople.map((g) => (
              <tr key={g.usuario}
                  className={[g.cartas ? '' : 'dim', g.app ? 'with-app' : ''].filter(Boolean).join(' ') || undefined}>
                {/* El chip ANTES del nombre: después, un mail largo lo recortaba con el
                    elipsis y quedaba una cajita vacía. Adelante queda entero siempre y los
                    de la app se encuentran bajando por la columna. */}
                {/* LA CUENTA ES EL BOTÓN DE SU FICHA (perfil y clave provisoria). Se ve
                    como texto con subrayado punteado: un botón de verdad por renglón sería
                    doscientos botones compitiendo con los datos. */}
                <td className="person">
                  <button type="button" className="who" title={g.usuario} onClick={() => onSelectUser(g)}>
                    {g.app && <span className="chip" title="Entra desde la app instalada">app</span>}
                    {g.usuario}
                  </button>
                </td>
                {/* `wa-cell` y no `group`: `.stats .group` ya es el bloque de barras del panel, y con
                    ese nombre la celda dejaba de ser una celda. */}
                {group && (
                  <td className="left wa-cell">
                    <GroupCell person={g} link={group.link} onInvite={group.onInvite} />
                  </td>
                )}
                <td>{formatDayMonth(g.alta)}</td>
                <td>{formatDayMonth(g.ultima)}</td>
                <td>{g.dias}</td>
                {byCollection
                  ? byCollection.map((c) => {
                      const personStats = g.porColeccion?.[c.id]
                      const n = personStats?.cartas ?? 0
                      /* EL PORCENTAJE VA SOBRE LOS HUECOS, no sobre las filas. Una variante
                         es una fila propia pero no es un hueco del álbum: contándolas, el
                         número de arriba incluía variantes y el de abajo no, podía pasarse
                         de 100% y el tope lo disfrazaba de álbum completo. Ahora es el
                         mismo par que la persona ve en su propio encabezado.

                         `huecos` puede no venir si el back es más viejo que el front: ahí
                         no se dibuja el porcentaje, que es mejor que dibujar uno falso. */
                      const h = personStats?.huecos
                      return (
                        <td key={c.id}>
                          {/* `albumPercent` y NO un `Math.round` cualquiera: éste es el
                              avance de un álbum, y ahí redondear miente en el único punto
                              donde importa — 1096 de 1097 daría 100% y se leería
                              «completo». Tapa a 99 hasta que estén todas.
                              Ya no queda ningún otro porcentaje en el panel: el que había
                              se recortaba a 100 y disfrazaba cuentas absurdas de números
                              redondos. Si hace falta uno nuevo, que no se recorte. */}
                          {/* EL NÚMERO Y EL PORCENTAJE NO PUEDEN IR PEGADOS. Iban, y se
                              leían como uno solo: «1673» y «86%» salían «167386%», un
                              número de seis cifras sin sentido. Angel: «porcentajes
                              inentendibles». El `<i>` estaba, pero sin separación y sin
                              suficiente diferencia no alcanza para partirlos con el ojo. */}
                          {n ? <>{n.toLocaleString('es-AR')}{h != null && <i>{albumPercent(h, c.total)}%</i>}</> : '—'}
                        </td>
                      )
                    })
                  : <><td>{g.cartas}</td><td>—</td></>}
                <td>{g.repetidas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
  )
}

/* LOS FILTROS DE LA PANTALLA DE CUENTAS.
 *
 * Cada uno parte la lista en dos y se puede pedir cualquiera de las dos mitades, porque
 * las dos preguntas sirven: «quiénes cargaron» mide el escalón que más pierde y «quiénes
 * NO» es la lista de a quién escribirle. Por eso son dos botones por fila y no una
 * casilla que se prende.
 *
 * Son EXCLUYENTES de a pares y se combinan con Y entre filas: pedir «cargaron» y «no
 * cargaron» a la vez daría cero siempre, así que prender uno apaga a su opuesto. Eso no
 * hace falta explicarlo en pantalla — se entiende tocándolo. */
const USER_FACETS = [
  { id: 'cards', label: 'Cartas', yes: 'Cargaron', no: 'No cargaron', test: (g) => (g.cartas ?? 0) > 0 },
  { id: 'app', label: 'App', yes: 'Desde la app', no: 'Sin la app', test: (g) => !!g.app },
  { id: 'phone', label: 'WhatsApp', yes: 'Lo dejaron', no: 'Sin WhatsApp', test: (g) => !!g.profile?.whatsapp },
  { id: 'name', label: 'Nombre', yes: 'Lo dejaron', no: 'Sin nombre', test: (g) => !!(g.profile?.firstName || g.profile?.lastName) },
]

/* Sin tildes y sin mayúsculas: «cordoba» tiene que encontrar a «Córdoba», que es como lo
   escribe medio país desde el teléfono. Va `\p{M}` con la bandera `u` y no el rango de
   combinantes escrito a mano, por lo mismo que en el perfil: el editor lo convierte en
   los caracteres invisibles y después nadie puede leer la expresión. */
const plain = (v) => (v ?? '').toString().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/* Lo que se busca de una persona: la cuenta —que es el mail— y el nombre que haya
   cargado. El WhatsApp no entra: nadie lo tiene a mano para buscar a alguien, y los
   dígitos sueltos darían coincidencias raras contra los mails que llevan números. */
const haystack = (g) =>
  plain([g.usuario, g.profile?.firstName, g.profile?.middleName, g.profile?.lastName].filter(Boolean).join(' '))

/* El valor del desplegable para «no cargó ninguna». Un centinela y no la cadena vacía,
   que ya significa «todas», ni el texto visible, que cambiaría el filtro si se reescribe. */
const NO_PROVINCE = '\u0000sin-provincia'

function UsersPage({ d, collections, onSessionExpired, onPatchPerson }) {
  /* La cuenta de la ficha abierta, por su NOMBRE y no por el objeto: la ficha tiene que ver
     las marcas del grupo que se le acaban de cambiar, y el objeto de cuando se la abrió ya es viejo. */
  const [selectedUser, setSelectedUser] = useState(null)
  const [query, setQuery] = useState('')
  const [province, setProvince] = useState('')
  const [facets, setFacets] = useState({})
  /* EL GRUPO DE WHATSAPP (2026-12-15; `group.js`): a quién falta invitar, a quién ya se invitó
     y quién ya está. Un servidor de antes no manda `groupLink` —ni `null`—: ahí no se dibuja
     nada de esto. Con `null` (el servicio no tiene el enlace) el seguimiento anda y lo único
     que falta es el botón «Invitar». */
  const tracksGroup = 'groupLink' in d
  const groupLink = d.groupLink ?? null
  const [groupFilter, setGroupFilter] = useState('')
  const [groupError, setGroupError] = useState(null)
  const [groupSaving, setGroupSaving] = useState(0)
  /* El orden vive acá y no en la tabla: ver la nota de `PeopleTable`. */
  const [sort, setSort] = useState(() => ({ column: null, desc: true }))
  const sortBy = (id) =>
    setSort((o) => (o.column === id ? { column: id, desc: !o.desc } : { column: id, desc: true }))
  const { usuarios: u, gente: people } = d
  const byCollection = collectionsWithTotals(d, collections)

  /* Pasa el filtro entero, salvo la fila que se le diga. El `exceptId` es lo que hace que
     el número de cada opción sea el de SU resultado: contándolas con su propia fila
     puesta, el lado apagado de un par siempre diría cero. */
  const passes = (g, exceptId) => {
    if (query && !haystack(g).includes(plain(query))) return false
    if (exceptId !== 'province') {
      if (province === NO_PROVINCE && g.profile?.province) return false
      if (province && province !== NO_PROVINCE && g.profile?.province !== province) return false
    }
    if (exceptId !== 'group' && groupFilter && groupStatus(g) !== groupFilter) return false
    for (const f of USER_FACETS) {
      if (f.id === exceptId) continue
      const want = facets[f.id]
      if (want === 'yes' && !f.test(g)) return false
      if (want === 'no' && f.test(g)) return false
    }
    return true
  }
  const shown = useMemo(() => people.filter((g) => passes(g)), [people, query, province, facets, groupFilter])
  const countFor = (f, side) =>
    people.filter((g) => passes(g, f.id) && (side === 'yes' ? f.test(g) : !f.test(g))).length
  /* Cuántas hay en cada estado del grupo, con los OTROS filtros puestos, como todos los
     números de esta fila: cada uno promete lo que va a pasar al elegirlo. */
  const groupCount = (status) => people.filter((g) => passes(g, 'group') && groupStatus(g) === status).length

  /* ANOTAR UNA MARCA DEL GRUPO: que se invitó a alguien, que ya está adentro, o sacar una.
     Tres cosas que hay que sostener:
     · EL PEDIDO SALE EN EL MISMO CLICK. «Invitar» es un enlace que abre WhatsApp, y en el
       teléfono eso saca esta página de adelante al instante (por eso además va con `keepalive`).
     · EL DIBUJO CAMBIA UN INSTANTE DESPUÉS, no adentro del click: al cambiar, el enlace que
       se acaba de tocar deja de dibujarse (pasa a «Invitado hoy»), y sacar un enlace del
       documento en su propio click es jugar con que el navegador lo siga igual.
     · SI NO SE PUDO ANOTAR, SE DICE Y SE OFRECE REINTENTAR, y la cuenta vuelve a como estaba:
       una invitación que no quedó anotada es alguien a quien se le va a escribir dos veces.
       Reintentar anota lo mismo sin volver a abrir WhatsApp. */
  function changeGroup(person, change) {
    const before = person.group
    let settled = false
    setGroupError(null)
    setGroupSaving((n) => n + 1)
    const saving = setGroupState(person.usuario, change)
    setTimeout(() => {
      if (!settled) onPatchPerson(person.usuario, { group: applyGroupChange(before, change, localDay()) })
    }, 0)
    saving.then(
      (r) => { settled = true; onPatchPerson(person.usuario, { group: r.group }) },
      (e) => {
        settled = true
        if (e?.sessionExpired) return onSessionExpired?.()
        onPatchPerson(person.usuario, { group: before })
        setGroupError({
          text: `No se pudo anotar el cambio de ${person.usuario}: ${e.message}`,
          retry: () => changeGroup(person, change),
        })
      },
    ).finally(() => setGroupSaving((n) => n - 1))
  }
  const groupForTable = tracksGroup ? { link: groupLink, onInvite: (g) => changeGroup(g, { invited: true }) } : null
  const selected = selectedUser ? people.find((g) => g.usuario === selectedUser) : null

  /* Las provincias que DE VERDAD aparecen, con cuántos hay en cada una. Las 24 completas
     serían una lista donde veinte opciones dan cero: el desplegable dice qué hay, no qué
     podría haber. Ordenadas por cantidad, que es lo que se está yendo a buscar.
     Y SE CUENTAN CON LOS DEMÁS FILTROS PUESTOS, igual que los botones: contándolas sobre
     la lista entera, con «Sin la app» prendido la opción podía decir «Buenos Aires (12)»
     y al elegirla quedaban tres — o ninguna. Era el único número de esta fila que no
     prometía lo que iba a pasar, a diez píxeles de ocho que sí. */
  const provinces = useMemo(() => {
    const count = new Map()
    /* La elegida arranca en la lista aunque los otros filtros la dejen en cero: si
       desapareciera, el `value` del desplegable no tendría opción y mostraría «Todas»
       mientras el filtro sigue puesto y la lista vacía — imposible de deshacer sin
       adivinar. En cero se ve «Córdoba (0)», que dice exactamente lo que pasa. */
    if (province && province !== NO_PROVINCE) count.set(province, 0)
    for (const g of people) {
      const p = g.profile?.province
      if (p && passes(g, 'province')) count.set(p, (count.get(p) ?? 0) + 1)
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [people, query, facets, province, groupFilter])
  const withoutProvince = useMemo(
    () => people.filter((g) => !g.profile?.province && passes(g, 'province')).length,
    [people, query, facets, groupFilter])

  /* `plain(query)` y no `query`: un espacio solo no filtra a nadie —`includes('')` es
     siempre cierto— y encendía el renglón «Quedan 48 de 48». */
  const anyFilter = !!plain(query) || !!province || !!groupFilter || USER_FACETS.some((f) => facets[f.id])
  const clear = () => { setQuery(''); setProvince(''); setFacets({}); setGroupFilter('') }

  return (
    <>
      {/* LOS TRES NÚMEROS VAN EN CUADROS, los mismos de «Totales históricos» — lo pidió
          Angel. Eran un renglón de prosa con los números entremedio, que es exactamente
          lo que ya se había corregido en el resto del panel el 2026-09-28 («los
          contadores son unos textos, deberían ser unos cuadros»): este renglón había
          quedado afuera de aquella tanda.

          SALEN DEL SERVIDOR Y NO DE CONTAR LA TABLA, que puede venir cortada: es la
          misma lección del #97 al revés. Lo filtrado sí se cuenta acá, porque el filtro
          corre de este lado — y por eso, cuando hay recorte, se dice aparte. */}
      <section className="panel-card">
      <div className="tiles small three">
        <StatTile value={u.total} label="Cuentas" />
        <StatTile value={u.conCartas} label="Con cartas" outOf={u.total} />
        <StatTile value={u.conApp} label="Entran desde la app" outOf={u.total} />
      </div>
      {u.total > people.length && (
        <p className="summary-table">
          <i>se listan las {people.length} con más cartas, y los filtros miran esas</i>
        </p>
      )}
      </section>

      {/* EL BUSCADOR ANCHO ARRIBA Y UNA FILA DE DESPLEGABLES DEBAJO, que es como se
          filtra una tabla y no como estaba. Fueron ocho botones en pares —«Cargaron» /
          «No cargaron» y así—, y Angel preguntó lo que había que preguntar: *«esos chips
          de filtros, ¿se hace así eso? generalmente en los filtros de tablas»*. No: ocho
          controles en cuatro renglones para cinco preguntas es el doble de lo necesario,
          y lo que se usa en cualquier panel es un control por criterio. Un desplegable
          contesta las tres respuestas posibles —todos, sí, no— en un solo lugar, abre la
          lista del sistema en el teléfono y se entiende sin que nadie lo explique.

          LOS CONTADORES NO SE PERDIERON: se mudaron adentro de cada opción, que es donde
          sirven igual —«Cargaron (40)»— y siguen contando con los OTROS filtros puestos,
          así que cada número promete lo que va a pasar al elegirlo. */}
      {/* Los filtros, la cuenta de lo que quedó y la tabla van en UNA tarjeta: son una sola cosa. */}
      <section className="panel-card">
      <div className="panel-filters">
        {/* El buscador primero: cuando sabés a quién buscás es el camino más corto, y deja
            a los demás filtros sin trabajo. Sin rótulo afuera —lo pidió Angel— porque el
            propio campo ya dice qué hace y el rótulo se comía una columna. */}
        {/* ESCAPE ACÁ LIMPIA EL CAMPO Y NADA MÁS. La pantalla escucha Escape en `window`
            para volver a los números, así que sin este freno un Escape para borrar lo
            escrito —que es el gesto nativo de un `type="search"`— te sacaba de la lista Y
            te borraba los filtros, porque al volver el componente se desmonta. Es
            exactamente lo que ya había pasado con el combobox de provincia del perfil. */}
        <input className="panel-search" type="search" value={query}
               onChange={(e) => setQuery(e.target.value)}
               onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setQuery('') } }}
               placeholder="Buscar por email o nombre" aria-label="Buscar por email o nombre"
               autoComplete="off" />

        <div className="panel-selects">
          {USER_FACETS.map((f) => (
            <label className="panel-select" key={f.id}>
              <span>{f.label}</span>
              <select value={facets[f.id] ?? ''} className={facets[f.id] ? 'on' : undefined}
                      onChange={(e) => setFacets((o) => ({ ...o, [f.id]: e.target.value || undefined }))}>
                <option value="">Todos</option>
                <option value="yes">{f.yes} ({countFor(f, 'yes')})</option>
                <option value="no">{f.no} ({countFor(f, 'no')})</option>
              </select>
            </label>
          ))}

          {/* EL GRUPO DE WHATSAPP: «Para invitar» es la lista de trabajo —dejaron su WhatsApp
              y nadie les escribió—, y se va achicando sola a medida que se invita. */}
          {tracksGroup && (
            <label className="panel-select">
              <span>Grupo</span>
              <select value={groupFilter} className={groupFilter ? 'on' : undefined}
                      onChange={(e) => setGroupFilter(e.target.value)}>
                <option value="">Todos</option>
                {GROUP_STATES.map((s) => <option key={s.id} value={s.id}>{s.label} ({groupCount(s.id)})</option>)}
              </select>
            </label>
          )}

          <label className="panel-select">
            <span>Provincia</span>
            <select value={province} className={province ? 'on' : undefined}
                    onChange={(e) => setProvince(e.target.value)}>
              <option value="">Todas</option>
              {provinces.map(([name, n]) => <option key={name} value={name}>{name} ({n})</option>)}
              {withoutProvince > 0 && <option value={NO_PROVINCE}>Sin provincia ({withoutProvince})</option>}
            </select>
          </label>
        </div>
      </div>

      {/* Cuántas quedaron, SIEMPRE que haya algún filtro puesto: sin este renglón una
          lista de tres cuentas parece la lista entera, y nadie se acuerda de que dejó un
          filtro prendido. El botón de apagarlos va pegado al número que lo explica. */}
      {/* EL `aria-live` VA EN EL ENVOLTORIO, QUE SIEMPRE ESTÁ, y no en el renglón: una
          región viva se anuncia cuando CAMBIA lo de adentro, así que un nodo que aparece
          con el rol y el texto ya puestos muchas veces no se lee — y justo la primera vez
          que filtrás es cuando más importa saber que la lista se recortó. Es la regla que
          el pie de la app ya tenía bien. El div vacío no ocupa nada: va fuera del flex de
          `.panel-filters`, que tiene `gap` y dejaría un hueco visible. */}
      <div aria-live="polite">
        {anyFilter && (
          <p className="panel-filter-count">
            {shown.length === 0
              ? 'Ninguna cuenta queda con estos filtros'
              : <>Quedan <b>{shown.length}</b> de {people.length}</>}
            <button type="button" className="panel-clear" onClick={clear}>Ver todas</button>
          </p>
        )}
        {/* Una marca del grupo que no se pudo anotar: va en la misma región viva, para que se lea. */}
        {groupError && (
          <p className="panel-group-error">
            {groupError.text}
            <button type="button" className="panel-clear" onClick={groupError.retry}>Reintentar</button>
          </p>
        )}
      </div>

      {shown.length > 0 && (
        <PeopleTable people={shown} byCollection={byCollection} onSelectUser={(g) => setSelectedUser(g.usuario)}
                     sort={sort} sortBy={sortBy} group={groupForTable} />
      )}
      </section>

      {selected && (
        <UserModal user={selected} onClose={() => setSelectedUser(null)} onSessionExpired={onSessionExpired}
                   group={tracksGroup ? { link: groupLink, onChange: changeGroup, busy: groupSaving > 0, error: groupError } : null} />
      )}
    </>
  )
}

/* UNA PUERTA A OTRA PANTALLA DEL PANEL: la tarjeta entera es el botón, con el dibujo grande en
   su cuadro teñido, el nombre y la flecha. `icon` es el NOMBRE del dibujo (`SectionIcon`): el
   mismo que esa pantalla lleva a la izquierda de su título (`PANEL_ICONS`, en `App.jsx`). Es
   decoración, lo que se lee es el nombre. */
function Door({ name, icon, onClick }) {
  return (
    <button type="button" className="panel-door" onClick={onClick}>
      <span className="panel-door-icon" aria-hidden="true">
        <SectionIcon section={icon} size={28} />
      </span>
      <span className="panel-door-name">{name}</span>
      <svg className="panel-door-go" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  )
}

function DashboardBody({ d, collections, period, onOpenUsers, onOpenButtons, onSessionExpired }) {
  const { usuarios: u, cartas: cardTotals } = d

  /* EL PERÍODO ELEGIDO, si el back ya lo manda. Sin `periodos` (back viejo) el panel cae
     al embudo histórico, que es lo que había. */
  const p = d.periodos?.[period] ?? null

  const byCollection = collectionsWithTotals(d, collections)
  const maxCollectionCards = Math.max(1, ...(byCollection ?? []).map((c) => c.cartas))

  /* Tramos que no son de ninguna colección: claves guardadas de un catálogo que ya no
     existe. Es el único lugar donde aparecen, y si alguna vez hay una conviene verla.

     Se compara POR PREFIJO y no por igualdad, igual que en el servidor: `ley-6-dor` es una
     variante de `ley-6` y es una carta perfectamente válida. Comparando entero, las once
     que Angel tenía cargadas salían acá como «de un catálogo viejo» y el texto invitaba a
     borrarlas. */
  const isInAnyCollection = (expansionId) =>
    collections.some((c) => c.expansionIds.some((p) => expansionId === p || expansionId.startsWith(p + '-')))
  const orphanExpansions = (d.porTramo ?? []).filter((t) => !isInAnyCollection(t.tramo))

  return (
    <>
      {/* LA HISTORIA: el embudo del período sobre la espina, con su «antes» espejo en
          cada estación. Hubo además un «Hoy» y un «Día por día» y los dos se
          extinguieron: el filtro de período los volvió redundantes — sus datos viven en
          las estaciones, en cards y filtrados. */}
      {/* EL EMBUDO DEL PERÍODO. Con filtro, todas las estaciones comparten la ventana y
          la conversión va en una sola escala; sin `periodos` (back viejo) cae al embudo
          histórico. Títulos de dato y no de relato — Angel: «quiero datos puros». */}
      {/* CADA SECCIÓN ES UNA TARJETA (2026-12-03). El embudo arma las suyas: una por tramo. */}
      {p
        ? <PeriodFunnel title="Embudo" p={p} periodLabel={PERIODS.find(([id]) => id === period)?.[1] ?? ''} />
        : <HistoricFunnel title="Embudo" f={d.funnel} u={u} />}

      {/* «Visitantes por aparato» vivió acá como bloque de barras y se mudó al modal de
          la torta, que abre el «Ver dispositivos» de la primera estación — pedido de
          Angel: un dato de detalle no ocupa lugar en el principal. */}

      {/* Los totales históricos, aparte del período. */}
      {p && (
        <section className="panel-card">
          <h4>Totales históricos</h4>
          <div className="tiles small four">
            <StatTile value={u.total} label="Cuentas" footnote={u.altas7 ? `+${u.altas7} esta semana` : undefined} />
            <StatTile value={u.conCartas} label="Con cartas" outOf={u.total} />
            <StatTile value={u.volvieron} label="Volvieron alguna vez" outOf={u.total} />
            <StatTile value={u.conApp} label="Con la app" outOf={u.total} />
          </div>
        </section>
      )}

      {/* ACÁ VIVIERON «Semana por semana» (las cohortes) y antes la tira de uso, y los
          dos se extinguieron el 2026-09-30 por lo mismo: con el embudo filtrado por
          período se leían como la misma información repetida — lo marcó Angel. El
          servidor sigue mandando `cohortes` (dos pasos). Si algún día vuelve la
          pregunta de las camadas («¿las cohortes nuevas retienen mejor?»), esa tabla es
          la respuesta y está a un git log de distancia. */}

      <section className="panel-card">
      <h4>Las cartas</h4>
      {/* TODO LO DE CARTAS, JUNTO. Antes «Qué colección usan» estaba entre el embudo y las
          cohortes —o sea en el medio de la parte que habla de gente— y «Cuántas cartas
          tiene cada uno» cuatro bloques más abajo, hablando de lo mismo. Angel: «"Qué
          colección usan" está acomodado medio mal». Van juntos y después de la gente,
          porque el cuello de botella no es cuántas cartas hay. */}
      {byCollection && (
        /* `collections` además de `group`: la dualidad dorado/azul del CSS es SÓLO de
           este bloque — puesta sobre `.group` a secas, teñía de azul renglón por medio
           a los devices, donde el azul no significa nada. */
        <div className="group collections">
          {byCollection.map((c) => (
            /* SIN porcentaje, a propósito: acá `cartas` son las filas de TODA la gente
               sumadas, y dividirlas por los huecos de un álbum no significa nada — con
               19 personas dan 8026 sobre 1936 y el tope de 100% lo disfrazaba de
               «álbum completo». El porcentaje sólo tiene sentido por persona, y ahí
               está, en la tabla de abajo. */
            <BarRow key={c.id} label={c.name} value={c.cartas} max={maxCollectionCards}
                   note={`${c.personas} ${c.personas === 1 ? 'persona' : 'personas'}${c.repetidas ? ` · ${c.repetidas} ${c.repetidas === 1 ? 'repetida' : 'repetidas'}` : ''}`} />
          ))}
        </div>
      )}
      {/* SE VA «CUÁNTAS TIENE CADA UNO», que no era eso. Dibujaba `tramos`, o sea las filas
          POR EXPANSIÓN, con dos problemas encima: el rótulo era el id crudo —«exp-1», que no
          le dice nada a nadie— y el porcentaje dividía cartas por USUARIOS. Con 932 cartas y
          40 cuentas daba 2330%, que el tope de `parte` disfrazaba de un 100% redondo. Es
          exactamente el «porcentajes inentendibles» que marcó Angel, y el título encima
          prometía un reparto por persona que ese dato no tiene.
          Lo que sí se quiere saber está en los dos lugares donde el número significa algo:
          qué colección se usa, acá arriba; y cuánto tiene cada persona, en la tabla de
          abajo, que además ahora se ordena por esa columna. */}
      <p className="nothing">
        {cardTotals.total.toLocaleString('es-AR')} cartas marcadas
        {' · '}{cardTotals.repetidas.toLocaleString('es-AR')} repetidas
        {orphanExpansions.length > 0 && (
          <> · y {orphanExpansions.reduce((a, t) => a + t.filas, 0)} en tramos que ya no están en
            ningún catálogo ({orphanExpansions.map((t) => t.tramo).join(', ')}), que el pie de la app
            ofrece sacar</>
        )}
      </p>
      </section>

      {/* LA LISTA UNA POR UNA SE FUE A SU PROPIA PANTALLA y acá queda la puerta. Angel:
          «tengo una lista de usuarios, lo cual es medio falopa; me gustaría que me
          redirija a otra pantalla, así puedo agregarle filtros».

          Quedó un rato el resumen (cuentas, con cartas, desde la app) con el botón al lado:
          eran los mismos números de «Totales históricos», repetidos. */}
      {/* Y HOY ESA PUERTA ES UN ÍCONO CON SU NOMBRE, igual que la de «Botones» (cuánto se usa
          cada botón de la app: otra pantalla, y sus números se piden recién al abrirla). Fueron
          dos tarjetas, cada una con su título, un renglón de resumen o de aclaración y un botón.
          Angel (2026-12-10): «son dos boxes llenos de info al pedo; con dos íconos grandes o
          boxes mejor diseñados, que uno sea de usuarios y otro de botones, yo entiendo perfecto,
          no hace falta tanto».

          Lo que decían de más ya está en otro lado: las cuentas, las que cargaron y las que
          entran desde la app son tres de los cuatro «Totales históricos» de arriba, y qué trae
          cada pantalla se ve al entrar. Cada puerta se llama como la pantalla a la que lleva
          (`PANEL_TITLES`, en `App.jsx`). */}
      <div className="panel-doors">
        <Door name="Usuarios" icon="users" onClick={onOpenUsers} />
        <Door name="Botones" icon="buttons" onClick={onOpenButtons} />
      </div>

      {/* LA SALUD DEL FIERRO, AL FONDO — Angel: «ese cuadro con datos de la vm no va
          ahí». Es información de operación, no del producto, así que cierra el panel en
          vez de abrirlo. La ALARMA no depende de este lugar: cuando algo está vencido, el
          botón «Panel» de la app ya lleva el punto rojo, y acá abajo el bloque se pinta
          entero — no hace falta verlo primero para verlo. */}
      {/* LOS AVISOS (2026-12-02): el cartel que le sale a todos una vez, al abrir la app.
          Va acá abajo, con lo que es de operación y no del producto. */}
      <section className="panel-card">
        <h4>Avisos</h4>
        <NoticesAdmin accounts={u.total} onSessionExpired={onSessionExpired} />
      </section>

      <section className="panel-card">
        <h4>Infra</h4>
        <HealthStatus health={d.salud} />
      </section>

    </>
  )
}

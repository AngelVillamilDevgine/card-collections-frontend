import { useEffect, useRef, useState } from 'react'
import {
  createListing, uploadListingPhoto, publishListing, deleteListing, getProfile,
  updateListing, removeListingPhoto, fetchListing,
} from './api'
import { numbersOf, variantsFor, expansionRangeText } from './collections'
import { CONDITIONS } from './conditions'
import {
  LISTING_KINDS, TITLE_MAX, DESCRIPTION_MAX, MAX_PHOTOS, buildListing, cardTitle, parsePrice, formatPrice,
  formFromListing, nextPhotoStep,
} from './listing'
import { preparePhoto } from './photo'
import PhotoCropper from './PhotoCropper'

/* CREAR UNA PUBLICACIÓN. Lo que decidió Angel y esto implementa: tres tipos (carta, lote,
 * sellado); si es una carta se elige del catálogo y el título se arma solo; hasta cuatro
 * fotos y al menos una.
 *
 * SE MANDA EN TRES TIEMPOS porque así lo pide el servidor: primero el borrador, después las
 * fotos de a una, y recién ahí se publica. Si algo falla en el medio —la tercera foto, con
 * datos móviles— NO se empieza de nuevo: «Probar de nuevo» sigue desde donde quedó, porque
 * el borrador y las fotos que ya subieron están guardados. Por eso, con el borrador creado,
 * los datos quedan trabados: cambiarlos acá no cambiaría lo que ya se guardó.
 *
 * EL CONTACTO ES EL WHATSAPP DEL PERFIL. Si falta, o falta la provincia, se pide arriba del
 * formulario con el botón que abre «Mi perfil» ENCIMA: lo escrito acá no se pierde (ver en
 * Market.jsx por qué las vistas viven en el hash). Y antes de publicar se dice qué se va a
 * ver, porque el perfil promete que esos datos los ve sólo el administrador.
 *
 * Y ES TAMBIÉN EL FORMULARIO DE EDITAR (2026-12-15; Angel: «poné que se pueda editar una
 * publicación»). Con `listing` arranca con lo que esa publicación ya tiene (`formFromListing`)
 * y guarda sobre ella: primero los datos, después las fotos de a una —las que se sacaron y las
 * nuevas—. Lo que cambia respecto de crear:
 *   · el TIPO no se ofrece: de carta a lote es otra publicación;
 *   · las fotos que ya tenía se pueden sacar (no recortar: el original no está acá), y recién
 *     se sacan de verdad al guardar;
 *   · los datos no se traban después de un intento fallido: guardarlos de nuevo es inofensivo;
 *   · a una cuenta común, con la publicación ya a la vista o pausada, se le avisa ANTES que
 *     cambiar el texto, la carta o agregar una foto la manda de nuevo a revisión (la regla es
 *     del servidor: `updateListing` en market.js). */

const EXAMPLES = {
  lot: 'Ej.: Lote de 40 cartas de Expansión 3',
  sealed: 'Ej.: Caja sellada de Leyenda Personajes',
}

export default function MarketForm({
  collections, catalogs, profileOpen, onEditProfile, onSessionExpired, onDone, onCancel,
  cropping = false, onOpenCrop, onCloseCrop, listing = null, admin = false,
}) {
  const editing = listing !== null
  const [form, setForm] = useState(() => (editing ? formFromListing(listing, catalogs) : {
    kind: 'card', collection: collections[0]?.id ?? '', expansionId: '', number: '', variantId: '',
    condition: 'bien', title: '', description: '', price: '', negotiable: false,
  }))
  /* Cada foto: { key, file, edit, blob, preview, uploaded }. `file` es el archivo elegido, que
     se guarda para poder recortarla de nuevo desde la original; `edit` es el recorte (null si
     nadie la tocó: se sube entera); `uploaded` se llena cuando ya está arriba. */
  /* Editando, arranca con las que la publicación ya tiene: van como subidas (`uploaded`), con
     claves negativas para no cruzarse con las que se agreguen. */
  const [photos, setPhotos] = useState(() => (editing
    ? listing.photos.map((p, i) => ({ key: -1 - i, file: null, edit: null, blob: null, preview: p.url, uploaded: p }))
    : []))
  /* Las que ya estaban guardadas y se sacaron en esta edición: se borran al guardar. */
  const [removed, setRemoved] = useState([])
  /* Cuál se está recortando. Que el recorte esté ABIERTO lo dice `cropping`, que viene de la
     dirección (`#mercado/nueva/recorte`): así Atrás lo cierra sin llevarse el formulario. */
  const [cropKey, setCropKey] = useState(null)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState(null) // { field, message }: va al lado de ese campo
  const [phase, setPhase] = useState('editing') // editing | sending | failed
  const [progress, setProgress] = useState('')
  const [failure, setFailure] = useState(null)
  const [draftId, setDraftId] = useState(null)
  const [profileOk, setProfileOk] = useState(null) // null mientras no se sabe
  const photoKey = useRef(0)
  const fileInput = useRef(null)
  const fields = useRef({})
  /* Se prende ADENTRO del efecto y no sólo en el `useRef(true)`: en desarrollo el modo
     estricto de React monta, desmonta y vuelve a montar, y con la marca puesta una sola vez
     quedaba en falso para siempre — las fotos se preparaban y no aparecían nunca. Lo agarró
     la prueba con clicks. */
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  /* Se mira al entrar y cada vez que se cierra «Mi perfil»: así, al volver de completarlo,
     el aviso de arriba se va solo. */
  useEffect(() => {
    /* Editando no se mira: esa publicación ya salió con su contacto, y guardar no lo pide. */
    if (editing || profileOpen) return undefined
    let current = true
    getProfile()
      .then((profile) => { if (current) setProfileOk(!!profile.whatsapp && !!profile.province) })
      .catch((e) => { if (current && e?.sessionExpired) onSessionExpired() })
    return () => { current = false }
  }, [profileOpen])

  const sending = phase === 'sending'
  const locked = sending || (!editing && draftId !== null)
  /* A quién se le avisa que puede volver a revisión: cuenta común, y sólo con la publicación a
     la vista o pausada (en revisión o en borrador no cambia de lugar). */
  const reviewWarning = editing && !admin && (listing.status === 'approved' || listing.status === 'paused')

  /* Lo que el catálogo sabe de lo elegido. */
  const album = catalogs?.[form.collection] ?? null
  const expansions = album?.expansiones ?? []
  const exp = expansions.find((e) => e.id === form.expansionId) ?? null
  const digits = form.number.replace(/\D/g, '')
  const number = digits ? Number(digits) : null
  const inExpansion = !!exp && number !== null && (exp.cardNumbers ?? numbersOf(exp)).includes(number)
  const offered = inExpansion ? variantsFor(exp, number) : []
  const variant = offered.find((v) => v.id === form.variantId) ?? null
  const collectionName = collections.find((c) => c.id === form.collection)?.name ?? ''
  const titlePreview = form.kind === 'card' && inExpansion && (!offered.length || variant)
    ? cardTitle(collectionName, exp, number, variant)
    : null
  const price = parsePrice(form.price)

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }
  const flag = (field, message) => {
    setError({ field, message })
    const target = fields.current[field]
    target?.scrollIntoView?.({ block: 'center' })
    target?.focus?.({ preventScroll: true })
  }
  const errorOf = (field) => error?.field === field && (
    <p className="market-field-error" id={`market-${field}-error`} role="alert">{error.message}</p>
  )
  const describe = (field) => (error?.field === field ? `market-${field}-error` : undefined)
  const ref = (field) => (element) => { fields.current[field] = element }

  async function addFiles(ev) {
    const files = [...ev.target.files].slice(0, MAX_PHOTOS - photos.length)
    ev.target.value = '' // así elegir de nuevo la misma foto vuelve a disparar el cambio
    if (!files.length) return
    setPreparing(true)
    setError(null)
    let unreadable = 0
    for (const file of files) {
      try {
        const { blob, preview } = await preparePhoto(file)
        if (!alive.current) return
        setPhotos((list) => (list.length < MAX_PHOTOS
          ? [...list, { key: ++photoKey.current, file, edit: null, blob, preview, uploaded: null }]
          : list))
      } catch {
        unreadable++
      }
    }
    if (!alive.current) return
    setPreparing(false)
    if (unreadable) {
      setError({
        field: 'photos',
        message: files.length === 1 ? 'No se pudo leer esa foto. Probá con otra.' : 'Alguna de las fotos no se pudo leer.',
      })
    }
  }

  async function submit(ev) {
    ev.preventDefault()
    if (sending) return
    setFailure(null)
    if (!editing && profileOk === false) return flag('profile', 'Completá tu WhatsApp y tu provincia para poder publicar.')
    const built = buildListing(form, catalogs, collections)
    if (built.error) return flag(built.field, built.error)
    if (!photos.length) return flag('photos', 'Agregá al menos una foto.')

    setPhase('sending')
    try {
      if (editing) { await saveEdit(built); return }
      let id = draftId
      if (!id) {
        setProgress('Guardando la publicación…')
        id = (await createListing(built.payload)).id
        if (!alive.current) return
        setDraftId(id)
      }
      for (const [i, photo] of photos.entries()) {
        if (photo.uploaded) continue
        setProgress(`Subiendo la foto ${i + 1} de ${photos.length}…`)
        const { photo: saved } = await uploadListingPhoto(id, photo.blob)
        if (!alive.current) return
        setPhotos((list) => list.map((p) => (p.key === photo.key ? { ...p, uploaded: saved } : p)))
      }
      setProgress('Publicando…')
      const { status } = await publishListing(id)
      if (alive.current) onDone(status)
    } catch (e) {
      if (!alive.current) return
      if (e?.sessionExpired) return onSessionExpired()
      setProgress('')
      /* El servidor dice la última palabra sobre el perfil: si lo que falta es eso, se pide
         arriba como siempre y «Probar de nuevo» sólo tiene que publicar. */
      if (e?.code === 'profile') setProfileOk(false)
      setFailure(e.message)
      setPhase('failed')
    }
  }

  /* GUARDAR UNA EDICIÓN: los datos primero y después las fotos, de a una, en el orden que dice
     `nextPhotoStep` (nunca sin fotos, nunca más del máximo). Si algo falla en el medio, «Probar
     de nuevo» sigue desde donde quedó: lo que ya se sacó sale de `removed` y lo que ya subió
     queda marcado, así que la cuenta de «cuántas tiene el servidor» vuelve a dar bien. Al final
     se le pide al servidor cómo quedó: el estado puede haber cambiado (vuelve a revisión). */
  async function saveEdit(built) {
    setProgress('Guardando los cambios…')
    await updateListing(listing.id, built.payload)
    if (!alive.current) return
    const toRemove = [...removed]
    const toUpload = photos.filter((p) => !p.uploaded)
    const adding = toUpload.length
    let count = photos.length - adding + toRemove.length // las que el servidor tiene ahora
    for (;;) {
      const step = nextPhotoStep(count, toRemove.length, toUpload.length)
      if (!step) break
      if (step === 'remove') {
        const photoId = toRemove.shift()
        setProgress('Sacando una foto…')
        /* Un 404 es que ya no estaba: un intento anterior la sacó y la respuesta se perdió. */
        try { await removeListingPhoto(listing.id, photoId) } catch (e) { if (e?.status !== 404) throw e }
        if (!alive.current) return
        setRemoved((list) => list.filter((id) => id !== photoId))
        count--
      } else {
        const photo = toUpload.shift()
        setProgress(`Subiendo la foto ${adding - toUpload.length} de ${adding}…`)
        const { photo: saved } = await uploadListingPhoto(listing.id, photo.blob)
        if (!alive.current) return
        setPhotos((list) => list.map((p) => (p.key === photo.key ? { ...p, uploaded: saved } : p)))
        count++
      }
    }
    setProgress('Guardando los cambios…')
    const { listing: saved } = await fetchListing(listing.id)
    if (alive.current) onDone(saved.status, saved)
  }

  /* Descartar lo que quedó a medias: se borra el borrador con las fotos que hayan subido. */
  async function discard() {
    setPhase('sending')
    setProgress('Descartando…')
    try {
      await deleteListing(draftId)
    } catch (e) {
      if (e?.sessionExpired) return onSessionExpired()
      /* Si no se pudo borrar queda como borrador entre «Las mías», que se puede borrar ahí. */
    }
    if (alive.current) onCancel()
  }

  const cropPhoto = cropping ? photos.find((p) => p.key === cropKey && !p.uploaded) : null
  const openCrop = (photo) => { setCropKey(photo.key); setError(null); onOpenCrop() }
  const cropped = (edit, result) => {
    setPhotos((list) => list.map((p) => (p.key === cropKey ? { ...p, edit, ...result } : p)))
    onCloseCrop()
  }

  const changeKind = (kind) => set({ kind })
  const changeCollection = (collection) => set({ collection, expansionId: '', number: '', variantId: '' })
  const changeExpansion = (expansionId) => set({ expansionId, number: '', variantId: '' })
  const changeNumber = (text) => set({ number: text, variantId: '' })

  return (
    <>
    <form className="market-form" onSubmit={submit} noValidate>
      {profileOk === false && (
        <div className="market-form-profile">
          <p><b>Antes de publicar:</b> hacen falta tu WhatsApp y tu provincia. Es cómo te van a contactar.</p>
          <button data-use="publish.profile" type="button" className="market-button" onClick={onEditProfile} ref={ref('profile')}
                  aria-describedby={describe('profile')}>
            Completar mi perfil
          </button>
          {errorOf('profile')}
        </div>
      )}

      {/* El tipo no se cambia al editar: de carta a lote es otra publicación. */}
      {!editing && (
      <fieldset className="market-fieldset" disabled={locked}>
        <legend className="market-label">¿Qué publicás?</legend>
        <div className="market-kinds">
          {LISTING_KINDS.map((k, i) => (
            <label className="market-kind" key={k.id}>
              <input type="radio" name="market-kind" value={k.id} checked={form.kind === k.id}
                     onChange={() => changeKind(k.id)} ref={i === 0 ? ref('kind') : undefined} />
              <span>{k.label}</span>
            </label>
          ))}
        </div>
        {errorOf('kind')}
      </fieldset>
      )}

      <fieldset className="market-fieldset" disabled={locked}>
        {form.kind === 'card' ? (
          <>
            <div className="market-row">
              <label className="market-field">
                <span className="market-label">Colección</span>
                <select value={form.collection} onChange={(e) => changeCollection(e.target.value)}
                        ref={ref('collection')} aria-invalid={error?.field === 'collection' || undefined}
                        aria-describedby={describe('collection')}>
                  {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="market-field">
                <span className="market-label">Expansión</span>
                <select value={form.expansionId} onChange={(e) => changeExpansion(e.target.value)}
                        ref={ref('expansion')} aria-invalid={error?.field === 'expansion' || undefined}
                        aria-describedby={describe('expansion')}>
                  <option value="">Elegí una</option>
                  {expansions.map((e) => (
                    <option key={e.id} value={e.id}>{e.nombre} ({expansionRangeText(e)})</option>
                  ))}
                </select>
              </label>
            </div>
            {errorOf('collection')}
            {errorOf('expansion')}

            <div className="market-row">
              <label className="market-field">
                <span className="market-label">Número de la carta</span>
                <input type="text" inputMode="numeric" autoComplete="off" value={form.number}
                       placeholder={exp ? expansionRangeText(exp) : ''} disabled={!exp}
                       onChange={(e) => changeNumber(e.target.value)} ref={ref('number')}
                       aria-invalid={error?.field === 'number' || undefined} aria-describedby={describe('number')} />
              </label>
              {album?.condicion && (
                <label className="market-field">
                  <span className="market-label">Estado</span>
                  <select value={form.condition} onChange={(e) => set({ condition: e.target.value })}
                          ref={ref('condition')} aria-describedby={describe('condition')}>
                    {CONDITIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </label>
              )}
              {offered.length > 0 && (
                <label className="market-field">
                  <span className="market-label">Variante</span>
                  <select value={form.variantId} onChange={(e) => set({ variantId: e.target.value })}
                          ref={ref('variant')} aria-invalid={error?.field === 'variant' || undefined}
                          aria-describedby={describe('variant')}>
                    <option value="">Elegí cuál</option>
                    {offered.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                  </select>
                </label>
              )}
            </div>
            {errorOf('number')}
            {errorOf('condition')}
            {errorOf('variant')}

            {/* El título no se escribe: se arma con lo elegido, y se muestra para que se vea
                cómo va a salir antes de publicar. */}
            <p className="market-title-preview" role="status">
              {titlePreview && <>Se va a publicar como <b>{titlePreview}</b></>}
            </p>
          </>
        ) : (
          <>
            <label className="market-field">
              <span className="market-label">Título</span>
              <input type="text" value={form.title} maxLength={TITLE_MAX} placeholder={EXAMPLES[form.kind]}
                     onChange={(e) => set({ title: e.target.value })} ref={ref('title')}
                     aria-invalid={error?.field === 'title' || undefined} aria-describedby={describe('title')} />
            </label>
            {errorOf('title')}
            <label className="market-field">
              <span className="market-label">Colección</span>
              <select value={form.collection} onChange={(e) => set({ collection: e.target.value })}
                      ref={ref('collection')} aria-describedby={describe('collection')}>
                <option value="">Varias, o ninguna en particular</option>
                {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            {errorOf('collection')}
          </>
        )}
      </fieldset>

      {/* Las fotos van fuera del bloque trabado: si una no sube, hay que poder sacarla. */}
      <div className="market-photos-block">
        <p className="market-label" id="market-photos-label">
          Fotos <small>hasta {MAX_PHOTOS}, al menos una</small>
        </p>
        <ul className="market-photos" aria-labelledby="market-photos-label">
          {photos.map((photo, i) => (
            <li className="market-photo" key={photo.key}>
              {/* La foto entera es el botón de recortarla. Una que ya subió no se recorta (el
                  original no está acá); editando, se puede sacar. */}
              {photo.uploaded || sending
                ? <img src={photo.uploaded?.url ?? photo.preview} alt={`Foto ${i + 1}`} />
                : (
                  <button data-use="publish.photo.crop" type="button" className="market-photo-edit" aria-label={`Recortar la foto ${i + 1}`}
                          onClick={() => openCrop(photo)}>
                    <img src={photo.preview} alt="" />
                  </button>
                )}
              {i === 0 && <em className="market-photo-cover">Portada</em>}
              {(editing || !photo.uploaded) && !sending && (
                <button data-use="publish.photo.remove" type="button" className="market-photo-remove" aria-label={`Sacar la foto ${i + 1}`}
                        onClick={() => {
                          setPhotos((list) => list.filter((p) => p.key !== photo.key))
                          /* Una que ya estaba guardada se saca de verdad recién al guardar. */
                          if (photo.uploaded) setRemoved((list) => [...list, photo.uploaded.id])
                          setError(null)
                        }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                       strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              )}
            </li>
          ))}
          {photos.length < MAX_PHOTOS && (
            <li className="market-photo market-photo-empty">
              <button data-use="publish.photo.add" type="button" className="market-photo-add" disabled={preparing || sending}
                      onClick={() => fileInput.current?.click()} ref={ref('photos')}
                      aria-describedby={describe('photos')}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                <span>{preparing ? 'Preparando…' : 'Agregar'}</span>
              </button>
            </li>
          )}
        </ul>
        <input type="file" accept="image/*" multiple hidden ref={fileInput} onChange={addFiles} />
        {photos.some((p) => !p.uploaded) && !sending && (
          <p className="market-photos-hint">Tocá una foto para recortarla.</p>
        )}
        {errorOf('photos')}
      </div>

      <fieldset className="market-fieldset" disabled={locked}>
        <label className="market-field">
          <span className="market-label">Descripción <small>opcional</small></span>
          <textarea value={form.description} maxLength={DESCRIPTION_MAX} rows={4}
                    placeholder="Contá lo que no se ve en las fotos: detalles, si hacés envíos, si aceptás cambios…"
                    onChange={(e) => set({ description: e.target.value })} ref={ref('description')}
                    aria-describedby={describe('description')} />
        </label>
        {form.description.length > DESCRIPTION_MAX - 200 && (
          <p className="market-count">{form.description.length} de {DESCRIPTION_MAX}</p>
        )}
        {errorOf('description')}

        <div className="market-row market-row-price">
          <label className="market-field">
            <span className="market-label">Precio, en pesos</span>
            <span className="market-price-input">
              <i aria-hidden="true">$</i>
              <input type="text" inputMode="numeric" autoComplete="off" value={form.price}
                     onChange={(e) => set({ price: e.target.value })} ref={ref('price')}
                     aria-invalid={error?.field === 'price' || undefined} aria-describedby={describe('price')} />
            </span>
          </label>
          <label className="market-check">
            <input type="checkbox" checked={form.negotiable} onChange={(e) => set({ negotiable: e.target.checked })} />
            <span>Negociable</span>
          </label>
        </div>
        {errorOf('price')}
      </fieldset>

      {!editing && (
        <p className="market-visibility">
          La publicación la puede ver cualquiera, con <b>tu nombre y tu provincia</b>. <b>Tu
          WhatsApp</b> lo ve sólo quien entró con su cuenta, para escribirte.
        </p>
      )}
      {/* ANTES de guardar, no después: que la publicación deje de verse no puede ser una sorpresa. */}
      {reviewWarning && (
        <p className="market-visibility">
          <b>Si cambiás el texto o la carta, o agregás una foto, la publicación vuelve a
          revisión</b> y deja de verse hasta que se apruebe. Cambiar el precio o sacar una foto, no.
        </p>
      )}

      {/* Región viva siempre puesta: lo que cambia es el texto de adentro. */}
      <p className="market-progress" role="status">{sending ? progress : ''}</p>
      <div className="market-problem" role="alert">
        {failure && <p>{failure} {draftId !== null && 'Lo que ya subió quedó guardado.'}</p>}
      </div>

      <div className="market-actions market-form-actions">
        {editing ? (
          <>
            <button data-use="publish.save" type="submit" className="market-button market-button-primary" disabled={sending || preparing}>
              {sending ? 'Guardando…' : phase === 'failed' ? 'Probar de nuevo' : 'Guardar cambios'}
            </button>
            <button data-use="publish.save.cancel" type="button" className="market-button" onClick={onCancel} disabled={sending}>Cancelar</button>
          </>
        ) : (
          <>
            <button data-use="publish.submit" type="submit" className="market-button market-button-primary" disabled={sending || preparing}>
              {sending ? 'Publicando…'
                : phase === 'failed' ? 'Probar de nuevo'
                  : price !== null ? `Publicar por ${formatPrice(price)}` : 'Publicar'}
            </button>
            {draftId !== null && !sending
              ? <button data-use="publish.discard" type="button" className="market-button" onClick={discard}>Descartar</button>
              : <button data-use="publish.cancel" type="button" className="market-button" onClick={onCancel} disabled={sending}>Cancelar</button>}
          </>
        )}
      </div>
    </form>

    {/* El recorte va FUERA del formulario: es otra pantalla encima, no un campo más (adentro,
        un Enter en su barra podía terminar enviando la publicación). */}
    {cropPhoto && (
      <PhotoCropper file={cropPhoto.file} initial={cropPhoto.edit} onDone={cropped} onCancel={onCloseCrop} />
    )}
    </>
  )
}

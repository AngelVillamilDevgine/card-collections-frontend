import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { trapFocus } from './dialog'
import {
  loadPhoto, exportPhoto, drawCrop, turnedSize, coverCrop, wholeCrop, panCrop, zoomCrop, sizeAt, positionOf, cropHeight,
} from './photo'

/* RECORTAR UNA FOTO antes de publicarla. Lo pidió Angel el 2026-12-02: «que las imágenes que
 * se cargan se puedan recortar, vos sabrás las convenciones».
 *
 * La convención es la de cualquier app que muestra fotos en una grilla: EL CUADRO ESTÁ QUIETO;
 * lo que se mueve es la foto de abajo. Se arrastra para moverla y se pellizca para acercarla
 * —o con la barra, o con la rueda del mouse, o con el teclado: cada gesto tiene su camino sin
 * dedos—. El cuadro tiene la forma de la foto en el feed: lo que queda adentro es exactamente
 * lo que va a salir. ES VERTICAL, DE 3 A 4, desde el 2026-12-14 (fue cuadrado hasta ese día):
 * la proporción de una carta, y la de la tarjeta nueva (`CROP_ASPECT` en photo.js).
 *
 * Alejando del todo entra la foto ENTERA, con blanco a los costados o arriba y abajo: es lo
 * que necesita quien sacó la foto acostada y quiere que se vea completa.
 *
 * Lo que se ve acá se dibuja con `drawCrop`, la misma función que arma lo que se sube.
 *
 * `initial` es el recorte que esa foto ya tenía, o null si nunca se recortó: ahí arranca
 * llenando el cuadro, que es lo que el feed mostraría de la foto sin tocar. */
export default function PhotoCropper({ file, initial, onDone, onCancel }) {
  const [photo, setPhoto] = useState(null)
  const [edit, setEdit] = useState(initial) // { turns, crop }
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [stageSide, setStageSide] = useState(0)
  const box = useRef(null)
  const canvas = useRef(null)
  const photoRef = useRef(null)
  const pointers = useRef(new Map())
  /* En el render y no en un efecto: ver `trapFocus` en dialog.js. */
  const returnFocusTo = useRef(document.activeElement)

  useEffect(() => trapFocus(box.current, returnFocusTo.current), [])
  /* Mientras se recorta, la página de atrás no scrollea: si no, al cerrar el formulario
     aparecía en otro lugar del que se lo dejó. */
  useEffect(() => {
    const page = box.current?.closest('.page-scroll')
    if (!page) return undefined
    const before = page.style.overflowY
    page.style.overflowY = 'hidden'
    return () => { page.style.overflowY = before }
  }, [])

  useEffect(() => {
    let current = true
    let loaded = null
    loadPhoto(file)
      .then((p) => {
        if (!current) { p.close(); return }
        loaded = p
        photoRef.current = p
        setPhoto(p)
        setEdit((e) => e ?? { turns: 0, crop: coverCrop(p.width, p.height) })
      })
      .catch(() => { if (current) setFailed(true) })
    return () => {
      current = false
      photoRef.current = null
      loaded?.close()
    }
  }, [file])

  const turned = photo && edit ? turnedSize(photo.width, photo.height, edit.turns) : null
  const change = (apply) => setEdit((e) => (e ? { ...e, crop: apply(e.crop) } : e))

  /* El dibujo, a la densidad de la pantalla (hasta 2×: más no se nota y son cuatro veces
     los píxeles en cada movimiento del dedo). */
  useEffect(() => {
    const measure = () => setStageSide(canvas.current?.clientWidth ?? 0)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  useLayoutEffect(() => {
    const element = canvas.current
    if (!element || !photo || !edit) return
    const side = Math.round(element.clientWidth * Math.min(2, window.devicePixelRatio || 1))
    if (!side) return
    const tall = Math.round(cropHeight(side))
    if (element.width !== side || element.height !== tall) { element.width = side; element.height = tall }
    drawCrop(element.getContext('2d'), photo, edit, side)
  }, [photo, edit, stageSide])

  /* UN DEDO MUEVE, DOS ACERCAN. Cada evento aplica sólo lo que cambió desde el anterior, así
     pasar de uno a dos dedos (o al revés) en el medio del gesto no pega ningún salto. */
  function onPointerDown(ev) {
    ev.currentTarget.setPointerCapture?.(ev.pointerId)
    pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
  }
  function onPointerMove(ev) {
    const before = pointers.current.get(ev.pointerId)
    if (!before || !turned) return
    const rect = ev.currentTarget.getBoundingClientRect()
    const now = { x: ev.clientX, y: ev.clientY }
    pointers.current.set(ev.pointerId, now)
    const { width, height } = turned
    if (pointers.current.size === 1) {
      const dx = (now.x - before.x) / rect.width
      const dy = (now.y - before.y) / rect.height
      /* `dx` y `dy` son fracciones del cuadro: el ancho del cuadro es `size`; el alto, no. */
      change((c) => panCrop(c, dx * c.size, dy * cropHeight(c.size), width, height))
    } else if (pointers.current.size === 2) {
      const other = [...pointers.current].find(([id]) => id !== ev.pointerId)[1]
      const spreadBefore = Math.hypot(before.x - other.x, before.y - other.y)
      const spreadNow = Math.hypot(now.x - other.x, now.y - other.y)
      const factor = spreadBefore > 0 ? spreadNow / spreadBefore : 1
      /* Se acerca alrededor del punto del medio de los dos dedos, y ese punto además arrastra. */
      const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
      const fx = (middle.x - rect.left) / rect.width
      const fy = (middle.y - rect.top) / rect.height
      const dx = (now.x - before.x) / 2 / rect.width
      const dy = (now.y - before.y) / 2 / rect.height
      change((c) => {
        const zoomed = zoomCrop(c, factor, width, height, fx, fy)
        return panCrop(zoomed, dx * zoomed.size, dy * cropHeight(zoomed.size), width, height)
      })
    }
  }
  const onPointerEnd = (ev) => pointers.current.delete(ev.pointerId)

  /* La rueda del mouse acerca alrededor del cursor. Va con un oyente de verdad y no con
     `onWheel`: React lo registra pasivo, y sin `preventDefault` la rueda además scrollea. */
  useEffect(() => {
    const element = canvas.current
    if (!element) return undefined
    const onWheel = (ev) => {
      ev.preventDefault()
      const rect = element.getBoundingClientRect()
      const factor = Math.exp(-ev.deltaY * 0.0015)
      setEdit((e) => {
        const p = photoRef.current
        if (!e || !p) return e
        const t = turnedSize(p.width, p.height, e.turns)
        return { ...e, crop: zoomCrop(e.crop, factor, t.width, t.height, (ev.clientX - rect.left) / rect.width, (ev.clientY - rect.top) / rect.height) }
      })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  /* Con el teclado: las flechas mueven lo que se ve, y más y menos acercan. */
  function onCanvasKey(ev) {
    if (!turned) return
    const { width, height } = turned
    const step = 0.05
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    if (moves[ev.key]) {
      ev.preventDefault()
      const [dx, dy] = moves[ev.key]
      change((c) => panCrop(c, dx * c.size, dy * cropHeight(c.size), width, height))
    } else if (ev.key === '+' || ev.key === '=') {
      ev.preventDefault()
      change((c) => zoomCrop(c, 1.15, width, height))
    } else if (ev.key === '-') {
      ev.preventDefault()
      change((c) => zoomCrop(c, 1 / 1.15, width, height))
    }
  }

  function turn() {
    setEdit((e) => {
      if (!e || !photo) return e
      const turns = (e.turns + 1) % 4
      const next = turnedSize(photo.width, photo.height, turns)
      /* Girada, la foto es otra: el cuadro vuelve a llenar, que es de donde se parte. */
      return { turns, crop: coverCrop(next.width, next.height) }
    })
  }

  async function use() {
    if (!photo || !edit) return
    setSaving(true)
    try {
      onDone(edit, await exportPhoto(photo, edit))
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  const ready = !!turned && !failed
  const position = ready ? Math.round(positionOf(edit.crop.size, turned.width, turned.height) * 1000) : 0

  return (
    <div className="market-crop" role="dialog" aria-modal="true" aria-label="Recortar la foto" ref={box}
         onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); onCancel() } }}>
      <div className="market-crop-box">
        <h2>Recortar la foto</h2>
        <p className="market-crop-hint">
          Lo que queda adentro del cuadro es lo que se va a ver. Arrastrá la foto para moverla;
          para acercarla, pellizcala o usá la barra.
        </p>

        <div className="market-crop-stage">
          <div className="market-crop-frame">
            <canvas ref={canvas} tabIndex={0}
                    aria-label="La foto adentro del cuadro. Con las flechas se mueve; con más y menos se acerca y se aleja."
                    onPointerDown={onPointerDown} onPointerMove={onPointerMove}
                    onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onKeyDown={onCanvasKey} />
            <span className="market-crop-grid" aria-hidden="true" />
          </div>
        </div>

        <label className="market-crop-zoom">
          <span className="market-label">Acercar</span>
          <input type="range" min="0" max="1000" step="1" value={position} disabled={!ready}
                 onChange={(ev) => {
                   const size = sizeAt(Number(ev.target.value) / 1000, turned.width, turned.height)
                   change((c) => zoomCrop(c, c.size / size, turned.width, turned.height))
                 }} />
        </label>

        <div className="market-crop-tools">
          <button data-use="crop.whole" type="button" className="market-button" disabled={!ready}
                  onClick={() => change(() => wholeCrop(turned.width, turned.height))}>Entera</button>
          <button data-use="crop.fill" type="button" className="market-button" disabled={!ready}
                  onClick={() => change(() => coverCrop(turned.width, turned.height))}>Llenar</button>
          <button data-use="crop.turn" type="button" className="market-button" disabled={!ready} onClick={turn}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
                 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" />
            </svg>
            Girar
          </button>
        </div>

        {/* Región viva siempre puesta: lo que cambia es el texto de adentro. */}
        <p className="market-crop-status" role="status">
          {failed ? 'No se pudo leer esa foto. Probá con otra.' : !photo ? 'Abriendo la foto…' : ''}
        </p>

        <div className="market-actions market-crop-actions">
          <button data-use="crop.use" type="button" className="market-button market-button-primary" disabled={!ready || saving} onClick={use}>
            {saving ? 'Recortando…' : 'Usar este recorte'}
          </button>
          <button data-use="crop.cancel" type="button" className="market-button" onClick={onCancel}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

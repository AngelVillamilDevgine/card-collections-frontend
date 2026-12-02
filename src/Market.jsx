import { useEffect, useRef, useState } from 'react'
import { useCloseOnEscape } from './dialog'
import { MarketIcon } from './MarketIcon'
import './market.css'

/* EL MERCADO. En construcción desde el 2026-12-02: hoy lo abre sólo el admin, para ir
 * viendo cómo queda mientras se arma.
 *
 * La forma la dio Angel: «una vez que entrás tiene que ser un feed de publicaciones, con
 * filtros arriba y un botón de crear». Los filtros de esta primera versión son los que él
 * eligió: colección y tipo.
 *
 * Es una PÁGINA y no un diálogo, como el panel: ocupa la pantalla, vive en el hash
 * (`#mercado`) para que Atrás la cierre, y no atrapa el foco — lo mueve al título al entrar,
 * para que un lector de pantalla anuncie el cambio de vista.
 *
 * LO QUE TODAVÍA NO HAY: las publicaciones. El feed está armado y vacío, y «Crear
 * publicación» está apagado, hasta que exista de dónde leerlas y a dónde subir las fotos.
 *
 * Viaja aparte (`React.lazy` en App.jsx) con su hoja `market.css`, donde TODAS las clases
 * empiezan con `market-`: la hoja queda cargada después de cerrar, y un nombre suelto le
 * pegaría a la app (ya pasó tres veces con el panel; lo ata `styles.test.js`). */

/* Los tres tipos de publicación. El id es lo que se va a guardar; el rótulo, lo que se lee. */
export const LISTING_KINDS = [
  { id: 'card', label: 'Carta' },
  { id: 'lot', label: 'Lote' },
  { id: 'sealed', label: 'Sellado' },
]

export default function Market({ onClose, collections }) {
  const title = useRef(null)
  const [collection, setCollection] = useState('all')
  const [kind, setKind] = useState('all')

  useCloseOnEscape(onClose)
  useEffect(() => { title.current?.focus() }, [])

  /* Todavía no hay de dónde leerlas. Cuando exista, los dos filtros de arriba acotan esto. */
  const listings = []

  return (
    <div className="market-page">
      <header className="market-head">
        <button className="market-back" onClick={onClose}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Volver
        </button>
        <h1 tabIndex={-1} ref={title}>Mercado</h1>
        <button className="market-create" disabled title="Todavía no se puede publicar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Crear publicación
        </button>
      </header>

      <div className="market-body">
        <p className="market-wip" role="note">
          Estás viendo el Mercado en construcción. Sólo vos lo podés abrir; el resto ve el
          botón apagado, con la etiqueta «Pronto».
        </p>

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

        {listings.length === 0 && (
          <div className="market-empty">
            <MarketIcon size={34} />
            <p>Todavía no hay publicaciones.</p>
          </div>
        )}
      </div>
    </div>
  )
}

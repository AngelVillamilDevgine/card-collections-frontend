/* LA BARRA DE ARRIBA, LA MISMA EN TODA LA APP. Angel, el 2026-12-02, con una captura de la del
 * Mercado: «la barra superior de la app, estaría bueno que esté en todos lados, panel, home, y
 * que se acomode bien la responsividad de eso, al menos en desktop no está bien».
 *
 * Había tres cabeceras distintas: el inicio no tenía barra (y entre 560 y 1024 px el botón del
 * menú flotaba solo en un renglón), el Mercado tenía ésta, y el Panel una propia en otro color
 * que además tapaba la barra lateral. Hoy es UN componente:
 *
 *   [‹ Volver]  TÍTULO [etiqueta]                                  [acciones]
 *
 *   · en el inicio el título es el logo y a la derecha va el botón del menú;
 *   · en el Mercado, «Volver», el nombre con su «Beta» y «Crear publicación»;
 *   · en el Panel, «Volver» y el nombre, con la cinta de colores de la landing por borde.
 *
 * LO QUE ESTABA MAL EN ESCRITORIO, y por eso `width` y `gutter`: la barra iba de borde a borde
 * y el contenido de abajo va en una columna centrada, así que en una pantalla ancha «Volver»
 * quedaba en una punta, el botón en la otra y nada alineado con nada. El fondo sigue yendo de
 * lado a lado, pero lo de ADENTRO se acomoda a la misma columna que el contenido de esa
 * pantalla: cada una pasa su ancho y su canaleta, que son los de su cuerpo.
 *
 * Vive en el bundle principal y sus estilos en `styles.css` (`.topbar…`), no en la hoja de
 * ninguna sección: la usan pantallas que viajan aparte, y la cáscara que se muestra mientras
 * una de ésas todavía no llegó tiene que poder dibujarla. */
export default function TopBar({ onBack, title, tag, titleRef, width = 920, gutter = 16, holo = false, children }) {
  return (
    <header className={`topbar${holo ? ' topbar-holo' : ''}`}>
      <div className="topbar-inner" style={{ '--topbar-width': `${width}px`, '--topbar-gutter': `${gutter}px` }}>
        {onBack && (
          <button type="button" className="topbar-back" onClick={onBack}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Volver
          </button>
        )}
        {/* `tabIndex={-1}` para poder enfocarlo al entrar a una pantalla —es lo que anuncia el
            cambio a un lector— sin meterlo en el orden del Tab. */}
        <h1 className="topbar-title" tabIndex={-1} ref={titleRef}>
          {title}
          {tag && <em className="topbar-tag">{tag}</em>}
        </h1>
        {children && <div className="topbar-actions">{children}</div>}
      </div>
    </header>
  )
}

import { SectionIcon } from './Sidebar'

/* EL ENCABEZADO DE UNA PANTALLA, EL MISMO EN TODA LA APP (2026-12-10).
 *
 *   ‹ Volver al Mercado                                   ← de dónde se sale, si es una vista de adentro
 *   [▣] Mercado [Beta]                [Crear publicación] ← qué es, y lo que se puede hacer acá
 *   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ← la cinta de colores, que lo cierra
 *
 * Angel: «hay algo raro entre cada pantalla, el ancho cambia (…) cuando voy del inicio, al
 * mercado, al panel queda todo diferente (…) siento que podría haber un poco más en común en
 * el header de cada página», y al preguntarle por el inicio, que no tiene título: «ya sea que
 * tenga título o no unificá el componente, y que no se renderice si no hay dato; la aplicación
 * tiene que parecer hecha por un mismo diseñador, no cada cosa hecha por un lugar diferente».
 *
 * Hasta ese día cada pantalla armaba el suyo a mano: el Mercado y el Panel repetían el enlace
 * de volver con su dibujo y el renglón del título, cada uno con su ancho y su aire de arriba,
 * y el inicio tenía otra cosa (una franja blanca con grilla propia). Hoy las tres usan ESTO,
 * adentro del mismo marco (`--page-width` y `--page-gutter`, en `styles.css`): lo primero que
 * se lee arranca en la misma x y a la misma altura en todas.
 *
 * LA CINTA Y EL DIBUJO SON DE TODAS, no del Panel. La cinta nació como su firma y el título no
 * llevaba dibujo; Angel, ese mismo día: «me gusta que el panel tiene un título que dice los
 * números y abajo una línea, esa línea la podrías poner en el componente del título así se ve
 * en mercado y las otras pages también, y estaría bueno que el mismo ícono que tiene una sección
 * en la navbar, por ejemplo el kiosquito en Mercado, esté también a la izquierda del título».
 * Por eso la cinta ya no es una opción: va SIEMPRE que el encabezado dibuje algo.
 *
 * NO DIBUJA LO QUE NO LE PASAN, y sin nada no dibuja nada:
 *   · `backLabel` + `onBack`: el enlace para salir de una vista de adentro. Dice a dónde lleva
 *     («Volver al Mercado»), y deshace un paso. `backUse` es su nombre para el contador de
 *     botones (`data-use`); el Panel no lo pasa, porque sus botones no se cuentan.
 *   · `title`: el nombre de la pantalla, con `tag` al lado si lo lleva («Beta»). `titleRef`
 *     es para mandarle el foco al cambiar de vista, que es lo que anuncia el cambio a un lector
 *     de pantalla. `titleAs` cambia la etiqueta: en el inicio el `h1` es el logo de la barra.
 *     `titleHidden` lo deja sólo para el lector: una publicación ya muestra su propio título.
 *   · `icon`: el NOMBRE del dibujo de esa pantalla (`home`, `market`, `panel`, `users`,
 *     `buttons`), que va a la izquierda del título en su cuadro teñido. Es un nombre y no un
 *     dibujo para que sea EL MISMO con el que se la ofrece en el menú o en su puerta: los dos
 *     lados se lo piden a `SectionIcon`. Va con el título: sin título a la vista no se dibuja.
 *   · `lead`: lo que va EN EL LUGAR del título cuando la pantalla no tiene uno. Hoy, el
 *     selector de álbum del inicio, que dice lo mismo que diría un título («qué estoy mirando»).
 *   · `actions`: los botones de esa pantalla, a la derecha. Si no entran al lado, bajan enteros.
 *     Van con la clase `page-action` (y `primary` el principal), que es de la hoja principal.
 *
 * Vive en el bundle principal y sus estilos en `styles.css` (`.page-head…`, `.back-link`,
 * `.page-action`): lo usan pantallas que viajan aparte y la cáscara que se ve mientras una de
 * ésas todavía no llegó. Nadie más escribe esas clases a mano: lo ata `styles.test.js`. */
export default function PageHead({
  backLabel, onBack, backUse,
  title, tag, icon, titleRef, titleAs: Title = 'h1', titleHidden = false,
  lead, actions,
}) {
  const back = Boolean(backLabel && onBack)
  const shownTitle = title && !titleHidden
  const row = Boolean(shownTitle || lead || actions)
  if (!back && !row && !title) return null
  return (
    <div className="page-head">
      {back && (
        <button data-use={backUse} type="button" className="back-link" onClick={onBack}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          {backLabel}
        </button>
      )}
      {title && titleHidden && <Title className="sr-only" tabIndex={-1} ref={titleRef}>{title}</Title>}
      {row && (
        <div className="page-head-row">
          {shownTitle ? (
            <Title className="page-title" tabIndex={titleRef ? -1 : undefined} ref={titleRef}>
              {icon && <span className="page-title-icon" aria-hidden="true"><SectionIcon section={icon} size={22} /></span>}
              {/* El nombre y su etiqueta van juntos en una caja: si la etiqueta no entra al lado,
                  baja debajo del NOMBRE y no debajo del dibujo. */}
              <span className="page-title-text">
                {title}
                {tag && <em className="page-tag">{tag}</em>}
              </span>
            </Title>
          ) : lead ? <div className="page-lead">{lead}</div> : null}
          {actions && <div className="page-actions">{actions}</div>}
        </div>
      )}
      {/* Sin renglón (una publicación: el enlace de volver y nada más) la cinta va pegada al
          enlace, que ya trae su aire: `bare`. */}
      <div className={row ? 'page-head-holo' : 'page-head-holo bare'} aria-hidden="true" />
    </div>
  )
}

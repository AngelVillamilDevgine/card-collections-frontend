/* LA BARRA DE ARRIBA, LA MISMA EN TODA LA APP, Y LIMPIA: el menú a la izquierda y, a la
 * derecha, el tema y la cuenta. Nada más.
 *
 *   [menú]  [logo]                                              [tema] [cuenta]
 *
 * ES LA DE LA PLANTILLA UKO, MEDIDA EN EL PROYECTO DE CASABLANCA (2026-12-09, tercera vuelta).
 * Angel, al ver la segunda: «yo no sé de dónde estás sacando el estilo de la barra superior,
 * estoy viendo la que está en el proyecto de casablanca por ejemplo y nada que ver». Tenía
 * razón: de la plantilla se había tomado QUÉ lleva la barra y no CÓMO se ve. La de allá no es
 * una franja: no tiene fondo ni raya, mide 72 px, sus botones son íconos sueltos de 40 px sin
 * borde, la cuenta es un círculo lleno con las iniciales, y NO LLEVA TÍTULO. Se levantó ese
 * proyecto, se midió en el navegador y se copió eso; los colores siguen siendo los nuestros.
 *
 * POR ESO NO HAY TÍTULO ACÁ. «Mercado», «Los números» y «Crear publicación» viven en el cuerpo
 * de cada pantalla (`.page-title`, en `styles.css`), que es donde los pone esa plantilla; lo
 * eligió Angel: «barra limpia». Así la barra es idéntica en todas, y en el teléfono el tema y
 * la cuenta entran también en el Mercado y el Panel, donde antes no había lugar.
 *
 *   · `start`: el botón del menú. Sólo se dibuja debajo de 1024 px; arriba está la barra
 *     lateral. Lo arma la app, y sin sesión no viene.
 *   · `brand`: el logo. En el inicio es el `h1` de la página y sólo se ve debajo de 1024 px
 *     (arriba está en la barra lateral); sin sesión, en el Mercado, va siempre, porque ahí no
 *     hay barra lateral ni ninguna otra marca en pantalla.
 *   · `children`: lo que una pantalla necesite a la derecha. Hoy, el «Entrar» de quien mira
 *     el Mercado sin sesión.
 *   · `account`: el tema y el círculo de la cuenta (`AccountActions`).
 *
 * NO LLEVA «VOLVER» (Angel: «ese botón de volver que tiene la nav superior es horrible»): de
 * una vista de adentro se sale con el enlace del cuerpo (`.back-link`).
 *
 * LO DE ADENTRO QUEDA ALINEADO CON EL CONTENIDO DE ABAJO, que es también lo que hace la
 * plantilla (su barra vive adentro del contenedor del contenido). No recibe ningún ancho: la
 * barra y el cuerpo de todas las pantallas comparten el marco de la app (`--page-width` y
 * `--page-gutter`, en `styles.css`). Hasta el 2026-12-10 cada pantalla le pasaba el suyo
 * (`width`, `gutter`), porque eran tres distintos; Angel: «el ancho cambia (…) queda todo
 * diferente». Lo ata `styles.test.js`.
 *
 * Vive en el bundle principal y sus estilos en `styles.css` (`.topbar…`), no en la hoja de
 * ninguna sección: la usan pantallas que viajan aparte, y la cáscara que se muestra mientras
 * una de ésas todavía no llegó tiene que poder dibujarla. */
export default function TopBar({ start, brand, account, children }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        {start}
        {brand}
        {(children || account) && (
          <div className="topbar-actions">
            {children}
            {account}
          </div>
        )}
      </div>
    </header>
  )
}

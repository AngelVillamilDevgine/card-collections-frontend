/* El ícono del Mercado: un puesto con toldo. Lo usan la barra de abajo del teléfono y la
   barra lateral, y por eso vive solo: son dos archivos distintos y el dibujo tiene que ser
   el mismo. SVG y no emoji, por lo de siempre: un emoji lo dibuja cada sistema a su manera. */
export function MarketIcon({ size = 20, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         aria-hidden="true" focusable="false">
      <path d="M4 9.5V20h16V9.5" />
      <path d="M3 9.5L5 4h14l2 5.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
      <path d="M10 20v-5.5h4V20" />
    </svg>
  )
}

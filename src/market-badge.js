/* LO QUE DICE EL BOTÓN DEL MERCADO, afuera del Mercado: su número y cómo se lee en voz alta.
   Lo comparten la barra lateral y el atajo de la barra de abajo del teléfono, para que no
   digan cosas distintas. Vive en un `.js` —y no en `Sidebar.jsx`, donde nació— para poder
   probarlo con `node --test`.

   `pending`: publicaciones que esperan revisión (sólo le llega al admin).
   `wanted`: cuántas publicaciones hay de cartas que a esta persona le faltan (2026-12-14,
   `wantedOnSale`). */

/* LA FRASE, una sola para los tres lugares que la dicen: el título del cartel, la campana de la
   barra de arriba y el botón «Mercado» en voz alta. Escrita en cada uno, el día que cambie una
   dirían cosas distintas del mismo número. */
export const wantedPhrase = (n) =>
  n > 1 ? `Se venden ${n} cartas que te faltan` : n === 1 ? 'Se vende una carta que te falta' : 'No se vende ninguna carta que te falte'

/* Y LA DEL ADMIN, por lo mismo: la dicen el botón «Mercado» en voz alta y la caja que lo recibe al
   entrar al Mercado (2026-12-29). Sin nada que espere, nada. */
export const pendingPhrase = (n) =>
  n > 1 ? `${n} publicaciones esperan tu revisión` : n === 1 ? 'Una publicación espera tu revisión' : ''

/* EL NÚMERO, uno solo. Al admin, las que esperan su revisión —es trabajo suyo, y va primero—;
   si no hay, o a cualquier otro, cuántas cartas que le faltan están en venta. Cero es «Beta». */
export const marketCount = (pending = 0, wanted = 0) => (pending > 0 ? pending : wanted > 0 ? wanted : 0)

/* En voz alta se dicen las dos cosas, aunque el número muestre una. */
export const marketLabel = (enabled, pending = 0, wanted = 0) =>
  !enabled ? 'Mercado, todavía no está disponible'
    : ['Mercado, en beta',
      pending > 0 ? pendingPhrase(pending) : null,
      wanted > 0 ? wantedPhrase(wanted) : null,
    ].filter(Boolean).join('. ')

/* HACE CUÁNTO ESTÁ EN VENTA, para cada renglón de la campana. `at` y `now` van en segundos, como
   los manda el servidor. Sin el dato no se inventa nada, y un instante «futuro» —el reloj del
   aparato atrasa respecto del servidor— es «recién», no «hace -3 min». Llegaba hasta los días
   mientras una publicación duraba treinta; desde que nada vence (2026-12-14) puede llevar meses
   en venta, y «hace 213 días» no se lee: de dos meses para arriba va en meses (de a 30 días,
   sin calendario: es una idea de hace cuánto, no una fecha) y de un año para arriba, en años. */
export function agoText(at, now) {
  if (!(at > 0)) return ''
  const seconds = now - at // negativo si el reloj de acá atrasa: cae en «recién»
  if (seconds < 60) return 'recién'
  if (seconds < 3600) return `hace ${Math.floor(seconds / 60)} min`
  if (seconds < 86400) return `hace ${Math.floor(seconds / 3600)} h`
  const days = Math.floor(seconds / 86400)
  if (days < 60) return `hace ${days} ${days === 1 ? 'día' : 'días'}`
  if (days < 365) return `hace ${Math.floor(days / 30)} meses`
  const years = Math.floor(days / 365)
  return `hace ${years} ${years === 1 ? 'año' : 'años'}`
}

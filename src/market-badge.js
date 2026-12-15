/* LO QUE DICE EL BOTÓN DEL MERCADO, afuera del Mercado: su número y cómo se lee en voz alta.
   Lo comparten la barra lateral y el atajo de la barra de abajo del teléfono, para que no
   digan cosas distintas. Vive en un `.js` —y no en `Sidebar.jsx`, donde nació— para poder
   probarlo con `node --test`.

   `pending`: publicaciones que esperan revisión (sólo le llega al admin).
   `wanted`: cartas que a esta persona le faltan y están en venta (2026-12-14, `wantedOnSale`). */

/* EL NÚMERO, uno solo. Al admin, las que esperan su revisión —es trabajo suyo, y va primero—;
   si no hay, o a cualquier otro, cuántas cartas que le faltan están en venta. Cero es «Beta». */
export const marketCount = (pending = 0, wanted = 0) => (pending > 0 ? pending : wanted > 0 ? wanted : 0)

/* En voz alta se dicen las dos cosas, aunque el número muestre una. */
export const marketLabel = (enabled, pending = 0, wanted = 0) =>
  !enabled ? 'Mercado, todavía no está disponible'
    : ['Mercado, en beta',
      pending > 0 ? `${pending === 1 ? 'Una publicación espera' : `${pending} publicaciones esperan`} tu revisión` : null,
      wanted > 0 ? (wanted === 1 ? 'Se vende una carta que te falta' : `Se venden ${wanted} cartas que te faltan`) : null,
    ].filter(Boolean).join('. ')

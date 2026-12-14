/* EL EMBUDO DEL PANEL, como dato: qué estaciones se dibujan en un período y sobre qué se calcula
   cada porcentaje. `Dashboard.jsx` les pone los botones y las dibuja; la cuenta vive acá para
   poder probarla (`test/funnel.test.js`), que adentro de un archivo con JSX no se podía.

   CADA PORCENTAJE ES SOBRE LA ESTACIÓN DE ARRIBA, Y TIENE QUE SER LA MISMA GENTE. De revisar el
   embudo con Angel el 2026-12-14 salió que dos no lo eran:

   · «Clicks a anotarse» se dividía por TODOS los visitantes de la landing, y al que pasa con
     sesión `resume.js` lo redirige antes de que vea el botón. Ahora es sobre los que la VIERON
     (`visitorsGuest`), y la nota dice cuántos son. En diciembre: 42% decía, 50% era.
   · «Registros» contaba toda cuenta nueva, venga de donde venga, y se dividía por esos clicks.
     Desde que el Mercado se ve sin cuenta hay altas que no pasan por el botón, y el 62% de
     diciembre era a lo sumo 46%. Ahora los registros se parten por el camino por el que
     llegaron: los del botón siguen el embudo y los otros van aparte, SIN porcentaje — no son
     un paso de este embudo.

   Y entre las dos faltaba «Escribieron en el formulario de registro», que es donde ese paso se pierde de verdad:
   medido, la mitad de los que tocan el botón no tipea nada, y el que empieza, termina.

   CADA DATO NUEVO TIENE SU «DESDE»: un período que empieza antes de que se midiera llega con
   null, y esa estación queda como era. Lo mismo con un servidor de antes, que no manda nada de
   esto: el embudo se dibuja igual que hasta hoy. */

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null)

export function funnelStations(p, formatDay = (day) => day) {
  const stations = [
    {
      n: p.visitors, label: 'Visitantes únicos de la landing',
      /* Lo que se puede abrir desde el primer renglón. Sin nada que mostrar no se ofrece: un
         modal vacío es peor que no tenerlo. */
      links: [...(p.devices?.length ? ['devices'] : []), ...(p.sources?.length ? ['sources'] : [])],
    },
    { n: p.visitorsNew, label: 'Visitantes únicos nuevos', conv: pct(p.visitorsNew, p.visitors) },
  ]

  /* Personas y no cargas (recargar no suma dos) desde que el servidor las anota. Para un
     período que empezó antes quedan las cargas de siempre, sobre los nuevos, y la nota dice
     desde cuándo. */
  const people = p.toSignupPeople ?? null
  if (people != null) {
    const guests = p.visitorsGuest ?? null
    stations.push({
      n: people, label: 'Clicks a anotarse', conv: pct(people, guests ?? p.visitors),
      note: guests != null && guests !== p.visitors ? `de los ${guests} que vieron la landing` : undefined,
    })
  } else {
    stations.push({
      n: p.toSignup, label: 'Clicks a anotarse', conv: pct(p.toSignup, p.visitorsNew),
      note: p.clicksSince ? `cuenta cargas · por persona desde el ${formatDay(p.clicksSince)}` : undefined,
    })
  }

  const typed = people != null && p.typedPeople != null ? p.typedPeople : null
  if (typed != null) stations.push({ n: typed, label: 'Escribieron en el formulario de registro', conv: pct(typed, people) })

  const split = p.signupsByButton != null
  const others = split ? p.signupsOther ?? 0 : 0
  if (split) {
    stations.push({ n: p.signupsByButton, label: 'Registros por el botón', conv: pct(p.signupsByButton, typed ?? people ?? p.toSignup) })
    if (others > 0)
      stations.push({ n: others, label: 'Registros por otro camino', note: p.signupsMarket > 0 ? `${p.signupsMarket} desde el Mercado` : undefined })
  } else if (typed != null) {
    /* Todos los registros debajo de los que escribieron viniendo del botón: un porcentaje ahí
       sería sobre otra gente. Va el número solo, y dice por qué. */
    stations.push({
      n: p.signups, label: 'Registros',
      note: `por cualquier camino${p.pathsSince ? ` · separados desde el ${formatDay(p.pathsSince)}` : ''}`,
    })
  } else {
    stations.push({ n: p.signups, label: 'Registros', conv: pct(p.signups, people ?? p.toSignup) })
  }

  /* De los que se registraron en el período —TODOS, por cualquier camino—, los que de verdad la
     usan. Un servidor viejo no manda el número, y entonces la estación no se dibuja. */
  if (p.signupsLoaded != null) {
    stations.push({
      n: p.signupsLoaded, label: 'Cargaron más de 20 cartas', conv: pct(p.signupsLoaded, p.signups),
      note: others > 0 ? `de los ${p.signups} registros` : undefined,
    })
  }
  return stations
}

/* Cómo se llama en el panel cada origen que manda el servidor (`SOURCES`, en
   backend/src/pulse.js). «Directo» incluye a WhatsApp, que no avisa de dónde viene el toque: el
   modal lo dice. */
export const SOURCE_NAMES = {
  directo: 'Directo',
  google: 'Google',
  buscador: 'Otro buscador',
  facebook: 'Facebook',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  twitter: 'X (Twitter)',
  telegram: 'Telegram',
  otro: 'Otro sitio',
}

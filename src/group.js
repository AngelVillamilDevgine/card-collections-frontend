/* EL GRUPO DE WHATSAPP, del lado del panel (2026-12-15).
 *
 * Angel armó un grupo para los que usan la app e invita de a uno, por WhatsApp, a quienes
 * dejaron su número en «Mi perfil»: «necesito darle un seguimiento a los usuarios que han
 * colocado sus datos para saber si están en el grupo (…) y aparte darme un botón en el listado
 * que sea Invitar (con el logo de wsp) y que rellene este template».
 *
 * Acá vive lo que se puede probar sin navegador: el texto de la invitación, el enlace que lo
 * abre ya escrito en el chat de esa persona, y en qué estado está cada cuenta. Viaja con el
 * panel, no con la app: lo importa sólo `Dashboard.jsx`.
 *
 * EL ENLACE DEL GRUPO NO ESTÁ ACÁ. Este repo es público y este archivo viaja en un pedazo que
 * baja cualquiera: llega del servidor, en el resumen del admin (`groupLink`), que lo saca de
 * su entorno. Lo ata `test/group.test.js`. */

/* El nombre para saludar. Sale del «Nombre» del perfil, que mucha gente tipea en el teléfono
   todo en minúscula o todo en mayúscula: ahí se lo acomoda («JUAN PABLO» → «Juan Pablo»), porque
   el mensaje sale a nombre de Angel. Quien lo escribió con sus propias mayúsculas («DeAndre»)
   sabe lo que hizo y no se toca. Sin ninguna letra no es un nombre. */
export function inviteName(firstName) {
  if (typeof firstName !== 'string') return ''
  const name = firstName.trim().replace(/\s+/g, ' ')
  if (!/\p{L}/u.test(name)) return ''
  const lower = name.toLocaleLowerCase('es')
  if (name !== lower && name !== name.toLocaleUpperCase('es')) return name
  return lower.replace(/(^|[\s'-])(\p{L})/gu, (_, before, letter) => before + letter.toLocaleUpperCase('es'))
}

/* EL TEXTO ES EL DE ANGEL, tal cual lo pasó. Lo único que cambia es el nombre —sin nombre
   saluda igual, sin dejar el hueco— y el enlace, que va solo en el último renglón: así
   WhatsApp lo muestra como un enlace que se toca. */
export function inviteText(firstName, link) {
  const name = inviteName(firstName)
  return `Hola${name ? ' ' + name : ''}, ¿cómo va? Soy Angel, el que hace cromeros.com.ar, la app donde llevás tu colección de cartas de Dragon Ball Z.

Te escribo porque dejaste tu WhatsApp en tu perfil. Armé un grupo para los que usamos la app: ahí avisamos novedades, podés pedir lo que te gustaría que tenga y nos cruzamos para cambiar repetidas por faltantes.

Si te copa, entrás por acá:
${link}`
}

/* El chat de esa persona con la invitación ya escrita: falta tocar «enviar», y se puede
   retocar antes. `digits` es el WhatsApp como se guarda: E.164 sin el «+». */
export const inviteHref = (digits, firstName, link) =>
  `https://wa.me/${digits}?text=${encodeURIComponent(inviteText(firstName, link))}`

/* EN QUÉ ESTÁ CADA CUENTA, una sola cuenta para la columna, el filtro y la ficha:
     member   ya está en el grupo (aunque no haya dejado su WhatsApp: Angel la conoce y la marca)
     invited  se le mandó la invitación y todavía no figura adentro
     pending  dejó su WhatsApp y nadie le escribió: es a quien hay que invitar
     none     no dejó su WhatsApp: no hay a dónde invitarla */
export function groupStatus(person) {
  if (person?.group?.member) return 'member'
  if (person?.group?.invited) return 'invited'
  return person?.profile?.whatsapp ? 'pending' : 'none'
}

/* Los estados que se pueden pedir en el filtro, en el orden en que se trabajan. */
export const GROUP_STATES = [
  { id: 'pending', label: 'Para invitar' },
  { id: 'invited', label: 'Invitados' },
  { id: 'member', label: 'En el grupo' },
]

/* Para ordenar por la columna: arriba, a quién falta escribirle. */
const RANK = { pending: 3, invited: 2, member: 1, none: 0 }
export const groupRank = (person) => RANK[groupStatus(person)]

/* «Invitar» se ofrece si hay enlace del grupo, hay un WhatsApp al que escribir y la persona
   todavía no está adentro. A una ya invitada se la puede volver a invitar. */
export const canInvite = (person, link) => !!link && !!person?.profile?.whatsapp && !person?.group?.member

/* Cómo queda una cuenta después de un cambio, para dibujarlo sin esperar al servidor. Es la
   misma regla de allá: lo que no viene no se toca, e invitar deja la fecha de hoy. */
export const applyGroupChange = (group, { invited, member }, today) => ({
  invited: invited === undefined ? group?.invited ?? null : invited ? today : null,
  member: member === undefined ? !!group?.member : member,
})

/* El día de este aparato, con la forma en que el servidor manda las fechas. */
export const localDay = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

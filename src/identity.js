/* CÓMO SE LLAMA UNA CUENTA Y QUÉ LETRAS LLEVA SU CÍRCULO (2026-12-09).
 *
 * Angel, mirando el desplegable de la cuenta de la barra de arriba: «cuando despliego el chip,
 * si tengo nombre cargado debería aparecer ahí». El nombre y el apellido son los de «Mi perfil»
 * y viajan en `/api/yo` sólo si están cargados; nada es obligatorio, así que las dos funciones
 * tienen que andar con todo, con una parte o con nada.
 *
 * Lo comparten el círculo de la barra de arriba, su desplegable y el pie de la barra lateral:
 * con una cuenta en cada lado, el mismo usuario podía ser «GR» arriba y «g» al costado. */
const words = (text) => (typeof text === 'string' ? text.trim().split(/\s+/).filter(Boolean) : [])
const nameWords = (account) => [...words(account?.firstName), ...words(account?.lastName)]
/* `[...palabra][0]` y no `palabra[0]`: una letra fuera del plano básico son dos unidades, y
   cortada por la mitad se dibuja como un cuadradito. */
const firstLetter = (word) => [...(word ?? '')][0] ?? ''

/* El nombre para mostrar, o '' si no cargó ninguno: quien llama decide qué va en su lugar. */
export const displayName = (account) => nameWords(account).join(' ')

/* Las letras del círculo: la primera del nombre y la primera de la última palabra («Gabriel
   Rivarola» es GR, «Juan Pablo Pérez» es JP). Con una sola palabra, una letra. Sin nombre, la
   primera del mail, que es lo que hubo siempre; y sin nada, un signo de pregunta. */
export function initialsOf(account) {
  const name = nameWords(account)
  const letters = name.length > 1
    ? firstLetter(name[0]) + firstLetter(name[name.length - 1])
    : firstLetter(name[0])
  return (letters || firstLetter(words(account?.username)[0]) || '?').toLocaleUpperCase('es')
}

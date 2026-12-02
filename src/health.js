/* CUÁNDO UNA COPIA DE SEGURIDAD ESTÁ VIEJA. Un solo lugar, y por eso este archivo existe.
 *
 * El umbral vivía escrito a mano adentro de `Dashboard.jsx`, que es el componente
 * perezoso del panel. Cuando el aviso salió también al encabezado de la app hubo que
 * elegir: copiarlo —y que los dos lados dijeran cosas distintas el día que alguien tocara
 * uno— o sacarlo a un módulo que importen los dos. Es exactamente la clase de duplicación
 * que este proyecto ya pagó con `numbersOf` y con la detección de la app instalada.
 *
 * Pesa treinta líneas y no arrastra nada, así que importarlo desde `App.jsx` no le saca al
 * panel su carga perezosa.
 *
 * LOS PLAZOS SON DISTINTOS A PROPÓSITO: el respaldo corre todos los días y la prueba de
 * restauración una vez por semana, así que «dos días sin copia» ya es una falla y «dos días
 * sin prueba» es lo normal. */

export const STALE_DAYS = {
  respaldo: 2,
  /* La copia FUERA del server (un bucket de R2), desde el 2026-12-02. Sube con el respaldo
     de cada noche, así que tiene su mismo plazo. Es la única que cubre perder el server. */
  respaldo_afuera: 2,
  restauracion: 10,
  despliegue: null, // no envejece: el último deploy puede ser de hace un mes y estar bien
}

/* `hace` viene en MINUTOS desde el servidor, a propósito: así el navegador no tiene que
   hacer cuentas con husos horarios, que en este proyecto ya costaron un bug. */
export const daysAgo = (minutes) => (minutes ?? 0) / 60 / 24

/* Sin entrada es lo PEOR, no lo mejor: que nunca se haya anotado una copia significa que el
   timer no corrió nunca, no que esté todo bien. */
export function isStale(entry, key) {
  const maxDays = STALE_DAYS[key]
  if (maxDays == null) return false
  return !entry || daysAgo(entry.hace) > maxDays
}

/* Cómo se dice cada una en voz alta. La clave es del servidor; esto es para la persona, así
   que va en castellano como todo lo que se lee. */
export const STALE_LABEL = {
  respaldo: 'la copia de la base',
  respaldo_afuera: 'la copia fuera del server',
  restauracion: 'la prueba de restauración',
  fotos: 'las fotos del Mercado',
}

/* LAS FOTOS DEL MERCADO NO ENVEJECEN: SE LLENAN (2026-12-02). El servidor corta las subidas
   cuando lo guardado llega a su techo —8 GB, por debajo de los 10 que entran gratis en el
   bucket— y manda en la salud cuánto va: `{ bytes, tope }`. El aviso tiene que salir ANTES
   del corte, o Angel se entera por un usuario que no pudo subir una foto: por eso avisa al
   80%, con tiempo para decidir si se limpia o se paga.

   Acá es al revés que con las copias: SIN entrada no es una falla. Es un servidor que todavía
   no manda el dato (el rato de un deploy), y no hay nada que revisar. */
export const STORAGE_WARN = 0.8
export function storageUse(entry) {
  const { bytes, tope } = entry?.valor ?? {}
  return typeof bytes === 'number' && tope > 0 ? bytes / tope : null
}
/* EL OTRO TECHO: cuántas fotos se subieron HOY, de las que el servidor deja por día (3000). Lo
   que cuida no es el espacio sino las operaciones del bucket, y un día normal son un puñado:
   si se acerca al tope, alguien está subiendo en loop. Avisa igual, al 80%. */
export function uploadsUse(entry) {
  const { subidas, topeSubidas } = entry?.valor ?? {}
  return typeof subidas === 'number' && topeSubidas > 0 ? subidas / topeSubidas : null
}
export const isStorageLow = (entry) =>
  (storageUse(entry) ?? 0) >= STORAGE_WARN || (uploadsUse(entry) ?? 0) >= STORAGE_WARN

/* Lo que el encabezado necesita saber: ¿hay algo que mirar? Devuelve las claves en falta,
   para que el aviso pueda decir cuál. */
export function whatIsStale(health) {
  if (!health) return []
  return [
    ...Object.keys(STALE_DAYS).filter((k) => STALE_DAYS[k] != null && isStale(health[k], k)),
    ...(isStorageLow(health.fotos) ? ['fotos'] : []),
  ]
}

/* La frase del aviso, ya armada: «la copia de la base» o «la copia de la base y la prueba de
   restauración». Sin esto, el botón decía «revisá respaldo y restauracion», que es la clave
   de la tabla y no una frase. */
export const staleText = (keys) =>
  keys.map((k) => STALE_LABEL[k] ?? k).join(' y ')

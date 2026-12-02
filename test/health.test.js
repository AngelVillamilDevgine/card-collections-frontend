/* El aviso de las copias: lo único que Angel pidió que le avise. `health.js` decide qué está
   viejo para el panel Y para el punto del botón «Panel», así que un plazo mal puesto acá deja
   las dos alarmas calladas a la vez. No tenía ningún test hasta que entró la copia de afuera
   (2026-12-02). */
import test from 'node:test'
import assert from 'node:assert/strict'
import { STALE_DAYS, isStale, whatIsStale, staleText, STORAGE_WARN, storageUse, uploadsUse, isStorageLow } from '../src/health.js'

const minutes = (days) => days * 24 * 60
const fresh = { hace: 30, valor: {} }

test('sin entrada es lo PEOR: que nunca se haya anotado es una falla, no un «todo bien»', () => {
  for (const key of ['respaldo', 'respaldo_afuera', 'restauracion']) {
    assert.equal(isStale(undefined, key), true, key)
    assert.equal(isStale(null, key), true, key)
  }
})

test('la copia de afuera envejece a los dos días, igual que la del server', () => {
  assert.equal(STALE_DAYS.respaldo_afuera, STALE_DAYS.respaldo)
  assert.equal(isStale({ hace: minutes(1.9) }, 'respaldo_afuera'), false)
  assert.equal(isStale({ hace: minutes(2.1) }, 'respaldo_afuera'), true)
})

test('la prueba de restauración es semanal: una semana sin correr no es una falla', () => {
  assert.equal(isStale({ hace: minutes(8) }, 'restauracion'), false)
  assert.equal(isStale({ hace: minutes(11) }, 'restauracion'), true)
})

test('el despliegue no envejece nunca, ni cuando falta', () => {
  assert.equal(isStale({ hace: minutes(90) }, 'despliegue'), false)
  assert.equal(isStale(undefined, 'despliegue'), false)
})

test('whatIsStale nombra sólo lo que falla, y sin salud no inventa nada', () => {
  assert.deepEqual(whatIsStale(undefined), [])
  assert.deepEqual(whatIsStale({ respaldo: fresh, respaldo_afuera: fresh, restauracion: fresh }), [])
  /* El caso que este renglón existe para cazar: la copia local sale bien todas las noches y la
     de afuera dejó de subir. Sin la clave nueva en STALE_DAYS, esto daba «todo bien». */
  assert.deepEqual(
    whatIsStale({ respaldo: fresh, respaldo_afuera: { hace: minutes(5) }, restauracion: fresh }),
    ['respaldo_afuera']
  )
  assert.deepEqual(whatIsStale({ respaldo: fresh, restauracion: fresh }), ['respaldo_afuera'])
})

test('el botón lo dice con palabras, no con la clave de la tabla', () => {
  assert.equal(staleText(['respaldo_afuera']), 'la copia fuera del server')
  assert.equal(staleText(['respaldo', 'respaldo_afuera']), 'la copia de la base y la copia fuera del server')
})

/* LAS FOTOS DEL MERCADO: el servidor corta las subidas al llegar a su techo, y el aviso tiene
   que salir antes. `{ bytes, tope }` viaja en la salud. */
const GB = 1024 ** 3
const photos = (bytes, tope = 8 * GB) => ({ valor: { bytes, tope }, hace: 0 })

test('el espacio de las fotos avisa al 80%, antes de que el servidor corte las subidas', () => {
  assert.equal(STORAGE_WARN, 0.8)
  assert.equal(isStorageLow(photos(6.3 * GB)), false)
  assert.equal(isStorageLow(photos(6.4 * GB)), true)
  assert.equal(isStorageLow(photos(8 * GB)), true)
  assert.equal(storageUse(photos(2 * GB)), 0.25)
  /* Pasado del techo no se recorta: el panel muestra el número de verdad. */
  assert.equal(storageUse(photos(9 * GB)), 1.125)
})

test('sin el dato de las fotos NO hay alarma: es un servidor que todavía no lo manda', () => {
  for (const entry of [undefined, null, {}, { valor: {} }, { valor: { bytes: 5 } }, { valor: { bytes: 5, tope: 0 } }]) {
    assert.equal(storageUse(entry), null)
    assert.equal(isStorageLow(entry), false)
  }
  assert.deepEqual(whatIsStale({ respaldo: fresh, respaldo_afuera: fresh, restauracion: fresh }), [])
})

test('el punto del botón «Panel» también se prende por el espacio, y lo dice con palabras', () => {
  const ok = { respaldo: fresh, respaldo_afuera: fresh, restauracion: fresh }
  assert.deepEqual(whatIsStale({ ...ok, fotos: photos(1 * GB) }), [])
  assert.deepEqual(whatIsStale({ ...ok, fotos: photos(7 * GB) }), ['fotos'])
  assert.deepEqual(whatIsStale({ ...ok, respaldo: { hace: minutes(5) }, fotos: photos(7 * GB) }), ['respaldo', 'fotos'])
  assert.equal(staleText(['fotos']), 'las fotos del Mercado')
})

test('las subidas de hoy también avisan al 80% de su tope, aunque sobre espacio', () => {
  const day = (subidas) => ({ valor: { bytes: 1 * GB, tope: 8 * GB, subidas, topeSubidas: 3000 }, hace: 0 })
  assert.equal(uploadsUse(day(1500)), 0.5)
  assert.equal(isStorageLow(day(12)), false, 'un día normal')
  assert.equal(isStorageLow(day(2399)), false)
  assert.equal(isStorageLow(day(2400)), true, 'alguien está subiendo en loop')
  assert.deepEqual(whatIsStale({ respaldo: fresh, respaldo_afuera: fresh, restauracion: fresh, fotos: day(3000) }), ['fotos'])
  /* Un servidor que todavía no manda las subidas no rompe nada: decide sólo el espacio. */
  assert.equal(uploadsUse(photos(1 * GB)), null)
  assert.equal(isStorageLow(photos(1 * GB)), false)
})

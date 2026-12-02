/* El aviso de las copias: lo único que Angel pidió que le avise. `health.js` decide qué está
   viejo para el panel Y para el punto del botón «Panel», así que un plazo mal puesto acá deja
   las dos alarmas calladas a la vez. No tenía ningún test hasta que entró la copia de afuera
   (2026-12-02). */
import test from 'node:test'
import assert from 'node:assert/strict'
import { STALE_DAYS, isStale, whatIsStale, staleText } from '../src/health.js'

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

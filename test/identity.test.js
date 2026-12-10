/* EL NOMBRE Y LAS LETRAS DEL CÍRCULO DE LA CUENTA (`identity.js`). Nada del perfil es
   obligatorio, así que cada función tiene que dar algo razonable con todo, con una parte y con
   nada: un círculo vacío o un «undefined» en el desplegable se ven en la barra de arriba de
   todas las pantallas. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { displayName, initialsOf } from '../src/identity.js'

test('el nombre para mostrar junta lo que haya, y sin nada es vacío', () => {
  assert.equal(displayName({ firstName: 'Gabriel', lastName: 'Rivarola' }), 'Gabriel Rivarola')
  assert.equal(displayName({ firstName: 'Gabriel' }), 'Gabriel')
  assert.equal(displayName({ lastName: 'Rivarola' }), 'Rivarola')
  assert.equal(displayName({ firstName: '  Juan   Pablo ', lastName: ' Pérez ' }), 'Juan Pablo Pérez')
  for (const nothing of [{}, { username: 'ana@ejemplo.com' }, { firstName: '', lastName: '   ' }, { firstName: null }, null, undefined])
    assert.equal(displayName(nothing), '', JSON.stringify(nothing))
})

test('las letras del círculo: la del nombre y la de la última palabra, en mayúscula', () => {
  assert.equal(initialsOf({ firstName: 'Gabriel', lastName: 'Rivarola', username: 'x@ejemplo.com' }), 'GR')
  assert.equal(initialsOf({ firstName: 'juan pablo', lastName: 'pérez' }), 'JP')
  assert.equal(initialsOf({ firstName: 'María de los Ángeles', lastName: 'García' }), 'MG')
  assert.equal(initialsOf({ firstName: 'Juan Pablo' }), 'JP')
  assert.equal(initialsOf({ firstName: 'ángel' }), 'Á')
  assert.equal(initialsOf({ lastName: 'Rivarola' }), 'R')
})

test('sin nombre, la primera letra del mail; y sin nada, un signo de pregunta', () => {
  assert.equal(initialsOf({ username: 'ana@ejemplo.com' }), 'A')
  assert.equal(initialsOf({ firstName: '', lastName: ' ', username: 'beto@ejemplo.com' }), 'B')
  for (const nothing of [{}, { username: '' }, { username: null }, null, undefined])
    assert.equal(initialsOf(nothing), '?', JSON.stringify(nothing))
})

test('una letra fuera del plano básico no se corta por la mitad', () => {
  assert.equal(initialsOf({ firstName: '𝒜na', lastName: '𝒵eta' }), '𝒜𝒵')
  assert.equal([...initialsOf({ username: '𝒜na' })].length, 1)
})

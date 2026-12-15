/* EL GRUPO DE WHATSAPP, del lado del panel (group.js).
 *
 * Angel invita de a uno, por WhatsApp, a quienes dejaron su número en «Mi perfil», y no quiere
 * escribirle dos veces a nadie. Lo que se ata acá:
 *   · el texto de la invitación es EL SUYO, con el nombre y el enlace en su lugar, y sin nombre
 *     no queda un hueco;
 *   · el enlace del grupo NO está escrito en este repo, que es público: llega del servidor;
 *   · el estado de cada cuenta (para invitar, invitada, en el grupo) es UNA función, que usan la
 *     columna, el filtro y la ficha;
 *   · y marcar cambia sólo lo que se pide, igual que en el servidor. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  inviteName, inviteText, inviteHref, groupStatus, groupRank, canInvite, applyGroupChange, localDay, GROUP_STATES,
} from '../src/group.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (file) => readFileSync(join(ROOT, 'src', file), 'utf8')
/* Un enlace con la forma de uno de verdad, inventado. */
const LINK = 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv'

test('la invitación es el texto de Angel, con el nombre y el enlace en su lugar', () => {
  assert.equal(inviteText('Gabriel', LINK),
    'Hola Gabriel, ¿cómo va? Soy Angel, el que hace cromeros.com.ar, la app donde llevás tu colección de cartas de Dragon Ball Z.\n' +
    '\n' +
    'Te escribo porque dejaste tu WhatsApp en tu perfil. Armé un grupo para los que usamos la app: ahí avisamos novedades, podés pedir lo que te gustaría que tenga y nos cruzamos para cambiar repetidas por faltantes.\n' +
    '\n' +
    'Si te copa, entrás por acá:\n' +
    LINK)
})

test('sin nombre saluda igual, sin dejar un hueco ni una palabra de más', () => {
  for (const none of ['', '   ', null, undefined, '123', '🙂']) {
    const text = inviteText(none, LINK)
    assert.ok(text.startsWith('Hola, ¿cómo va? Soy Angel, el que hace cromeros.com.ar'), JSON.stringify(none) + ' → ' + text.slice(0, 40))
    assert.doesNotMatch(text, /\{|undefined|null| {2}| ,/)
    assert.ok(text.endsWith('\n' + LINK))
  }
})

test('el nombre va como lo escribiría una persona, no como quedó tipeado en un teléfono', () => {
  for (const [typed, shown] of [
    ['gabriel', 'Gabriel'],
    ['JUAN PABLO', 'Juan Pablo'],
    ['  maría   josé ', 'María José'],
    ['ángel', 'Ángel'],
    ['ÑANDÚ', 'Ñandú'],
    /* Quien lo escribió con sus propias mayúsculas sabe lo que hizo: no se toca. */
    ['DeAndre', 'DeAndre'],
    ['Juan carlos', 'Juan carlos'],
    ['María José', 'María José'],
  ]) assert.equal(inviteName(typed), shown, JSON.stringify(typed))
  for (const none of ['', '   ', null, undefined, 7, '123', '🙂']) assert.equal(inviteName(none), '', JSON.stringify(none))
  assert.ok(inviteText('JUAN PABLO', LINK).startsWith('Hola Juan Pablo, ¿cómo va?'))
})

test('el enlace abre el chat de ESA persona con la invitación ya escrita', () => {
  const href = inviteHref('5493515550123', 'gabriel', LINK)
  const url = new URL(href)
  assert.equal(url.origin + url.pathname, 'https://wa.me/5493515550123')
  assert.equal(url.searchParams.get('text'), inviteText('gabriel', LINK), 'el texto llega entero, con sus saltos y sus tildes')
  assert.doesNotMatch(href, /[\s#]/, 'nada sin codificar: un salto de línea o un # cortarían el mensaje')
  assert.equal([...url.searchParams.keys()].join(), 'text')
})

const person = (whatsapp, group) => ({ usuario: 'ana@ejemplo.com', profile: { whatsapp, firstName: 'Ana' }, ...(group !== undefined && { group }) })

test('el estado de una cuenta respecto del grupo es una sola cuenta, para la columna, el filtro y la ficha', () => {
  assert.equal(groupStatus(person('5493515550123', { invited: null, member: false })), 'pending')
  assert.equal(groupStatus(person('5493515550123', { invited: '2026-12-15', member: false })), 'invited')
  assert.equal(groupStatus(person('5493515550123', { invited: '2026-12-15', member: true })), 'member', 'estar adentro le gana a haber sido invitada')
  assert.equal(groupStatus(person('5493515550123', { invited: null, member: true })), 'member')
  /* Sin WhatsApp no hay a dónde invitarla… */
  assert.equal(groupStatus(person('', { invited: null, member: false })), 'none')
  /* …pero puede estar en el grupo igual: Angel la conoce y la marca. */
  assert.equal(groupStatus(person('', { invited: null, member: true })), 'member')
  assert.equal(groupStatus({ usuario: 'x', profile: null }), 'none')
  /* Los tres estados del filtro, en el orden en que se trabajan: primero a quién falta escribirle. */
  assert.deepEqual(GROUP_STATES.map((s) => s.id), ['pending', 'invited', 'member'])
  assert.deepEqual(GROUP_STATES.map((s) => s.label), ['Para invitar', 'Invitados', 'En el grupo'])
  /* Y ordenando por la columna, arriba quedan los que falta invitar. */
  const rank = (whatsapp, group) => groupRank(person(whatsapp, group))
  assert.ok(rank('549351', { invited: null, member: false }) > rank('549351', { invited: '2026-12-15', member: false }))
  assert.ok(rank('549351', { invited: '2026-12-15', member: false }) > rank('549351', { invited: null, member: true }))
  assert.ok(rank('549351', { invited: null, member: true }) > rank('', { invited: null, member: false }))
})

test('«Invitar» se ofrece sólo si hay enlace, hay WhatsApp y todavía no está en el grupo', () => {
  assert.equal(canInvite(person('5493515550123', { invited: null, member: false }), LINK), true)
  assert.equal(canInvite(person('5493515550123', { invited: '2026-12-15', member: false }), LINK), true, 'se puede volver a invitar')
  assert.equal(canInvite(person('5493515550123', { invited: null, member: true }), LINK), false)
  assert.equal(canInvite(person('', { invited: null, member: false }), LINK), false)
  assert.equal(canInvite(person('5493515550123', { invited: null, member: false }), null), false, 'sin el enlace del servidor no hay invitación que armar')
  assert.equal(canInvite(person('5493515550123', { invited: null, member: false }), undefined), false)
})

test('marcar cambia sólo lo que se pide, igual que el servidor', () => {
  const today = '2026-12-15'
  assert.deepEqual(applyGroupChange({ invited: null, member: false }, { invited: true }, today), { invited: today, member: false })
  assert.deepEqual(applyGroupChange({ invited: '2026-12-01', member: false }, { member: true }, today), { invited: '2026-12-01', member: true })
  assert.deepEqual(applyGroupChange({ invited: '2026-12-01', member: true }, { invited: false }, today), { invited: null, member: true })
  assert.deepEqual(applyGroupChange({ invited: '2026-12-01', member: true }, { member: false }, today), { invited: '2026-12-01', member: false })
  assert.deepEqual(applyGroupChange({ invited: '2026-12-01', member: false }, { invited: true }, today), { invited: today, member: false }, 'volver a invitar deja la fecha de hoy')
  assert.deepEqual(applyGroupChange(undefined, { member: true }, today), { invited: null, member: true })
  /* El día es el de ESTE aparato, como lo va a contestar el servidor para Argentina. */
  assert.equal(localDay(new Date(2026, 11, 5, 23, 30)), '2026-12-05')
  assert.equal(localDay(new Date(2027, 0, 1, 0, 5)), '2027-01-01')
})

/* ---------------------------------------------------------------- lo que no se puede importar */

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  if (name === 'node_modules' || name === 'dist' || name === '.git') return []
  return statSync(path).isDirectory() ? walk(path) : [path]
})

test('el enlace del grupo NO está escrito en este repo: llega del servidor', () => {
  /* Este repo es público y lo que hay en `src/` viaja en un pedazo que baja cualquiera: un
     enlace de invitación escrito acá es la puerta del grupo abierta. El único que hay es el
     inventado de este archivo. */
  const found = walk(ROOT)
    .filter((path) => /\.(jsx?|mjs|html|json|css|md|txt|webmanifest)$/.test(path) && !path.endsWith(join('test', 'group.test.js')))
    .filter((path) => /chat\.whatsapp\.com\/[A-Za-z0-9]{6,}/.test(readFileSync(path, 'utf8')))
    .map((path) => path.slice(ROOT.length))
  assert.deepEqual(found, [])
  assert.match(read('Dashboard.jsx'), /d\.groupLink/, 'el panel lo toma del resumen')
})

test('group.js viaja con el panel, no con la app', () => {
  const importers = readdirSync(join(ROOT, 'src')).filter((f) => /\.jsx?$/.test(f) && /from '\.\/group'/.test(read(f)))
  assert.deepEqual(importers, ['Dashboard.jsx'])
})

test('la marca se anota en la cuenta que se pide, y el pedido sobrevive a que se abra WhatsApp', async () => {
  globalThis.window = { matchMedia: () => ({ matches: false }) }
  globalThis.localStorage = { getItem: () => 'test-token', setItem() {}, removeItem() {} }
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(JSON.stringify({ usuario: 'ana@ejemplo.com', group: { invited: '2026-12-15', member: false } }),
      { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const { setGroupState } = await import('../src/api.js')
  const reply = await setGroupState('ana@ejemplo.com', { invited: true })
  assert.deepEqual(reply.group, { invited: '2026-12-15', member: false })
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /\/admin\/group$/)
  assert.equal(calls[0].options.method, 'POST')
  assert.deepEqual(JSON.parse(calls[0].options.body), { usuario: 'ana@ejemplo.com', invited: true }, 'sólo viaja la marca que cambia')
  /* Tocar «Invitar» en el teléfono saca la página de adelante en el mismo instante. */
  assert.equal(calls[0].options.keepalive, true)
})

test('en el panel: la invitación es un enlace que abre WhatsApp aparte, y las marcas viven donde vive el resumen', () => {
  const src = read('Dashboard.jsx')
  /* Un `<a>` de verdad y no un `window.open`: en el teléfono abre la app de WhatsApp, y un
     bloqueador de ventanas no lo frena. */
  const link = src.match(/<a className=\{className\} href=\{inviteHref\([^)]*\)\}[^>]*>/)?.[0]
  assert.ok(link, 'el enlace de invitar')
  assert.match(link, /target="_blank"/)
  assert.match(link, /rel="noopener noreferrer"/)
  /* El cambio se guarda en el estado del PANEL, no en el de la pantalla de cuentas: esa
     pantalla se desmonta al volver a los números, y con las marcas adentro una cuenta ya
     invitada volvía a ofrecer «Invitar». */
  const dashboard = src.slice(src.indexOf('export default function Dashboard'), src.indexOf('function ButtonsPage'))
  assert.match(dashboard, /const patchPerson = /)
  assert.match(dashboard, /setSummary\(/)
  assert.match(dashboard, /<UsersPage [^>]*onPatchPerson=\{patchPerson\}/)
  /* Y con un servidor que todavía no sabe del grupo no se dibuja nada de esto. */
  assert.match(src, /'groupLink' in d/)
  /* La celda de la lista NO se llama `group`: `.stats .group` ya es el bloque de barras del
     panel (una caja flexible), y con ese nombre la celda dejaba de ser una celda de tabla —la
     pastilla salía estirada y la raya del renglón, cortada—. Se vio en la captura, no en el build. */
  assert.match(src, /<td className="left wa-cell">/)
  assert.doesNotMatch(src, /<t[dh] className="[^"]*\bgroup\b/)
  assert.match(read('dashboard.css'), /\.stats table\.people td\.wa-cell \{/)
})

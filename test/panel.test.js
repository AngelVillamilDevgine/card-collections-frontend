/* EL PORCENTAJE DEL PANEL ES EL MISMO QUE VE CADA PERSONA EN SU ENCABEZADO.

   Angel, 2026-12-09: «si alguien tiene toda la numeración tiene 100%, las únicas de leyenda son
   aparte, y no suman al porcentaje». La app ya lo hacía; el panel dividía por todo lo que hay
   para marcar —con los manuales, las únicas y las limitadas adentro— y el servidor las sumaba
   al numerador, así que el mismo álbum daba dos porcentajes.

   Son dos piezas y las dos fallan calladas: cuánto mide cada colección (`panelCollections`,
   contra los catálogos de verdad) y que al servidor le llegue qué va aparte (`fetchAdminSummary`,
   con un `fetch` falso). Lo que hace el servidor con eso lo prueba el backend. */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { COLLECTIONS, withVariants, panelCollections, albumTally, countsInTally } from '../src/collections.js'

globalThis.window = { matchMedia: () => ({ matches: false }) }
globalThis.localStorage = { getItem: () => 'test-token', setItem() {}, removeItem() {} }
const { fetchAdminSummary } = await import('../src/api.js')

/* Los catálogos con la misma forma en que los deja `loadCatalogs`. */
const catalogs = {}
for (const c of COLLECTIONS) {
  const raw = JSON.parse(fs.readFileSync(new URL(`../public/${c.file}`, import.meta.url), 'utf8'))
  catalogs[c.id] = { ...raw, expansiones: raw.expansiones.map((e) => withVariants(e, raw)) }
}

test('el panel divide por los huecos que CUENTAN, y sabe qué expansiones van aparte', () => {
  const panel = panelCollections(catalogs)
  assert.deepEqual(panel.map((c) => [c.id, c.name, c.total, c.uncountedIds]), [
    ['cromeros', 'Cromeros', 1949, ['manuales']],
    ['leyenda', 'Leyenda', 1225, ['ley-unicas']],
    ['serie-dorada', 'Serie Dorada', 232, []],
    ['daima', 'Daima', 207, ['dai-limitadas']],
  ])
  /* El denominador es el del encabezado de la app: una sola cuenta de «qué es el álbum». */
  for (const c of panel) assert.equal(c.total, albumTally(catalogs[c.id].expansiones, {}).total, c.id)
})

test('lo que va aparte sigue entre los prefijos de su colección: si no, el panel lo llama «catálogo viejo»', () => {
  for (const c of panelCollections(catalogs)) {
    assert.deepEqual(c.expansionIds, catalogs[c.id].expansiones.map((e) => e.id), c.id)
    for (const id of c.uncountedIds) assert.ok(c.expansionIds.includes(id), id)
    assert.deepEqual(c.uncountedIds, catalogs[c.id].expansiones.filter((e) => !countsInTally(e)).map((e) => e.id))
  }
})

test('una colección que no cargó no se inventa', () => {
  assert.deepEqual(panelCollections({ cromeros: catalogs.cromeros, leyenda: null }).map((c) => c.id), ['cromeros'])
  assert.deepEqual(panelCollections(null), [])
})

test('al servidor le llega qué expansiones no cuentan, y sin ninguna no se manda nada de más', async () => {
  const original = globalThis.fetch
  const urls = []
  globalThis.fetch = async (url) => {
    urls.push(new URL(url))
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  try {
    await fetchAdminSummary({ leyenda: ['ley-6', 'ley-unicas'] }, ['ley-unicas'])
    await fetchAdminSummary({ 'serie-dorada': ['dor-1'] }, [])
    await fetchAdminSummary({ 'serie-dorada': ['dor-1'] })
    await fetchAdminSummary(null, ['ley-unicas'])
  } finally { globalThis.fetch = original }
  assert.equal(urls[0].pathname.endsWith('/admin/resumen'), true)
  assert.deepEqual(JSON.parse(urls[0].searchParams.get('cols')), { leyenda: ['ley-6', 'ley-unicas'] })
  assert.deepEqual(JSON.parse(urls[0].searchParams.get('aparte')), ['ley-unicas'])
  assert.equal(urls[1].searchParams.has('aparte'), false)
  assert.equal(urls[2].searchParams.has('aparte'), false)
  /* Sin colecciones no hay nada que partir ni que apartar. */
  assert.equal(urls[3].searchParams.has('cols') || urls[3].searchParams.has('aparte'), false)
})

test('de punta a punta: lo que arma `panelCollections` es lo que viaja', async () => {
  const original = globalThis.fetch
  let asked
  globalThis.fetch = async (url) => {
    asked = new URL(url)
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const panel = panelCollections(catalogs)
  try {
    /* Lo mismo que hace `Dashboard.jsx` al abrirse. */
    await fetchAdminSummary(Object.fromEntries(panel.map((c) => [c.id, c.expansionIds])), panel.flatMap((c) => c.uncountedIds))
  } finally { globalThis.fetch = original }
  assert.deepEqual(JSON.parse(asked.searchParams.get('aparte')), ['manuales', 'ley-unicas', 'dai-limitadas'])
  const cols = JSON.parse(asked.searchParams.get('cols'))
  assert.ok(cols.leyenda.includes('ley-unicas') && cols.cromeros.includes('manuales') && cols.daima.includes('dai-limitadas'))
  /* El servidor acepta hasta 200 prefijos por pedido: que el catálogo no se pase. */
  assert.ok(Object.values(cols).flat().length <= 200)
})

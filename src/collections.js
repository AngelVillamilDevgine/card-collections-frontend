/* Las colecciones que la app sabe mostrar.
 *
 * Son DOS ÁLBUMES DISTINTOS y no dos vistas del mismo. Leyenda la hace Flash Gondor, no
 * Cromeros, y aunque reimprime las mismas cartas, agrupa los números en tramos distintos
 * (Expansión 5 es 544-679 en Cromeros y 551-726 en Leyenda). Angel lo pidió explícito:
 * «no compares con cromeros a las leyenda en lo posible». Así que no hay mapeo, ni
 * números equivalentes, ni un contador que sume las dos.
 *
 * Cada una es un archivo de catálogo propio en `public/data/`, que se lee en caliente.
 * Agregar una tercera es agregar un renglón acá y un json — nada más.
 */

export const COLLECTIONS = [
  { id: 'cromeros', name: 'Cromeros', file: 'data/expansiones.json' },
  { id: 'leyenda', name: 'Leyenda', file: 'data/leyenda.json' },
  /* `shortName` es el rótulo del selector cuando hay CUATRO píldoras en un teléfono: «Serie
     Dorada» entera no entra en un cuarto del riel (ver `.album-switch.many`). En todo lo demás
     —la barra lateral, el Mercado, el panel, la pantalla de entrada— va el nombre completo. */
  { id: 'serie-dorada', name: 'Serie Dorada', shortName: 'Dorada', file: 'data/serie-dorada.json' },
  /* Dragon Ball Daima, de Panini (2026). Sin estado y con variantes, como Leyenda. */
  { id: 'daima', name: 'Daima', file: 'data/daima.json' },
]

export const DEFAULT_COLLECTION = 'cromeros'

/* Los álbumes, en prosa, para la bajada de la pantalla de entrada. Sale de la lista de
   arriba y no está escrito a mano porque ahí decía «Cartas Cromeros · 2007–2008» y quedó
   sin cambiar el día que entró Leyenda —que la hace Flash Gondor y es de 2025-2026—: o
   sea que lo primero que leía alguien que llegaba era el nombre de la mitad de la app. El
   encabezado de adentro no tiene el problema porque su subtítulo se fue y lo reemplazó el
   selector, que dice lo mismo y además sirve para algo. */
export function albumNames() {
  const names = COLLECTIONS.map((c) => c.name)
  if (names.length < 2) return names.join('')
  return names.slice(0, -1).join(', ') + ' y ' + names.at(-1)
}

/* Qué álbum estás mirando es una preferencia de ESTE aparato, igual que qué expansiones
   dejaste plegadas: la compu y el celular se acuerdan cada uno del suyo. Por eso va en
   `localStorage` y no en la cuenta.

   Y NO va en el hash. El hash es de `#panel`, y ahí el argumento es que Atrás tiene que
   cerrar lo que tapa la pantalla. Cambiar de álbum no tapa nada, y Atrás deshaciendo cada
   cambio dejaría una pila de entradas invisibles. */
const STORAGE_KEY = 'dbz-cromeros-coleccion'

export function readCollection() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (COLLECTIONS.some((c) => c.id === stored)) return stored
  } catch { /* modo privado */ }
  return DEFAULT_COLLECTION
}

export function rememberCollection(id) {
  try { localStorage.setItem(STORAGE_KEY, id) } catch { /* modo privado */ }
}

/* CUÁLES COLECCIONES SE VEN. Es una preferencia de ESTE aparato, como qué álbum mirás, y por eso
   va en `localStorage` y no en la cuenta. Se guardan las OCULTAS y no las visibles: así una
   colección nueva que se agregue al catálogo aparece sola, en vez de quedar escondida hasta que
   alguien la tilde. Ocultar no borra nada: las cartas siguen en la cuenta, y el pie y el panel
   siguen contando contra TODOS los catálogos. */
const HIDDEN_KEY = 'dbz-cromeros-colecciones-ocultas'

export function readHiddenCollections() {
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : []
  } catch { return [] }
}

export function rememberHiddenCollections(ids) {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids)) } catch { /* modo privado */ }
}

/* Las que se muestran: todas menos las ocultas, y NUNCA ninguna — si por un valor guardado viejo
   o a mano quedaran todas ocultas, se muestran todas, que es mejor que una app sin álbum. */
export function visibleCollections(all, hidden) {
  const shown = all.filter((c) => !hidden.includes(c.id))
  return shown.length ? shown : all
}

/* LAS VARIANTES VAN POR GRUPO DE CARTAS, no por expansión, y esto es el corazón del
 * diseño — la primera versión lo tuvo mal y el bug se veía en la pantalla.
 *
 * Decía: «esta expansión tiene estas doce variantes», y entonces las 176 cartas de
 * Personajes ofrecían las doce. Angel lo vio en dos minutos: «la 1069 no tiene variantes,
 * yo no te pasé nada, y vos estás suponiendo que tiene un montón», y después «en la 957
 * la app tiene muchas más variantes de las que corresponde». **Lo normal es que sólo
 * algunas cartas tengan**: de las 176 del mazo inicial, 48.
 *
 * Y no alcanza con una lista de cartas por expansión, porque EL VOCABULARIO CAMBIA
 * ADENTRO DE LA MISMA EXPANSIÓN. Las 36 cartas de «Metalizadas» se parten en dos bloques
 * de 18: uno sale en violeta y verde, el otro en azul viento y cyan, y ninguna carta sale
 * en los cuatro. Angel cortó la discusión de raz: «está diferenciado porque son diferentes
 * las variantes que vienen en la caja y en los sobres, estás buscando normalizar algo no
 * normalizado». Así que el grupo ES el dato, y se copia de la planilla tal cual.
 *
 * Una carta puede estar en más de un grupo — en la 4ta, los colores y el glitter son dos
 * planillas distintas — y ahí sus variantes son la unión. Una expansión con `variantes`
 * sueltas y sin grupos se lee como «todas sus cartas, estas variantes»; sin ninguna de
 * las dos no tiene variantes, que es todo Cromeros. */
/* La común va siempre primera, en el diálogo y en los casilleros; el resto conserva el orden
   del catálogo (estable), que es el de la planilla y no el alfabético. */
const commonFirst = (list) => [...list.filter((v) => v.id === 'com'), ...list.filter((v) => v.id !== 'com')]

export function withVariants(e, raw) {
  /* El COLOR de cada acabado («la columna de Naranja va naranja», en la planilla) vive
     UNA sola vez en el registro `acabados` del catálogo y se pega acá, en vez de
     repetirse en cada declaración de grupo: las declaraciones ya se repiten por grupo y
     así fue como el nombre de `vcl` divergió una vez. Un acabado sin color en el
     registro queda sin color y se dibuja sin teñir — Glitter u Holográfica no SON un
     color, y un catálogo viejo en caché tampoco trae el registro. */
  /* Lo mismo vale para la FOTO (`fotos`, id → imagen): el APK del tracker trae un ícono por
     cada acabado con dibujo, y se muestra al elegir la variante y en la tabla de acabados.
     Los colores lisos no tienen foto, y un acabado sin ninguna de las dos se dibuja con sus
     letras. Va por id y en el registro, no repetida por grupo, por la misma razón que el color. */
  const colorOf = (v) => {
    const color = raw.acabados?.[v.id]
    const foto = raw.fotos?.[v.id]
    if ((!color || v.color) && (!foto || v.foto)) return v
    return { ...v, ...(color && !v.color ? { color } : {}), ...(foto && !v.foto ? { foto } : {}) }
  }
  const groups = (e.grupos ?? []).map((g) => ({
    variantes: (g.variantes ?? []).map(colorOf),
    cartas: new Set(g.cartas ?? []),
  }))
  const looseVariants = (e.variantes ?? raw.variantes ?? []).map(colorOf)

  /* Todas las declaradas de la expansión, en orden y sin repetir. Es lo que se recorre
     para DIBUJAR los casilleros que ya tenés, y por eso es la unión y no lo de cada
     carta: una fila guardada se muestra siempre, aunque el catálogo haya dejado de creer
     que esa carta puede tenerla. Esconder algo que el usuario cargó sería peor que
     mostrar de más, y es el mismo criterio que `pointsToASlot`. */
  const byId = new Map()
  for (const v of looseVariants) byId.set(v.id, v)
  for (const g of groups) for (const v of g.variantes) if (!byId.has(v.id)) byId.set(v.id, v)

  return { ...e, cardNumbers: numbersOf(e), grupos: groups, looseVariants, variantes: commonFirst([...byId.values()]) }
}

/* LA TABLA DE ACABADOS: cada acabado que declara el catálogo, una sola vez, con cómo se ve
 * (foto, color o sus letras) y cuántas cartas lo tienen. Sale de lo que ya está cargado —no hay
 * una lista aparte que se pueda desincronizar— y sirve para reconocer el de la carta que
 * tenés en la mano. El nombre es el MÁS USADO: el mismo acabado se llama «Verde manzana» en las
 * ocho especiales de caja y «Verde claro» en el resto, y la tabla dice el general.
 * Orden: primero los que tienen dibujo, después los colores, después los que sólo tienen
 * letras; adentro de cada tramo, por nombre. */
export function finishGuide(expansions) {
  const byId = new Map()
  const touch = (v, exp, numbers) => {
    let f = byId.get(v.id)
    if (!f) {
      f = { id: v.id, corto: v.corto, color: null, foto: null, cartas: new Set(), expansiones: new Set(), nombres: new Map() }
      byId.set(v.id, f)
    }
    f.color ??= v.color ?? null
    f.foto ??= v.foto ?? null
    let fresh = 0
    for (const n of numbers) {
      const k = `${exp.id}:${n}`
      if (!f.cartas.has(k)) { f.cartas.add(k); fresh++ }
    }
    f.expansiones.add(exp.nombre)
    f.nombres.set(v.nombre, (f.nombres.get(v.nombre) ?? 0) + fresh)
  }
  for (const exp of expansions ?? []) {
    for (const g of exp.grupos ?? []) for (const v of g.variantes ?? []) touch(v, exp, g.cartas)
    for (const v of exp.looseVariants ?? []) touch(v, exp, exp.cardNumbers ?? numbersOf(exp))
  }
  const rank = (f) => (f.foto ? 0 : f.color ? 1 : 2)
  return [...byId.values()]
    .map((f) => ({
      id: f.id,
      corto: f.corto,
      color: f.color,
      foto: f.foto,
      nombre: [...f.nombres].sort((a, b) => b[1] - a[1])[0][0],
      cartas: f.cartas.size,
      expansiones: [...f.expansiones],
    }))
    .sort((a, b) => rank(a) - rank(b) || a.nombre.localeCompare(b.nombre, 'es'))
}

/* Las variantes que ESTA carta puede tener: lo que decide si se pregunta y qué se ofrece.
   Distinto de `exp.variantes`, que es todo lo declarado en la expansión y sirve para
   dibujar. Vacío quiere decir «esta carta no tiene variantes», y es el caso normal. */
export function variantsFor(exp, n) {
  if (!exp) return []
  if (!exp.grupos?.length) return commonFirst(exp.looseVariants ?? exp.variantes ?? [])
  const byId = new Map()
  for (const g of exp.grupos) {
    if (!g.cartas.has(n)) continue
    for (const v of g.variantes) if (!byId.has(v.id)) byId.set(v.id, v)
  }
  /* Las sueltas, si las hay, valen para todas las cartas de la expansión. */
  for (const v of exp.looseVariants ?? []) if (!byId.has(v.id)) byId.set(v.id, v)
  return commonFirst([...byId.values()])
}

/* LA CLAVE DE UN CASILLERO, y acá está todo el diseño de las variantes.

   Una variante NO es una columna nueva ni un campo nuevo: es un SUFIJO en el id de la
   expansión. La 551 mate es `ley-5:551` y la 551 estrellada es `ley-5-e:551`. Son dos
   filas en la base, con la forma de clave que el servidor ya valida, así que no hay ni
   un ALTER, ni una migración, ni una sola fila que tocar.

   Y por eso el id de la variante va corto: entra en los 34 caracteres que `isValidCardKey`
   acepta antes de los dos puntos. Hay un test que lo obliga (`leyenda.test.js`). */
export const slotKey = (expId, n, variantId) => `${expId}${variantId ? `-${variantId}` : ''}:${n}`

/* QUÉ VARIANTES OFRECIDAS LE FALTAN A UN HUECO. Es UNA sola pregunta con dos lectores
   —la lista «Me faltan variantes» del exportar y el filtro «Faltan variantes» de las
   colecciones sin condición— y por eso vive acá y no en los dos: con la cuenta copiada,
   el chip y el diálogo divergirían solos, que es exactamente como se desincronizó
   `numbersOf`. Una carta de la que no tenés NINGÚN casillero no cuenta: ésa te falta
   entera y va en «Me faltan», no acá — los dos conjuntos no se pisan. */
export function missingVariantsOf(exp, n, quantities, drawable) {
  const cardVariants = variantsFor(exp, n)
  if (!cardVariants.length) return []
  /* «Tenés algo» se decide con los MISMOS casilleros que dibuja la app —las dibujables,
     que incluyen sufijos que el catálogo ya no declara—, no con base + declaradas. Lo
     encontró la revisión: una fila vieja con `hgl` como única tenida es un hueco que
     `summary` pinta como tenido, y mirando sólo las declaradas acá parecía vacío, así
     que era invisible para las DOS preguntas de intercambio a la vez — ni «me falta»
     (algo tenés) ni «me faltan variantes». Lo que falta sí se filtra sobre las
     DECLARADAS, que son lo que el catálogo ofrece. */
  const slots = slotsOf(exp, n, drawable ?? exp.variantes ?? cardVariants, quantities)
  if (!slots.some((s) => (quantities[s.cardKey] ?? 0) > 0)) return []
  return cardVariants.filter((v) => !((quantities[slotKey(exp.id, n, v.id)] ?? 0) > 0))
}

/* CÓMO SE LLAMA UNA CARTA, y no es sólo su número.
 *
 * En Leyenda hay dos expansiones que repiten números de otra: `ley-f` va de 504 a 513 y
 * `ley-4` de 385 a 550, así que 504 existe dos veces; `ley-unicas` va de 1 a 9 y
 * `ley-inicial` de 1 a 176, otras nueve. Son 19 huecos con dos cartas distintas cada uno,
 * y lo que las separa es el prefijo impreso: `F504` contra `504`.
 *
 * Existía sólo en el texto que se comparte. En la grilla y en el diálogo el número salía
 * pelado, así que el lector de pantalla decía «Carta 504» dos veces y el diálogo se
 * titulaba «Carta 1» para la Leyenda 1 y para la 1 del mazo inicial. Mirando la pantalla
 * la banda de la expansión te lo dice; hablado y en el título del diálogo, no había nada.
 *
 * Y desde el 2026-10-29 Cromeros tiene lo mismo: las «Cartas Especiales» repiten los
 * números 504 a 513 de Expansión 4 y van con `sufijo` — `504E` contra `504`, con la
 * letra ATRÁS porque así las nombra Angel. Desde el 2026-12-11 son trece: se suman las
 * tres de Expansión 1 que salieron con el título equivocado (103E, 109E y 124E). Prefijo
 * o sufijo es dato del catálogo; acá sólo se pegan. */
export const cardLabel = (exp, n) => `${exp?.prefijo ?? ''}${n}${exp?.sufijo ?? ''}`

/* CÓMO SE NOMBRA UNA CARTA SUELTA, en una frase y lejos de su banda: «Carta 1355», «Carta F504»,
   «Carta 109E», y con su fondo si es una variante («Carta 1088 Azul»). Un rótulo que ya es una
   palabra no lleva «Carta» adelante: «Manual 3», «Leyenda 4».
   Es el primer tramo del título de una publicación (`cardTitle`, en `listing.js`) y el renglón
   del aviso de «se vende una carta que te falta»: una sola respuesta para los dos. */
export const cardName = (exp, n, variant = null) => {
  const label = cardLabel(exp, n)
  const card = /^\p{L}{2,}/u.test(label) ? label : `Carta ${label}`
  return variant ? `${card} ${variant.nombre}` : card
}

/* AGREGAR POR NÚMERO: a qué expansión pertenece un número TIPEADO, sin más contexto que
 * lo escrito. Lo usa el botón «Agregar por número» del encabezado.
 *
 * Sin sufijo, sólo buscan las expansiones SIN prefijo ni sufijo — la corrida de verdad.
 * Es la regla de `cardLabel` mirada al revés: el prefijo y el sufijo existen para cuando
 * el número se lee FUERA de contexto, y un número tipeado en un campo es exactamente eso.
 * Si entraran las otras, «504» serían dos cartas (la común y la 504E) y «1» tres (la 1,
 * la Leyenda 1 y el Manual 1), y la ganadora la elegiría el orden del catálogo, en
 * silencio. Con sufijo («504E») gana la expansión que declara ESA letra, sin importar
 * mayúsculas: así los diez huecos de las Especiales también se piden por teclado.
 *
 * `cardNumbers` cuando el catálogo ya pasó por `withVariants` (la app), `numbersOf` si
 * no (un json crudo en un test). */
export function expansionForNumber(catalog, n, suffix = null) {
  const wanted = suffix ? suffix.toUpperCase() : null
  for (const exp of catalog ?? []) {
    if (wanted ? (exp.sufijo ?? '').toUpperCase() !== wanted : (exp.prefijo || exp.sufijo)) continue
    if ((exp.cardNumbers ?? numbersOf(exp)).includes(n)) return exp
  }
  return null
}

/* ---------------------------------- carga masiva ---------------------------------- */

/* Lee lo que escribe una persona cuando enumera cartas: «5, 17, 20-22», «1 a 10 y 15»,
   «20 al 25», «504e». No es un lenguaje: es tolerar las formas en que alguien lo escribiría
   sin pensar. Devuelve { items: [{from, to, suffix}] } o { error } con una frase que dice
   qué escribir. Vacío es una lista vacía, no un error: la lista de excepciones es opcional. */
export function parseNumberList(text) {
  const clean = String(text ?? '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+(?:al?|hasta)\s+/g, '-')
  const tokens = clean.split(/[\s,;]+/).filter((t) => t && t !== 'y')
  /* «Ninguna», «nada», «no»: quien no entiende que el campo es opcional lo llena con lo que
     le parece natural. Es lo mismo que dejarlo vacío. */
  if (tokens.length && tokens.every((t) => ['ninguna', 'ninguno', 'nada', 'no', 'sin', '-'].includes(t))) return { items: [] }
  const items = []
  for (const token of tokens) {
    const range = /^(\d{1,5})-(\d{1,5})$/.exec(token)
    const single = /^(\d{1,5})([a-z])?$/.exec(token)
    if (range) {
      const a = Number(range[1])
      const b = Number(range[2])
      items.push({ from: Math.min(a, b), to: Math.max(a, b), suffix: null })
    } else if (single) {
      items.push({ from: Number(single[1]), to: Number(single[1]), suffix: single[2] ?? null })
    } else {
      return { items: [], error: `No entendí «${token.slice(0, 20)}». Escribí sólo números separados por coma, por ejemplo: 5, 17, 20-22.` }
    }
  }
  return { items }
}

/* LOS TRAMOS de una lista de números: [103, 109, 124, 504, …, 513] son [[103, 103], [109, 109],
   [124, 124], [504, 513]]. Una corrida de verdad es UN tramo. */
export function numberRuns(numbers) {
  const runs = []
  for (const n of numbers) {
    const last = runs.at(-1)
    if (last && n === last[1] + 1) last[1] = n
    else runs.push([n, n])
  }
  return runs
}

/* «1–129», «Manual 1–Manual 10»: de qué carta a qué carta va una expansión, con el mismo
   rótulo que usa todo lo demás.
   UNA EXPANSIÓN SALTEADA DICE SUS TRAMOS. Las Cartas Especiales son, desde el 2026-12-11, la
   103, la 109, la 124 y de la 504 a la 513: «103E, 109E, 124E, 504E–513E». «103E–513E»
   prometería cuatrocientas cartas donde hay trece. */
export function expansionRangeText(exp) {
  const numbers = exp.cardNumbers ?? numbersOf(exp)
  return numberRuns(numbers)
    .map(([from, to]) => (from === to ? cardLabel(exp, from) : `${cardLabel(exp, from)}–${cardLabel(exp, to)}`))
    .join(', ')
}

/* EL RANGO QUE MUESTRA LA BANDA, sin prefijo ni sufijo: ahí el contexto es el nombre de la
   expansión, que está al lado, y con prefijo no entra (está medido, ver la banda en App.jsx).
   Una corrida es «504–513», como siempre. Una expansión SALTEADA es «103 … 513»: de dónde a
   dónde va, y que no es todo lo del medio. La lista entera («103, 109, 124, 504–513») no
   entra en la banda de un teléfono; cuántas son lo dice la cuenta de al lado, y cuáles, las
   cartas. */
export function bandRangeText(exp) {
  const numbers = exp.cardNumbers ?? numbersOf(exp)
  if (!numbers.length) return ''
  return `${numbers[0]}${numberRuns(numbers).length > 1 ? ' … ' : '–'}${numbers.at(-1)}`
}

/* QUÉ CARTAS ALCANZA UNA CARGA MASIVA. `spec` es lo que eligió la persona:
 *   { scope: 'expansion', expansionId }       una expansión entera
 *   { scope: 'range', from, to }              un tramo de números pelados (1 a 1936 en Cromeros;
 *                                             en las colecciones donde un número se repite, no hay)
 *   { scope: 'all' }                          todo el álbum que cuenta (sin los manuales)
 * más `except`, opcional: las que NO tiene, escritas como las escribiría cualquiera.
 *
 * Devuelve { targets: [{cardKey, exp, n}], baseCount, excludedCount, scopeText } o { error }, con
 * una frase para la persona. Cada error dice qué hacer, porque a quien llega perdido «inválido»
 * no le sirve. Una excepción que NO está entre las elegidas es un error y no se ignora: casi
 * seguro es un número mal escrito, y ignorarla marcaría una carta que dijo que no tiene. */
export function bulkTargets(catalog, spec) {
  const fail = (error) => ({ targets: [], error })
  const keyOf = (exp, n) => slotKey(exp.id, n)
  const numbersIn = (exp) => exp.cardNumbers ?? numbersOf(exp)
  let base = []
  let scopeText
  let singleExp = null

  if (spec.scope === 'expansion') {
    singleExp = (catalog ?? []).find((e) => e.id === spec.expansionId)
    if (!singleExp) return fail('Elegí una expansión de la lista.')
    base = numbersIn(singleExp).map((n) => ({ exp: singleExp, n }))
    scopeText = singleExp.nombre
  } else if (spec.scope === 'range') {
    const run = plainNumberRun(catalog)
    if (!run) return fail('En este álbum no se puede cargar por tramo.')
    const raw = [String(spec.from ?? '').trim(), String(spec.to ?? '').trim()]
    if (!raw[0]) return fail('Escribí desde qué carta querés marcar.')
    if (!raw[1]) return fail('Escribí hasta qué carta querés marcar.')
    if (!/^\d+$/.test(raw[0]) || !/^\d+$/.test(raw[1])) return fail('Escribí sólo números, sin letras ni signos.')
    let from = Number(raw[0])
    let to = Number(raw[1])
    if (from > to) [from, to] = [to, from]
    for (const n of [from, to]) {
      if (n < run.min || n > run.max) return fail(`La carta ${n} no existe: van de la ${run.min} a la ${run.max}.`)
    }
    for (let n = from; n <= to; n++) {
      const exp = expansionForNumber(catalog, n)
      if (exp) base.push({ exp, n })
    }
    scopeText = from === to ? `la carta ${from}` : `de la ${from} a la ${to}`
  } else if (spec.scope === 'all') {
    for (const exp of catalog ?? []) {
      if (!countsInTally(exp)) continue
      for (const n of numbersIn(exp)) base.push({ exp, n })
    }
    scopeText = 'todo el álbum'
  } else {
    return fail('Elegí qué querés marcar.')
  }

  const excluded = new Set()
  if (String(spec.except ?? '').trim()) {
    const parsed = parseNumberList(spec.except)
    if (parsed.error) return fail(parsed.error)
    const inBase = new Set(base.map(({ exp, n }) => keyOf(exp, n)))
    for (const item of parsed.items) {
      for (let n = item.from; n <= item.to; n++) {
        let exp
        if (singleExp) {
          exp = singleExp
          if (item.suffix && (exp.sufijo ?? '').toLowerCase() !== item.suffix) {
            return fail(`«${n}${item.suffix.toUpperCase()}» no es de ${exp.nombre}.`)
          }
        } else {
          exp = expansionForNumber(catalog, n, item.suffix)
        }
        const label = exp ? cardLabel(exp, n) : `${n}${(item.suffix ?? '').toUpperCase()}`
        if (!exp || !numbersIn(exp).includes(n)) {
          return fail(singleExp
            ? `La ${label} no es de ${exp.nombre}: ${numberRuns(numbersIn(exp)).length > 1
              ? `sus cartas son ${expansionRangeText(exp)}`
              : `esa expansión va de la ${cardLabel(exp, numbersIn(exp)[0])} a la ${cardLabel(exp, numbersIn(exp).at(-1))}`}.`
            : `La carta ${label} no existe.`)
        }
        const key = keyOf(exp, n)
        if (!inBase.has(key)) return fail(`La ${label} no está entre las que elegiste (${scopeText}). Revisá los números que escribiste.`)
        excluded.add(key)
      }
    }
  }

  const targets = base
    .filter(({ exp, n }) => !excluded.has(keyOf(exp, n)))
    .map(({ exp, n }) => ({ cardKey: keyOf(exp, n), exp, n }))
  return { targets, baseCount: base.length, excludedCount: excluded.size, scopeText }
}

/* Qué haría de verdad la carga: sólo se marcan las que NO tenés. Las que ya tenés quedan como
   están —nunca se les cambia el estado ni la cantidad—, y las que están a medio guardar
   (`isBusy`) también se saltan, para no pisar un toque que todavía está viajando. */
/* ¿Tenés ALGO de este hueco? La base o cualquier variante declarada. Es la misma cuenta que
   hace el avance: en Leyenda, tener sólo la variante azul también es tenerla, y mirando sólo
   la base la carga masiva te la ofrecía como «para marcar». En Cromeros no hay variantes y
   es la base de siempre. */
export function holeOwned(exp, n, quantities) {
  if ((quantities[slotKey(exp.id, n)] ?? 0) > 0) return true
  return (exp.variantes ?? []).some((v) => (quantities[slotKey(exp.id, n, v.id)] ?? 0) > 0)
}

/* Con variantes (Leyenda) hay una cuarta respuesta: `skipped`, las cartas que ofrecen
   acabados. NO se marcan: marcar la base sería decir «la tengo» sin decir cuál, que es justo
   lo que el diálogo de variantes pregunta, y la carga masiva no puede preguntar mil veces.
   Se cuentan aparte para decírselo a la persona: tocalas una por una y elegí el acabado. */
export function bulkPlan(targets, quantities, isBusy = () => false) {
  const toMark = []
  const owned = []
  const skipped = []
  for (const t of targets) {
    if (holeOwned(t.exp, t.n, quantities)) owned.push(t)
    else if (variantsFor(t.exp, t.n).length) skipped.push(t)
    else if (!isBusy(t.cardKey)) toMark.push(t)
  }
  return { toMark, owned, skipped }
}

/* De qué número a qué número va esa corrida de números pelados, para decirlo en el campo
   y en el error («van del 1 al 1936»). Null si el catálogo no tiene ninguna — ahí el
   botón directamente no se dibuja.

   Y null también si un número pelado cae en DOS expansiones (Serie Dorada: las dos van del
   1 al 116): tipeado sin contexto, «5» son dos cartas y elegir una por el orden del
   catálogo sería hacerlo en silencio. Ahí el botón no se ofrece y las cartas se tocan. */
export function plainNumberRun(catalog) {
  let min = Infinity
  let max = -Infinity
  const seen = new Set()
  for (const exp of catalog ?? []) {
    if (exp.prefijo || exp.sufijo) continue
    for (const n of exp.cardNumbers ?? numbersOf(exp)) {
      if (seen.has(n)) return null
      seen.add(n)
      if (n < min) min = n
      if (n > max) max = n
    }
  }
  return max < min ? null : { min, max }
}

/* LO QUE SE SABE DE UNA CARTA EN PARTICULAR, cuando el catálogo lo sabe: `{ nombre,
 * copias }`. Hoy lo usan las nueve «Cartas únicas» de Leyenda y nada más.
 *
 * El número solo no alcanza ahí, y es el único lugar del álbum donde pasa: esas nueve no
 * llevan número impreso —van con LOTE / EDICIÓN LIMITADA Nº / TOTAL, numeradas a mano—,
 * así que «Leyenda 3» es una etiqueta nuestra y no algo que puedas leer en la carta. Lo
 * que la identifica es el personaje. Y la tirada es el dato que hace que no sean todas
 * iguales: ocho son de 1500 y Shenron de 500.
 *
 * Va en el catálogo y no en el código porque se lee en caliente: corregir un nombre es
 * editar un json. Es la misma razón por la que las variantes viven ahí.
 *
 * Que sea un campo del DATO y no un caso especial del código importa: el día que otra
 * expansión quiera nombres, se los pone en el json y aparecen. */
export const cardDetail = (exp, n) => exp?.detalle?.[n] ?? null

/* CUÁNTO LLEVÁS DE UN ÁLBUM, en porcentaje, y vale igual para los dos.
 *
 * `owned` y `total` son HUECOS en las dos colecciones: un hueco cuenta si alguno de sus
 * casilleros tiene algo, y cuenta UNA vez tengas la carta en un fondo o en cinco. Es la
 * regla que pidió Angel para Leyenda —«la carta cuenta si la tenés al menos una vez, y si
 * tenés varias variantes sólo contamos una»— y en Cromeros, donde cada hueco tiene un
 * casillero y nada más, da el número de siempre. Por eso no hay ninguna rama especial.
 *
 * NO ES `Math.round`, y ésa es la parte que importa: con 1096 de 1097 el redondeo dice
 * 100% y te deja mirando un álbum «completo» al que le falta una carta — que es el peor
 * error posible acá, porque es el que hace que dejes de buscarla. El 100 se reserva para
 * cuando de verdad están todas y lo demás va truncado, que es el lado que no miente. */
export const albumPercent = (owned, total) =>
  !total ? 0 : owned >= total ? 100 : Math.min(99, Math.floor((owned / total) * 100))


/* EL RÓTULO PARA UNA LISTA, donde hay que decir además DE DÓNDE es la carta.
 *
 * Con dos álbumes, «551» es ambiguo, así que a la que no es de la colección que estás
 * mirando se le antepone el `corto` de su expansión. Pero el `prefijo` hace exactamente el
 * mismo trabajo, y apilarlos daba **«F F504»** y **«CU Leyenda 3»** — el 2026-09-27, en el
 * pie de lo que no se pudo guardar y en el diálogo que BORRA. No se vio contra producción
 * porque hoy no hay ni una carta cargada de las dos expansiones con prefijo.
 *
 * La regla: si la expansión tiene `prefijo` o `sufijo`, ésos ya la identifican y alcanza;
 * si no, va el `corto`. Nunca los dos («CE 504E» apila igual que «F F504»). */
export function listLabel(exp, n, isCurrentCollection) {
  const label = cardLabel(exp, n)
  if (isCurrentCollection || exp?.prefijo || exp?.sufijo || !exp?.corto) return label
  return `${exp.corto} ${label}`
}

/* Los casilleros que hay que dibujar para un hueco del álbum: SIEMPRE el base, y cada
   variante de la que tengas al menos una.

   Que la variante sólo aparezca cuando la tenés es lo que deja la grilla igual que
   siempre mientras no uses ninguna: 1097 botones y punto. */
export function slotsOf(exp, n, variants, quantities) {
  const base = slotKey(exp.id, n)
  const hasBase = (quantities[base] ?? 0) > 0
  const variantSlots = []
  for (const v of variants) {
    const cardKey = slotKey(exp.id, n, v.id)
    if ((quantities[cardKey] ?? 0) > 0) variantSlots.push({ cardKey, variant: v })
  }

  /* Si no tenés ninguna, el hueco es UN casillero vacío: la carta que te falta. */
  if (!hasBase && !variantSlots.length) return [{ cardKey: base, variant: null }]

  /* Y SI TENÉS LA VARIANTE PERO NO LA BASE, el casillero base NO se dibuja. Se llega ahí
     bajando la base a cero después de clasificar, y sin esta línea quedaba una carta en
     blanco diciendo «me falta» justo al lado de la misma carta que sí tenés — y el
     filtro «Me faltan» la contaba.

     Acá decía que para «volver a tener una sin clasificar» se bajaba la variante a cero.
     Eso dejó de ser cierto y se corrigió el 2026-09-27: bajando la variante a cero el
     hueco vuelve a estar VACÍO, no con una carta sin clasificar. En una expansión con
     variantes ya no se puede tener una sin clasificar, porque todos los toques preguntan
     cuál es y el diálogo no ofrece ninguna fila «común» — Angel mandó sacarla. Las que
     hay en el casillero base son de antes de eso, o de cartas que no están en ninguna
     planilla, que son las que no preguntan nada. */
  return hasBase ? [{ cardKey: base, variant: null }, ...variantSlots] : variantSlots
}

/* Lo que hay que DIBUJAR en una expansión: las variantes declaradas MÁS las que
 * aparezcan en tus datos sin estar declaradas.
 *
 * Es la red que deja corregir el catálogo sin que se pierda nada de vista. Las planillas
 * se leen de fotos y el vocabulario se va a seguir corrigiendo — ya pasó: «holo glitter»
 * en Personajes resultó ser «holográfica» y cambió de id. Sin esto, una fila guardada con
 * el id viejo dejaba de dibujarse: no estaba en la grilla, no la ofrecía el pie de
 * huérfanas — que a propósito NO las cuenta como huérfanas, ver `pointsToASlot`— y
 * seguía ocupando una fila en la base. Invisible, que es peor que borrada.
 *
 * El rótulo sale del propio id, en mayúscula. No es lindo, y es justamente la señal de
 * que a esa variante le falta su renglón en el catálogo. */
export function drawableVariants(expansions, quantities) {
  /* De más largo a más corto: así `ley-6-dor:824` se lee contra `ley-6` y no contra un
     hipotético `ley` que fuera prefijo suyo. */
  const longestFirst = [...(expansions ?? [])].sort((a, b) => b.id.length - a.id.length)
  const extra = new Map()
  for (const cardKey of Object.keys(quantities ?? {})) {
    if (!((quantities[cardKey] ?? 0) > 0)) continue
    const colonIndex = cardKey.lastIndexOf(':')
    if (colonIndex < 0) continue
    const expPart = cardKey.slice(0, colonIndex)
    const exp = longestFirst.find((e) => expPart.startsWith(e.id + '-'))
    if (!exp) continue
    const id = expPart.slice(exp.id.length + 1)
    if (exp.variantes.some((v) => v.id === id)) continue
    if (!extra.has(exp.id)) extra.set(exp.id, new Map())
    extra.get(exp.id).set(id, { id, corto: id.toUpperCase(), nombre: id.toUpperCase() })
  }
  const result = {}
  for (const exp of expansions ?? []) {
    const undeclared = extra.get(exp.id)
    result[exp.id] = undeclared ? [...exp.variantes, ...undeclared.values()] : exp.variantes
  }
  return result
}

/* ¿ESTA EXPANSIÓN CUENTA EN EL AVANCE? Los Manuales de Cromeros declaran
   `"contabiliza": false`: se dibujan y se marcan igual que todo —ésa fue la consigna de
   Angel, «visualmente igual»— pero no son cartas, así que quedan fuera de TODA cuenta
   global: el «N de 1949» del encabezado y las píldoras del selector (`albumTally`), los
   contadores y las vistas de los filtros que no son «Todas», el festejo de completar
   (`completionBy`), el «te falta N» (`closestToComplete`) y «todo el álbum» de la carga
   masiva. La banda propia sigue diciendo su «3 de 10», que es lo visualmente igual.

   Desde el 2026-12-09 lo llevan también las Limitadas de Daima y las Cartas únicas de
   Leyenda — Angel: «no hacen falta para completar al 100% la colección». El texto exportado
   NO sale de acá: es otra pregunta, `isExportable`, más abajo.

   EL PANEL TAMPOCO LAS CUENTA, desde el 2026-12-09: ver `panelCollections`. Hasta ese día
   ahí los manuales eran «un hueco más de todo lo que hay para marcar», y el mismo álbum daba un
   porcentaje en la app y otro en el panel. */
export const countsInTally = (exp) => exp?.contabiliza !== false

/* ¿SE OFRECE AL EXPORTAR? Es OTRA pregunta que la de arriba, y estuvo pegada a ella hasta el
   2026-12-09: mientras lo único que no contaba eran los Manuales, «no cuenta» y «no se
   exporta» daban lo mismo. Las Cartas únicas de Leyenda y las Limitadas de Daima no cuentan
   para completar el álbum pero SON cartas que se cambian: el «me faltan», las repetidas y la
   planilla de variantes las siguen ofreciendo, como antes. Los Manuales no —no son cartas, y
   diez renglones de manuales inflarían el «ME FALTAN (N)» que se pega en un grupo—, y lo dice
   su propio renglón del catálogo con `"exporta": false`. */
export const isExportable = (exp) => exp?.exporta !== false

/* CUÁNTO LLEVÁS DE UN ÁLBUM: los huecos que tiene y cuántos tienen algo.
 *
 * Vive acá porque la pregunta se hace en DOS lugares con la misma respuesta: el avance
 * del encabezado, que es del álbum que estás mirando, y el selector de colecciones, que
 * lo muestra de TODOS para que se vea cómo vas en el otro sin cambiar de pantalla. Dos
 * cuentas separadas divergirían el día que cambie qué significa «tener» — que ya cambió
 * una vez, cuando entraron las variantes.
 *
 * «Tener» es lo mismo que cuenta la banda de cada expansión: alguno de los casilleros del
 * hueco con algo, incluidas las variantes que el catálogo no declara. Y el total son
 * HUECOS y no casilleros: las variantes nunca son huecos, porque nadie sabe cuántas
 * existen y entonces no puede haber denominador. */
export function albumTally(catalog, quantities) {
  const drawable = drawableVariants(catalog, quantities)
  let total = 0, owned = 0
  for (const exp of catalog ?? []) {
    if (!countsInTally(exp)) continue
    for (const n of exp.cardNumbers) {
      total++
      if (slotsOf(exp, n, drawable[exp.id], quantities).some((s) => (quantities[s.cardKey] ?? 0) > 0)) owned++
    }
  }
  return { total, owned }
}

/* LO QUE EL PANEL NECESITA SABER DE LOS CATÁLOGOS, y que el servidor no puede saber: de cada
   colección, el nombre, cuántos huecos CUENTAN, qué prefijos de clave son suyos y cuáles de
   ésos se marcan pero no cuentan.

   EL PORCENTAJE DEL PANEL ES EL MISMO QUE VE LA PERSONA EN SU ENCABEZADO. Angel, 2026-12-09:
   «si alguien tiene toda la numeración tiene 100%, las únicas de leyenda son aparte, y no suman
   al porcentaje». Vale igual para los manuales de Cromeros y las limitadas de Daima.

   Los ids de lo que no cuenta se mandan IGUAL (`expansionIds`): sin ellos el panel anuncia
   esas filas como «de un catálogo viejo», con cartel de borrar. Y se le dice al servidor cuáles
   son (`uncountedIds`) para que no las sume al numerador: con el total sin ellas y el
   numerador con ellas, alguien a una carta de terminar saldría con 100%. */
export function panelCollections(catalogs) {
  const result = []
  for (const c of COLLECTIONS) {
    const col = catalogs?.[c.id]
    if (!col) continue
    result.push({
      id: c.id,
      name: c.name,
      total: albumTally(col.expansiones, {}).total,
      expansionIds: col.expansiones.map((e) => e.id),
      uncountedIds: col.expansiones.filter((e) => !countsInTally(e)).map((e) => e.id),
    })
  }
  return result
}

/* QUÉ EXPANSIÓN TENÉS MÁS CERCA DE COMPLETAR, si te falta poco.
 *
 * Es la otra mitad del festejo: hasta ahora la app sólo decía algo cuando YA habías
 * completado, que es cuando el empujón ya no sirve. Medido en la base el 16-10-2026:
 * cinco personas están **a una sola carta** de completar una expansión y veinticuatro a
 * cinco o menos, y la app lo sabía sin decirlo en ningún lado.
 *
 * Mira sólo las EMPEZADAS: una expansión en cero no está «cerca» de nada, y sin esa
 * guarda la de seis cartas (Cartas Ocultas) saldría elegida apenas entrás, antes de
 * marcar la primera. Y «tener» es lo mismo que cuenta la banda —alguno de los casilleros
 * del hueco con algo, variantes no declaradas incluidas—, porque si fuera otra cuenta el
 * aviso podría decir «te falta 1» con la banda en «136 de 136».
 *
 * Devuelve null, o { exp, faltan } de la que menos le falta. Empata por la más chica,
 * que es la que se termina antes. */
export function closestToComplete(catalog, quantities, limit = 5) {
  const drawable = drawableVariants(catalog, quantities)
  let best = null
  for (const exp of catalog ?? []) {
    if (!countsInTally(exp)) continue
    let owned = 0
    for (const n of exp.cardNumbers) {
      if (slotsOf(exp, n, drawable[exp.id], quantities).some((s) => (quantities[s.cardKey] ?? 0) > 0)) owned++
    }
    const faltan = exp.cardNumbers.length - owned
    if (owned === 0 || faltan === 0 || faltan > limit) continue
    if (!best || faltan < best.faltan || (faltan === best.faltan && exp.cardNumbers.length < best.exp.cardNumbers.length)) {
      best = { exp, faltan }
    }
  }
  return best
}

/* «SE VENDE UNA CARTA QUE TE FALTA» (2026-12-14). Angel: «estaría bueno que de alguna forma el
 * market te avise cuando alguna carta que te falta se está vendiendo, te moleste».
 *
 * `cards` es lo que manda el servidor en /api/yo: las cartas que están en venta y no son tuyas
 * (`{ id, cardKey, at, price }`; el servidor no sabe qué le falta a nadie, porque el catálogo
 * vive acá). Devuelve las que hay que avisarte, en el mismo orden, cada una con su nombre.
 *
 * LA REGLA SON DOS CONDICIONES, Y HACEN FALTA LAS DOS:
 *   · TE FALTA: el hueco no tiene nada. «Tener» es lo mismo que cuenta la banda —alguno de sus
 *     casilleros con algo, variantes incluidas, también las que el catálogo no declara—: con
 *     otra cuenta, el aviso diría «te falta» al lado de una banda que dice que la tenés.
 *   · LA ESTÁS JUNTANDO: ya tenés alguna carta de ESA expansión. Lo eligió Angel con el número
 *     en la mano: ese día había 19 cartas en venta, casi todas de expansiones del final, y con
 *     la regla simple («no la tenés») le faltaban a 61 de las 65 cuentas con algo de Cromeros, a
 *     50 de ellas más de 10. Era avisarle de todo a todos. Con ésta eran 20 cuentas.
 *
 * Y DESDE EL 2026-12-15, TAMBIÉN POR VARIANTE (`variantOnly`). Angel: «cuando alguien sube una
 * variante al market de leyenda me gustaría que me avise si me falta esa variante». Hasta ese
 * día tenerla en un fondo era tenerla, se vendiera en el que se vendiera; pero donde hay
 * variantes lo que se junta SON las variantes. Ahora, si lo que se vende es la carta en una
 * variante que el catálogo ofrece para ESA carta y ese casillero está vacío, avisa aunque la
 * tengas en otra. Lo que NO cambió:
 *   · sigue haciendo falta estar juntando esa expansión;
 *   · una publicación que no dice en qué variante es (o que nombra una que el catálogo no
 *     conoce para esa carta) se sigue mirando por el hueco: si tenés algo, no te falta;
 *   · lo enciende el DATO y no el nombre de la colección: vale igual en Daima, y en una
 *     colección sin variantes no cambia nada.
 *
 * Una clave que no apunta a ningún hueco —un catálogo que cambió, una colección que no cargó—
 * se saltea: no es un error de quien mira. */
export function wantedOnSale(cards, catalogs, quantities) {
  if (!Array.isArray(cards) || !catalogs || !quantities) return []
  const own = ownership(catalogs, quantities)
  const wanted = []
  for (const card of cards) {
    const slot = slotOf(card?.cardKey, catalogs)
    if (!slot) continue
    /* Avisa de las que le faltan —enteras, o en la variante que se vende—, y de nada más. */
    const { kind } = standingOf(slot, own, quantities)
    if (kind !== 'missing' && kind !== 'variant') continue
    const variant = slot.variantId ? slot.exp.variantes.find((v) => v.id === slot.variantId) ?? null : null
    wanted.push({
      id: card.id, cardKey: card.cardKey, at: card.at, price: card.price,
      name: cardName(slot.exp, slot.n, variant), expansion: slot.exp.nombre, collection: own.homes.get(slot.exp).collection,
      /* El color de la banda de su expansión: tiñe su cuadrito en la campana de la barra de arriba. */
      color: slot.exp.color ?? null,
      /* Sólo cuando lo es: la carta la tiene y lo que le falta es esta variante. */
      ...(kind === 'variant' && { variantOnly: true }),
    })
  }
  return wanted
}

/* QUÉ TENÉS DE CADA EXPANSIÓN, calculado una vez por expansión y sólo para las que se preguntan:
   de qué colección es cada una, qué variantes hay que mirar en ella (las declaradas y las que
   tenés sin declarar: `drawableVariants`) y qué números tienen algo. Lo comparten el aviso de
   arriba y la publicación abierta (`cardStanding`). */
function ownership(catalogs, quantities) {
  const homes = new Map() // cada expansión → su colección y su catálogo
  for (const [collection, catalog] of Object.entries(catalogs))
    for (const exp of catalog?.expansiones ?? []) homes.set(exp, { collection, catalog })
  const drawableOf = new Map()
  const ownedOf = new Map()
  const variantsOf = (exp) => {
    const { collection, catalog } = homes.get(exp)
    if (!drawableOf.has(collection)) drawableOf.set(collection, drawableVariants(catalog.expansiones, quantities))
    return drawableOf.get(collection)[exp.id]
  }
  const ownedNumbers = (exp) => {
    if (!ownedOf.has(exp)) {
      ownedOf.set(exp, new Set(exp.cardNumbers.filter((n) =>
        slotsOf(exp, n, variantsOf(exp), quantities).some((s) => (quantities[s.cardKey] ?? 0) > 0))))
    }
    return ownedOf.get(exp)
  }
  return { homes, variantsOf, ownedNumbers }
}

/* LA REGLA, UNA SOLA VEZ: cómo está quien mira con la carta de ese casillero.
     · `missing`    no la tiene, y de esa expansión ya tiene alguna: es la que avisa el Mercado;
     · `unstarted`  no la tiene, y de esa expansión no tiene ninguna;
     · `variant`    la tiene, pero no EN LA VARIANTE que se vende —sólo si esa variante es una de
                    las que el catálogo ofrece para esa carta (`offered`); el casillero es el de
                    la publicación, armado con `slotKey` como lo arma la app—;
     · `owned`      la tiene.
   El aviso y la publicación abierta preguntan acá: con dos cuentas, la tarjeta del feed diría
   «Te falta» y la publicación abierta «Ya la tenés». */
function standingOf(slot, own, quantities) {
  const owned = own.ownedNumbers(slot.exp)
  const offered = !!slot.variantId && variantsFor(slot.exp, slot.n).some((v) => v.id === slot.variantId)
  const hasIt = owned.has(slot.n)
  const variantOnly = hasIt && offered && !((quantities[slotKey(slot.exp.id, slot.n, slot.variantId)] ?? 0) > 0)
  return { kind: !hasIt ? (owned.size ? 'missing' : 'unstarted') : variantOnly ? 'variant' : 'owned', offered }
}

/* CÓMO ESTÁS CON LA CARTA DE UNA PUBLICACIÓN (2026-12-15). Angel, al pedir el rediseño de la
 * publicación abierta: «quiero que agregues info de si la carta que estás viendo te falta». Eligió
 * que lo diga SIEMPRE —también si ya la tenés, o si no empezaste esa expansión— y en qué estado
 * la tenés. El aviso (`wantedOnSale`) sigue con su regla: esto no avisa, contesta sobre la
 * publicación que la persona ya abrió.
 *
 * Devuelve `null` si la clave no apunta a un hueco (un lote, un catálogo que cambió, una colección
 * que no cargó) o si falta con qué cruzar. Si no:
 *   · `kind`       uno de los cuatro de `standingOf`;
 *   · `n`          el número, pelado: lo que dice la cara de esa carta en el álbum;
 *   · `expansion`  el nombre de su expansión;
 *   · `count`      cuántas tenés: las de ESE casillero si la publicación dice la variante y la
 *                  tenés en ésa; si no, las de todo el hueco;
 *   · `condition`  el estado en que la tenés ('bien' | 'perfecta' | 'reemplazar'), sólo si la
 *                  tenés y ese álbum lleva estado. Sin estado cargado es 'bien', como en el avance;
 *   · `variant`    el nombre de la variante que se vende, si el catálogo la ofrece para esa carta;
 *   · `heldIn`     los nombres de las variantes en que la tenés. */
export function cardStanding(cardKey, catalogs, quantities, conditions) {
  if (!catalogs || !quantities) return null
  const slot = slotOf(cardKey, catalogs)
  if (!slot) return null
  const own = ownership(catalogs, quantities)
  const { kind, offered } = standingOf(slot, own, quantities)
  const { exp, n } = slot
  const held = slotsOf(exp, n, own.variantsOf(exp), quantities).filter((s) => (quantities[s.cardKey] ?? 0) > 0)
  const onSale = offered ? slotKey(exp.id, n, slot.variantId) : null
  const ownedKey = kind === 'owned' ? onSale ?? held[0].cardKey : null
  return {
    kind, n, expansion: exp.nombre,
    count: kind === 'owned' && onSale ? quantities[onSale] : held.reduce((sum, s) => sum + quantities[s.cardKey], 0),
    condition: ownedKey && own.homes.get(exp).catalog.condicion !== false ? conditions?.[ownedKey] ?? 'bien' : null,
    variant: offered ? exp.variantes.find((v) => v.id === slot.variantId).nombre : null,
    heldIn: held.filter((s) => s.variant).map((s) => s.variant.nombre),
  }
}

/* ¿ESTE TOQUE COMPLETÓ ALGO? Lo pidió Angel: «cuando completo una colección, que salten
   fuegos artificiales o algo».

   Se pregunta SÓLO por el toque que acaba de pasar, comparando el antes y el después: así
   no festeja al cargar la página, ni al volver a la pestaña, ni al restaurar una copia —
   nada de eso es un logro de ese momento—. Y un toque que suma una repetida, o una
   variante de un hueco que ya tenías, no completa nada: ese hueco ya contaba.

   «Tener» un hueco es lo mismo que cuenta la banda de la expansión: alguno de sus
   casilleros con algo, incluidas las variantes que el catálogo no declara
   (`drawableVariants`). Si fuera otra cuenta, el festejo podría saltar con la banda en
   «135 de 136».

   Devuelve null, o la expansión que se completó y si con ella se completó el álbum. */
export function completionBy(cardKey, before, after, album) {
  const expansions = album?.expansiones ?? []
  const slot = slotOf(cardKey, { album })
  if (!slot) return null
  /* Un manual no completa nada ni frena nada: completar los Manuales no festeja —el
     diálogo diría «las 10 cartas» de algo que no son cartas— y, al revés, el álbum está
     completo cuando están las 1949 CARTAS, tengas los manuales o no. */
  if (!countsInTally(slot.exp)) return null
  const owns = (exp, n, quantities, drawable) =>
    slotsOf(exp, n, drawable[exp.id], quantities).some((s) => (quantities[s.cardKey] ?? 0) > 0)
  if (owns(slot.exp, slot.n, before, drawableVariants(expansions, before))) return null
  const drawableAfter = drawableVariants(expansions, after)
  const isComplete = (exp) => exp.cardNumbers.every((n) => owns(exp, n, after, drawableAfter))
  if (!isComplete(slot.exp)) return null
  return { expansion: slot.exp, album: expansions.filter(countsInTally).every(isComplete) }
}

/* ¿Esta clave apunta a un hueco que existe? Se usa para las huérfanas, y la respuesta
   tiene que ser SÍ también cuando el sufijo de variante no está declarado.

   Si no, sacar una línea de `"variantes"` convertiría esas cartas en huérfanas y el pie
   ofrecería borrarlas — cuando en realidad siguen apuntando a un hueco que existe y lo
   único que pasó es que el catálogo dejó de saber cómo se llama ese fondo. Editar un
   JSON no puede ofrecer borrar cartas de verdad. */
export function pointsToASlot(cardKey, catalogs) {
  return !!slotOf(cardKey, catalogs)
}

/* A QUÉ HUECO APUNTA UNA CLAVE, mirando TODAS las colecciones: `{ exp, n, variantId }`, o
   `null` si no apunta a ninguno.

   Mirar todas y no sólo la que estás viendo importa para lo que no se pudo guardar: si
   tocaste una de Leyenda y te cambiaste a Cromeros, el pie tiene que poder nombrarla.

   Y la parte de la expansión **no se puede partir por guion**: los ids llevan guiones
   (`ley-2-3`) y el sufijo de variante también es un guion. Se busca contra el catálogo, que
   es quien sabe, y de más largo a más corto para que gane el id más específico. */
export function parseSlotKey(cardKey, catalogs) {
  if (typeof cardKey !== 'string') return null
  const colonIndex = cardKey.lastIndexOf(':')
  if (colonIndex < 0 || colonIndex === cardKey.length - 1) return null
  const expPart = cardKey.slice(0, colonIndex)
  const n = Number(cardKey.slice(colonIndex + 1))
  if (!Number.isFinite(n)) return null

  const allExpansions = []
  for (const col of Object.values(catalogs ?? {})) for (const exp of col?.expansiones ?? []) allExpansions.push(exp)
  allExpansions.sort((a, b) => b.id.length - a.id.length)

  for (const exp of allExpansions) {
    const isBase = expPart === exp.id
    if (!(isBase || expPart.startsWith(exp.id + '-'))) continue
    return { exp, n, variantId: isBase ? null : expPart.slice(exp.id.length + 1) }
  }
  return { exp: null, n, variantId: null }
}

export function slotOf(cardKey, catalogs) {
  const parts = parseSlotKey(cardKey, catalogs)
  if (!parts?.exp || !parts.exp.cardNumbers.includes(parts.n)) return null
  return parts
}

/* Cómo se le dice a un casillero a una persona: el rótulo de la carta y, si es de una
   variante, cómo se llama esa variante.

   Existe porque el pie imprimía **la clave interna**: `ley-6-dor:824` se partía por los dos
   puntos, `ley-6-dor` no figuraba en la tabla de rótulos —ahí sólo están los ids de
   expansión— y salía tal cual. «No se pudo guardar ley-6-dor 824» no le dice nada a nadie.
   Un sufijo que el catálogo no declara sale en mayúscula, igual que en `drawableVariants`. */
export function slotName(cardKey, catalogs, isCurrentCollection = true) {
  const slot = slotOf(cardKey, catalogs)
  if (!slot) return null
  const label = listLabel(slot.exp, slot.n, isCurrentCollection)
  if (!slot.variantId) return label
  const v = slot.exp.variantes.find((x) => x.id === slot.variantId)
  /* El nombre ENTERO y no el `corto`, y es el mismo criterio que el prefijo: esto se usa
     en una frase —«Son la 824 Dorado»— y ahí hay lugar. El `corto` es para la esquina de
     la carta, donde entran dos letras y la banda de arriba da el contexto; suelto en un
     cartel, «824 DO» no le dice nada a nadie. Medido contra las trece variantes que hay
     cargadas en producción: DO, PL, NA, HO y CY. */
  return `${label} ${v?.nombre ?? v?.corto ?? slot.variantId.toUpperCase()}`
}

/* Cómo nombrar una clave HUÉRFANA, que por definición no apunta a ningún hueco.
   Su expansión puede existir igual —es el caso típico: un `"hasta"` mal tipeado deja
   `exp-1:9999`— así que se la busca por prefijo y se usa su rótulo corto. Sólo si ni la
   expansión existe se cae a la clave cruda, que ahí sí es lo único que hay para decir.
   Importa porque este es el diálogo que BORRA: la lista es con lo que se decide. */
export function orphanName(cardKey, catalogs) {
  const parts = parseSlotKey(cardKey, catalogs)
  if (!parts?.exp) return cardKey
  /* Acá SIEMPRE se dice de dónde es —el diálogo mezcla las dos colecciones— así que va por
     `listLabel` con `isCurrentCollection` en falso. Es lo que evita el «F F99999». */
  return listLabel(parts.exp, parts.n, false)
}

/* Los números de una expansión: un rango, o una lista de números sueltos.
 *
 * LA LISTA LA USAN LAS CARTAS ESPECIALES DE CROMEROS desde el 2026-12-11 (103, 109, 124 y de
 * la 504 a la 513), y va ORDENADA de menor a mayor: el primero y el último son lo que dice la
 * banda. Hizo falta antes de que nadie la usara, y la razón es un agujero que
 * estuvo abierto: los dos archivos de test traían su propia copia de esta función y ESÍA
 * copia sí leía `numeros`, mientras que la app sólo leía `desde`/`hasta`. O sea que un
 * catálogo con un set de números sueltos —que es exactamente la forma que pide, por
 * ejemplo, meter las 13 cartas que repiten número— **pasaba los tests en verde y la app
 * no dibujaba ninguna de esas cartas**. Y peor: las filas que ya estuvieran guardadas con
 * esas claves dejaban de apuntar a un hueco, así que el pie las anunciaba como huérfanas
 * y ofrecía borrarlas. Editar el catálogo es el flujo que este proyecto llama normal.
 *
 * Hoy los tests importan ESTA función, así que no se pueden volver a separar. */
export function numbersOf(exp) {
  if (Array.isArray(exp.numeros)) return exp.numeros
  const out = []
  for (let n = exp.desde; n <= exp.hasta; n++) out.push(n)
  return out
}

/* Se piden TODOS EN PARALELO, no encadenados: en 3G un viaje de más se nota, y ya está
   medido en este proyecto.
 *
 * Una que falla no voltea a las demás: devuelve `null` en su lugar. Eso deja que la app
 * ande con Cromeros aunque `leyenda.json` no esté todavía — que es exactamente el orden
 * en que se despliega, porque Pages sirve el bundle nuevo y los datos por separado. Lo
 * que sí importa es que quien use esto sepa distinguir «no cargó» de «cargó vacío»: de
 * eso depende que el pie no ofrezca borrar 1936 cartas. */
export function loadCatalogs(signal) {
  return Promise.all(
    COLLECTIONS.map((c) =>
      fetch(new URL(c.file, document.baseURI), { signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((raw) => [c.id, {
          ...raw,
          expansiones: raw.expansiones.map((e) => withVariants(e, raw)),
          /* Por omisión la colección usa la condición (buen estado / perfecta / para
             reemplazar). Leyenda dice `false` y ahí lo que se pregunta es la variante. */
          condicion: raw.condicion !== false,
          variantes: raw.variantes ?? [],
        }])
        .catch(() => [c.id, null])
    )
  ).then(Object.fromEntries)
}

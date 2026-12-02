# Mi colección · Dragon Ball Z, Juego de Cartas Coleccionables

Seguimiento de tres colecciones: **Cromeros** (Argentina, 2007–2008), **Leyenda** (la
reedición de Flash Gondor, que sigue saliendo) y **Serie Dorada**. React + Vite. La
colección de cada uno se guarda en su cuenta, en la
[API](https://github.com/AngelVillamilDevgine/card-collections-backend).

Está en `https://cromeros.com.ar`.

## Cómo se carga

**La cantidad es el modelo.** Cada carta guarda cuántas tenés: `0` = me falta, `1` = la
tengo, `2+` = me sobran.

Todo se hace sobre la carta, sin controles intermedios:

- **Un toque** con cantidad 0 → pregunta lo que haga falta y la deja en 1.
- **Un toque** con cantidad ≥ 1 → suma una repetida.
- **Mantener apretado** → resta una. Al llegar a 0 se borra también la condición.

Lo que pregunta el primer toque depende de la colección:

- **Cromeros y Serie Dorada** preguntan la **condición**: buen estado, perfecta o para
  reemplazar. Para cambiarla hay que mantener apretado hasta 0 y tocar de nuevo; es la
  única forma, y es a propósito.
- **Leyenda** no tiene condición: pregunta la **variante** (el acabado de la carta), y sólo
  en las cartas que tienen más de una. Las demás se marcan de un toque.

Arriba hay filtros con su contador: Todas, Me faltan, Repetidas (sólo si hay alguna) y,
según la colección, Para reemplazar o Faltan variantes. Al filtrar, las expansiones sin
coincidencias no se dibujan.

Además: «Agregar por número» (en Cromeros), «Carga masiva» para marcar una expansión o un
tramo de una vez, y «Exportar», que arma el texto de faltantes o repetidas para pegar en un
grupo y, en Leyenda, la planilla de variantes como imagen.

## Correrlo

```sh
npm install
npm run dev   # 5173; el proxy manda /api al backend en 8787
npm test      # lógica pura, con node --test; lo que necesita navegador se prueba con clicks
```

Necesita el backend corriendo. Si está en otro lado: `DBZ_API=http://host:8787 npm run dev`.

## Desplegar (Cloudflare Pages)

| | |
|---|---|
| Build | `npm run build` |
| Salida | `dist`, con tres páginas: `index` (la landing), `login` y `collection` |

Pages despliega solo con cada push a `main`.

La dirección de la API está **en el código** (`src/api.js`): `https://api.cromeros.com.ar`.
Se puede pisar con la variable `VITE_API_URL`, que se mete en el bundle al construir, así
que cambiarla pide reconstruir. El dominio del front tiene que estar en `DBZ_ORIGENES` del
backend, o el navegador corta los pedidos por CORS.

## Los catálogos

Uno por colección, en `public/data/`, listados en `src/collections.js`. Se leen en
caliente: se pueden corregir sin recompilar.

| | | |
|---|---|---|
| `expansiones.json` | Cromeros | 1946 cartas en 18 expansiones, más 10 manuales que se marcan pero no cuentan |
| `leyenda.json` | Leyenda | 1243 cartas en 10 expansiones; 401 tienen variantes |
| `serie-dorada.json` | Serie Dorada | 232 cartas en 2 expansiones |

Números al 2026-12-02. Los tests (`test/catalog.test.js`, `test/leyenda.test.js`) atan
los rangos, los duplicados y qué variantes ofrece cada carta.

En Cromeros las cartas van del **1 al 1936** sin huecos ni repetidos. Los sets regulares
son de 136; las excepciones legítimas son Expansión 1 (129), Cartas Ocultas (6), Especial
GT (129) y las dos de Batalla Final (88 cada una). Ese patrón de 136 es la forma de darse
cuenta si un rango quedó mal cargado.

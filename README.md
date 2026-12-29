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
grupo y, en Leyenda, la planilla de variantes como imagen (con un check «Sólo lo que falta»
que esconde las filas y las columnas que ya tenés completas).

## El Mercado (beta)

Un feed de publicaciones —una **carta**, un **lote** o algo **sellado**— con filtros por
colección y por tipo —y, con una colección elegida, por **expansión**—, y un botón para crear. Está abierto a todas las cuentas, con la
etiqueta «Beta». Quién entra lo decide la API (`market` en `/api/yo`), no el front.

**Se puede mirar sin cuenta.** Sin sesión, una dirección del Mercado (`/collection#mercado`,
o el enlace de una publicación) muestra el feed y las publicaciones, con «Compartir» y sin
nada más: donde iría el contacto va un llamador a entrar o crear la cuenta (en una
publicación, «Entrar para escribirle» en el pie y «Crear cuenta» donde con sesión dice cómo
estás con esa carta), y al entrar desde ahí se vuelve a la misma publicación. El WhatsApp del vendedor no está en la página: la API
no se lo manda a quien no entró. Cualquier otra dirección sin sesión sigue yendo al formulario.

- Si es una carta se elige del catálogo y el título se arma solo; en un lote o algo sellado
  se escribe.
- Lleva de una a cuatro fotos. Se achican en el teléfono antes de subirlas (1280 px de lado,
  unos 200 KB cada una) y viven en un bucket aparte, que hay que nombrar en la política de
  seguridad de `public/_headers`.
- Tocando una foto se la puede recortar: un cuadro fijo y vertical, de 3 a 4 —así se ve en el feed y con la publicación abierta—, y
  la foto se mueve arrastrando y se acerca pellizcando, con la barra o con la rueda. También
  se gira. La que nadie recorta se sube entera.
- El contacto es el WhatsApp del perfil: para publicar hacen falta el WhatsApp y la
  provincia, y el formulario avisa que en la publicación se van a ver.
- Las publicaciones de una cuenta común esperan a que el administrador las apruebe. A él, el
  botón del Mercado le muestra cuántas esperan.
- **El filtro por expansión** (2026-12-15) aparece al elegir una colección: un tercer
  desplegable con las expansiones de ese álbum. Trae las cartas de esa expansión (un lote o
  algo sellado no es de ninguna), vale con sesión y sin ella, en «Las mías», con «Me faltan»
  puesto y en el catálogo de un vendedor, y cambiar de colección lo suelta. Lo aplica la API
  (`?expansion=<id>`): el feed llega de a páginas, así que acá no se puede filtrar «lo
  cargado». Qué se ofrece y cuál vale: `expansionChoices` y `chosenExpansion`, en
  `src/listing.js`.
- **«Me faltan» es un check, junto a esos filtros** (2026-12-15; hasta ese día fue una pestaña).
  Deja las publicaciones de cartas que te faltan, de las expansiones que estás juntando: las
  mismas que llevan el cartelito «Te falta» y que cuenta la campana (`wantedOnSale`, en
  `src/collections.js`). Se combina con los otros filtros y **vale también adentro del catálogo
  de un vendedor** («de lo de éste, qué me falta»). Sólo con sesión y sobre lo publicado: en
  «Las mías» no se ofrece. La campana («Ver todas») y la caja que recibe al entrar al Mercado
  («Verlas») abren el Mercado con el check puesto y sin ningún otro filtro. (El cartel que salía
  al abrir la app con lo mismo se fue el 2026-12-29.) Sin nada que te falte en venta, lo
  dice. **Va en la misma fila que los desplegables, con su misma caja** (de 640 px para arriba;
  en el teléfono, debajo y al ancho entero): un test compara las dos reglas de `market.css`.
- **Una publicación se puede editar** (2026-12-15): «Editar», entre las acciones de su dueño,
  abre el mismo formulario de publicar con todo cargado (`#mercado/editar/<número>`). Se
  cambian el texto, el precio, la carta y las fotos —sacar las que están y agregar otras—; el
  tipo no. Mientras está viva: una vendida o una que no se aprobó ya no se editan. **A una
  cuenta común, cambiar el texto o la carta, o agregar una foto, la devuelve a revisión** y
  deja de verse hasta que se apruebe; cambiar el precio o sacar una foto, no. El formulario lo
  avisa antes de guardar y la publicación lo dice después. Eso lo decide la API; acá viven
  con qué arranca el formulario (`formFromListing`), a cuáles se les ofrece (`canEdit`) y en
  qué orden se sacan y se suben las fotos para no quedar nunca sin ninguna (`nextPhotoStep`),
  los tres en `src/listing.js`.
- **Lo vendido sigue a la vista.** Marcar una publicación como vendida no la saca: queda donde
  estaba —en el feed, en el catálogo de su vendedor y por su enlace, con sesión y sin ella—
  con el cartel **«Vendido»** sobre la foto, y abierta dice que ya se vendió. Por una vendida
  no se ofrece el WhatsApp, ni el llamador a entrar, ni «Compartir»; su enlace se sigue
  abriendo y la vista previa dice «Vendido · …». No se puede volver a poner en
  venta: para que no se vea más, su dueño la borra. Qué está a la vista lo decide la API;
  acá es `isSold` / `isOnView`, en `src/listing.js`.
- **Nada vence.** Una publicación sigue a la vista hasta que su dueño la pausa, la vende o la
  borra: no hay «Vencida» ni «Renovar» (los hubo, con un plazo de 30 días, hasta el
  2026-12-14). La fecha de una publicación lleva el año cuando no es de éste.
- **El feed llega de a páginas y trae más al llegar abajo.** Se piden 24 (`FEED_PAGE`, en
  `src/listing.js`) y un observador mira el final de la lista adentro de lo que scrollea; al
  acercarse pide la página siguiente. Debajo queda siempre un botón, «Ver más publicaciones»
  —o «Reintentar» si esa carga falló—, para el navegador que no tiene observador. Vale para
  «Todas», «Las mías», el catálogo de un vendedor y el Mercado sin sesión. **Con «Me faltan»
  puesto se piden las suyas por número** (`ids`), estén en la página que estén, con los demás
  filtros encima (el del vendedor también). Después de pausar o borrar
  se relee de una vez todo lo que ya estaba en pantalla, para que la lista no se acorte.
- **Cuántas se pueden publicar lo decide la API**: 30 nuevas por hora por cuenta, sin tope de
  cuántas se tienen a la vez. Pasado eso el formulario muestra el aviso del servidor y deja
  todo lo escrito para probar más tarde.
- **«Escribirle por WhatsApp» lleva el enlace de esa publicación.** El mensaje ya escrito dice
  el título y, solo en el último renglón, su dirección (`contactUrl`, en `src/listing.js`):
  quien vende la toca y cae en su publicación, para marcarla vendida. Es la única dirección
  del texto, para que la vista previa de WhatsApp sea la de la publicación.
- **El aviso de «se vende una carta que te falta» mira también la variante.** Avisa si el hueco
  está vacío y la persona ya tiene alguna carta de esa expansión, y además —donde hay
  variantes, como Leyenda y Daima— si lo que se vende es la carta en una variante que no tiene,
  aunque la tenga en otra (`wantedOnSale`, en `src/collections.js`; ésas llevan
  `variantOnly`, y abierta la publicación dice «Te falta esta variante» y en cuáles la tenés).
- **Una publicación abierta es una sola ficha** (2026-12-15): la foto y los datos adentro de
  UNA tarjeta —la del feed, abierta: sus tres renglones y sus carteles sobre la foto— y, al
  pie, el precio con «Escribirle por WhatsApp». En escritorio, la foto a la izquierda (lo que
  deja el alto de la pantalla, hasta 450 px) y los datos a la derecha; **en el teléfono el pie
  queda fijo abajo** mientras se mira la foto (`position: sticky`: por eso ahí la ficha no
  lleva `overflow: hidden`). Lo que hay adentro:
  - **Cómo estás con esa carta, siempre** (con sesión, en una ajena que está en venta): «Te
    falta», «No la tenés» (de una expansión que no empezaste), «Te falta esta variante» o «Ya
    la tenés», con cuántas y **en qué estado** —y si la que se vende está mejor que la tuya, lo
    dice—. El cuadrito de al lado es esa carta como se ve en tu álbum. La regla es
    `cardStanding` (`src/collections.js`), que comparte `standingOf` con el aviso
    (`wantedOnSale`): «te falta» acá es exactamente lo que avisa la campana; lo ata
    `test/standing.test.js` sobre los catálogos de verdad. El texto lo arma `standingText`
    (`src/listing.js`).
  - **La foto se abre en grande al tocarla** (`PhotoZoom`, en `src/Market.jsx`): tapa la
    pantalla (va por portal a `body`), un toque la acerca al doble (`nearWidth`, en
    `src/photo.js`) y se recorre scrolleando; Atrás, Escape y la cruz la cierran sin salir de
    la publicación. La que no llena el cuadro de 3 a 4 lleva de fondo esa misma foto,
    desenfocada.
  - Lo de su dueño («Tu publicación») y lo del admin («Moderación») van en su caja, adentro de
    la ficha y al fondo de los datos.
  - En desarrollo la foto en grande se cierra sola (el modo estricto de React y
    `useCloseOnBack`): se prueba sobre la versión compilada.
- **Cada publicación tiene su dirección, `/p?n=<número>`**: es la que queda en la barra del
  navegador mientras se la mira y la que da el botón **Compartir**. La atiende una función de
  Cloudflare Pages (`functions/p/`, lo único del sitio que no es un archivo estático):
  contesta una página mínima con la foto de portada, el título y el precio en sus etiquetas
  `og:` —es lo que WhatsApp muestra en la vista previa— y a la persona la manda a la
  publicación adentro de la app. La primera forma del enlace, `/p/<número>`, sigue andando.
  Sólo `/p` y `/p/*` pasan por funciones (`public/_routes.json`). Adentro de la app el ruteo
  sigue siendo por el hash: las dos traducciones están en `src/routes.js`.
- **Cada vendedor tiene su catálogo, `/p?v=<número>`**: todo lo suyo que está a la vista, en
  una dirección. Es el feed con un filtro que no está en los desplegables, con una cabecera
  que dice de quién es y un botón para compartirlo; la tarjeta de WhatsApp lleva su nombre y
  la foto de la publicación más nueva, y desde una publicación se llega con «Ver todo lo que
  publica». La atiende la misma función que `/p?n=`. **«Las mías» ES el catálogo propio**
  (2026-12-16): la pestaña lleva a esa dirección, las pestañas siguen a la vista adentro de
  cualquier catálogo, y su dueño ve ahí también lo que no está publicado, con su cartel de
  estado; quien abre el enlace ve sólo lo publicado y lo vendido. El número de la cuenta
  viaja en `/api/yo` (`id`).

Vive en `#mercado` (`src/Market.jsx`, `src/MarketForm.jsx`, `src/PhotoCropper.jsx`, `src/listing.js`, `src/photo.js`)
y viaja aparte del bundle principal.

## Cuánto se usa cada botón

Cada botón declara cómo se llama y **un solo oyente** de clicks los cuenta a todos
(`src/uses.js`, que arranca `main.jsx`):

```jsx
<button data-use="home.export" onClick={openExport}>Exportar</button>
```

Para contar un botón nuevo hacen falta dos renglones, y nada más:

1. el atributo `data-use="zona.boton"` en el botón (o en el enlace, si es una acción);
2. su nombre para el panel en `src/use-labels.js` (`'home.export': 'Exportar'`).

`test/uses.test.js` recorre todos los `<button>` y `<a>` del código: uno sin `data-use`, o un
nombre que no está en la lista, es un test en rojo. Lo que queda afuera a propósito está
anotado ahí con su motivo (las cartas, que ya se miden como «Movieron cartas», y el panel, que
sólo ve el admin).

Los toques se juntan en memoria y viajan de a tandas a `POST /api/uses` (a los 20 segundos del
primero, o cuando la página se va), sólo con sesión. Se leen en el panel, en **Botones**
(`#panel/buttons`): del más usado al menos usado, con cuántas personas distintas tocaron cada
uno y, al final, los que no tocó nadie. Los toques de las cuentas admin no entran.

## El grupo de WhatsApp, en el panel

En **Usuarios** (`#panel/users`) cada cuenta dice en qué está respecto del grupo de WhatsApp de
la app: **Invitar** (dejó su WhatsApp y nadie le escribió), **Invitado** con la fecha, o **En el
grupo**. «Invitar» abre el chat de esa persona con la invitación ya escrita y deja anotado que se
la invitó; el filtro «Grupo» da la lista de a quién falta escribirle, y en la ficha de cada
cuenta se marca que ya entró o se saca una marca puesta de más.

El texto de la invitación y las cuentas de estado viven en `src/group.js`, que viaja con el
panel. **El enlace del grupo no está en este repo** (es público): llega del servidor, en el
resumen del admin (`groupLink`). Sin él no se ofrece «Invitar»; lo ata `test/group.test.js`.

## El marco y el encabezado de cada pantalla

Las tres pantallas —el inicio, el Mercado y el Panel— comparten **un marco** y **un
encabezado**, para que al pasar de una a otra nada salte de lugar:

- **El ancho y la canaleta del contenido están una sola vez**, en dos variables de
  `src/styles.css`: `--page-width` (1120 px) y `--page-gutter` (24 px; 16 en el teléfono).
  Las leen la barra de arriba y el cuerpo de todas las pantallas (`.topbar-inner`, `.column`,
  `.sheet` y `.page-body`). Ninguna pantalla tiene un ancho propio.
- **Una página entera** (el Mercado, el Panel) es `.full-page` > `TopBar` + `.page-scroll` >
  `.page-body`. Esa cáscara también vive en `styles.css`, no en la hoja de cada sección.
- **El encabezado es `src/PageHead.jsx`**: el enlace para salir de una vista de adentro, el
  título con su dibujo y su etiqueta, los botones de esa pantalla a la derecha y, debajo, la
  cinta de colores, que va siempre. No dibuja lo que no le pasan. Los botones de encabezado
  son todos `.page-action` (y `primary` el lleno). El inicio también lleva su título
  («Inicio»); el selector de álbum va debajo.
- **El selector de vista es `src/Segmented.jsx`**, el mismo para las colecciones del inicio,
  las pestañas del Mercado y los períodos del Panel: un riel con la elegida levantada en una
  pastilla que viaja de un lugar a otro. Cada opción lleva su nombre y, si hace falta, un
  segundo renglón con un dato («faltan 12», «3 esperan») y un nombre corto para el teléfono.
  Sus estilos (`.segmented`, `.segment…`) están una sola vez, en `src/styles.css`; la pastilla
  se ubica con dos variables de estilo (cuántos son y cuál está puesto), sin medir nada con
  JavaScript. `use` es el prefijo con el que se nombran sus botones para el contador.
- **El dibujo del título es el mismo con el que se ofrece esa pantalla** en el menú (o en su
  puerta, en las dos pantallas de adentro del Panel): `icon` es un NOMBRE (`home`, `market`,
  `panel`, `users`, `buttons`) y los dos lados se lo piden a `SectionIcon`, en `src/Sidebar.jsx`.

```jsx
<PageHead backLabel="Volver al Mercado" onBack={back} backUse="market.back"
          title="Publicar" icon="market" titleRef={title} />
```

```jsx
<Segmented label="Qué publicaciones ver" use="market.tab." value={tab} onChange={setTab}
           options={[{ id: 'feed', label: 'Todas' }, { id: 'mine', label: 'Las mías' }]} />
```

`test/styles.test.js` ata las cuatro cosas: una regla que le ponga su propio ancho a una de
esas cajas, una pantalla que arme su encabezado o su selector a mano, o un título sin el dibujo
de su pantalla, es un test en rojo.

## La tipografía

Toda la app usa **una sola familia, Chakra Petch** (libre, OFL), servida desde el propio sitio:
`public/fonts/`, cuatro archivos de unos 10 KB cada uno (400, 600, 700 y la cursiva de 700;
sólo las letras del castellano). La declara `src/styles.css`. Los títulos —el nombre de cada
expansión, el número del avance, los de los diálogos— van en su negrita cursiva, y el Panel usa
la misma. **La landing no**: es otro documento, con su Anton en línea, y no baja estos archivos.

- **No vienen de Google ni de ningún otro lado**: la política de seguridad (`font-src 'self'`)
  no lo deja.
- **`font-display: swap`, y sin `preload`.** El texto se ve en el acto con la tipografía del
  aparato y cambia cuando llega la nuestra. Así el primer pintado y la grilla tardan lo mismo
  que sin tipografía propia. Pedirlas por adelantado se midió y atrasa el primer pintado unos
  400 ms, porque compiten con la hoja de estilos; los números están en `test/fonts.test.js`.
  El precio: en la primera visita, con una conexión lenta, lo que va en negrita se ve alrededor
  de un segundo con la tipografía del aparato antes de cambiar.
- **Se guardan un año en el aparato** (`/fonts/*` en `public/_headers`, con `immutable`).
  Por eso **un archivo no se cambia en su lugar**: si cambia el contenido, cambia el nombre. El
  test tiene escrita la huella de cada uno.
- **La imagen de la planilla** (un canvas) usa la misma familia y espera a que esté cargada
  antes de dibujar (`loadSheetFonts`, en `src/ExportDialog.jsx`).
- Lo que la hoja pide en 500 sale en 400, y lo que pide en 800, en 700: lo resuelve el
  navegador. Otro peso de verdad es un archivo más para bajar.

`test/fonts.test.js` ata todo eso, y que la landing conserve la suya.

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
| `expansiones.json` | Cromeros | 1949 cartas en 18 expansiones (la corrida del 1 al 1936 y trece Cartas Especiales, con la letra E), más 10 manuales que se marcan pero no cuentan |
| `leyenda.json` | Leyenda | 1225 cartas en 9 expansiones (383 tienen variantes), más las 18 Cartas únicas, que se marcan pero no cuentan |
| `serie-dorada.json` | Serie Dorada | 232 cartas en 2 expansiones |
| `daima.json` | Daima | 207 cartas en 4 expansiones (las 100 base tienen variantes), más 9 limitadas que se marcan pero no cuentan |

Números al 2026-12-09. Los tests (`test/catalog.test.js`, `test/leyenda.test.js`,
`test/daima.test.js`) atan los rangos, los duplicados y qué variantes ofrece cada carta.

Lo que «se marca pero no cuenta» lleva `"contabiliza": false`: queda fuera del avance, de
los filtros que no son «Todas», del festejo y del «te falta N». Que además no se ofrezca al
exportar es otro campo, `"exporta": false`, y sólo lo llevan los manuales: las únicas y las
limitadas son cartas que se cambian.

En Cromeros las cartas van del **1 al 1936** sin huecos ni repetidos. Los sets regulares
son de 136; las excepciones legítimas son Expansión 1 (129), Cartas Ocultas (6), Especial
GT (129) y las dos de Batalla Final (88 cada una). Ese patrón de 136 es la forma de darse
cuenta si un rango quedó mal cargado.

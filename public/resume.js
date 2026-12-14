/* LO PRIMERO QUE CORRE EN LA LANDING, Y BLOQUEANTE A PROPÓSITO.
 *
 * `/` es la landing, o sea una página para alguien que todavía no tiene cuenta. Pero a `/`
 * también llega gente que SÍ la tiene, y sobre todo llega la app instalada: hay
 * instalaciones cuyo `start_url` quedó apuntando acá y en iPhone eso NO SE PUEDE CAMBIAR
 * NUNCA — Safari congela el manifest en el momento de «Añadir a pantalla de inicio» y no lo
 * vuelve a leer. Así que la regla es que `/` no puede ser un callejón sin salida para nadie
 * que ya entró alguna vez, y esa regla tiene que valer para siempre.
 *
 * Por eso es un `<script src>` sin `async` ni `defer`, lo primero del `<head>`: frena el
 * parseo, decide, y redirige ANTES de que se pinte un pixel. Con `async` el que tiene
 * sesión vería un flash de página de venta antes de sus cartas cada vez que abre la app.
 *
 * Es al revés que `early.js`, que va `async` justamente para no frenar nada — y no es
 * una contradicción: ahí lo que importa es no demorar el primer pintado, y acá lo que
 * importa es que el primer pintado no sea el equivocado.
 *
 * Y va en un archivo y no en línea porque la CSP es `script-src 'self'` sin
 * `'unsafe-inline'`. Se podría poner el hash del script en la cabecera, pero entonces
 * cualquiera que toque este archivo sin acordarse de actualizar `_headers` rompe la
 * redirección EN SILENCIO: el que abre la app instalada cae en la landing y nadie se
 * entera. Un pedido chiquito es más barato que esa clase de falla. */
;(function () {
  'use strict'

  var TOKEN = 'dbz-cromeros-token'
  /* La marca la lee `Reinstall.jsx` para ofrecer el arreglo. Va en `sessionStorage` y no
     en la dirección: es de esta apertura de la app y no algo que convenga que alguien pegue
     en un chat. */
  var FROM_ROOT = 'dbz-cromeros-from-root'

  var runningAsApp = false
  try {
    runningAsApp =
      (window.matchMedia && matchMedia('(display-mode: standalone)').matches) ||
      navigator.standalone === true
  } catch (e) { /* un navegador viejo sin matchMedia no es una app instalada */ }

  var hasToken = false
  try { hasToken = !!localStorage.getItem(TOKEN) } catch (e) { /* modo privado */ }

  /* Llegar acá corriendo como app quiere decir una sola cosa: esa instalación todavía
     apunta a `/`. No rompe nada —abajo se redirige igual— pero se puede mejorar, así que
     se deja anotado y la app ofrece reinstalar. Si el `start_url` ya se actualizó, este
     archivo no corre nunca y el cartel no aparece jamás. */
  if (runningAsApp) { try { sessionStorage.setItem(FROM_ROOT, '1') } catch (e) {} }

  /* EL VISITANTE DE LA LANDING, ANTES DE REDIRIGIR A NADIE. Va acá y no en early.js
     por una razón física: al que tiene sesión este archivo lo saca de la página en el
     renglón de abajo, y un script async pierde esa carrera — el beacon no salía nunca.
     `sendBeacon` está diseñado para sobrevivir a la navegación, así que mandarlo acá,
     un instante antes del replace, cuenta a TODOS los que pasan por la puerta — que es
     lo que pidió Angel: personas, tengan o no sesión.

     El `vid` es un ID AL AZAR de 16 hex en localStorage: anónimo, first-party, sin un
     dato de la persona. «Misma persona» = mismo navegador, que es el techo honesto.
     Sin `crypto.getRandomValues` no se inventa un id (serían todos iguales): se cuenta
     la visita cruda sola. El cuerpo va en texto plano — pedido simple, sin OPTIONS — y
     la dirección de la API está escrita acá igual que en `api.js`: este
     archivo es estático y no puede importarla. */
  try {
    var vid = ''
    try {
      vid = localStorage.getItem('dbz-cromeros-vid') || ''
      if (!/^[a-f0-9]{16}$/.test(vid)) {
        vid = ''
        if (window.crypto && crypto.getRandomValues) {
          var bytes = new Uint8Array(8)
          crypto.getRandomValues(bytes)
          for (var i = 0; i < 8; i++) vid += (bytes[i] + 256).toString(16).slice(1)
          localStorage.setItem('dbz-cromeros-vid', vid)
        }
      }
    } catch (e) { vid = '' /* modo privado: visita cruda sin único */ }
    /* DE DÓNDE VIENE (2026-12-14): el quinto campo es el NOMBRE DEL SITIO de donde llegó la
       visita —`l.facebook.com`—, o `app:<paquete>` cuando Android dice qué app abrió el enlace.
       NUNCA la dirección entera: el camino y los parámetros de la página de origen no son
       nuestros para guardar. El servidor lo reduce a una lista cerrada (`sourceOf`, en
       pulse.js). Vacío es «sin referencia», y van los cinco campos igual: con cuatro, el
       servidor entiende que es un front de antes y que no se sabe. Sólo letras, números, puntos
       y guiones: el servidor parte el aviso por `|`. */
    var from = ''
    try {
      var m = /^([a-z][a-z0-9+.-]*):\/\/([^\/?#]+)/i.exec(document.referrer || '')
      if (m) {
        var site = m[2].toLowerCase().replace(/:\d+$/, '')
        if (/^[a-z0-9._-]{1,80}$/.test(site)) from = (m[1].toLowerCase() === 'android-app' ? 'app:' : '') + site
      }
    } catch (e) { from = '' }
    if (navigator.sendBeacon) {
      var api = /(^|\.)cromeros\.com\.ar$/.test(location.hostname) ? 'https://api.cromeros.com.ar' : ''
      navigator.sendBeacon(api + '/api/pulse', 'v1|' + vid + '|' + (hasToken ? 1 : 0) + '|' + (runningAsApp ? 1 : 0) + '|' + from)
    }
  } catch (e) { /* medir jamás puede frenar el ruteo */ }

  var rest = location.search + location.hash

  /* Con sesión, a las cartas. Sin sesión pero corriendo como app, al formulario: a alguien
     que ya se tomó el trabajo de instalarla no hay nada que venderle. */
  if (hasToken) location.replace('/collection' + rest)
  else if (runningAsApp) location.replace('/login' + rest)
})()

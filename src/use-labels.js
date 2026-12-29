/* CÓMO SE LLAMA CADA BOTÓN EN EL PANEL (ver uses.js, que es el que los cuenta).
 *
 * En el código cada botón declara un nombre corto (`data-use="home.export"`); acá está lo que
 * lee Angel en la pantalla «Botones» del panel: «Exportar», en «Inicio». Sólo lo importa el
 * panel, así que viaja con él y no con la app.
 *
 * ESTA LISTA ES TAMBIÉN LA QUE DEJA VER LOS BOTONES QUE NADIE TOCÓ. El servidor sólo sabe de
 * los que recibieron algún toque; los que faltan salen de acá, en cero. Por eso un botón nuevo
 * se anota en los dos lados —el atributo en el JSX y su renglón acá—, y `test/uses.test.js` no
 * deja que se separen: un `data-use` que no está acá, o un renglón de acá que ya no usa ningún
 * botón, es un test en rojo.
 *
 * La ZONA es el primer tramo del nombre. */
import { COLLECTIONS } from './collections.js'
import { CONDITIONS } from './conditions.js'

export const USE_ZONES = {
  bar: 'Barra de arriba',
  menu: 'Menú',
  home: 'Inicio',
  card: 'Al marcar una carta',
  add: 'Agregar por número',
  bulk: 'Carga masiva',
  export: 'Exportar',
  footer: 'Pie de página',
  account: 'Cuenta',
  market: 'Mercado',
  publish: 'Publicar en el Mercado',
  crop: 'Recortar una foto',
  login: 'Pantalla de entrada',
  install: 'Instalar la app',
  app: 'Avisos y errores',
}

export const USE_LABELS = {
  'bar.menu': 'Abrir el menú',
  'bar.theme': 'Cambiar el tema',
  'bar.account': 'Abrir la cuenta (el círculo)',
  'bar.account.profile': 'Cuenta: Mi perfil',
  'bar.account.logout': 'Cuenta: Cerrar sesión',
  'bar.bell': 'Abrir la campana',
  'bar.bell.item': 'Campana: una publicación',
  'bar.bell.all': 'Campana: Ver todas en el Mercado',

  'menu.home': 'Inicio',
  'menu.market': 'Mercado',
  'menu.panel': 'Panel',
  'menu.collections': 'Colecciones',
  'menu.collections.done': 'Colecciones: Listo',
  'menu.close': 'Cerrar el menú',

  /* Un renglón por álbum: salen de la lista de colecciones, así una nueva aparece sola. */
  ...Object.fromEntries(COLLECTIONS.map((c) => [`home.album.${c.id}`, `Álbum: ${c.name}`])),
  'home.filter.all': 'Filtro: Todas',
  'home.filter.missing': 'Filtro: Me faltan',
  'home.filter.duplicates': 'Filtro: Repetidas',
  'home.filter.replace': 'Filtro: Para reemplazar',
  'home.filter.variants': 'Filtro: Faltan variantes',
  'home.add-number': 'Agregar por número',
  'home.bulk': 'Carga masiva',
  'home.finishes': 'Acabados',
  'home.finishes.close': 'Acabados: Cerrar',
  'home.export': 'Exportar',
  'home.market': 'Mercado (barra de abajo del teléfono)',
  'home.almost': '«Te falta N»: ir a esa expansión',
  'home.fold': 'Abrir o plegar una expansión',
  'home.celebration.close': 'Festejo: ¡Gracias!',

  ...Object.fromEntries(CONDITIONS.map((c) => [`card.condition.${c.id}`, `Estado: ${c.label}`])),
  'card.condition.cancel': 'Estado: Cancelar',
  'card.variant.pick': 'Elegir una variante',
  'card.variant.cancel': 'Variante: Cancelar',

  'add.submit': 'Agregar',
  'add.close': 'Cerrar',

  'bulk.scope.expansion': 'Paso 1: Una expansión entera',
  'bulk.scope.range': 'Paso 1: Un tramo de números',
  'bulk.scope.all': 'Paso 1: Todo el álbum',
  'bulk.scope.cancel': 'Paso 1: Cancelar',
  'bulk.details.next': 'Paso 2: Siguiente',
  'bulk.details.back': 'Paso 2: Atrás',
  'bulk.details.cancel': 'Paso 2: Cancelar',
  'bulk.confirm.yes': 'Paso 3: Sí, marcar',
  'bulk.confirm.back': 'Paso 3: Volver',
  'bulk.confirm.cancel': 'Paso 3: Cancelar',
  'bulk.done.undo': 'Al terminar: Deshacer',
  'bulk.done.close': 'Al terminar: Cerrar',
  'bulk.error.retry': 'Si falló: Probar de nuevo',
  'bulk.error.cancel': 'Si falló: Cancelar',

  'export.list.missing': 'Lista: Las que me faltan',
  'export.list.duplicates': 'Lista: Las repetidas',
  'export.list.owned': 'Lista: Las que ya tengo',
  'export.list.missingvariants': 'Lista: Me faltan variantes',
  'export.list.sheet': 'Lista: La planilla de variantes',
  'export.list.cancel': 'Lista: Cancelar',
  'export.condition.toggle': 'Estado: marcar o desmarcar uno',
  'export.condition.next': 'Estado: Seguir',
  'export.condition.other': 'Estado: Elegir otra lista',
  'export.condition.close': 'Estado: Cerrar',
  'export.expansions.all': 'Expansiones: Todas',
  'export.expansions.toggle': 'Expansiones: marcar o desmarcar una',
  'export.expansions.show': 'Expansiones: Ver la lista',
  'export.expansions.other': 'Expansiones: Elegir otra lista',
  'export.expansions.close': 'Expansiones: Cerrar',
  'export.text.copy': 'Copiar la lista',
  'export.text.other': 'Con la lista hecha: Elegir otras expansiones',
  'export.text.close': 'Con la lista hecha: Cerrar',
  'export.sheet.expansion': 'Planilla: elegir la expansión',
  'export.sheet.show': 'Planilla: Ver la planilla',
  'export.sheet.other': 'Planilla: Elegir otra lista',
  'export.sheet.close': 'Planilla: Cerrar',
  'export.sheet.copy': 'Planilla: Copiar imagen',
  'export.sheet.download': 'Planilla: Descargar imagen',
  'export.sheet.back': 'Planilla: Volver',

  'footer.export': 'Exportar',
  'footer.backup': 'Bajar una copia',
  'footer.restore': 'Restaurar una copia',
  'footer.restore.confirm': 'Restaurar: Reemplazar por la copia',
  'footer.restore.cancel': 'Restaurar: Cancelar',
  'footer.orphans': 'Sacarlas (cartas que ya no están en el catálogo)',
  'footer.orphans.confirm': 'Sacarlas: Sacarlas igual',
  'footer.orphans.cancel': 'Sacarlas: Cancelar',
  'footer.password': 'Cambiar mi clave',
  'footer.logout': 'Salir',
  'footer.write': 'Escribime (WhatsApp)',
  'footer.alias': 'Copiar el alias',

  'account.profile.save': 'Mi perfil: Guardar',
  'account.profile.close': 'Mi perfil: Cerrar',
  'account.profile.reload': 'Mi perfil no cargó: Recargar',
  'account.profile.dismiss': 'Mi perfil no cargó: Cerrar',
  'account.password.submit': 'Cambiar la clave: Cambiarla',
  'account.password.cancel': 'Cambiar la clave: Mejor no',
  'account.password.done': 'Cambiar la clave: Listo',

  'market.tab.feed': 'Pestaña: Todas',
  'market.tab.mine': 'Pestaña: Las mías',
  'market.tab.review': 'Pestaña: Por aprobar',
  'market.create': 'Crear publicación',
  'market.card': 'Abrir una publicación',
  'market.back': 'Volver al Mercado',
  'market.retry': 'Reintentar',
  'market.more': 'Ver más publicaciones',
  'market.more.retry': 'Ver más publicaciones: Reintentar',
  'market.listing.contact': 'Publicación: Escribirle por WhatsApp',
  'market.listing.share': 'Publicación: Compartir',
  'market.listing.photo': 'Publicación: ver otra foto',
  'market.listing.zoom': 'Publicación: ver la foto en grande',
  'market.zoom.toggle': 'Foto en grande: acercar o alejar',
  'market.zoom.close': 'Foto en grande: Cerrar',
  'market.listing.seller': 'Publicación: Ver todo lo que publica',
  'market.listing.profile': 'Publicación: Completar mi perfil',
  'market.action.publish': 'Mi publicación: Publicar',
  'market.action.pause': 'Mi publicación: Pausar',
  'market.action.edit': 'Mi publicación: Editar',
  'market.action.resume': 'Mi publicación: Volver a publicar',
  'market.action.sold': 'Mi publicación: Marcar como vendido',
  'market.action.delete': 'Mi publicación: Borrar',
  'market.action.approve': 'Revisión: Aprobar',
  'market.action.reject': 'Revisión: No aprobar',
  'market.confirm.delete': 'Confirmar: Sí, borrar',
  'market.confirm.sold': 'Confirmar: Sí, lo vendí',
  'market.confirm.reject': 'Confirmar: No aprobar',
  'market.confirm.cancel': 'Confirmar: Cancelar',
  'market.edit.back': 'Editar: Volver a la publicación',
  'market.catalog.share': 'Catálogo de un vendedor: Compartir',
  'market.missing.feed': 'Publicación que ya no está: Ir al Mercado',
  'market.empty.feed': 'Catálogo vacío: Ir al Mercado',
  'market.join.login': 'Sin sesión: Entrar',
  'market.join.signup': 'Sin sesión: Crear cuenta',
  'market.bar.login': 'Sin sesión: Entrar (barra de arriba)',
  'market.notice.review': 'Aviso al entrar: Ver por aprobar',
  'market.notice.wanted': 'Aviso al entrar: Verlas (las que te faltan)',

  'publish.submit': 'Publicar',
  'publish.cancel': 'Cancelar',
  'publish.discard': 'Descartar',
  'publish.save': 'Editar: Guardar cambios',
  'publish.save.cancel': 'Editar: Cancelar',
  'publish.photo.add': 'Agregar una foto',
  'publish.photo.crop': 'Recortar una foto',
  'publish.photo.remove': 'Sacar una foto',
  'publish.profile': 'Completar mi perfil',

  'crop.use': 'Usar este recorte',
  'crop.whole': 'Entera',
  'crop.fill': 'Llenar',
  'crop.turn': 'Girar',
  'crop.cancel': 'Cancelar',

  'login.submit': 'Entrar o crear la cuenta',
  'login.switch': 'Pasar de entrar a crear cuenta (o al revés)',
  'login.show-password': 'Ver la clave',
  'login.forgot': 'Me olvidé la clave',

  'install.yes': 'Instalar',
  'install.no': 'Ahora no',
  'install.reinstall.close': 'Cartel de reinstalar: Entendido',

  'app.notice.close': 'Aviso: Entendido',
  'app.wanted.see': 'Se vende una carta que te falta: Verlas en el Mercado',
  'app.wanted.later': 'Se vende una carta que te falta: Ahora no',
  'app.trouble.retry': 'Sin conexión: Reintentar ahora',
  'app.trouble.contact': 'Sin conexión: Avisame por WhatsApp',
  'app.trouble.logout': 'Sin conexión: Salir de la cuenta',
  'app.error.retry': 'Algo falló: Reintentar o Recargar',
}

/* LOS QUE SÓLO VE EL ADMIN. Los toques de las cuentas admin no entran en el resumen (el
   servidor los deja afuera al leer), así que estos estarían en cero para siempre: no se listan
   entre «los que nadie tocó», que sería leer mal el dato. */
export const ADMIN_USES = new Set([
  'menu.panel',
  'market.tab.review',
  'market.notice.review',
  'market.action.approve',
  'market.action.reject',
  'market.confirm.reject',
])

export const zoneOf = (key) => key.split('.')[0]

/* EL RANKING: lo que mandó el servidor (ya viene del más usado al menos usado, como
   `[nombre, veces, personas]`) y, detrás, los botones que existen y no recibieron ningún
   toque, en el orden de la lista de arriba.

   Un nombre que no está en la lista se muestra igual, con el nombre crudo: es un botón de una
   versión de la app que alguien todavía tiene abierta, o uno al que le falta su renglón acá.
   Esconderlo sería perder el dato en silencio. */
export function rankUses(uses = [], { labels = USE_LABELS, adminOnly = ADMIN_USES } = {}) {
  const seen = new Set()
  const rows = []
  for (const [key, times, people] of uses) {
    seen.add(key)
    rows.push({ key, zone: zoneOf(key), label: labels[key] ?? key, known: key in labels, times, people })
  }
  for (const key of Object.keys(labels)) {
    if (seen.has(key) || adminOnly.has(key)) continue
    rows.push({ key, zone: zoneOf(key), label: labels[key], known: true, times: 0, people: 0 })
  }
  return rows
}

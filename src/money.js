/* CÓMO SE ESCRIBE UN PRECIO: «$ 3.000», en pesos enteros y con el punto de miles de acá.
   Vive aparte de `listing.js` —que viaja con el Mercado— porque también lo dice el aviso de
   «se vende una carta que te falta», que sale al abrir la app y va en el bundle principal. */
const PESOS = new Intl.NumberFormat('es-AR')
export const formatPrice = (price) => `$ ${PESOS.format(price)}`

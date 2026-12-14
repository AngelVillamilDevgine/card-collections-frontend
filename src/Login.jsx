// La pantalla de entrada. Un solo formulario que hace las dos cosas: si no tenés
// cuenta, la crea. Dos pantallas separadas para dos campos iguales no se justifican.
//
// No usa la clase .sheet del resto de la app: acá no hay contenido que fluya hacia
// abajo, hay una sola cosa y va en el medio de la pantalla.
import { useEffect, useRef, useState } from 'react'
import { login, signup, pulse } from './api'
import { albumNames } from './collections'
import { whatsappTo, forgotPasswordText } from './contact'
import { routeHash, signupArrival } from './routes'

/* LA LLEGADA AL FORMULARIO, para la pasarela del panel: con qué botón de la landing se
   llegó (`?f=`), o directo. Lista cerrada — lo que no está acá cuenta como directo, así
   que un enlace pegado con una `f` inventada no estrena claves. Los valores son los
   mismos literales que pone `index.html` y que acepta `PULSE_KEYS` en el backend; el
   contrato de este lado lo ata `pages.test.js`.

   La marca es de MÓDULO y no un estado: una llegada es una carga de página. Salir y
   volver a caer en el formulario no es una llegada nueva, y el doble montaje de
   StrictMode tampoco. */
const FROM = new Set(['hero', 'closing', 'hero-acct', 'closing-acct'])
let arrivalSent = false

/* POR QUÉ CAMINO LLEGÓ ESTA CARGA DE PÁGINA, leído UNA vez al cargar el módulo: la query
   (`?f=hero`) se va de la barra apenas monta la app —`syncPath` la tira— y para cuando la
   persona termina de escribir ya no está. Lo usan el aviso de llegada y el alta, que se lo manda
   al servidor para que el panel pueda partir los registros por camino. */
const ARRIVAL = (() => {
  try { return signupArrival(location.search, routeHash(), FROM) } catch { return 'direct' }
})()

/* El mismo mínimo que `MIN_PASSWORD_LENGTH` del backend (auth.js). El servidor es el que
   manda; esto sólo evita un viaje para decir lo que ya se sabe. */
const MIN_PASSWORD_LENGTH = 8

/* Quien se olvida la clave no tiene ningún camino solo: no hay mail de recupero ni
   cambio de clave (la app no manda correo, y el servidor tampoco puede: rebota antes de
   llegar a Gmail). Así que el camino es hablar con Angel, y que sea de un toque.
   El texto ya viene escrito y dice de qué sitio se trata: él atiende varios. El número y
   los textos viven en contact.js, que usa también el pie de la app. */

export default function Login({ onLogin, notice }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  /* La landing tiene dos botones que llevan al mismo lugar: «Anotá tus faltantes» viene con
     `?new=1` y «Ya tengo cuenta» sin nada. Sale de la dirección y no de otro lado para que
     el enlace se pueda pegar en cualquier parte y siga queriendo decir lo mismo. */
  const [isSignup, setIsSignup] = useState(() => {
    try { return new URLSearchParams(location.search).get('new') === '1' } catch { return false }
  })
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const typedSent = useRef(false)

  useEffect(() => {
    if (arrivalSent) return
    arrivalSent = true
    /* «market» no es una clave del pulso: llegar desde el Mercado cuenta como directo. */
    pulse(FROM.has(ARRIVAL) ? `login:${ARRIVAL}` : 'login:direct')
  }, [])

  /* DÓNDE SE CAE EL ALTA. Dos marcas, las dos sólo al crear la cuenta y con el visitante
     anónimo de siempre (`login:*` lo cuenta por persona): `login:typed` la primera vez que
     escribe algo —llegó al formulario y le interesó— y `login:error` cuando el alta le
     contesta que no. Entre las dos y los «se anotaron» se ve si se van sin escribir (la
     propuesta no convenció) o si escriben y algo los frena (fricción). */
  function markTyped() {
    if (!isSignup || typedSent.current) return
    typedSent.current = true
    pulse('login:typed')
  }

  async function handleSubmit(ev) {
    ev.preventDefault()
    setError(null)
    /* La regla de largo se dice ANTES de viajar: el servidor la repite y manda, pero ir y
       volver para enterarse de que faltaba una letra es un viaje que en un teléfono con
       datos son segundos. */
    if (isSignup && password.length < MIN_PASSWORD_LENGTH) {
      setError(`La clave necesita al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
      pulse('login:error')
      return
    }
    setSubmitting(true)
    try {
      onLogin(await (isSignup ? signup(username.trim(), password, ARRIVAL) : login(username.trim(), password)))
    } catch (e) {
      setError(e.message)
      setSubmitting(false)
      if (isSignup) pulse('login:error')
    }
  }

  return (
    <main className="login">
      <div className="login-box">
        <img className="login-logo" src="./logo.png" alt="Dragon Ball Z"
             width="660" height="168" />
        {/* Los álbumes salen de `COLLECTIONS`: acá decía «Cartas Cromeros · 2007–2008» y
            quedó sin cambiar el día que entró Leyenda, que es de otra editorial y de otra
            década. Es lo primero que lee alguien que llega. */}
        {/* h1 y no p: era el único «título» de la página y el lector de pantalla no
            tenía a dónde saltar. El peso lo tapa .login-tagline, así se ve igual. */}
        <h1 className="login-tagline">Mi colección · {albumNames()}</h1>

        {/* Sólo al crear la cuenta: qué te da y cuánto cuesta. Lo que dice es verdad de
            hoy —gratis, se guarda solo, y el mail no recibe nada porque el servidor no
            manda correo—; si alguna deja de serlo, se saca el renglón. */}
        {isSignup && (
          <ul className="login-pitch">
            <li>Marcá lo que tenés y lo que te falta, con un toque</li>
            <li>Se guarda solo, y lo ves desde el celular y la compu</li>
            <li>Gratis, tu email es tu usuario</li>
          </ul>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            {isSignup ? 'Tu mail' : 'Mail o usuario'}
            {/* type="email" sólo al crear la cuenta. Al entrar va de texto: hay cuentas
                viejas con nombre a secas, y el navegador no las dejaría escribirlo. */}
            <input
              type={isSignup ? 'email' : 'text'}
              value={username}
              onChange={(ev) => { markTyped(); setUsername(ev.target.value) }}
              autoComplete={isSignup ? 'email' : 'username'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              autoFocus
              required
            />
          </label>

          <label>
            Clave
            <span className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(ev) => { markTyped(); setPassword(ev.target.value) }}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                required
              />
              <button data-use="login.show-password"
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-pressed={showPassword}
              >
                {showPassword ? 'Ocultar' : 'Ver'}
              </button>
            </span>
          </label>
          {isSignup && <p className="login-hint">Al menos {MIN_PASSWORD_LENGTH} caracteres.</p>}

          {/* Si llegaste acá porque se venció la sesión, que se diga: si no, la
              colección entera desaparece de golpe y sin ninguna explicación. */}
          {notice && !error && <p className="notice-session">{notice}</p>}
          {error && <p className="error" role="alert">{error}</p>}

          <button data-use="login.submit" type="submit" className="primary" disabled={submitting}>
            {submitting ? 'Un segundo…' : isSignup ? 'Crear mi colección' : 'Entrar'}
          </button>

          <button data-use="login.switch"
            type="button"
            className="secondary"
            onClick={() => { setIsSignup(!isSignup); setError(null) }}
          >
            {isSignup ? 'Ya tengo cuenta' : 'No tengo cuenta todavía'}
          </button>

          {/* Sólo al entrar: a quien está creando la cuenta no se le perdió ninguna
              clave todavía. Se manda lo que haya escrito en el campo de usuario, así
              Angel no tiene que preguntar quién es. */}
          {!isSignup && (
            <a data-use="login.forgot"
              className="forgot"
              href={whatsappTo(forgotPasswordText(username.trim()))}
              target="_blank"
              rel="noopener noreferrer"
            >
              Me olvidé la clave
            </a>
          )}
        </form>
      </div>
    </main>
  )
}

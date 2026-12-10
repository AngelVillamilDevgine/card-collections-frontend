import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './ErrorBoundary'
import './styles.css'
import { applyTheme, readTheme } from './theme'
import { startUseTracking } from './uses'

/* El tema ya lo puso `early.js` antes de pintar; acá se repite por si ese script perdió la
   carrera (va `async`) y para dejar el color de la barra del sistema, que él no toca. */
applyTheme(readTheme())

/* El contador de botones: UN oyente de clicks para toda la app, fuera de React (ver uses.js). */
startUseTracking()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* El último recurso: sin esto, cualquier throw en render es una pantalla en blanco
        sin una letra. Ver ErrorBoundary.jsx. */}
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

/* El service worker no guarda nada (ver public/sw.js): está para que el teléfono la
   ofrezca como app. Si falla, la app anda igual — por eso el catch vacío. */
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

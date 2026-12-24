import '@fontsource/b612/latin-400.css'
import '@fontsource/b612/latin-700.css'
import './estilos.css'
import initSwe3 from 'swe3wasm'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

const raiz = document.getElementById('raiz')!

initSwe3().then(
  (swe) => createRoot(raiz).render(<StrictMode><App swe={swe} /></StrictMode>),
  (e: unknown) => {
    raiz.textContent = `No se pudo cargar el motor de efemérides: ${e instanceof Error ? e.message : String(e)}`
  },
)

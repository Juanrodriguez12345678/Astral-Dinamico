import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5173'
const escritorio = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  use: { baseURL, locale: 'es-CO', timezoneId: 'America/Bogota' },
  projects: [
    { name: 'interfaz', testMatch: ['app.spec.ts', 'capturas.spec.ts', 'chat.spec.ts'], use: escritorio },
    {
      // Va después y a solas, para no medir la carga de las demás pruebas. Sin límite de refresco,
      // el tiempo entre cuadros es lo que de verdad cuesta cada uno.
      name: 'rendimiento', testMatch: 'rendimiento.spec.ts', dependencies: ['interfaz'], fullyParallel: false,
      use: { ...escritorio, launchOptions: { args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] } },
    },
  ],
  webServer: {
    // Carpeta aparte: `dist` es lo que está publicado en el servidor.
    command: 'npx vite preview --outDir dist-prueba',
    url: baseURL,
    // Si `npm run dev` ocupa el puerto, falla en vez de probar la versión sin compilar.
    reuseExistingServer: false,
  },
})

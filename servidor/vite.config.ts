import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Un solo archivo con src/core dentro. El SDK y el motor se instalan aparte, en el contenedor.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: false,
  build: { ssr: 'src/index.ts', outDir: 'dist', emptyOutDir: true, target: 'node22' },
  ssr: { noExternal: ['luxon'] },
})

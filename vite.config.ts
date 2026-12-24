import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// El puerto es fijo: localStorage depende de él (ver CLAUDE.md).
const local = { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8787' } }

export default defineConfig({
  plugins: [react()],
  server: local,
  preview: local,
  worker: { format: 'es' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
})

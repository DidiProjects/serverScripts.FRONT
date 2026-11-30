import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// Isolated mode on 3014 (docs/ARQUITETURA.md); the Module Federation remote comes in 0.2.
export default defineConfig({
  plugins: [react()],
  server: { port: 3014 },
  preview: { port: 3014 },
  resolve: {
    alias: { '@': resolve(import.meta.dirname, 'src') },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    testTimeout: 15_000,
  },
})

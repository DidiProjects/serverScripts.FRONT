import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { federation } from '@module-federation/vite'
import { resolve } from 'node:path'

// The remote `scripts` the trem.FRONT loads (docs/ARQUITETURA.md, section 2). The shared packages
// are singletons in the shell's version range: raising one here means raising it there.
export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'scripts',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/remote/App.tsx',
        './manifest': './src/remote/manifest.ts',
      },
      shared: {
        react: { singleton: true, requiredVersion: '^19.3.0' },
        'react-dom': { singleton: true, requiredVersion: '^19.3.0' },
        'react-router': { singleton: true, requiredVersion: '^7.18.0' },
        '@mui/material': { singleton: true, requiredVersion: '^9.5.0' },
        '@emotion/react': { singleton: true },
        '@emotion/styled': { singleton: true },
      },
      dts: false,
    }),
  ],
  server: { port: 3014, origin: 'http://localhost:3014' },
  preview: { port: 3014 },
  build: { target: 'esnext' },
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

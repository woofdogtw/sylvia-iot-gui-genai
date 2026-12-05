import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/__tests__/setup.js'],
    exclude: ['e2e/**', 'node_modules/**'],
    // Component tests wait for Quasar dialog transitions; parallel runs can be slow.
    testTimeout: 30000,
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      include: ['src/**'],
      exclude: ['src/__tests__/**'],
    },
  },
  resolve: {
    alias: [
      { find: 'src', replacement: path.resolve(__dirname, 'src') },
      { find: 'stores', replacement: path.resolve(__dirname, 'src/stores') },
      { find: 'layouts', replacement: path.resolve(__dirname, 'src/layouts') },
      { find: 'pages', replacement: path.resolve(__dirname, 'src/pages') },
      { find: 'boot', replacement: path.resolve(__dirname, 'src/boot') },
      // Quasar wrapper functions (defineBoot, defineRouter, defineStore), same as the app-vite default.
      { find: '#q-app', replacement: '@quasar/app-vite' },
      // Quasar's default export is the SSR build; component tests in jsdom need the client build.
      { find: /^quasar$/, replacement: 'quasar/dist/quasar.client.js' },
    ],
  },
})

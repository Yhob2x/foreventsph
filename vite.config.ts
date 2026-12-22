/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import laravel from 'laravel-vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    laravel({
      input: ['resources/css/app.css', 'resources/js/app.tsx'],
      refresh: true,
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./resources/js', import.meta.url)),
    },
  },
  server: {
    watch: { ignored: ['**/vendor/**', '**/storage/**', '**/foreventsph-frontend/**', '**/.claude/**'] },
  },
  test: {
    environment: 'jsdom',
    // Same origin as the Laravel app, so share and verification links match production behaviour.
    environmentOptions: { jsdom: { url: 'http://localhost:8000' } },
    globals: true,
    include: ['tests/frontend/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/frontend/support/setup.ts'],
    css: false,
  },
})

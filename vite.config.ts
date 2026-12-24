/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import laravel from 'laravel-vite-plugin'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    // Not for Vitest: the plugin sees a dev server there and refuses to start when CI is set.
    !process.env.VITEST && laravel({
      input: ['resources/css/app.css', 'resources/js/app.tsx'],
      refresh: true,
    }),
    react(),
    tailwindcss(),
    // Installable app on phones (owner request 2026-12-20). Caches only built assets, never pages or API data.
    // The worker is built into public/build and served from /sw.js (routes/web.php) so it controls the whole site.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      scope: '/',
      manifest: {
        name: 'foreventsPh',
        short_name: 'foreventsPh',
        description: 'Find event suppliers in Kabankalan City, Negros Occidental.',
        lang: 'en-PH',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: null,
        inlineWorkboxRuntime: true,
        modifyURLPrefix: { '': '/build/' },
        // Only what every page needs. Precaching each page's own file made a visitor's phone download the
        // admin pages and the supplier workspace too; those come from the browser cache once visited.
        globPatterns: ['assets/app-*.{js,css}', 'assets/*-latin-wght-*.woff2'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./resources/js', import.meta.url)),
    },
  },
  server: {
    watch: { ignored: ['**/vendor/**', '**/storage/**', '**/.claude/**'] },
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

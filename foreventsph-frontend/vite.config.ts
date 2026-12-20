/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Installable app on phones (owner request 2026-12-20). Caches only the app shell, never API data.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'foreventsPh',
        short_name: 'foreventsPh',
        description: 'Find event suppliers in Kabankalan City, Negros Occidental.',
        lang: 'en-PH',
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
        navigateFallback: '/index.html',
        // API, auth and storage requests always go to the network (private and live data).
        navigateFallbackDenylist: [/^\/api\//, /^\/sanctum\//, /^\/storage\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The HEIC converter (~3 MB) loads on demand only when a supplier picks a HEIC photo.
        globIgnores: ['**/heic-to-*.js'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/frontend/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/frontend/support/setup.ts'],
    css: false,
  },
})

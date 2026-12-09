import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [vue(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icons/boardview.svg', 'icons/apple-touch.png'],
    manifest: {
      id: '/', name: 'Boardview for Penpot', short_name: 'Boardview',
      description: 'Browse Penpot projects and view boards on any screen.',
      start_url: '/', scope: '/', display: 'standalone',
      background_color: '#f7f7fb', theme_color: '#f7f7fb',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{html,js,css,svg,png,woff2}'],
      // Offline shell only. Never cache authenticated metadata or board images.
      navigateFallbackDenylist: [/^\/api(?:\/|$)/],
      cleanupOutdatedCaches: true,
    },
  })],
})

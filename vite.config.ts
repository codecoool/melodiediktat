/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Auf GitHub Pages liegt die App unter /<repo-name>/. Der Workflow setzt BASE_PATH,
// lokal läuft sie unter /.
const base = process.env.BASE_PATH ?? '/';

const buildId = (process.env.GITHUB_SHA ?? 'lokal').slice(0, 7);

export default defineConfig({
  base,
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Melodiediktat',
        short_name: 'Diktat',
        description: 'Erkennt Melodien vom Klavier und gibt sie als ABC-Notation aus.',
        lang: 'de',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#11131a',
        theme_color: '#11131a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
});

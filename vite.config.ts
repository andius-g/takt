import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    publicDir: false as const,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-flat-favicons',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          for (const file of fs.readdirSync(__dirname)) {
            if (/^favicon.*\.png$/i.test(file)) {
              fs.copyFileSync(path.resolve(__dirname, file), path.resolve(distDir, file));
            }
          }
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          id: '/',
          name: 'Stempeluhr & Wochenübersicht',
          short_name: 'Stempeluhr',
          description:
            'Offline-fähige Zeiterfassungs-App mit Stempeluhr, Pixel Watch, Cloud-Sync, ArbZG-Pausenregel, Niedersachsen-Feiertagen, Gleitzeit-Ampel und DIN-A4-PDF-Export.',
          theme_color: '#1b3d4f',
          background_color: '#f7ecec',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'de',
          icons: [
            {
              src: '/favicon_192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/favicon_512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});

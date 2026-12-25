import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** `vite build` = the website; `vite build --mode single` = everything in one HTML file, for places that take only one. */
export default defineConfig(({ mode }) => {
  if (mode === 'single')
    return {
      base: './',
      publicDir: false,
      build: { outDir: 'dist-single' },
      plugins: [
        {
          name: 'drop-icon-links',
          transformIndexHtml: (html) => html.replace(/\s*<link rel="(icon|apple-touch-icon)"[^>]*>/g, ''),
        },
        viteSingleFile(),
      ],
    };
  return {
    /* relative, so the same build works at a domain root and under /spinskate/ on GitHub Pages */
    base: './',
    plugins: [
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
        manifest: {
          name: 'Spinskate',
          short_name: 'Spinskate',
          description: 'A skateboarding game for your phone. No buttons: the phone is the board.',
          lang: 'en',
          display: 'fullscreen',
          display_override: ['fullscreen', 'standalone'],
          background_color: '#dccb9c',
          theme_color: '#dccb9c',
          categories: ['games', 'sports'],
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
    ],
  };
});

import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';
import game from './package.json' with { type: 'json' };

function currentCommit() {
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
}

const define = { __VERSION__: JSON.stringify(game.version), __COMMIT__: JSON.stringify(currentCommit()) };

/** `vite build` = the website; `vite build --mode single` = everything in one HTML file, for places that take only one. */
export default defineConfig(({ mode }) => {
  if (mode === 'single')
    return {
      define,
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
    define,
    /* the version is for people, the hash makes browsers fetch a changed file */
    build: {
      rolldownOptions: {
        output: {
          entryFileNames: `assets/[name]-${game.version}-[hash].js`,
          chunkFileNames: `assets/[name]-${game.version}-[hash].js`,
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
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

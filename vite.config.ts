import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves this repository at https://<user>.github.io/<repository name>/, so every URL
// in the built app must start with that folder name. On GitHub Actions it comes from the repository
// itself (so renaming the repository moves the app with it); locally it's /aaru/.
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
const base = `/${repo || 'aaru'}/`;

// Which build of the app this is, for problem reports: the build date and the code version.
function appBuild(): string {
  const date = new Date().toISOString().slice(0, 10);
  try {
    return `${date} (${execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()})`;
  } catch {
    return date;
  }
}

export default defineConfig({
  base,
  define: { __APP_BUILD__: JSON.stringify(appBuild()) },
  plugins: [
    react(),
    VitePWA({
      // 'prompt' means a new version is downloaded in the background, and the app shows an
      // "update available" button instead of reloading by itself (which could cut off a running sim).
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        // The installed app's name (computers use `name`, phones `short_name`): just Aaru. The full name
        // is the page title and the subtitle inside the app.
        name: 'Aaru',
        short_name: 'Aaru',
        description: 'Aaru: All-Purpose Genshin Calculator. gcsim simulations of your Genshin Impact teams, run on your device.',
        theme_color: '#1b1f2a',
        background_color: '#1b1f2a',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything listed here is saved on the device on first visit, so the app works offline.
        // This includes the gcsim engine (public/gcsim/main.wasm, about 45 MB, 8 MB to download).
        globPatterns: ['**/*.{js,css,html,svg,png,ico,wasm,json}'],
        // The boss data is updated every day without an app update (src/benchmarks): always ask the
        // network first, and use the saved copy only offline.
        globIgnores: ['**/benchmarks.json'],
        runtimeCaching: [{ urlPattern: /benchmarks\.json$/, handler: 'NetworkFirst', options: { cacheName: 'benchmarks', networkTimeoutSeconds: 5 } }],
        // Workbox skips files over 2 MB by default; raise the limit so the engine is cached too.
        maximumFileSizeToCacheInBytes: 64 * 1024 * 1024,
      },
    }),
  ],
});

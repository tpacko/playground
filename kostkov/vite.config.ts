import { execSync } from 'node:child_process';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const git = (args: string) => execSync('git ' + args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** Číslo verze ve hře: kolik změn Kostkova je v gitu, takže s každým nasazením vzroste. */
function version(): string {
  try {
    // servery si stahují jen poslední změnu, z té by vyšla vždycky jednička
    if (git('rev-parse --is-shallow-repository') === 'true') git('fetch --unshallow --quiet');
    return git('rev-list --count HEAD -- .');
  } catch { return process.env.WORKERS_CI_COMMIT_SHA?.slice(0, 7) ?? '?'; }
}

export default defineConfig({
  define: { __VERSION__: JSON.stringify(version()) },
  // relativní cesty, aby hra běžela z jakékoli podsložky hostingu
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-180.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'Kostkov', short_name: 'Kostkov', lang: 'cs', start_url: './', scope: './', display: 'standalone', orientation: 'any',
        description: 'Hra, ve které děti počty vidí a staví.', background_color: '#cfe9f7', theme_color: '#cfe9f7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});

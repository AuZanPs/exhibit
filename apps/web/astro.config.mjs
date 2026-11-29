import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/**
 * The app shell mounts React from a plain module script, not an island (an
 * island's inline loader would break `script-src 'self'`). So in dev:
 * - install React Fast Refresh's preamble, which Astro adds only for islands;
 * - copy the Worker's SPA fallback: a page navigation that matches no file
 *   gets the app shell, and React Router takes it from there. Requests for
 *   /api are left alone so the proxy below can forward them.
 */
const spaShell = {
  name: 'exhibit:spa-shell',
  hooks: {
    'astro:config:setup': ({ command, injectScript }) => {
      if (command !== 'dev') return;
      injectScript(
        'page',
        `import { injectIntoGlobalHook } from "/@react-refresh";
injectIntoGlobalHook(window);
window.$RefreshReg$ = () => {};
window.$RefreshSig$ = () => (type) => type;`,
      );
    },
    'astro:server:setup': ({ server }) => {
      server.middlewares.use((req, _res, next) => {
        const path = (req.url ?? '/').split('?')[0] ?? '/';
        const proxied = path.startsWith('/api/');
        const isPage = req.headers.accept?.includes('text/html') && !path.includes('.');
        if (isPage && !proxied && path !== '/') req.url = '/';
        next();
      });
    },
  },
};

const API_ORIGIN = process.env.EXHIBIT_API_ORIGIN ?? 'http://localhost:8787';

// Static output into dist/, which the API Worker serves as assets.
export default defineConfig({
  output: 'static',
  integrations: [react(), spaShell],
  devToolbar: { enabled: false },
  server: { port: Number(process.env.PORT ?? 5173) },
  vite: {
    plugins: [tailwindcss()],
    envPrefix: ['PUBLIC_', 'VITE_'],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    optimizeDeps: {
      include: ['@hugeicons/react', '@hugeicons/core-free-icons', 'tailwind-merge', 'xlsx'],
    },
    server: {
      strictPort: true,
      proxy: {
        '/api': { target: API_ORIGIN, changeOrigin: false },
      },
    },
    // Never inline scripts: the CSP in public/_headers allows only
    // `script-src 'self'`.
    build: { assetsInlineLimit: 0 },
  },
});

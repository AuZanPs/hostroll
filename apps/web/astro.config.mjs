import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Astro builds one static shell (src/pages/index.astro) and React Router runs
 * the app in the browser, the same split Bukulist uses. In dev:
 * - install React Fast Refresh's preamble (Astro adds it only for islands);
 * - mirror the Worker's SPA fallback, so a deep link gets the shell;
 * - proxy /api to `wrangler dev`, so cookies stay same-origin.
 */
const spaShell = {
  name: 'hostroll:spa-shell',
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
        const path = (req.url ?? '/').split('?')[0];
        const isPage =
          req.headers.accept?.includes('text/html') && !path.includes('.') && !path.startsWith('/api');
        if (isPage && path !== '/') req.url = '/';
        next();
      });
    },
  },
};

export default defineConfig({
  output: 'static',
  integrations: [react(), spaShell],
  devToolbar: { enabled: false },
  server: { port: 5173 },
  vite: {
    plugins: [tailwindcss()],
    server: {
      strictPort: true,
      proxy: { '/api': 'http://localhost:8787' },
    },
    build: { assetsInlineLimit: 0 },
  },
});

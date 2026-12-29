import { scenePacks } from './scripts/scenePacks.mjs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Fetch the app alongside the loader without evaluating it until first paint.
// Vite supplies the hashed production URL. The dev server needs no hint.
function preloadPortfolio() {
  return {
    name: 'preload-portfolio',
    apply: 'build',
    transformIndexHtml(html, { bundle }) {
      const app = Object.values(bundle).find(chunk =>
        chunk.type === 'chunk' && chunk.moduleIds.some(id => id.endsWith('/src/main.jsx')));
      if (!app) return html;
      return [{ tag: 'link', attrs: { rel: 'modulepreload', href: '/' + app.fileName, crossorigin: '' } }];
    }
  };
}

export default defineConfig({
  plugins: [react(), scenePacks(), preloadPortfolio()],
});

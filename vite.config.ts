import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// each build gets its own offline cache, so visitors never keep an old version
const stamp = {
  name: 'stamp-sw', apply: 'build' as const, closeBundle() {
    const h = createHash('sha1'); for (const d of ['body', 'person', 'fonts', 'demo', 'ort', 'mediapipe', 'models']) for (const f of readdirSync('dist/' + d)) { const p = `dist/${d}/${f}`; h.update(statSync(p).size > 2e6 ? p + statSync(p).size : readFileSync(p)); }
    const pages = readdirSync('dist/assets').filter(f => /\.(js|css)$/.test(f)).map(f => './assets/' + f);
    writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replace('__BUILD__', Date.now().toString(36)).replace('__BIG__', h.digest('hex').slice(0, 8)).replace('/*__PAGES__*/', ', ' + pages.map(p => JSON.stringify(p)).join(', ')));
  },
};

export default defineConfig({
  base: './',
  plugins: [preact(), stamp],
  build: { target: 'es2022', chunkSizeWarningLimit: 2500 },
  worker: { format: 'es' },
});

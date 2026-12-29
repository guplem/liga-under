import preact from '@preact/preset-vite';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const page = (path: string) => resolve(import.meta.dirname, 'site', path);
export default defineConfig({
  root: 'site',
  base: './', // The same files work at the root (production) and in /test/.
  plugins: [preact()],
  build: {
    outDir: '../dist/site', emptyOutDir: true, target: 'es2022',
    rolldownOptions: { input: { home: page('index.html'), registration: page('inscripcion/index.html'), admin: page('admin/index.html'), desk: page('mesa/index.html') } },
  },
});

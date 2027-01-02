import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
const root = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\/$/, '');
export default defineConfig({
  root, configFile: false, logLevel: 'warn',
  plugins: [{ name: 'no-global-css', enforce: 'pre', resolveId: (s) => (s.includes('styles/fabricate.css') ? '\0nocss' : null), load: (i) => (i === '\0nocss' ? '' : null) }, svelte({ compilerOptions: { css: 'injected', dev: false } })],
  build: { outDir: '/tmp/proto/build', emptyOutDir: true, target: 'es2022', minify: process.env.NOMIN ? false : 'oxc', chunkSizeWarningLimit: 9999, rollupOptions: { input: root + '/tests/view-lab/proto/main.js', output: { format: 'es', inlineDynamicImports: true, entryFileNames: 'app.js' } } },
});

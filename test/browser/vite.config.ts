import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '../../static/frontend/node_modules/vite/dist/node/index.js';
import react from '../../static/frontend/node_modules/@vitejs/plugin-react/dist/index.js';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testDir, '../..');
const frontendNodeModules = path.resolve(repoRoot, 'static/frontend/node_modules');

export default defineConfig({
  root: repoRoot,
  plugins: [react()],
  resolve: {
    alias: {
      '@forge/bridge': path.resolve(testDir, 'forge-bridge-fixture.ts'),
      react: path.resolve(frontendNodeModules, 'react'),
      'react-dom': path.resolve(frontendNodeModules, 'react-dom'),
    },
    dedupe: ['react', 'react-dom'],
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: path.resolve(testDir, '.vite-build'),
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(testDir, 'index.html'),
    },
  },
});

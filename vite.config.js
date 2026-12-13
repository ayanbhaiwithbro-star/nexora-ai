import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(rootDir, 'client'),
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    outDir: path.join(rootDir, 'dist'),
    emptyOutDir: true,
  },
});

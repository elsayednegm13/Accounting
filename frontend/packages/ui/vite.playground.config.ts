import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: resolve(__dirname, 'playground'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@accounting/ui': resolve(__dirname, 'src/index.ts'),
    },
  },
  server: {
    port: 5179,
    host: true,
  },
});

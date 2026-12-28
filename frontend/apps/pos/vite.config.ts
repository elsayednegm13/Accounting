import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const basePath = process.env.VITE_BASE_PATH || '/';

function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;
  if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'vendor-motion';
  if (id.includes('lucide-react')) return 'vendor-icons';
  if (id.includes('@radix-ui')) return 'vendor-radix';
  if (id.includes('qrcode') || id.includes('dexie')) return 'vendor-offline';
  if (id.includes('laravel-echo') || id.includes('pusher-js')) return 'vendor-realtime';
  if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\')) {
    return 'vendor-react';
  }
  return undefined;
}

export default defineConfig({
  base: basePath,
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
  server: {
    port: 5176,
    host: true,
  },
});

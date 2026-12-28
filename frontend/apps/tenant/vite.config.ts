import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;
  if (id.includes('/recharts/') || id.includes('\\recharts\\') || id.includes('d3-')) return 'vendor-charts';
  if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'vendor-motion';
  if (id.includes('@dnd-kit')) return 'vendor-dnd';
  if (id.includes('lucide-react')) return 'vendor-icons';
  if (id.includes('@radix-ui')) return 'vendor-radix';
  if (id.includes('qrcode') || id.includes('jsbarcode')) return 'vendor-barcode';
  if (id.includes('laravel-echo') || id.includes('pusher-js')) return 'vendor-realtime';
  if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\')) {
    return 'vendor-react';
  }
  return undefined;
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
  server: {
    port: 5175,
    host: true,
  },
});

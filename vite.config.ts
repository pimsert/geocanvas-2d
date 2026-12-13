import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    sourcemap: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/ },
            { name: 'vendor-jsxgraph', test: /node_modules[\\/]jsxgraph[\\/]/ },
            { name: 'vendor-katex', test: /node_modules[\\/]katex[\\/]/ },
            { name: 'vendor-pdf', test: /node_modules[\\/](jspdf|fflate|fast-png|iobuffer|pako)[\\/]/ },
            { name: 'vendor-persistence', test: /node_modules[\\/](dexie|zod)[\\/]/ },
            { name: 'vendor-icons', test: /node_modules[\\/]lucide-react[\\/]/ },
          ],
        },
      },
    },
  },
});

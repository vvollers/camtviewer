import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import vueDevTools from 'vite-plugin-vue-devtools';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    vue(),
    tailwindcss(),
    ...(mode === 'development' && !process.env.VITEST && !process.env.DISABLE_VUE_DEVTOOLS
      ? [vueDevTools()]
      : []),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('ag-charts-enterprise') || id.includes('ag-charts-community')) {
            return 'vendor-ag-charts';
          }
          if (
            id.includes('ag-grid-enterprise') ||
            id.includes('ag-grid-community') ||
            id.includes('ag-grid-vue3')
          ) {
            return 'vendor-ag-grid';
          }
          if (id.includes('node_modules')) {
            return 'vendor-vue';
          }
          return undefined;
        },
      },
    },
  },
}));

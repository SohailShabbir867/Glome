import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      // import something from '@/features/auth/authSlice'
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // In development, /api calls go to the Express server (no CORS headaches).
      // Preview locally uploaded catalogue images on the same origin as the API.
      '/uploads': { target: 'http://localhost:5000', changeOrigin: true },
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // Avoid pulling shared dependencies into the deferred WebGL and dashboard bundles.
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          // Keep the React runtime cacheable when a storefront page changes.
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-runtime';
          if (id.includes('/node_modules/three/build/three.core')) return 'three-core';
          if (id.includes('/node_modules/three/build/three.module')) return 'three-renderer';
        },
      },
    },
  },
});

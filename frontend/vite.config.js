import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import FullReload from 'vite-plugin-full-reload';

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig({
  root: ROOT_DIR,
  plugins: [react(), FullReload(['out/**/*.html'])],
  // On Vercel (preview hosting) the site sits at the root; on the college server it lives under /stepcone
  base: process.env.VERCEL ? '/' : '/stepcone/',
  build: {
    // Built files get their own folder. They used to share "assets" with the public "Assets" folder, which is one
    // folder on Windows but two on a Linux server, so the page asked for /assets/... and the files sat in /Assets/...
    outDir: 'out',        // the built website goes in the "out" folder (upload this)
    emptyOutDir: true,
    assetsDir: 'bundle',
    target: 'es2019',
    rollupOptions: {
      output: {
        manualChunks: { react: ['react', 'react-dom', 'react-router-dom'] },
      },
    },
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
  // server: {
  //   proxy: {
  //     '/api': {
  //       target: 'http://localhost/stepcone', // PHP server
  //       changeOrigin: true,
  //       rewrite: (path) => path.replace(/^\/api/, ''), // Rewrite /api prefix
  //     },
  //   },
  // },
})
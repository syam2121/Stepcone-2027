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
    // Never preload Admin Portal, Excel exporter, or full events JSON on public Home load
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter((d) => !/(^|\/)(admin|xlsx|events-data)-/.test(d));
      },
    },
    rollupOptions: {
      output: {
        // Group small Home & vendor modules so HTTP/1.1 servers download in ~1-2 waves instead of 8+ waves
        experimentalMinChunkSize: 15000,
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('xlsx')) return 'xlsx';
            if (id.includes('react-dom') || id.includes('react-router') || /node_modules[\\/]react[\\/]/.test(id)) return 'react';
            if (id.includes('axios')) return 'react';
            return 'vendor';
          }
          if (id.includes('public/Assets/events.json')) return 'events-data';
          if (
            id.includes('src/Components/ThemeSwitch')
            || id.includes('src/Components/AnnouncementBar')
            || id.includes('src/utils/announcements')
          ) {
            return 'shared';
          }
          if (id.includes('src/pages/admin/')) return 'admin';
          if (
            id.includes('src/pages/MainPage')
            || id.includes('src/old/')
            || id.includes('src/Components/Navbar')
            || id.includes('src/Components/Footer')
            || id.includes('src/Components/Faq')
            || id.includes('src/Components/MediaPartner')
            || id.includes('src/Components/StudentBodies_pg4')
          ) {
            return 'home';
          }
          return undefined;
        },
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
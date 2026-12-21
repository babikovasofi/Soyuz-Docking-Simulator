import { statSync } from 'node:fs';
import { defineConfig } from 'vite';

// На GitHub Pages сайт открывается из подпапки /Soyuz-Docking-Simulator/.
// При подключении собственного домена VITE_BASE не задаём: сайт живёт в корне.
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  // CDN может повторно сжать файл. Браузер отдаёт потоку байты после снятия HTTP-сжатия.
  define: { __STATION_BYTES__: statSync(new URL('./src/station.bin', import.meta.url)).size },
  optimizeDeps: { include: ["three/addons/geometries/RoundedBoxGeometry.js"] },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { rollupOptions: { input: ['index.html', 'en/index.html'] }, target: 'es2022', chunkSizeWarningLimit: 900 },
});

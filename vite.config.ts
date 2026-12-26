import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Rutas relativas: funciona igual en GitHub Pages, en Vercel o en la raíz de un dominio.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { proxy: { '/api': `http://localhost:${process.env.PUERTO ?? 3002}` } },
  test: { include: ['pruebas/*.test.ts'] },
});

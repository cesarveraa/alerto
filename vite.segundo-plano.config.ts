import { defineConfig, loadEnv } from 'vite';

// El trabajo en segundo plano corre fuera de la página: va en un solo archivo, sin importar nada.
export default defineConfig(({ mode }) => {
  if (mode !== 'demo' && !loadEnv(mode, '.').VITE_SERVIDOR) throw new Error('Falta VITE_SERVIDOR: la dirección del servidor de Alerto, por ejemplo https://alerto.ejemplo.com');
  return {
    publicDir: false,
    build: { emptyOutDir: false, target: 'es2020', lib: { entry: 'src/segundo-plano.ts', formats: ['iife'], name: 'alerto', fileName: () => 'segundo-plano.js' } },
  };
});

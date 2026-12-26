/// <reference types="@capacitor/background-runner" />
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cesarvera.alerto',
  appName: 'Alerto',
  webDir: 'dist',
  backgroundColor: '#0c0f12',
  plugins: {
    // Íconos oscuros arriba, porque detrás está el mapa.
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'LIGHT' },
    BackgroundRunner: { label: 'com.cesarvera.alerto.revisar', src: 'segundo-plano.js', event: 'revisar', repeat: true, interval: 15, autoStart: true },
  },
};
export default config;

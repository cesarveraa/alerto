/// <reference types="@capacitor/background-runner" />
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cesarvera.alerto',
  appName: 'Alerto',
  webDir: 'dist',
  backgroundColor: '#000000',
  plugins: {
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' },
    BackgroundRunner: { label: 'com.cesarvera.alerto.revisar', src: 'segundo-plano.js', event: 'revisar', repeat: true, interval: 15, autoStart: true },
  },
};
export default config;

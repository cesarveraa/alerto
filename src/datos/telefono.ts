import { App } from '@capacitor/app';
import { BackgroundRunner } from '@capacitor/background-runner';
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import type { Punto, Zona } from '../../nucleo/tipos.ts';
import { DEMO, SERVIDOR } from './pedir.ts';

/** Lo que solo existe en la app: el botón de atrás, la ubicación y las notificaciones. */
export const EN_APP = Capacitor.isNativePlatform();
/** La demostración no tiene a quién preguntarle por avisos nuevos. */
export const PUEDE_NOTIFICAR = EN_APP && !DEMO;
// Abajo siempre está el panel oscuro.
if (EN_APP) SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.NavigationBar }).catch(() => {});
const LABEL = 'com.cesarvera.alerto.revisar';

/** `atras` devuelve si había a dónde volver; si no, se sale de la app. */
export function alVolverAtras(atras: () => boolean) {
  if (!EN_APP) return () => {};
  const escucha = App.addListener('backButton', () => { if (!atras()) App.minimizeApp(); });
  return () => { escucha.then((e) => e.remove()); };
}

export async function miUbicacion(): Promise<Punto> {
  try {
    const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 });
    return { lat: coords.latitude, lng: coords.longitude };
  } catch {
    throw new Error('No se pudo saber dónde estás. Revisa el permiso de ubicación o toca el mapa.');
  }
}

/** Le deja anotado al trabajo en segundo plano qué zona mirar y qué ya se vio. La zona no sale del teléfono. */
export async function anotarZona(zona: Zona | undefined, vistos: string[]) {
  if (PUEDE_NOTIFICAR) await BackgroundRunner.dispatchEvent({ label: LABEL, event: 'anotar', details: { servidor: SERVIDOR, zona: zona ?? null, vistos } }).catch(() => {});
}

export async function pedirNotificaciones(): Promise<boolean> {
  if (!PUEDE_NOTIFICAR) return false;
  return (await BackgroundRunner.requestPermissions({ apis: ['notifications'] })).notifications === 'granted';
}

/** Avisa qué notificación se tocó, con el número que le puso `numeroDe`. */
export function alTocarNotificacion(ver: (numero: number) => void) {
  if (PUEDE_NOTIFICAR) BackgroundRunner.addListener('backgroundRunnerNotificationReceived', (e) => ver(e.notificationId));
}

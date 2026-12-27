import { App } from '@capacitor/app';
import { BackgroundRunner } from '@capacitor/background-runner';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Share } from '@capacitor/share';
import { TIPOS, type AvisoMio, type Punto, type Zona } from '../../nucleo/tipos.ts';
import { DEMO, SERVIDOR } from './pedir.ts';

/** Lo que solo existe en la app: el botón de atrás, la ubicación y las notificaciones. */
export const EN_APP = Capacitor.isNativePlatform();
/** La demostración no tiene a quién preguntarle por avisos nuevos. */
export const PUEDE_NOTIFICAR = EN_APP && !DEMO;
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

/** Cada publicación tiene su dirección. Desde la app se comparte la de la web, que cualquiera puede abrir. */
const WEB = EN_APP ? `${SERVIDOR || 'https://cesarveraa.github.io/alerto'}/` : location.origin + location.pathname;
export const enlaceDe = (id: string) => `#aviso=${id}`;
export const avisoDelEnlace = () => /^#aviso=([\w-]{1,64})$/.exec(location.hash)?.[1];

/** Devuelve qué decirle a la persona, si hace falta. */
export async function compartir(a: AvisoMio): Promise<string> {
  const text = `${TIPOS[a.tipo].nombre}${a.lugar && `, ${a.lugar}`}: ${a.texto}`;
  // En la demostración, lo que uno publica no sale de su aparato: nadie más podría abrir el enlace.
  const url = DEMO && a.propio ? undefined : WEB + enlaceDe(a.id);
  if ((await Share.canShare()).value) {
    // Cerrar la ventana de compartir sin elegir nada también llega como error.
    await Share.share({ title: 'Alerto', text, url }).catch(() => {});
    return '';
  }
  try { await navigator.clipboard.writeText(url ? `${text} ${url}` : text); } catch { throw new Error('No se pudo copiar. Prueba desde el menú del navegador.'); }
  return url ? 'Enlace copiado.' : 'Texto copiado.';
}

/** Le deja anotado al trabajo en segundo plano qué mirar y qué ya se vio. La zona no sale del teléfono. */
export async function anotar({ zona, vistos, llave, miradas }: { zona?: Zona; vistos: string[]; llave?: string; miradas: number }) {
  if (PUEDE_NOTIFICAR) await BackgroundRunner.dispatchEvent({ label: LABEL, event: 'anotar', details: { servidor: SERVIDOR, zona: zona ?? null, vistos, llave: llave ?? null, miradas } }).catch(() => {});
}

export async function pedirNotificaciones(): Promise<boolean> {
  if (!PUEDE_NOTIFICAR) return false;
  return (await BackgroundRunner.requestPermissions({ apis: ['notifications'] })).notifications === 'granted';
}

/** Avisa qué notificación se tocó, con el número que le puso `numeroDe`. */
export function alTocarNotificacion(ver: (numero: number) => void) {
  if (PUEDE_NOTIFICAR) BackgroundRunner.addListener('backgroundRunnerNotificationReceived', (e) => ver(e.notificationId));
}

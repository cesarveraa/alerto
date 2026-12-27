import { TIPOS, type Aviso, type Estado, type Novedad, type Punto, type Tipo, type Zona } from './tipos.ts';

const HORA = 3_600_000;
export const VECINOS = 3;
const METROS_IGUAL = 250;

export function metros(a: Punto, b: Punto): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

export const dentroDe = (punto: Punto, zona: Zona) => metros(punto, zona.centro) <= zona.radio;

export const enMetros = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

/** Un aviso termina cuando lo dicen los vecinos o cuando pasa su tiempo sin que nadie lo confirme. */
export function estadoDe(r: Aviso, ahora: number): Estado {
  if (r.cerrado || ahora - r.visto >= TIPOS[r.tipo].horas * HORA) return 'terminado';
  if (r.termino >= VECINOS && r.termino > r.sigue) return 'terminado';
  return r.sigue >= VECINOS && r.sigue > r.termino ? 'confirmado' : 'nuevo';
}

/** El aviso activo más cercano del mismo tipo: casi siempre es el mismo hecho. */
export function buscarIgual<T extends Aviso>(tipo: Tipo, punto: Punto, avisos: T[], ahora: number): T | undefined {
  return avisos
    .filter((r) => r.tipo === tipo && estadoDe(r, ahora) !== 'terminado' && metros(r.punto, punto) <= METROS_IGUAL)
    .sort((a, b) => metros(a.punto, punto) - metros(b.punto, punto))[0];
}

const PESO = { peligro: 0, cuidado: 1, servicio: 2 };

/** Primero lo que está en tu zona; después lo más grave y lo más reciente. */
export function ordenar<T extends Aviso>(avisos: T[], zona?: Zona): T[] {
  const fuera = (r: Aviso) => Number(!zona || metros(r.punto, zona.centro) > zona.radio);
  return [...avisos].sort((a, b) => fuera(a) - fuera(b) || PESO[TIPOS[a.tipo].nivel] - PESO[TIPOS[b.tipo].nivel] || b.visto - a.visto);
}

export function haceCuanto(momento: number, ahora: number): string {
  const min = Math.floor((ahora - momento) / 60_000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'ayer' : `hace ${dias} días`;
}

/** Cómo se cuenta una novedad, en la app y en la notificación. */
export function contarNovedad({ clase, cuantos }: Novedad): string {
  if (clase === 'comentario') return 'Comentaron en tu publicación';
  return `${cuantos === 1 ? '1 vecino dice' : `${cuantos} vecinos dicen`} que ${clase === 'sigue' ? 'sigue' : 'ya terminó'}`;
}

/** Android identifica cada notificación con un número: sale siempre igual del mismo aviso. */
export const numeroDe = (id: string) => [...id].reduce((n, l) => (n * 31 + l.charCodeAt(0)) % 2_000_000_000, 7);

export const DIA = 24 * HORA;
/** Lo que terminó se puede consultar un día más; después sale del mapa. */
export const seMuestra = (a: Aviso, ahora: number) => ahora - a.visto < TIPOS[a.tipo].horas * HORA + DIA;

/** Lo más atrás que puede estar un aviso que todavía se muestra. */
export const MAS_VIEJO = Math.max(...Object.values(TIPOS).map((t) => t.horas)) * HORA + DIA;

const BARRIOS: [string, number, number][] = [
  ['Centro', -16.4957, -68.1336], ['Sopocachi', -16.5118, -68.1287], ['San Pedro', -16.5015, -68.1375], ['Miraflores', -16.5015, -68.1215],
  ['Villa Fátima', -16.4796, -68.1213], ['Tembladerani', -16.5125, -68.1425], ['Ladera oeste', -16.4857, -68.1448], ['Ladera este', -16.5089, -68.0979],
  ['Obrajes', -16.5271, -68.1083], ['Irpavi', -16.5215, -68.0873], ['Achumani', -16.5296, -68.0716], ['Calacoto', -16.5395, -68.084],
  ['Los Pinos', -16.543, -68.0741], ['La Ceja de El Alto', -16.5045, -68.1629], ['Ciudad Satélite', -16.5246, -68.1503], ['Río Seco', -16.4906, -68.2],
];
const LEJOS_DE_TODO = 2500;

/** El barrio más cercano a un punto, o nada si ninguno está cerca. */
export function barrioDe(p: Punto): string {
  const [nombre, m] = BARRIOS.map(([n, lat, lng]) => [n, metros(p, { lat, lng })] as const).sort((a, b) => a[1] - b[1])[0];
  return m <= LEJOS_DE_TODO ? nombre : '';
}

const PLAZA: Punto = { lat: -16.5045, lng: -68.1295 };
/** Por ahora Alerto cubre La Paz y El Alto. */
export const enLaCiudad = (p: Punto) => metros(p, PLAZA) <= 25_000;

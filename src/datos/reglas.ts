import { TIPOS, type Estado, type Punto, type Reporte, type Tipo, type Zona } from './tipos';

const HORA = 3_600_000;
export const VECINOS = 3;
const METROS_IGUAL = 250;

export function metros(a: Punto, b: Punto): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

export const enMetros = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

/** Un aviso termina cuando lo dicen los vecinos o cuando pasa su tiempo sin que nadie lo confirme. */
export function estadoDe(r: Reporte, ahora: number): Estado {
  if (ahora - r.visto >= TIPOS[r.tipo].horas * HORA) return 'terminado';
  if (r.termino >= VECINOS && r.termino > r.sigue) return 'terminado';
  return r.sigue >= VECINOS && r.sigue > r.termino ? 'confirmado' : 'nuevo';
}

/** El aviso activo más cercano del mismo tipo: casi siempre es el mismo hecho. */
export function buscarIgual(tipo: Tipo, punto: Punto, reportes: Reporte[], ahora: number): Reporte | undefined {
  return reportes
    .filter((r) => r.tipo === tipo && estadoDe(r, ahora) !== 'terminado' && metros(r.punto, punto) <= METROS_IGUAL)
    .sort((a, b) => metros(a.punto, punto) - metros(b.punto, punto))[0];
}

const PESO = { peligro: 0, cuidado: 1, servicio: 2 };

/** Primero lo que está en tu zona; después lo más grave y lo más reciente. */
export function ordenar(reportes: Reporte[], zona?: Zona): Reporte[] {
  const fuera = (r: Reporte) => Number(!zona || metros(r.punto, zona.centro) > zona.radio);
  return [...reportes].sort((a, b) => fuera(a) - fuera(b) || PESO[TIPOS[a.tipo].nivel] - PESO[TIPOS[b.tipo].nivel] || b.visto - a.visto);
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

import { useSyncExternalStore } from 'react';
import { crearEjemplos } from './ejemplos';
import type { Reporte, Zona } from './tipos';

/** Sin servidor: los ejemplos vienen con la página y lo tuyo queda en este navegador. */
const CLAVE = 'alerto';
export type Voto = 'sigue' | 'termino';
interface Mio { reportes: Reporte[]; votos: Record<string, { voto: Voto; momento: number }>; zona?: Zona }
export interface Datos { reportes: Reporte[]; votos: Mio['votos']; zona?: Zona }

function leer(): Mio {
  try {
    const m = JSON.parse(localStorage.getItem(CLAVE) ?? '') as Partial<Mio> | null;
    return { reportes: m?.reportes ?? [], votos: m?.votos ?? {}, zona: m?.zona };
  } catch {
    return { reportes: [], votos: {} };
  }
}

const ejemplos = crearEjemplos(Date.now());
let mio = leer();
let datos = combinar();
const oyentes = new Set<() => void>();

function combinar(): Datos {
  const reportes = [...mio.reportes, ...ejemplos].map((r) => {
    const v = mio.votos[r.id];
    if (!v) return r;
    return v.voto === 'sigue' ? { ...r, sigue: r.sigue + 1, visto: Math.max(r.visto, v.momento) } : { ...r, termino: r.termino + 1 };
  });
  return { reportes, votos: mio.votos, zona: mio.zona };
}

function guardar(nuevo: Mio) {
  mio = nuevo;
  try { localStorage.setItem(CLAVE, JSON.stringify(mio)); } catch { /* sin espacio o en privado: vale para esta visita */ }
  datos = combinar();
  oyentes.forEach((f) => f());
}

const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
export const useDatos = () => useSyncExternalStore(suscribir, () => datos);

export function reportar(r: Pick<Reporte, 'tipo' | 'punto' | 'texto'>): string {
  const ahora = Date.now(), id = crypto.randomUUID();
  guardar({ ...mio, reportes: [{ ...r, id, lugar: '', creado: ahora, visto: ahora, sigue: 0, termino: 0, propio: true }, ...mio.reportes] });
  return id;
}

/** Repetir el mismo voto lo quita. */
export function votar(id: string, voto: Voto) {
  const { [id]: antes, ...resto } = mio.votos;
  guardar({ ...mio, votos: antes?.voto === voto ? resto : { ...resto, [id]: { voto, momento: Date.now() } } });
}

export function borrar(id: string) {
  const { [id]: _, ...votos } = mio.votos;
  guardar({ ...mio, votos, reportes: mio.reportes.filter((r) => r.id !== id) });
}

export const cambiarZona = (zona?: Zona) => guardar({ ...mio, zona });

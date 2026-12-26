import { useSyncExternalStore } from 'react';
import type { Evento } from '../../nucleo/api.ts';
import { dentroDe, estadoDe, numeroDe } from '../../nucleo/reglas.ts';
import type { AvisoMio, Comentario, Motivo, Punto, Tipo, Voto, Zona } from '../../nucleo/tipos.ts';
import { DEMO, escuchar, mirar, participar, SinRed } from './pedir.ts';
import { anotarZona } from './telefono.ts';

export interface Estado {
  avisos: AvisoMio[];
  zona?: Zona;
  /** Cuándo llegó la última lista. Sin esto todavía no hay nada que mostrar. */
  al?: number;
  sinRed: boolean;
}

const ZONA = 'alerto-zona', COPIA = 'alerto-copia';

function leer<T>(clave: string): T | undefined {
  try { return JSON.parse(localStorage.getItem(clave) ?? '') as T; } catch { return undefined; }
}
function guardar(clave: string, v: unknown) {
  try { if (v === undefined) localStorage.removeItem(clave); else localStorage.setItem(clave, JSON.stringify(v)); } catch { /* Sin espacio: solo se pierde la copia. */ }
}

// Al abrir se muestra lo último que llegó, aunque no haya internet.
let estado: Estado = { avisos: [], sinRed: false, ...(!DEMO && leer<Pick<Estado, 'avisos' | 'al'>>(COPIA)), zona: leer<Zona>(ZONA) };
const oyentes = new Set<() => void>();

function poner(cambio: Partial<Estado>) {
  estado = { ...estado, ...cambio };
  oyentes.forEach((f) => f());
}

const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };
export const useEstado = () => useSyncExternalStore(suscribir, () => estado);

async function cargar() {
  try {
    const { avisos, ahora } = await mirar<{ avisos: AvisoMio[]; ahora: number }>('/avisos');
    poner({ avisos, al: ahora, sinRed: false });
    if (!DEMO) guardar(COPIA, { avisos, al: ahora });
  } catch (e) {
    poner({ sinRed: e instanceof SinRed });
  }
}

/** El aviso de una notificación. Si llegó con la app cerrada, primero hay que bajar la lista. */
export async function buscarPorNumero(n: number) {
  const buscar = () => estado.avisos.find((a) => numeroDe(a.id) === n);
  if (!buscar()) await cargar();
  return buscar();
}

const cambiar = (a: AvisoMio) => poner({ avisos: [a, ...estado.avisos.filter((x) => x.id !== a.id)] });
const sacar = (id: string) => poner({ avisos: estado.avisos.filter((x) => x.id !== id) });

let enviando = false;

/** Empieza a escuchar. `alNuevo` recibe lo que otros avisan dentro de tu zona. */
export function empezar(alNuevo: (a: AvisoMio) => void) {
  escuchar({
    alAbrir: cargar,
    alCortar: () => poner({ sinRed: true }),
    alLlegar: (e: Evento) => {
      if ('fuera' in e) { sacar(e.fuera); return; }
      const antes = estado.avisos.find((x) => x.id === e.aviso.id);
      const a = { ...e.aviso, propio: antes?.propio ?? false, miVoto: antes?.miVoto };
      cambiar(a);
      if (!antes && !enviando && estado.zona && dentroDe(a.punto, estado.zona) && estadoDe(a, Date.now()) !== 'terminado') alNuevo(a);
    },
  });
  cargar();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) anotarZona(estado.zona, estado.avisos.map((a) => a.id));
    else cargar();
  });
}

export async function avisar(a: { tipo: Tipo; punto: Punto; texto: string; foto?: string }): Promise<string> {
  enviando = true;
  try {
    const nuevo = await participar<AvisoMio>('POST', '/avisos', a);
    cambiar(nuevo);
    return nuevo.id;
  } finally { enviando = false; }
}

/** Repetir el mismo voto lo quita. */
export async function votar(a: AvisoMio, voto: Voto) {
  cambiar(await participar<AvisoMio>('POST', `/avisos/${a.id}/voto`, { voto: a.miVoto === voto ? null : voto }));
}
export async function cerrar(id: string) { cambiar(await participar<AvisoMio>('POST', `/avisos/${id}/cerrar`)); }
export async function borrar(id: string) { await participar('DELETE', `/avisos/${id}`); sacar(id); }
export const denunciar = (id: string, motivo: Motivo) => participar('POST', `/avisos/${id}/denuncia`, { motivo });

/** Cuántos comentarios tiene ahora, sin esperar a que avise el servidor. */
async function recontar(id: string) {
  const a = estado.avisos.find((x) => x.id === id);
  if (a) cambiar({ ...a, comentarios: (await mirar<Comentario[]>(`/avisos/${id}/comentarios`)).length });
}
export async function comentar(aviso: string, texto: string): Promise<Comentario[]> {
  const lista = await participar<Comentario[]>('POST', `/avisos/${aviso}/comentarios`, { texto });
  const a = estado.avisos.find((x) => x.id === aviso);
  if (a) cambiar({ ...a, comentarios: lista.length });
  return lista;
}
export async function borrarComentario(id: string, aviso: string) { await participar('DELETE', `/comentarios/${id}`); await recontar(aviso); }
export async function denunciarComentario(id: string, aviso: string, motivo: Motivo) { await participar('POST', `/comentarios/${id}/denuncia`, { motivo }); await recontar(aviso); }

export function cambiarZona(zona?: Zona) {
  guardar(ZONA, zona);
  poner({ zona });
  anotarZona(zona, estado.avisos.map((a) => a.id));
}

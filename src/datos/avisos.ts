import { useSyncExternalStore } from 'react';
import type { Evento } from '../../nucleo/api.ts';
import { dentroDe, estadoDe, numeroDe } from '../../nucleo/reglas.ts';
import type { AvisoMio, Comentario, Motivo, Novedad, Punto, Tipo, Voto, Zona } from '../../nucleo/tipos.ts';
import { DEMO, escuchar, mirar, participar, SinRed, suLlave } from './pedir.ts';
import { anotar } from './telefono.ts';

export interface Estado {
  avisos: AvisoMio[];
  zona?: Zona;
  /** Cuándo llegó la última lista. Sin esto todavía no hay nada que mostrar. */
  al?: number;
  /** Ya se bajó la lista desde que se abrió; antes puede ser la copia de la última vez. */
  fresco?: boolean;
  sinRed: boolean;
  /** Lo que hicieron los vecinos en tus publicaciones, de lo más nuevo a lo más viejo. */
  novedades: Novedad[];
  /** Hasta qué momento ya las miraste. */
  miradas: number;
}

const ZONA = 'alerto-zona', COPIA = 'alerto-copia', MIRADAS = 'alerto-miradas';

function leer<T>(clave: string): T | undefined {
  try { return JSON.parse(localStorage.getItem(clave) ?? '') as T; } catch { return undefined; }
}
function guardar(clave: string, v: unknown) {
  try { if (v === undefined) localStorage.removeItem(clave); else localStorage.setItem(clave, JSON.stringify(v)); } catch { /* Sin espacio: solo se pierde la copia. */ }
}

// Al abrir se muestra lo último que llegó, aunque no haya internet.
let estado: Estado = { avisos: [], sinRed: false, novedades: [], miradas: leer<number>(MIRADAS) ?? 0, ...(!DEMO && leer<Pick<Estado, 'avisos' | 'al'>>(COPIA)), zona: leer<Zona>(ZONA) };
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
    poner({ avisos, al: ahora, fresco: true, sinRed: false });
    if (!DEMO) guardar(COPIA, { avisos, al: ahora });
    cargarNovedades();
  } catch (e) {
    poner({ sinRed: e instanceof SinRed });
  }
}

/** Le deja al teléfono lo que tiene que mirar con la app cerrada. */
const dejarAnotado = () => anotar({ zona: estado.zona, vistos: estado.avisos.map((a) => a.id), llave: suLlave(), miradas: estado.miradas });

let alNovedad: (n: Novedad) => void = () => {};
let ultima: number | undefined;
async function cargarNovedades() {
  // Sin llave todavía no publicó nada: lo primero que llegue ya es novedad.
  if (!DEMO && !suLlave()) { ultima = 0; return; }
  try {
    const { novedades } = await mirar<{ novedades: Novedad[] }>('/novedades');
    poner({ novedades });
    const [n] = novedades;
    if (n && ultima !== undefined && n.momento > Math.max(ultima, estado.miradas)) alNovedad(n);
    ultima = n?.momento ?? 0;
  } catch { /* Sin red quedan las que había. */ }
}
let espera: ReturnType<typeof setTimeout> | undefined;
/** Si llegan muchos votos seguidos, se pregunta una sola vez. */
const pedirNovedades = () => { espera ??= setTimeout(() => { espera = undefined; cargarNovedades(); }, 600); };

export function marcarMiradas() {
  const miradas = Math.max(estado.miradas, estado.novedades[0]?.momento ?? 0);
  if (miradas === estado.miradas) return;
  guardar(MIRADAS, miradas);
  poner({ miradas });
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

/** Empieza a escuchar. `alNuevo` recibe lo que otros avisan dentro de tu zona, y `alMio`, lo que hacen en tus publicaciones. */
export function empezar(alNuevo: (a: AvisoMio) => void, alMio: (n: Novedad) => void) {
  alNovedad = alMio;
  escuchar({
    alAbrir: cargar,
    alCortar: () => poner({ sinRed: true }),
    alLlegar: (e: Evento) => {
      if ('fuera' in e) { sacar(e.fuera); return; }
      const antes = estado.avisos.find((x) => x.id === e.aviso.id);
      const a = { ...e.aviso, propio: antes?.propio ?? false, miVoto: antes?.miVoto };
      cambiar(a);
      if (a.propio) pedirNovedades();
      if (!antes && !enviando && estado.zona && dentroDe(a.punto, estado.zona) && estadoDe(a, Date.now()) !== 'terminado') alNuevo(a);
    },
  });
  cargar();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dejarAnotado();
    else cargar();
  });
}

export async function avisar(a: { tipo: Tipo; punto: Punto; texto: string; fotos: string[] }): Promise<string> {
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
  dejarAnotado();
}

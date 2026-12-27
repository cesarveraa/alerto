import { beforeEach, expect, it, vi } from 'vitest';
import type { Aviso, Novedad } from '../nucleo/tipos.ts';

type Manejador = (bien: () => void, mal: (e: unknown) => void, datos?: unknown) => void;
const eventos: Record<string, Manejador> = {};
const guardado = new Map<string, string>();
const enviadas: { title: string; body: string }[] = [];
let avisos: Aviso[] = [];
let novedades: Novedad[] = [];
const pedidos: [string, unknown][] = [];

vi.stubGlobal('addEventListener', (e: string, f: Manejador) => { eventos[e] = f; });
vi.stubGlobal('CapacitorKV', { set: (k: string, v: string) => guardado.set(k, v), get: (k: string) => (guardado.has(k) ? { value: guardado.get(k) } : null), remove: (k: string) => guardado.delete(k) });
vi.stubGlobal('CapacitorNotifications', { schedule: (l: typeof enviadas) => enviadas.push(...l) });
vi.stubGlobal('fetch', async (url: string, o?: { headers: unknown }) => { pedidos.push([url, o?.headers]); return { json: async () => (url.endsWith('/novedades') ? { novedades } : { avisos, ahora: AHORA }) }; });
await import('../src/segundo-plano.ts');

const AHORA = 1_800_000_000_000;
const correr = (e: string, datos?: unknown) => new Promise<void>((bien, mal) => { eventos[e](bien, mal, datos); });
const aviso = (id: string, lat: number): Aviso => ({ id, tipo: 'choque', punto: { lat, lng: -68.13 }, lugar: '', texto: `Aviso ${id}`, creado: AHORA, visto: AHORA, sigue: 0, termino: 0, cerrado: false, fotos: 0, comentarios: 0 });
const ZONA = { centro: { lat: -16.5, lng: -68.13 }, radio: 600 };
const base = { servidor: 'https://ejemplo.test', zona: ZONA, vistos: [], llave: 'mi-llave', miradas: 0 };

beforeEach(() => { guardado.clear(); enviadas.length = 0; pedidos.length = 0; avisos = [aviso('cerca', -16.5), aviso('lejos', -16.55)]; novedades = []; });

it('avisa una sola vez de lo nuevo en la zona', async () => {
  await correr('anotar', base);
  await correr('revisar');
  await correr('revisar');
  expect(enviadas.map((n) => n.body)).toEqual(['Aviso cerca']);
});

it('avisa de lo último en cada publicación tuya, aunque no haya zona', async () => {
  novedades = [
    { aviso: 'lejos', clase: 'comentario', momento: 30, cuantos: 1, texto: 'Ya pasó la grúa' }, { aviso: 'cerca', clase: 'sigue', momento: 25, cuantos: 2 },
    { aviso: 'lejos', clase: 'sigue', momento: 20, cuantos: 1 }, { aviso: 'otro', clase: 'comentario', momento: 5, cuantos: 1, texto: 'Vieja' },
  ];
  await correr('anotar', { ...base, zona: null, miradas: 10 });
  await correr('revisar');
  await correr('revisar');
  expect(enviadas).toMatchObject([{ title: 'Comentaron en tu publicación', body: 'Ya pasó la grúa' }, { title: '2 vecinos dicen que sigue', body: 'Aviso cerca' }]);
});

it('la zona no viaja, y sin zona ni publicaciones no pide nada', async () => {
  await correr('anotar', base);
  await correr('revisar');
  expect(pedidos).toEqual([['https://ejemplo.test/api/avisos', undefined], ['https://ejemplo.test/api/novedades', { Authorization: 'Bearer mi-llave' }]]);
  pedidos.length = 0;
  await correr('anotar', { ...base, zona: null, llave: null });
  await correr('revisar');
  expect(pedidos).toEqual([]);
});

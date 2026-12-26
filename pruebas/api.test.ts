import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { vacio, type Almacen } from '../nucleo/almacen.ts';
import { atender, DENUNCIAS, POR_HORA, type Entorno, type Evento } from '../nucleo/api.ts';
import type { AvisoMio, Denunciado } from '../nucleo/tipos.ts';
import { BASES } from './bases.ts';

const HORA = 3_600_000;
const PUNTO = { lat: -16.5106, lng: -68.1262 };

describe.each(BASES)('API %s', (_, crear) => {
  let almacen: Almacen;
  let cerrar: () => Promise<unknown>;
  let eventos: Evento[];
  let reloj = Date.UTC(2026, 11, 26, 18);
  let n = 0;

  beforeAll(async () => { ({ almacen, cerrar } = await crear(vacio())); });
  afterAll(() => cerrar());
  // Cada prueba empieza una semana después: lo anterior ya salió del mapa.
  beforeEach(() => { reloj += 7 * 24 * HORA; eventos = []; });

  async function pedir<T = { error: string }>(llave: string | undefined, que: string, cuerpo?: unknown) {
    const [metodo, ruta] = que.split(' ');
    const entorno: Entorno = {
      almacen, ahora: () => reloj, crearLlave: () => `llave-${++n}`, huella: async (l) => `huella:${l}`, emitir: (e) => { eventos.push(e); }, esModerador: (c) => c === 'moderar',
    };
    const r = await atender(entorno, { metodo, ruta, cuerpo, llave });
    return { ...r, datos: r.datos as T };
  }
  const nuevo = async () => (await pedir<{ llave: string }>(undefined, 'POST /vecinos')).datos.llave;
  const nuevos = (cuantos: number) => Promise.all(Array.from({ length: cuantos }, nuevo));
  const avisar = (llave: string, c = {}) => pedir<AvisoMio>(llave, 'POST /avisos', { tipo: 'choque', punto: PUNTO, texto: 'Dos autos', ...c });
  const votar = (llave: string, id: string, voto: unknown) => pedir<AvisoMio>(llave, `POST /avisos/${id}/voto`, { voto });
  const mapa = async (llave?: string) => (await pedir<{ avisos: AvisoMio[]; reconocido: boolean }>(llave, 'GET /avisos')).datos;

  it('avisa, y los demás lo ven sin saber de quién es', async () => {
    const [ana, beto] = await nuevos(2);
    const { datos } = await avisar(ana, { texto: '  Dos autos  ' });
    expect(datos).toMatchObject({ texto: 'Dos autos', lugar: 'Sopocachi', sigue: 0, propio: true, cerrado: false, punto: PUNTO });
    const [visto] = (await mapa(beto)).avisos;
    expect(visto).toMatchObject({ id: datos.id, propio: false });
    expect(Object.keys(visto).sort()).toEqual(['cerrado', 'creado', 'id', 'lugar', 'miVoto', 'propio', 'punto', 'sigue', 'termino', 'texto', 'tipo', 'visto']);
    expect(eventos).toEqual([{ aviso: expect.not.objectContaining({ propio: expect.anything() }) }]);
    expect((await mapa()).avisos).toHaveLength(1);
  });

  it('rechaza avisos incompletos, de otra ciudad o sin llave', async () => {
    const ana = await nuevo();
    for (const mal of [{ tipo: 'toString' }, { tipo: 'fiesta' }, { texto: ' ' }, { texto: 'x'.repeat(201) }, { texto: 5 }, { punto: null }, { punto: { lat: 'x', lng: 1 } }, { punto: { lat: -17.39, lng: -66.16 } }]) {
      expect((await avisar(ana, mal)).estado, JSON.stringify(mal)).toBe(400);
    }
    expect((await avisar('inventada')).estado).toBe(401);
    expect((await mapa('inventada')).reconocido).toBe(false);
    expect((await pedir(ana, 'GET /nada')).estado).toBe(404);
    expect((await pedir(ana, 'PATCH /avisos/x')).estado).toBe(404);
  });

  it('limita los avisos por hora, aunque se borren', async () => {
    const ana = await nuevo();
    for (let i = 0; i < POR_HORA; i++) {
      const { datos } = await avisar(ana);
      await pedir(ana, `DELETE /avisos/${datos.id}`);
    }
    expect((await avisar(ana)).estado).toBe(429);
    reloj += HORA + 1;
    expect((await avisar(ana)).estado).toBe(200);
  });

  it('un voto por persona, que se puede cambiar o quitar', async () => {
    const [ana, beto, caro] = await nuevos(3);
    const { id } = (await avisar(ana)).datos;
    reloj += 60_000;
    expect((await votar(beto, id, 'sigue')).datos).toMatchObject({ sigue: 1, termino: 0, miVoto: 'sigue', visto: reloj });
    expect((await votar(beto, id, 'sigue')).datos).toMatchObject({ sigue: 1 });
    expect((await votar(caro, id, 'sigue')).datos).toMatchObject({ sigue: 2 });
    expect((await votar(beto, id, 'termino')).datos).toMatchObject({ sigue: 1, termino: 1, miVoto: 'termino' });
    expect((await votar(beto, id, null)).datos).toMatchObject({ sigue: 1, termino: 0, miVoto: undefined });
    await votar(caro, id, null);
    expect((await mapa()).avisos[0]).toMatchObject({ sigue: 0, visto: reloj - 60_000 });
    expect((await votar(ana, id, 'sigue')).estado).toBe(403);
    expect((await votar(beto, id, 'quizás')).estado).toBe(400);
    expect((await votar(beto, 'no-existe', 'sigue')).estado).toBe(404);
  });

  it('cuenta bien si muchos votan al mismo tiempo', async () => {
    const [ana, ...otros] = await nuevos(13);
    const { id } = (await avisar(ana)).datos;
    await Promise.all(otros.map((o, i) => votar(o, id, i % 3 ? 'sigue' : 'termino')));
    expect((await mapa()).avisos[0]).toMatchObject({ sigue: 8, termino: 4 });
  });

  it('lo vencido no revive, pero lo que terminó por votos sí se puede corregir', async () => {
    const [ana, b, c, d, e] = await nuevos(5);
    const { id } = (await avisar(ana)).datos;
    for (const v of [b, c, d]) await votar(v, id, 'termino');
    expect((await votar(e, id, 'sigue')).estado).toBe(200);
    reloj += 3 * HORA;
    expect((await votar(b, id, 'sigue')).estado).toBe(409);
    expect((await mapa()).avisos).toHaveLength(1);
    reloj += 24 * HORA;
    expect((await mapa()).avisos).toHaveLength(0);
  });

  it('solo quien avisó lo cierra o lo borra', async () => {
    const [ana, beto] = await nuevos(2);
    const { id } = (await avisar(ana)).datos;
    expect((await pedir(beto, `POST /avisos/${id}/cerrar`)).estado).toBe(403);
    expect((await pedir(beto, `DELETE /avisos/${id}`)).estado).toBe(403);
    expect((await pedir<AvisoMio>(ana, `POST /avisos/${id}/cerrar`)).datos.cerrado).toBe(true);
    expect((await votar(beto, id, 'sigue')).estado).toBe(409);
    expect((await pedir(ana, `DELETE /avisos/${id}`)).estado).toBe(204);
    expect(eventos.at(-1)).toEqual({ fuera: id });
    expect((await mapa()).avisos).toEqual([]);
  });

  it('tres denuncias lo esconden, y quien modera decide', async () => {
    const [ana, ...otros] = await nuevos(6);
    const { id } = (await avisar(ana, { texto: 'Fue el vecino de la esquina' })).datos;
    const denunciar = (l: string, motivo: unknown = 'persona') => pedir(l, `POST /avisos/${id}/denuncia`, { motivo });
    expect((await denunciar(ana)).estado).toBe(403);
    expect((await denunciar(otros[0], 'porque sí')).estado).toBe(400);
    for (let i = 0; i < DENUNCIAS; i++) await denunciar(otros[0]);
    expect((await mapa()).avisos).toHaveLength(1);
    await denunciar(otros[1]);
    await denunciar(otros[2], 'falso');
    expect((await mapa(ana)).avisos).toEqual([]);
    expect((await votar(otros[3], id, 'sigue')).estado).toBe(404);

    expect((await pedir('otra', 'GET /moderacion')).estado).toBe(401);
    expect((await pedir(ana, `POST /moderacion/${id}`, { accion: 'dejar' })).estado).toBe(401);
    expect((await pedir<Denunciado[]>('moderar', 'GET /moderacion')).datos).toMatchObject([{ id, oculto: true, motivos: { persona: 2, falso: 1 } }]);
    await pedir('moderar', `POST /moderacion/${id}`, { accion: 'dejar' });
    expect((await mapa()).avisos).toHaveLength(1);
    await denunciar(otros[3]);
    expect((await mapa()).avisos).toHaveLength(1);
    expect((await pedir<Denunciado[]>('moderar', 'GET /moderacion')).datos).toEqual([]);
  });

  it('un teléfono bloqueado puede mirar, pero no participar', async () => {
    const [ana, beto] = await nuevos(2);
    const { id } = (await avisar(ana)).datos;
    const otro = (await avisar(beto)).datos.id;
    expect((await pedir('moderar', `POST /moderacion/${id}`, { accion: 'bloquear' })).estado).toBe(204);
    expect((await avisar(ana)).estado).toBe(403);
    expect((await votar(ana, otro, 'sigue')).estado).toBe(403);
    expect((await mapa(ana)).avisos.map((a) => a.id)).toEqual([otro]);
  });
});

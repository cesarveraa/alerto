import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { vacio, type Almacen } from '../nucleo/almacen.ts';
import { FOTOS } from '../nucleo/foto.ts';
import { atender, COMENTARIOS_POR_HORA, DENUNCIAS, POR_HORA, type Entorno, type Evento } from '../nucleo/api.ts';
import type { AvisoMio, Comentario, ComentarioDenunciado, Denunciado, Novedad } from '../nucleo/tipos.ts';
import { BASES } from './bases.ts';

const HORA = 3_600_000;
/** Lo mínimo de un JPEG, con un bloque de datos escondidos. */
const JPEG = btoa('\xff\xd8\xff\xe0\x00\x04JF\xff\xe1\x00\x05GPS\xff\xda\x00\x02imagen\xff\xd9');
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

  const denunciado = async () => (await pedir<{ avisos: Denunciado[]; comentarios: ComentarioDenunciado[] }>('moderar', 'GET /moderacion')).datos;
  const comentar = (llave: string | undefined, id: string, texto: unknown) => pedir<Comentario[]>(llave, `POST /avisos/${id}/comentarios`, { texto });
  const leer = async (id: string, llave?: string) => (await pedir<Comentario[]>(llave, `GET /avisos/${id}/comentarios`)).datos;

  it('avisa, y los demás lo ven sin saber de quién es', async () => {
    const [ana, beto] = await nuevos(2);
    const { datos } = await avisar(ana, { texto: '  Dos autos  ' });
    expect(datos).toMatchObject({ texto: 'Dos autos', lugar: 'Sopocachi', sigue: 0, propio: true, cerrado: false, punto: PUNTO });
    const [visto] = (await mapa(beto)).avisos;
    expect(visto).toMatchObject({ id: datos.id, propio: false });
    expect(Object.keys(visto).sort()).toEqual(['cerrado', 'comentarios', 'creado', 'fotos', 'id', 'lugar', 'miVoto', 'propio', 'punto', 'sigue', 'termino', 'texto', 'tipo', 'visto']);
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
    expect((await denunciado()).avisos).toMatchObject([{ id, oculto: true, motivos: { persona: 2, falso: 1 } }]);
    await pedir('moderar', `POST /moderacion/${id}`, { accion: 'dejar' });
    expect((await mapa()).avisos).toHaveLength(1);
    await denunciar(otros[3]);
    expect((await mapa()).avisos).toHaveLength(1);
    expect((await denunciado()).avisos).toEqual([]);
  });

  it('publica con varias fotos, sin los datos escondidos, y se van con el aviso', async () => {
    const [ana, beto] = await nuevos(2);
    const otra = btoa('\xff\xd8\xff\xda\x00\x02otra\xff\xd9');
    const { datos } = await avisar(ana, { fotos: [JPEG, otra] });
    expect(datos.fotos).toBe(2);
    const foto = async (n: number | string) => (await pedir<{ foto: string }>(beto, `GET /avisos/${datos.id}/foto/${n}`));
    expect(atob((await foto(0)).datos.foto)).toBe('\xff\xd8\xff\xe0\x00\x04JF\xff\xda\x00\x02imagen\xff\xd9');
    expect((await foto(1)).datos.foto).toBe(otra);
    for (const n of [2, -1, 10, '']) expect((await foto(n)).estado, String(n)).toBe(404);
    for (const mal of ['no es base64', btoa('GIF89a'), btoa('\xff\xd8\xff\xe1\xff\xff'), 'A'.repeat(700_000), 5, null]) expect((await avisar(beto, { fotos: [JPEG, mal] })).estado).toBe(400);
    for (const mal of [JPEG, { length: 1 }, null, Array(FOTOS + 1).fill(JPEG)]) expect((await avisar(beto, { fotos: mal })).estado).toBe(400);
    expect((await avisar(beto)).datos.fotos).toBe(0);
    expect((await avisar(beto, { fotos: Array(FOTOS).fill(JPEG) })).datos.fotos).toBe(FOTOS);
    await pedir(ana, `DELETE /avisos/${datos.id}`);
    expect((await foto(0)).estado).toBe(404);
    expect(await almacen.foto(datos.id, 0)).toBe(null);
  });

  it('una emergencia médica no lleva fotos y dura poco', async () => {
    const ana = await nuevo();
    expect((await avisar(ana, { tipo: 'medica', fotos: [JPEG] })).estado).toBe(400);
    const { id } = (await avisar(ana, { tipo: 'medica' })).datos;
    reloj += 2 * HORA;
    expect((await votar(await nuevo(), id, 'sigue')).estado).toBe(409);
  });

  it('cuenta las novedades solo a quien publicó, sin decir quién fue', async () => {
    const [ana, beto, caro, dani] = await nuevos(4);
    const { id } = (await avisar(ana)).datos;
    const novedades = async (llave?: string) => (await pedir<{ novedades: Novedad[] }>(llave, 'GET /novedades')).datos.novedades;
    expect(await novedades(ana)).toEqual([]);
    reloj += 1000; await votar(beto, id, 'sigue');
    reloj += 1000; await votar(caro, id, 'sigue');
    reloj += 1000; await votar(dani, id, 'termino');
    reloj += 1000; await comentar(beto, id, 'Ya llegó el tránsito');
    reloj += 1000; await comentar(ana, id, 'Gracias');
    expect(await novedades(ana)).toEqual([
      { aviso: id, clase: 'comentario', momento: reloj - 1000, cuantos: 1, texto: 'Ya llegó el tránsito' },
      { aviso: id, clase: 'termino', momento: reloj - 2000, cuantos: 1 },
      { aviso: id, clase: 'sigue', momento: reloj - 3000, cuantos: 2 },
    ]);
    for (const otro of [beto, undefined, 'inventada']) expect(await novedades(otro)).toEqual([]);
    // Lo que se borra o se quita deja de contarse.
    await votar(dani, id, null);
    await pedir(beto, `DELETE /comentarios/${(await leer(id))[0].id}`);
    expect((await novedades(ana)).map((n) => n.clase)).toEqual(['sigue']);
    await pedir(ana, `DELETE /avisos/${id}`);
    expect(await novedades(ana)).toEqual([]);
  });

  it('conversa en una publicación sin decir quién es cada uno', async () => {
    const [ana, beto, caro] = await nuevos(3);
    const { id } = (await avisar(ana)).datos;
    reloj += 1000; await comentar(beto, id, ' Ya llegó el tránsito ');
    reloj += 1000; await comentar(caro, id, 'Hay un solo carril');
    reloj += 1000; await comentar(ana, id, 'Siguen esperando la grúa');
    expect(await leer(id, beto)).toEqual([
      { id: expect.any(String), texto: 'Ya llegó el tránsito', creado: reloj - 2000, vecino: 1, propio: true },
      expect.objectContaining({ vecino: 2, propio: false }), expect.objectContaining({ vecino: 0, propio: false }),
    ]);
    expect(eventos.at(-1)).toMatchObject({ aviso: { id, comentarios: 3 } });
    const [suyo] = await leer(id);
    expect((await pedir(ana, `DELETE /comentarios/${suyo.id}`)).estado).toBe(403);
    expect((await pedir(beto, `DELETE /comentarios/${suyo.id}`)).estado).toBe(204);
    // Los números no se corren.
    expect((await leer(id)).map((c) => c.vecino)).toEqual([2, 0]);
    expect((await mapa()).avisos[0].comentarios).toBe(2);
    for (const mal of ['  ', 'x'.repeat(201), 7]) expect((await comentar(beto, id, mal)).estado).toBe(400);
    expect((await comentar(undefined, id, 'hola')).estado).toBe(401);
    expect((await comentar(beto, 'no-existe', 'hola')).estado).toBe(404);
  });

  it('limita los comentarios por hora', async () => {
    const [ana, beto] = await nuevos(2);
    const { id } = (await avisar(ana)).datos;
    for (let i = 0; i < COMENTARIOS_POR_HORA; i++) expect((await comentar(beto, id, `van ${i}`)).estado).toBe(200);
    expect((await comentar(beto, id, 'uno más')).estado).toBe(429);
  });

  it('un comentario denunciado se esconde solo, sin tocar el aviso', async () => {
    const [ana, beto, ...otros] = await nuevos(6);
    const { id } = (await avisar(ana, { fotos: [JPEG] })).datos;
    await comentar(beto, id, 'Fue el del tercer piso');
    const [malo] = await leer(id);
    const denunciar = (l: string) => pedir(l, `POST /comentarios/${malo.id}/denuncia`, { motivo: 'persona' });
    expect((await denunciar(beto)).estado).toBe(403);
    for (let i = 0; i < DENUNCIAS; i++) await denunciar(otros[0]);
    expect(await leer(id)).toHaveLength(1);
    await denunciar(otros[1]); await denunciar(otros[2]);
    expect(await leer(id)).toEqual([]);
    expect((await mapa()).avisos).toMatchObject([{ id, comentarios: 0 }]);
    expect((await denunciado()).comentarios).toMatchObject([{ id: malo.id, texto: 'Fue el del tercer piso', lugar: 'Sopocachi', oculto: true, motivos: { persona: 3 } }]);
    expect((await pedir(ana, `POST /moderacion/${malo.id}/comentario`, { accion: 'dejar' })).estado).toBe(401);
    expect((await pedir(ana, `GET /moderacion/${id}/foto/0`)).estado).toBe(401);
    expect((await pedir('moderar', `GET /moderacion/${id}/foto/0`)).estado).toBe(200);
    await pedir('moderar', `POST /moderacion/${malo.id}/comentario`, { accion: 'dejar' });
    expect(await leer(id)).toHaveLength(1);
    await pedir('moderar', `POST /moderacion/${malo.id}/comentario`, { accion: 'bloquear' });
    expect(await leer(id)).toEqual([]);
    expect((await comentar(beto, id, 'otra vez')).estado).toBe(403);
    expect((await denunciado()).comentarios).toEqual([]);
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

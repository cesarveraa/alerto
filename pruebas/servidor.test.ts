import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEjemplos } from '../nucleo/ejemplos.ts';
import type { AvisoMio } from '../nucleo/tipos.ts';
import { crearApp } from '../servidor/app.ts';
import { BASES } from './bases.ts';

const CLAVE = 'clave-de-las-pruebas';

describe.each(BASES)('servidor %s', (_, crear) => {
  let url: string;
  let cerrar: () => Promise<void>;

  beforeAll(async () => {
    const { almacen, cerrar: cerrarBase } = await crear(crearEjemplos(Date.now()));
    const app = crearApp({ almacen, claveModeracion: CLAVE });
    await new Promise<void>((listo) => { app.http.listen(0, '127.0.0.1', listo); });
    url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}/api`;
    cerrar = async () => { await app.cerrar(); await cerrarBase(); };
  });
  afterAll(() => cerrar());

  const pedir = (metodo: string, ruta: string, { llave, cuerpo }: { llave?: string; cuerpo?: unknown } = {}) => fetch(url + ruta, {
    method: metodo, headers: { 'Content-Type': 'application/json', ...(llave && { Authorization: `Bearer ${llave}` }) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const nuevo = async () => (await (await pedir('POST', '/vecinos')).json() as { llave: string }).llave;

  it('da una llave distinta a cada teléfono y muestra los ejemplos', async () => {
    const [a, b] = await Promise.all([nuevo(), nuevo()]);
    expect(a).toMatch(/^[\w-]{43}$/);
    expect(a).not.toBe(b);
    const { avisos, reconocido } = await (await pedir('GET', '/avisos', { llave: a })).json() as { avisos: AvisoMio[]; reconocido: boolean };
    expect(reconocido).toBe(true);
    expect(avisos.find((x) => x.id === 'bloqueo-prado')).toMatchObject({ sigue: 18, termino: 1, propio: false });
  });

  it('cuenta los cambios en vivo a quien tiene el mapa abierto', async () => {
    const corte = new AbortController();
    const vivo = await fetch(`${url}/vivo`, { signal: corte.signal });
    expect(vivo.headers.get('content-type')).toContain('text/event-stream');
    const llave = await nuevo();
    const { id } = await (await pedir('POST', '/avisos', { llave, cuerpo: { tipo: 'luz', punto: { lat: -16.5, lng: -68.12 }, texto: 'Sin luz' } })).json() as AvisoMio;
    let recibido = '';
    const letras = new TextDecoder();
    for await (const trozo of vivo.body!) {
      recibido += letras.decode(trozo, { stream: true });
      if (recibido.includes('data:')) break;
    }
    expect(JSON.parse(recibido.split('data: ')[1])).toMatchObject({ aviso: { id, tipo: 'luz' } });
    expect(recibido).not.toContain('propio');
    corte.abort();
  });

  it('acepta a la app del teléfono y contesta en palabras lo que viene mal', async () => {
    const previo = await fetch(`${url}/avisos`, { method: 'OPTIONS', headers: { Origin: 'https://localhost', 'Access-Control-Request-Method': 'POST' } });
    expect([previo.status, previo.headers.get('access-control-allow-origin')]).toEqual([204, '*']);
    const mal = await fetch(`${url}/avisos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{mal' });
    expect([mal.status, await mal.json()]).toEqual([400, { error: 'No se entendió el pedido.' }]);
    expect((await pedir('POST', '/avisos', { cuerpo: { texto: 'x'.repeat(2_500_000) } })).status).toBe(413);
  });

  it('sirve las fotos como imágenes y acepta su peso solo al avisar', async () => {
    const llave = await nuevo();
    const foto = Buffer.from(`\xff\xd8\xff\xda\x00\x02${'x'.repeat(300_000)}`, 'latin1');
    const cuerpo = { tipo: 'calle', punto: { lat: -16.5, lng: -68.12 }, texto: 'Bache', fotos: Array(4).fill(foto.toString('base64')) };
    const { id } = await (await pedir('POST', '/avisos', { llave, cuerpo })).json() as AvisoMio;
    const r = await fetch(`${url}/avisos/${id}/foto/3`);
    expect([r.status, r.headers.get('content-type')]).toEqual([200, 'image/jpeg']);
    expect(Buffer.from(await r.arrayBuffer()).equals(foto)).toBe(true);
    expect((await fetch(`${url}/avisos/nada/foto/0`)).status).toBe(404);
    expect((await pedir('POST', `/avisos/${id}/comentarios`, { llave, cuerpo })).status).toBe(413);
  });

  // Al final: agotan los intentos de esta dirección.
  it('protege la moderación y frena a quien prueba claves', async () => {
    expect((await pedir('GET', '/moderacion', { llave: CLAVE })).status).toBe(200);
    const estados = [];
    for (let i = 0; i < 12; i++) estados.push((await pedir('GET', '/moderacion', { llave: `prueba-${i}` })).status);
    expect([estados[0], estados.at(-1)]).toEqual([401, 429]);
  });

  it('no regala llaves sin fin', async () => {
    const estados = await Promise.all(Array.from({ length: 35 }, () => pedir('POST', '/vecinos').then((r) => r.status)));
    expect(estados).toContain(429);
  });
});

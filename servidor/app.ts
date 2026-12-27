import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Almacen } from '../nucleo/almacen.ts';
import { atender, type Entorno, type Evento } from '../nucleo/api.ts';
import { FOTO_MAXIMA, FOTOS } from '../nucleo/foto.ts';

const MINUTO = 60_000;

export interface Opciones {
  almacen: Almacen;
  /** Sin clave, nadie puede moderar. */
  claveModeracion?: string;
  /** Carpeta con la página ya construida. */
  pagina?: string;
  https?: boolean;
  /** Cuántos servidores intermedios hay delante. */
  intermedios?: number;
  ahora?: () => number;
}

const sha256 = (t: string) => createHash('sha256').update(t).digest();

export function crearApp({ almacen, claveModeracion, pagina, https = false, intermedios = 0, ahora = Date.now }: Opciones) {
  const app = express();
  const http = createServer(app);
  const oyentes = new Set<Response>();

  const entorno: Entorno = {
    almacen, ahora,
    crearLlave: () => randomBytes(32).toString('base64url'),
    huella: async (llave) => sha256(llave).toString('hex'),
    emitir: (evento: Evento) => { for (const o of oyentes) o.write(`data: ${JSON.stringify(evento)}\n\n`); },
    esModerador: (clave) => Boolean(claveModeracion && clave) && timingSafeEqual(sha256(clave!), sha256(claveModeracion!)),
  };

  app.set('trust proxy', intermedios);
  app.use(helmet({
    contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'], 'upgrade-insecure-requests': https ? [] : null } },
    strictTransportSecurity: https,
    // OpenStreetMap pide saber desde qué sitio se usan sus mapas.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));

  app.get('/salud', (_req, res) => { res.json({ bien: true }); });

  // La app del teléfono pide desde su propio origen. No hay galletas: cada pedido lleva su llave.
  app.use('/api', (req, res, seguir) => {
    res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Max-Age': '86400' });
    if (req.method === 'OPTIONS') res.sendStatus(204); else seguir();
  });

  const limite = (minutos: number, limit: number, extra = {}) => rateLimit({ windowMs: minutos * MINUTO, limit, message: { error: 'Son muchos pedidos seguidos. Prueba de nuevo en unos minutos.' }, ...extra });
  const esFoto = (req: Request) => req.method === 'GET' && /\/foto\/\d$/.test(req.path);
  app.use('/api', limite(1, 120, { skip: esFoto }), limite(1, 600));
  // Muchos teléfonos pueden salir por la misma dirección, pero no miles.
  app.use('/api/vecinos', limite(60, 30));
  app.use('/api/moderacion', limite(15, 10, { skipSuccessfulRequests: true }));

  app.get('/api/vivo', (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.write(': hola\n\n');
    oyentes.add(res);
    const latido = setInterval(() => res.write(': sigo\n\n'), 25_000);
    req.on('close', () => { clearInterval(latido); oyentes.delete(res); });
  });

  app.get('/api/avisos/:id/foto/:n', async (req, res) => {
    const { estado, datos } = await atender(entorno, { metodo: 'GET', ruta: `/avisos/${req.params.id}/foto/${req.params.n}` });
    if (estado !== 200) { res.status(estado).json(datos); return; }
    // Poco rato: si alguien la borra o la denuncian, deja de verse pronto.
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=600' }).send(Buffer.from((datos as { foto: string }).foto, 'base64'));
  });

  // Solo los avisos nuevos traen fotos.
  app.post('/api/avisos', express.json({ limit: FOTO_MAXIMA * FOTOS + 10_000 }));
  app.use('/api', express.json({ limit: '10kb' }), async (req, res) => {
    const llave = /^Bearer (.{1,200})$/.exec(req.headers.authorization ?? '')?.[1];
    const r = await atender(entorno, { metodo: req.method, ruta: req.path, cuerpo: req.body, llave });
    res.set('Cache-Control', 'no-store').status(r.estado).json(r.datos ?? null);
  });

  if (pagina) app.use(express.static(path.resolve(pagina)));

  app.use((e: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const estado = e.status && e.status < 500 ? e.status : 500;
    if (estado === 500) console.error(e);
    res.status(estado).json({ error: estado === 500 ? 'Algo falló de nuestro lado. Prueba de nuevo.' : 'No se entendió el pedido.' });
  });

  return {
    http,
    cerrar: () => new Promise<void>((listo) => { for (const o of oyentes) o.end(); http.close(() => listo()); http.closeIdleConnections(); }),
  };
}

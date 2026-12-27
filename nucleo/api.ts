import type { Almacen, Fila, FilaComentario, Vecino } from './almacen.ts';
import { FOTOS, limpiarFoto } from './foto.ts';
import { barrioDe, enLaCiudad, estadoDe, MAS_VIEJO, seMuestra } from './reglas.ts';
import { MOTIVOS, TIPOS, type Aviso, type AvisoMio, type Comentario, type ComentarioDenunciado, type Denunciado, type Motivo, type Novedad, type Punto, type Tipo, type Voto } from './tipos.ts';

/**
 * Las reglas de Alerto. No saben dónde corren: en el servidor usan PostgreSQL, y en la
 * demostración corren dentro del teléfono o del navegador con los datos en memoria.
 */
export interface Entorno {
  almacen: Almacen;
  ahora(): number;
  /** Crea una llave al azar para un teléfono nuevo. */
  crearLlave(): string;
  huella(llave: string): Promise<string>;
  /** Le cuenta a todos los que tienen el mapa abierto. */
  emitir(evento: Evento): void;
  /** Comprueba la clave de quien modera. */
  esModerador(clave: string | undefined): boolean;
}

export type Evento = { aviso: Aviso } | { fuera: string };

export interface Pedido { metodo: string; ruta: string; cuerpo?: unknown; /** Lo que vino en `Authorization: Bearer`. */ llave?: string }
export interface Respuesta { estado: number; datos?: unknown }

export const POR_HORA = 5;
export const COMENTARIOS_POR_HORA = 20;
/** Con estas denuncias un aviso o un comentario se esconde hasta que alguien lo revise. */
export const DENUNCIAS = 3;
export const LETRAS = 200;
/** Cuántas novedades se mandan, de la más nueva a la más vieja. */
const NOVEDADES = 50;

class Falla extends Error {
  estado: number;
  constructor(estado: number, mensaje: string) { super(mensaje); this.estado = estado; }
}

type Cuerpo = Record<string, unknown>;
interface Contexto extends Entorno { id: string; /** Qué número de foto. */ n: number; cuerpo: Cuerpo; llave?: string; yo: Vecino | null }

const publico = ({ id, tipo, punto, lugar, texto, creado, visto, sigue, termino, cerrado, fotos, comentarios }: Fila): Aviso => ({ id, tipo, punto, lugar, texto, creado, visto, sigue, termino, cerrado, fotos, comentarios });
const mio = (f: Fila, yo: Vecino | null): AvisoMio => ({ ...publico(f), propio: f.vecino === yo?.id, miVoto: f.miVoto ?? undefined });

function opcion<T extends string>(v: unknown, opciones: Record<T, unknown>, mensaje: string): T {
  if (typeof v !== 'string' || !Object.hasOwn(opciones, v)) throw new Falla(400, mensaje);
  return v as T;
}

function leerPunto(v: unknown): Punto {
  const { lat, lng } = (v ?? {}) as Partial<Punto>;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) throw new Falla(400, 'Marca el lugar en el mapa.');
  if (!enLaCiudad({ lat, lng })) throw new Falla(400, 'Por ahora Alerto solo cubre La Paz y El Alto.');
  // Unos diez metros: alcanza para llegar y no dice en qué puerta estaba quien avisó.
  const cerca = (n: number) => Math.round(n * 1e4) / 1e4;
  return { lat: cerca(lat), lng: cerca(lng) };
}

function vecino({ yo }: Contexto): Vecino {
  if (!yo) throw new Falla(401, 'No reconocemos este teléfono. Cierra Alerto y vuelve a abrirlo.');
  if (yo.bloqueado) throw new Falla(403, 'Este teléfono ya no puede participar porque se borró algo que publicó.');
  return yo;
}

async function elAviso({ almacen, id, yo }: Contexto): Promise<Fila> {
  const a = await almacen.aviso(id, yo?.id);
  if (!a || a.oculto) throw new Falla(404, 'Este aviso ya no está.');
  return a;
}

async function elMio(c: Contexto) {
  const yo = vecino(c);
  const a = await elAviso(c);
  if (a.vecino !== yo.id) throw new Falla(403, 'Solo puede hacerlo quien avisó.');
  return a;
}

async function elComentario(c: Contexto): Promise<FilaComentario> {
  const x = await c.almacen.comentario(c.id);
  if (!x || x.oculto || x.borrado) throw new Falla(404, 'Este comentario ya no está.');
  await elAviso({ ...c, id: x.aviso });
  return x;
}

function leerTexto(v: unknown, pedido: string): string {
  const texto = typeof v === 'string' ? v.trim() : '';
  if (!texto || texto.length > LETRAS) throw new Falla(400, `${pedido}, en ${LETRAS} letras o menos.`);
  return texto;
}

/** Los que se pueden leer. El número de cada vecino no cambia aunque se borre lo que escribió. */
async function conversacion({ almacen, yo }: Contexto, a: Fila): Promise<Comentario[]> {
  const todos = await almacen.comentarios(a.id);
  const orden = [a.vecino, ...new Set(todos.map((c) => c.vecino).filter((v) => v !== a.vecino))];
  return todos.filter((c) => !c.oculto && !c.borrado).map(({ id, texto, creado, vecino: v }) => ({ id, texto, creado, vecino: orden.indexOf(v), propio: v === yo?.id }));
}

function leerFotos(v: unknown, tipo: Tipo): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > FOTOS) throw new Falla(400, `Son hasta ${FOTOS} fotos.`);
  if (v.length && TIPOS[tipo].sinFotos) throw new Falla(400, 'En una emergencia médica no van fotos, para cuidar a la persona.');
  return v.map((f) => {
    const limpia = typeof f === 'string' ? limpiarFoto(f) : undefined;
    if (!limpia) throw new Falla(400, 'No pudimos leer una de las fotos. Prueba con otra.');
    return limpia;
  });
}

async function laFoto({ almacen, n }: Contexto, id: string) {
  const foto = await almacen.foto(id, n);
  if (!foto) throw new Falla(404, 'Esa foto no está.');
  return { foto };
}

function moderador({ esModerador, llave }: Contexto) {
  if (!esModerador(llave)) throw new Falla(401, 'Esa clave no es.');
}

const leerAccion = (c: Contexto) => opcion<'dejar' | 'borrar' | 'bloquear'>(c.cuerpo.accion, { dejar: 1, borrar: 1, bloquear: 1 }, 'Elige qué hacer.');

/** Cómo quedó un aviso después de un cambio: a todos y a quien lo cambió. */
async function contar(c: Contexto, id: string): Promise<AvisoMio> {
  const a = (await c.almacen.aviso(id, c.yo?.id))!;
  c.emitir({ aviso: publico(a) });
  return mio(a, c.yo);
}

const RUTAS: Record<string, (c: Contexto) => Promise<unknown>> = {
  /** Un teléfono nuevo pide su llave. No se pregunta nombre, correo ni número. */
  async 'POST /vecinos'({ almacen, ahora, crearLlave, huella }) {
    const llave = crearLlave();
    await almacen.crearVecino({ id: crypto.randomUUID(), huella: await huella(llave), creado: ahora(), bloqueado: false });
    return { llave };
  },

  async 'GET /avisos'({ almacen, ahora, yo }) {
    const t = ahora();
    const lista = await almacen.avisos(t - MAS_VIEJO, yo?.id);
    return { ahora: t, reconocido: Boolean(yo), avisos: lista.filter((a) => !a.oculto && seMuestra(a, t)).map((a) => mio(a, yo)) };
  },

  async 'POST /avisos'(c) {
    const { almacen, ahora, cuerpo } = c;
    const yo = vecino(c);
    const tipo = opcion<Tipo>(cuerpo.tipo, TIPOS, 'Elige qué está pasando.');
    const punto = leerPunto(cuerpo.punto);
    const texto = leerTexto(cuerpo.texto, 'Cuenta qué pasa');
    const fotos = leerFotos(cuerpo.fotos, tipo);
    const creado = ahora();
    if (await almacen.contar(yo.id, creado - 3_600_000) >= POR_HORA) throw new Falla(429, `Son hasta ${POR_HORA} avisos por hora. Prueba más tarde.`);
    const id = crypto.randomUUID();
    await almacen.crear({ id, vecino: yo.id, tipo, punto, lugar: barrioDe(punto), texto, creado }, fotos);
    return contar(c, id);
  },

  async 'DELETE /avisos/:id'(c) {
    const { id } = await elMio(c);
    await c.almacen.borrar(id);
    c.emitir({ fuera: id });
  },

  async 'GET /avisos/:id/foto/:n'(c) { return laFoto(c, (await elAviso(c)).id); },

  /** Lo que hicieron los demás en tus publicaciones. Tampoco aquí se dice quién fue. */
  async 'GET /novedades'(c): Promise<{ ahora: number; novedades: Novedad[] }> {
    const { almacen, yo } = c;
    const ahora = c.ahora();
    if (!yo) return { ahora, novedades: [] };
    const mios = (await almacen.avisosDe(yo.id, ahora - MAS_VIEJO)).filter((a) => !a.oculto && seMuestra(a, ahora));
    const votos = await almacen.resumenDeVotos(mios.map((a) => a.id));
    const dichos = await Promise.all(mios.filter((a) => a.comentarios > 0).map(async (a) => (await conversacion(c, a)).filter((x) => !x.propio)
      .map((x): Novedad => ({ aviso: a.id, clase: 'comentario', momento: x.creado, cuantos: 1, texto: x.texto }))));
    const novedades = [...votos.map(({ voto, ...v }): Novedad => ({ ...v, clase: voto })), ...dichos.flat()];
    return { ahora, novedades: novedades.sort((a, b) => b.momento - a.momento).slice(0, NOVEDADES) };
  },

  async 'GET /avisos/:id/comentarios'(c) { return conversacion(c, await elAviso(c)); },

  /** Los demás se enteran porque cambia la cuenta de comentarios del aviso. */
  async 'POST /avisos/:id/comentarios'(c) {
    const yo = vecino(c);
    const a = await elAviso(c);
    const texto = leerTexto(c.cuerpo.texto, 'Escribe tu comentario');
    const creado = c.ahora();
    if (await c.almacen.contarComentarios(yo.id, creado - 3_600_000) >= COMENTARIOS_POR_HORA) throw new Falla(429, `Son hasta ${COMENTARIOS_POR_HORA} comentarios por hora. Prueba más tarde.`);
    await c.almacen.comentar({ id: crypto.randomUUID(), aviso: a.id, vecino: yo.id, texto, creado });
    await contar(c, a.id);
    return conversacion(c, a);
  },

  async 'DELETE /comentarios/:id'(c) {
    const yo = vecino(c);
    const x = await elComentario(c);
    if (x.vecino !== yo.id) throw new Falla(403, 'Solo puede hacerlo quien lo escribió.');
    await c.almacen.marcarComentario(x.id, { borrado: true });
    await contar(c, x.aviso);
  },

  async 'POST /comentarios/:id/denuncia'(c) {
    const yo = vecino(c);
    const x = await elComentario(c);
    if (x.vecino === yo.id) throw new Falla(403, 'Es tu comentario: puedes borrarlo.');
    await c.almacen.denunciarComentario(x.id, yo.id, opcion<Motivo>(c.cuerpo.motivo, MOTIVOS, 'Elige un motivo.'), c.ahora());
    if ((await c.almacen.comentario(x.id))!.denuncias >= DENUNCIAS && !x.revisado) {
      await c.almacen.marcarComentario(x.id, { oculto: true });
      await contar(c, x.aviso);
    }
  },

  /** Quien avisó puede decir que ya terminó, sin esperar a los demás. */
  async 'POST /avisos/:id/cerrar'(c) {
    const { id } = await elMio(c);
    await c.almacen.marcar(id, { cerrado: true });
    return contar(c, id);
  },

  async 'POST /avisos/:id/voto'(c) {
    const yo = vecino(c);
    const a = await elAviso(c);
    const voto = c.cuerpo.voto === null ? null : opcion<Voto>(c.cuerpo.voto, { sigue: 1, termino: 1 }, 'Di si sigue o si ya terminó.');
    if (a.vecino === yo.id) throw new Falla(403, 'Tu aviso lo confirman los demás.');
    // Lo que venció o cerró su autor no revive: si volvió a pasar, es otro aviso.
    if (a.cerrado || estadoDe({ ...a, termino: 0 }, c.ahora()) === 'terminado') throw new Falla(409, 'Este aviso ya terminó. Si volvió a pasar, avisa de nuevo.');
    await c.almacen.votar(a.id, yo.id, voto, c.ahora());
    return contar(c, a.id);
  },

  async 'POST /avisos/:id/denuncia'(c) {
    const yo = vecino(c);
    const a = await elAviso(c);
    if (a.vecino === yo.id) throw new Falla(403, 'Es tu aviso: puedes borrarlo.');
    await c.almacen.denunciar(a.id, yo.id, opcion<Motivo>(c.cuerpo.motivo, MOTIVOS, 'Elige un motivo.'), c.ahora());
    if ((await c.almacen.aviso(a.id))!.denuncias >= DENUNCIAS && !a.revisado) {
      await c.almacen.marcar(a.id, { oculto: true });
      c.emitir({ fuera: a.id });
    }
  },

  async 'GET /moderacion'(c): Promise<{ avisos: Denunciado[]; comentarios: ComentarioDenunciado[] }> {
    moderador(c);
    const lista = (await c.almacen.avisos(c.ahora() - MAS_VIEJO)).filter((a) => a.denuncias > 0 && !a.revisado);
    const dichos = await c.almacen.comentariosDenunciados();
    const motivos = await c.almacen.motivos([...lista, ...dichos].map((a) => a.id));
    const comentarios = await Promise.all(dichos.map(async ({ id, aviso, texto, creado, oculto }) => {
      const a = await c.almacen.aviso(aviso);
      return a ? [{ id, tipo: a.tipo, lugar: a.lugar, texto, creado, oculto, motivos: motivos.get(id) ?? {} }] : [];
    }));
    const avisos = lista.sort((a, b) => Number(b.oculto) - Number(a.oculto) || b.denuncias - a.denuncias).map((a) => ({ ...publico(a), oculto: a.oculto, motivos: motivos.get(a.id) ?? {} }));
    return { avisos, comentarios: comentarios.flat() };
  },

  /** Para decidir hay que poder verla, aunque el aviso esté escondido. */
  async 'GET /moderacion/:id/foto/:n'(c) {
    moderador(c);
    return laFoto(c, c.id);
  },

  async 'POST /moderacion/:id'(c) {
    moderador(c);
    const a = await c.almacen.aviso(c.id);
    if (!a) throw new Falla(404, 'Este aviso ya no está.');
    const accion = leerAccion(c);
    if (accion === 'dejar') {
      await c.almacen.marcar(a.id, { oculto: false, revisado: true });
      await contar(c, a.id);
      return;
    }
    if (accion === 'bloquear') await c.almacen.bloquear(a.vecino);
    await c.almacen.borrar(a.id);
    c.emitir({ fuera: a.id });
  },

  async 'POST /moderacion/:id/comentario'(c) {
    moderador(c);
    const x = await c.almacen.comentario(c.id);
    if (!x || x.borrado) throw new Falla(404, 'Este comentario ya no está.');
    const accion = leerAccion(c);
    if (accion === 'bloquear') await c.almacen.bloquear(x.vecino);
    await c.almacen.marcarComentario(x.id, accion === 'dejar' ? { oculto: false, revisado: true } : { borrado: true });
    if (await c.almacen.aviso(x.aviso)) await contar(c, x.aviso);
  },
};

export async function atender(entorno: Entorno, { metodo, ruta, cuerpo, llave }: Pedido): Promise<Respuesta> {
  try {
    const [, primera = '', id = '', ...resto] = ruta.split('/');
    const n = /^\d$/.test(resto.at(-1) ?? '') ? Number(resto.pop()) : undefined;
    const accion = `${metodo} /${[primera, id && ':id', ...resto, n !== undefined && ':n'].filter(Boolean).join('/')}`;
    if (!Object.hasOwn(RUTAS, accion)) throw new Falla(404, 'Esa dirección no existe.');
    const datos = await RUTAS[accion]({
      ...entorno, id, n: n ?? 0, llave, cuerpo: cuerpo && typeof cuerpo === 'object' ? cuerpo as Cuerpo : {},
      yo: llave && primera !== 'moderacion' ? await entorno.almacen.vecinoPorHuella(await entorno.huella(llave)) : null,
    });
    return datos === undefined ? { estado: 204 } : { estado: 200, datos };
  } catch (e) {
    if (e instanceof Falla) return { estado: e.estado, datos: { error: e.message } };
    throw e;
  }
}

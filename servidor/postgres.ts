import { readFile } from 'node:fs/promises';
import pg from 'pg';
import type { Almacen, Datos, Fila, FilaComentario, Motivos } from '../nucleo/almacen.ts';
import type { Motivo } from '../nucleo/tipos.ts';

// Los momentos y las cuentas entran de sobra en un número normal.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const FILA = `a.id, a.vecino, a.tipo, a.lugar, a.texto, a.creado, a.visto, a.sigue, a.termino, a.cerrado, a.oculto, a.revisado,
  json_build_object('lat', a.lat, 'lng', a.lng) AS punto,
  (SELECT count(*) FROM denuncias WHERE aviso = a.id) AS denuncias,
  (SELECT count(*) FROM fotos WHERE aviso = a.id) AS fotos,
  (SELECT count(*) FROM comentarios WHERE aviso = a.id AND NOT oculto AND NOT borrado) AS comentarios,
  (SELECT voto FROM votos WHERE aviso = a.id AND vecino = $2) AS "miVoto"`;

const COMENTARIO = 'SELECT c.*, (SELECT count(*) FROM denuncias_comentarios WHERE comentario = c.id) AS denuncias FROM comentarios c';

export async function conectar(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', (e) => console.error('PostgreSQL:', e.message));
  await pool.query(await readFile(new URL('esquema.sql', import.meta.url), 'utf8'));
  const filas = async <T extends object>(sql: string, valores: unknown[] = []) => (await pool.query<T>(sql, valores)).rows;

  const almacen: Almacen = {
    async vecinoPorHuella(huella) { return (await filas<{ id: string; huella: string; creado: number; bloqueado: boolean }>('SELECT * FROM vecinos WHERE huella = $1', [huella]))[0] ?? null; },
    async crearVecino(v) { await filas('INSERT INTO vecinos (id, huella, creado, bloqueado) VALUES ($1, $2, $3, $4)', [v.id, v.huella, v.creado, v.bloqueado]); },
    async bloquear(id) { await filas('UPDATE vecinos SET bloqueado = true WHERE id = $1', [id]); },
    avisos: (desde, yo) => filas<Fila>(`SELECT ${FILA} FROM avisos a WHERE NOT a.borrado AND a.visto > $1`, [desde, yo ?? null]),
    async aviso(id, yo) { return (await filas<Fila>(`SELECT ${FILA} FROM avisos a WHERE NOT a.borrado AND a.id = $1`, [id, yo ?? null]))[0] ?? null; },
    avisosDe: (vecino, desde) => filas<Fila>(`SELECT ${FILA} FROM avisos a WHERE NOT a.borrado AND a.visto > $1 AND a.vecino = $2`, [desde, vecino]),
    async crear(a, fotos = []) {
      // En un solo pedido: nunca queda un aviso a medias, sin sus fotos.
      await filas(`WITH nuevo AS (INSERT INTO avisos (id, vecino, tipo, lat, lng, lugar, texto, creado, visto) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8) RETURNING id)
        INSERT INTO fotos (aviso, orden, jpeg) SELECT id, f.orden - 1, f.jpeg FROM nuevo, unnest($9::bytea[]) WITH ORDINALITY f(jpeg, orden)`,
        [a.id, a.vecino, a.tipo, a.punto.lat, a.punto.lng, a.lugar, a.texto, a.creado, fotos.map((f) => Buffer.from(f, 'base64'))]);
    },
    async foto(id, n) { return (await filas<{ jpeg: Buffer }>('SELECT jpeg FROM fotos WHERE aviso = $1 AND orden = $2', [id, n]))[0]?.jpeg.toString('base64') ?? null; },
    async contar(vecino, desde) { return (await filas<{ n: number }>('SELECT count(*) AS n FROM avisos WHERE vecino = $1 AND creado > $2', [vecino, desde]))[0].n; },
    async borrar(id) { await filas("WITH sin AS (DELETE FROM fotos WHERE aviso = $1) UPDATE avisos SET borrado = true, texto = '' WHERE id = $1", [id]); },
    async marcar(id, { cerrado, oculto, revisado }) {
      await filas('UPDATE avisos SET cerrado = coalesce($2, cerrado), oculto = coalesce($3, oculto), revisado = coalesce($4, revisado) WHERE id = $1', [id, cerrado ?? null, oculto ?? null, revisado ?? null]);
    },
    async votar(aviso, vecino, voto, momento) {
      if (!voto) await filas('DELETE FROM votos WHERE aviso = $1 AND vecino = $2', [aviso, vecino]);
      else await filas('INSERT INTO votos VALUES ($1, $2, $3, $4) ON CONFLICT (aviso, vecino) DO UPDATE SET voto = excluded.voto, momento = excluded.momento', [aviso, vecino, voto, momento]);
    },
    resumenDeVotos: (avisos) => filas('SELECT aviso, voto, count(*) AS cuantos, max(momento) AS momento FROM votos WHERE aviso = ANY($1) GROUP BY 1, 2', [avisos]),
    async denunciar(aviso, vecino, motivo, momento) { await filas('INSERT INTO denuncias VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [aviso, vecino, motivo, momento]); },
    async motivos(ids) {
      const lista = await filas<{ aviso: string; motivo: Motivo; n: number }>(`SELECT aviso, motivo, count(*) AS n FROM (
        SELECT aviso, motivo FROM denuncias UNION ALL SELECT comentario, motivo FROM denuncias_comentarios) d WHERE aviso = ANY($1) GROUP BY 1, 2`, [ids]);
      const m = new Map<string, Motivos>();
      for (const { aviso, motivo, n } of lista) m.set(aviso, { ...m.get(aviso), [motivo]: n });
      return m;
    },
    comentarios: (aviso) => filas<FilaComentario>(`${COMENTARIO} WHERE c.aviso = $1 ORDER BY c.creado, c.id`, [aviso]),
    async comentario(id) { return (await filas<FilaComentario>(`${COMENTARIO} WHERE c.id = $1`, [id]))[0] ?? null; },
    async comentar(c) { await filas('INSERT INTO comentarios (id, aviso, vecino, texto, creado) VALUES ($1, $2, $3, $4, $5)', [c.id, c.aviso, c.vecino, c.texto, c.creado]); },
    async contarComentarios(vecino, desde) { return (await filas<{ n: number }>('SELECT count(*) AS n FROM comentarios WHERE vecino = $1 AND creado > $2', [vecino, desde]))[0].n; },
    async marcarComentario(id, { oculto, revisado, borrado }) {
      await filas(`UPDATE comentarios SET oculto = coalesce($2, oculto), revisado = coalesce($3, revisado), borrado = coalesce($4, borrado),
        texto = CASE WHEN $4 THEN '' ELSE texto END WHERE id = $1`, [id, oculto ?? null, revisado ?? null, borrado ?? null]);
    },
    async denunciarComentario(id, vecino, motivo, momento) { await filas('INSERT INTO denuncias_comentarios VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [id, vecino, motivo, momento]); },
    comentariosDenunciados: () => filas<FilaComentario>(`${COMENTARIO} WHERE NOT c.borrado AND NOT c.revisado AND c.id IN (SELECT comentario FROM denuncias_comentarios) ORDER BY c.oculto DESC, c.creado`),
  };

  return {
    almacen,
    cerrar: () => pool.end(),
    async vacia() { return (await filas('SELECT 1 FROM avisos LIMIT 1')).length === 0; },
    async cargar(d: Datos) {
      for (const v of d.vecinos) await almacen.crearVecino(v);
      for (const a of d.avisos) await almacen.crear(a, d.fotos.filter((f) => f.aviso === a.id).map((f) => f.foto));
      for (const c of d.comentarios) await almacen.comentar(c);
      for (const v of d.votos) await almacen.votar(v.aviso, v.vecino, v.voto, v.momento);
      for (const x of d.denuncias) await almacen.denunciar(x.aviso, x.vecino, x.motivo, x.momento);
    },
  };
}

import { readFile } from 'node:fs/promises';
import pg from 'pg';
import type { Almacen, Datos, Fila } from '../nucleo/almacen.ts';
import type { Motivo } from '../nucleo/tipos.ts';

// Los momentos y las cuentas entran de sobra en un número normal.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const FILA = `a.id, a.vecino, a.tipo, a.lugar, a.texto, a.creado, a.visto, a.sigue, a.termino, a.cerrado, a.oculto, a.revisado,
  json_build_object('lat', a.lat, 'lng', a.lng) AS punto,
  (SELECT count(*) FROM denuncias WHERE aviso = a.id) AS denuncias,
  (SELECT voto FROM votos WHERE aviso = a.id AND vecino = $2) AS "miVoto"`;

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
    async crear(a) {
      await filas('INSERT INTO avisos (id, vecino, tipo, lat, lng, lugar, texto, creado, visto) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)',
        [a.id, a.vecino, a.tipo, a.punto.lat, a.punto.lng, a.lugar, a.texto, a.creado]);
    },
    async contar(vecino, desde) { return (await filas<{ n: number }>('SELECT count(*) AS n FROM avisos WHERE vecino = $1 AND creado > $2', [vecino, desde]))[0].n; },
    async borrar(id) { await filas("UPDATE avisos SET borrado = true, texto = '' WHERE id = $1", [id]); },
    async marcar(id, { cerrado, oculto, revisado }) {
      await filas('UPDATE avisos SET cerrado = coalesce($2, cerrado), oculto = coalesce($3, oculto), revisado = coalesce($4, revisado) WHERE id = $1', [id, cerrado ?? null, oculto ?? null, revisado ?? null]);
    },
    async votar(aviso, vecino, voto, momento) {
      if (!voto) await filas('DELETE FROM votos WHERE aviso = $1 AND vecino = $2', [aviso, vecino]);
      else await filas('INSERT INTO votos VALUES ($1, $2, $3, $4) ON CONFLICT (aviso, vecino) DO UPDATE SET voto = excluded.voto, momento = excluded.momento', [aviso, vecino, voto, momento]);
    },
    async denunciar(aviso, vecino, motivo, momento) { await filas('INSERT INTO denuncias VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [aviso, vecino, motivo, momento]); },
    async motivos(ids) {
      const lista = await filas<{ aviso: string; motivo: Motivo; n: number }>('SELECT aviso, motivo, count(*) AS n FROM denuncias WHERE aviso = ANY($1) GROUP BY 1, 2', [ids]);
      const m = new Map<string, Partial<Record<Motivo, number>>>();
      for (const { aviso, motivo, n } of lista) m.set(aviso, { ...m.get(aviso), [motivo]: n });
      return m;
    },
  };

  return {
    almacen,
    cerrar: () => pool.end(),
    async vacia() { return (await filas('SELECT 1 FROM avisos LIMIT 1')).length === 0; },
    async cargar(d: Datos) {
      for (const v of d.vecinos) await almacen.crearVecino(v);
      for (const a of d.avisos) await almacen.crear(a);
      for (const v of d.votos) await almacen.votar(v.aviso, v.vecino, v.voto, v.momento);
      for (const x of d.denuncias) await almacen.denunciar(x.aviso, x.vecino, x.motivo, x.momento);
    },
  };
}

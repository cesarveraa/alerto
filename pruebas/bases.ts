import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { enMemoria, type Almacen, type Datos } from '../nucleo/almacen.ts';
import { conectar } from '../servidor/postgres.ts';

/** Con BASE_PRUEBAS (la dirección de un PostgreSQL) las mismas pruebas corren también ahí, cada una en su propia base. */
const url = process.env.BASE_PRUEBAS;

type Crear = (datos: Datos) => Promise<{ almacen: Almacen; cerrar: () => Promise<unknown> }>;

async function enAdmin(sql: string) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { await c.query(sql); } finally { await c.end(); }
}

export const BASES: [string, Crear][] = [
  ['en memoria', async (datos) => ({ almacen: enMemoria(datos), cerrar: async () => {} })],
  ...(url ? [['en PostgreSQL', async (datos: Datos) => {
    const nombre = `alerto_prueba_${randomUUID().slice(0, 8)}`;
    await enAdmin(`CREATE DATABASE ${nombre}`);
    const propia = new URL(url);
    propia.pathname = nombre;
    const b = await conectar(propia.href);
    await b.cargar(datos);
    return { almacen: b.almacen, cerrar: async () => { await b.cerrar(); await enAdmin(`DROP DATABASE ${nombre} WITH (FORCE)`); } };
  }] as [string, Crear]] : []),
];

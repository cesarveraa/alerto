import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { expect, it } from 'vitest';
import { conectar } from '../servidor/postgres.ts';

const url = process.env.BASE_PRUEBAS;

it.skipIf(!url)('una base de antes conserva su foto y acepta varias', async () => {
  const nombre = `alerto_antes_${randomUUID().slice(0, 8)}`;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${nombre}`);
  const propia = Object.assign(new URL(url!), { pathname: nombre }).href;
  try {
    const primera = await conectar(propia);
    await primera.almacen.crearVecino({ id: 'ana', huella: 'ana', creado: 0, bloqueado: false });
    const nuevo = { vecino: 'ana', tipo: 'luz' as const, punto: { lat: -16.5, lng: -68.12 }, lugar: '', texto: 'Sin luz', creado: 1 };
    await primera.almacen.crear({ ...nuevo, id: 'viejo' });
    await primera.cerrar();
    const c = new pg.Client({ connectionString: propia });
    await c.connect();
    await c.query("DROP TABLE fotos; CREATE TABLE fotos (aviso text PRIMARY KEY REFERENCES avisos ON DELETE CASCADE, jpeg bytea NOT NULL); INSERT INTO fotos VALUES ('viejo', '\\x01')");
    await c.end();
    for (let i = 0; i < 2; i++) {
      const b = await conectar(propia);
      if (i === 0) await b.almacen.crear({ ...nuevo, id: 'nuevo' }, [btoa('a'), btoa('b')]);
      expect([(await b.almacen.aviso('viejo'))!.fotos, await b.almacen.foto('viejo', 0), await b.almacen.foto('nuevo', 1)]).toEqual([1, btoa('\x01'), btoa('b')]);
      await b.cerrar();
    }
  } finally {
    await admin.query(`DROP DATABASE ${nombre} WITH (FORCE)`);
    await admin.end();
  }
});

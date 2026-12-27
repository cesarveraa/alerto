// Carga avisos inventados en calles de La Paz. Solo en una base vacía: nunca borra nada.
import { existsSync, readFileSync } from 'node:fs';
import { crearEjemplos, FOTOS } from '../nucleo/ejemplos.ts';
import * as config from './config.ts';
import { conectar } from './postgres.ts';

const { vacia, cargar, cerrar } = await conectar(config.base);
try {
  if (await vacia()) {
    // En Docker las fotos vienen con la página ya construida.
    const carpeta = ['public', 'dist'].find((c) => existsSync(`${c}/ejemplos`))!;
    const fotos = Object.entries(FOTOS).flatMap(([aviso, lista]) => lista.map((f) => ({ aviso, vecino: 'ejemplo-0', foto: readFileSync(`${carpeta}/ejemplos/${f}`, 'base64') })));
    await cargar({ ...crearEjemplos(Date.now()), fotos });
    console.log('Listo: se cargaron los avisos de ejemplo. Vencen solos, como los de verdad.');
  } else console.log('La base ya tiene avisos; no se cargó nada.');
} finally {
  await cerrar();
}

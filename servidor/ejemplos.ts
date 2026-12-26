// Carga avisos inventados en calles de La Paz. Solo en una base vacía: nunca borra nada.
import { crearEjemplos } from '../nucleo/ejemplos.ts';
import * as config from './config.ts';
import { conectar } from './postgres.ts';

const { vacia, cargar, cerrar } = await conectar(config.base);
try {
  if (await vacia()) {
    await cargar(crearEjemplos(Date.now()));
    console.log('Listo: se cargaron los avisos de ejemplo. Vencen solos, como los de verdad.');
  } else console.log('La base ya tiene avisos; no se cargó nada.');
} finally {
  await cerrar();
}

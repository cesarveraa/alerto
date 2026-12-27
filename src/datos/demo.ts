import { enMemoria, vacio, type Datos } from '../../nucleo/almacen.ts';
import { atender, type Entorno, type Pedido } from '../../nucleo/api.ts';
import { crearEjemplos, FOTOS } from '../../nucleo/ejemplos.ts';

/** Los avisos de ejemplo se crean de nuevo cada vez, para que estén frescos. Lo tuyo queda guardado en este aparato. */
const CLAVE = 'alerto-demo';
const YO = 'yo';

function leer(): Datos {
  try { return { ...vacio(), ...JSON.parse(localStorage.getItem(CLAVE) ?? '') }; } catch { return vacio(); }
}

const mio = leer();
const datos = crearEjemplos(Date.now());
datos.fotos = Object.entries(FOTOS).flatMap(([aviso, lista]) => lista.map((f) => ({ aviso, vecino: 'ejemplo-0', foto: `./ejemplos/${f}` })));
/** Una de las publicaciones inventadas es tuya, para que haya novedades que mostrar. */
const inventado: object = Object.assign(datos.avisos.find((a) => a.id === 'bache-obrajes')!, { vecino: YO });
datos.vecinos.push({ id: YO, huella: YO, creado: 0, bloqueado: false });
datos.avisos.push(...mio.avisos);
datos.votos.push(...mio.votos.filter((v) => v.aviso !== 'bache-obrajes'));
datos.denuncias.push(...mio.denuncias);
datos.fotos.push(...mio.fotos);
datos.comentarios.push(...mio.comentarios);

const entorno: Entorno = {
  almacen: enMemoria(datos, (d) => {
    const deMi = <T extends { vecino: string }>(lista: T[]) => lista.filter((x) => x.vecino === YO && x !== inventado);
    // Sin espacio o en modo privado, vale para esta visita.
    try { localStorage.setItem(CLAVE, JSON.stringify({ avisos: deMi(d.avisos), votos: deMi(d.votos), denuncias: deMi(d.denuncias), fotos: deMi(d.fotos), comentarios: deMi(d.comentarios) })); } catch { /* */ }
  }),
  ahora: Date.now,
  crearLlave: () => YO,
  huella: async () => YO,
  emitir: () => {},
  esModerador: () => true,
};

export const atenderAqui = (p: Pedido) => atender({ ...entorno, almacen: p.ruta === '/vecinos' ? { ...entorno.almacen, crearVecino: async () => {} } : entorno.almacen }, { ...p, llave: p.llave ?? YO });

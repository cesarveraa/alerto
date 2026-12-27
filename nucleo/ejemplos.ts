import { vacio, type Datos } from './almacen.ts';
import type { Tipo } from './tipos.ts';

type Fila = [id: string, tipo: Tipo, lat: number, lng: number, lugar: string, texto: string, creado: number, visto: number, sigue: number, termino: number];

/** Hechos inventados en calles de La Paz. Los minutos se cuentan hacia atrás desde que se abre la página. */
const FILAS: Fila[] = [
  ['bloqueo-prado', 'bloqueo', -16.5003, -68.1339, 'El Prado', 'Marcha bajando hacia el estadio. Los minibuses se desvían por la 6 de Agosto.', 95, 4, 18, 1],
  ['choque-6', 'choque', -16.5106, -68.1262, 'Sopocachi', 'Dos autos en la esquina, sin heridos. Queda un solo carril de bajada.', 22, 6, 6, 0],
  ['luz-miraflores', 'luz', -16.4989, -68.1201, 'Miraflores', 'Tres cuadras sin luz desde las seis. Los semáforos tampoco funcionan.', 70, 15, 11, 2],
  ['humo-ladera', 'incendio', -16.4857, -68.1448, 'Ladera oeste', 'Se quema pasto seco en la ladera. El humo va hacia arriba.', 38, 9, 7, 0],
  ['bache-obrajes', 'calle', -16.5252, -68.1102, 'Obrajes', 'La tapa de la alcantarilla está rota, en el carril derecho. Pusieron una rama para avisar.', 1500, 180, 9, 0],
  ['robo-sanpedro', 'robo', -16.5036, -68.1391, 'San Pedro', 'Arrebataron un celular desde una moto. Se fueron cuesta abajo.', 48, 48, 1, 0],
  ['agua-irpavi', 'agua', -16.5241, -68.0869, 'Irpavi', 'Sin agua desde la mañana. Dicen que vuelve por la noche.', 320, 60, 5, 1],
  ['rio-calacoto', 'inundacion', -16.5381, -68.0791, 'Calacoto', 'La lluvia tapó el desagüe. Los autos pasan despacio, a pie no.', 130, 25, 2, 1],
  ['tierra-kupini', 'derrumbe', -16.5089, -68.0979, 'Ladera este', 'Cayó tierra sobre media calle. Las casas de al lado están bien.', 400, 90, 4, 0],
  ['choque-viejo', 'choque', -16.4931, -68.1299, 'Centro', 'Un minibús y un taxi. Ya movieron los autos.', 150, 100, 4, 6],
];

/** Minutos hacia atrás, vecino (0 es quien avisó) y texto. */
const COMENTARIOS: Record<string, [number, number, string][]> = {
  'bloqueo-prado': [[80, 3, 'La cabeza va llegando a la Plaza del Estudiante.'], [40, 7, 'Por la 6 de Agosto se avanza lento, pero se pasa.'], [4, 3, 'Todavía queda gente, los minibuses siguen desviándose.']],
  'choque-6': [[15, 2, 'Ya llegó el tránsito.'], [6, 0, 'Siguen esperando la grúa. Mejor subir por la paralela.']],
  'luz-miraflores': [[50, 5, 'En mi cuadra también.'], [15, 9, 'Llamé: dicen que ya mandaron una cuadrilla.']],
  'humo-ladera': [[20, 4, 'Se ve desde la autopista. Cierren las ventanas.'], [9, 1, 'Los bomberos están arriba.']],
  'bache-obrajes': [[900, 6, 'De noche no se ve nada, cuidado las motos.'], [180, 2, 'Sigue igual, solo le pusieron otra rama.']],
  'agua-irpavi': [[60, 3, 'A dos cuadras hay, pero con poca presión.']],
  'rio-calacoto': [[60, 1, 'Los autos bajos no pasan.'], [25, 2, 'Está bajando de a poco.']],
  'tierra-kupini': [[200, 2, 'Hay maquinaria trabajando, pasa un auto a la vez.'], [90, 0, 'Por la tarde quieren cerrar del todo.']],
};

/** Fotos libres que ilustran los ejemplos; no son de La Paz. Autores y licencias en public/ejemplos/CREDITOS.md. */
export const FOTOS: Record<string, string[]> = { 'bache-obrajes': ['tapa.jpg'], 'rio-calacoto': ['inundacion.jpg', 'inundacion-2.jpg'] };

/** Los avisos de ejemplo con sus vecinos y sus votos, listos para una base vacía. */
export function crearEjemplos(ahora: number): Datos {
  const hace = (min: number) => ahora - min * 60_000;
  const d = vacio();
  // El vecino 0 escribe los avisos; los demás votan.
  for (let i = 0; i <= 20; i++) d.vecinos.push({ id: `ejemplo-${i}`, huella: `ejemplo-${i}`, creado: hace(9000), bloqueado: false });
  for (const [id, tipo, lat, lng, lugar, texto, creado, visto, sigue, termino] of FILAS) {
    d.avisos.push({ id, vecino: 'ejemplo-0', tipo, punto: { lat, lng }, lugar, texto, creado: hace(creado), cerrado: false, oculto: false, revisado: false });
    for (let i = 1; i <= sigue + termino; i++) {
      // El último «sigue» es el que se vio más tarde.
      d.votos.push({ aviso: id, vecino: `ejemplo-${i}`, voto: i <= sigue ? 'sigue' : 'termino', momento: hace(i <= sigue ? visto + (sigue - i) : visto) });
    }
    for (const [i, [min, quien, dicho]] of (COMENTARIOS[id] ?? []).entries()) {
      d.comentarios.push({ id: `${id}-${i}`, aviso: id, vecino: `ejemplo-${quien}`, texto: dicho, creado: hace(min), oculto: false, revisado: false, borrado: false });
    }
  }
  return d;
}

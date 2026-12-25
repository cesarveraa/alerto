import type { Reporte, Tipo } from './tipos';

type Fila = [id: string, tipo: Tipo, lat: number, lng: number, lugar: string, texto: string, creado: number, visto: number, sigue: number, termino: number];

/** Hechos inventados en calles de La Paz. Los minutos se cuentan hacia atrás desde que se abre la página. */
const FILAS: Fila[] = [
  ['bloqueo-prado', 'bloqueo', -16.5003, -68.1339, 'El Prado', 'Marcha bajando hacia el estadio. Los minibuses se desvían por la 6 de Agosto.', 95, 4, 18, 1],
  ['choque-6', 'choque', -16.5106, -68.1262, 'Sopocachi', 'Dos autos en la esquina, sin heridos. Queda un solo carril de bajada.', 22, 6, 6, 0],
  ['luz-miraflores', 'luz', -16.4989, -68.1201, 'Miraflores', 'Tres cuadras sin luz desde las seis. Los semáforos tampoco funcionan.', 70, 15, 11, 2],
  ['humo-ladera', 'incendio', -16.4857, -68.1448, 'Ladera oeste', 'Se quema pasto seco en la ladera. El humo va hacia arriba.', 38, 9, 7, 0],
  ['bache-obrajes', 'calle', -16.5252, -68.1102, 'Obrajes', 'Falta la tapa de una alcantarilla en el carril derecho. Pusieron una rama para avisar.', 1500, 180, 9, 0],
  ['robo-sanpedro', 'robo', -16.5036, -68.1391, 'San Pedro', 'Arrebataron un celular desde una moto. Se fueron cuesta abajo.', 48, 48, 1, 0],
  ['agua-irpavi', 'agua', -16.5241, -68.0869, 'Irpavi', 'Sin agua desde la mañana. Dicen que vuelve por la noche.', 320, 60, 5, 1],
  ['rio-calacoto', 'inundacion', -16.5381, -68.0791, 'Calacoto', 'La lluvia tapó el desagüe. Los autos pasan despacio, a pie no.', 130, 25, 2, 1],
  ['tierra-kupini', 'derrumbe', -16.5089, -68.0979, 'Ladera este', 'Cayó tierra sobre media calle. Las casas de al lado están bien.', 400, 90, 4, 0],
  ['choque-viejo', 'choque', -16.4931, -68.1299, 'Centro', 'Un minibús y un taxi. Ya movieron los autos.', 150, 100, 4, 6],
];

export const crearEjemplos = (ahora: number): Reporte[] => FILAS.map(([id, tipo, lat, lng, lugar, texto, creado, visto, sigue, termino]) => ({
  id, tipo, punto: { lat, lng }, lugar, texto, creado: ahora - creado * 60_000, visto: ahora - visto * 60_000, sigue, termino,
}));

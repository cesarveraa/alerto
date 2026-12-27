export interface Punto { lat: number; lng: number }
export type Nivel = 'peligro' | 'cuidado' | 'servicio';
export type Tipo = 'medica' | 'robo' | 'choque' | 'incendio' | 'derrumbe' | 'inundacion' | 'bloqueo' | 'calle' | 'luz' | 'agua';
export type Estado = 'nuevo' | 'confirmado' | 'terminado';

export type Voto = 'sigue' | 'termino';
export type Motivo = 'persona' | 'falso' | 'ofensivo';

/** Un aviso es una publicación con su lugar en el mapa. Así lo ve cualquiera. Nunca dice quién lo escribió. */
export interface Aviso {
  id: string;
  tipo: Tipo;
  punto: Punto;
  /** El barrio más cercano. */
  lugar: string;
  texto: string;
  /** Momentos en milisegundos. `visto` es la última vez que alguien dijo que sigue. */
  creado: number;
  visto: number;
  sigue: number;
  termino: number;
  /** Quien avisó dijo que ya terminó. */
  cerrado: boolean;
  /** Cuántas fotos tiene. */
  fotos: number;
  comentarios: number;
}

/** Lo que escribe un vecino en la publicación de otro. No hay nombres: se numeran dentro de cada publicación. */
export interface Comentario {
  id: string;
  texto: string;
  creado: number;
  /** 0 es quien avisó; los demás van en el orden en que hablaron. */
  vecino: number;
  propio: boolean;
}

/** Lo que sabe además quien lo pide desde su propio teléfono. */
export interface AvisoMio extends Aviso { propio: boolean; miVoto?: Voto }

/** Algo que hicieron los vecinos en una publicación tuya. Los votos van juntos; cada comentario va aparte. */
export interface Novedad {
  aviso: string;
  clase: 'comentario' | Voto;
  momento: number;
  /** Cuántos votaron eso. */
  cuantos: number;
  /** Lo que comentaron. */
  texto?: string;
}

/** Un aviso que los vecinos denunciaron, para quien modera. */
export interface Denunciado extends Aviso { oculto: boolean; motivos: Partial<Record<Motivo, number>> }

export interface ComentarioDenunciado { id: string; tipo: Tipo; lugar: string; texto: string; creado: number; oculto: boolean; motivos: Partial<Record<Motivo, number>> }

export interface Zona { centro: Punto; radio: number }

interface Clase { nombre: string; nivel: Nivel; /** Horas que dura en el mapa si nadie lo confirma. */ horas: number; pregunta: string; dibujo: string; /** A quién llamar antes de avisar. */ llamar?: [string, string]; /** Para no mostrar a quien está mal. */ sinFotos?: boolean }

/** `dibujo` son trazos en un lienzo de 24 × 24. */
export const TIPOS: Record<Tipo, Clase> = {
  medica: { nombre: 'Emergencia médica', nivel: 'peligro', horas: 2, pregunta: 'Qué hace falta y cómo llegar', llamar: ['Ambulancia', '165'], sinFotos: true, dibujo: 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5Z' },
  robo: { nombre: 'Robo', llamar: ['Policía', '110'], nivel: 'peligro', horas: 3, pregunta: 'Qué pasó y hacia dónde se fueron', dibujo: 'M7 9h10l2 11H5L7 9Zm2 0a3 3 0 0 1 6 0M12 12.5v3M12 17.6v.1' },
  choque: { nombre: 'Choque', nivel: 'peligro', horas: 3, pregunta: 'Si hay heridos y qué carril está cerrado', dibujo: 'M3 17v-4l2-5h7l3 5v4H3ZM6.5 17v2M12 17v2M17 6l1.5 2.5L21 7l-.8 3 2.3 1.5-2.8.8' },
  incendio: { nombre: 'Incendio', llamar: ['Bomberos', '119'], nivel: 'peligro', horas: 6, pregunta: 'Qué se quema y hacia dónde va el humo', dibujo: 'M12 3c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-3 2-4 2.5-6.5C10.5 9 11.5 7 12 3ZM12 20c-3-1.5-2-4.5 0-6 2 1.5 3 4.5 0 6Z' },
  derrumbe: { nombre: 'Deslizamiento', nivel: 'peligro', horas: 24, pregunta: 'Qué cayó y si hay casas en riesgo', dibujo: 'M3 4l9 7 4 5 5 4M5 12.5l2.5 1.5L7 17l-3 .5-1-3ZM11 17l2 .5V20h-3v-2Z' },
  inundacion: { nombre: 'Inundación', nivel: 'cuidado', horas: 6, pregunta: 'Hasta dónde llega el agua y si se puede pasar', dibujo: 'M6 10l6-5 6 5v3M8 9v4M3 16c2 0 2-1.5 4.5-1.5S10 16 12 16s2-1.5 4.5-1.5S19 16 21 16M3 20c2 0 2-1.5 4.5-1.5S10 20 12 20s2-1.5 4.5-1.5S19 20 21 20' },
  bloqueo: { nombre: 'Bloqueo o marcha', nivel: 'cuidado', horas: 8, pregunta: 'Qué calles están cerradas y por dónde desviarse', dibujo: 'M3 8h18v6H3ZM7 8l-3 6M12.5 8l-3 6M18 8l-3 6M6 14v6M18 14v6' },
  calle: { nombre: 'Calle dañada', nivel: 'cuidado', horas: 72, pregunta: 'Bache, cable caído o tapa faltante, y en qué lado', dibujo: 'M8 3 4 21M16 3l4 18M12 4v2.5M12 19v1.5M8.5 12.5l2-1.5 2 1 3 .5-1 2.5-3 .5-2.5-.5Z' },
  luz: { nombre: 'Corte de luz', nivel: 'servicio', horas: 6, pregunta: 'Desde qué hora y qué cuadras están sin luz', dibujo: 'M13 3 6 13.5h5L10 21l8-11h-5.5Z' },
  agua: { nombre: 'Corte de agua', nivel: 'servicio', horas: 12, pregunta: 'Desde qué hora y si avisaron cuándo vuelve', dibujo: 'M12 3.5c3 4 5.5 6.5 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 10 9 7.5 12 3.5ZM4 4l16 16' },
};

export const NIVELES: Record<Nivel, string> = { peligro: 'Peligro', cuidado: 'Cuidado', servicio: 'Servicios' };

export const MOTIVOS: Record<Motivo, string> = { persona: 'Nombra o señala a alguien', falso: 'Es falso', ofensivo: 'Insulta o amenaza' };

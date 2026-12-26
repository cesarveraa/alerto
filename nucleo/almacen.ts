import type { Aviso, Motivo, Voto } from './tipos.ts';

export interface Vecino {
  id: string;
  /** Huella de la llave que guarda su teléfono. Es lo único que se sabe de una persona. */
  huella: string;
  creado: number;
  bloqueado: boolean;
}

export interface Fila extends Aviso {
  vecino: string;
  miVoto?: Voto;
  denuncias: number;
  oculto: boolean;
  /** Alguien que modera ya lo vio y decidió dejarlo. */
  revisado: boolean;
}
export type Nuevo = Pick<Fila, 'id' | 'vecino' | 'tipo' | 'punto' | 'lugar' | 'texto' | 'creado'>;

export interface NuevoComentario { id: string; aviso: string; vecino: string; texto: string; creado: number }
export interface FilaComentario extends NuevoComentario { oculto: boolean; revisado: boolean; borrado: boolean; denuncias: number }
export type Motivos = Partial<Record<Motivo, number>>;

/** Lo que la API le pide a una base de datos. Lo cumplen PostgreSQL (servidor/postgres.ts) y la memoria (abajo). */
export interface Almacen {
  vecinoPorHuella(huella: string): Promise<Vecino | null>;
  crearVecino(v: Vecino): Promise<void>;
  bloquear(vecino: string): Promise<void>;
  /** Los que se vieron después de `desde`, con el voto de `yo` si se da. Incluye los ocultos. */
  avisos(desde: number, yo?: string): Promise<Fila[]>;
  aviso(id: string, yo?: string): Promise<Fila | null>;
  /** `foto` es un JPEG en base64. */
  crear(a: Nuevo, foto?: string): Promise<void>;
  foto(id: string): Promise<string | null>;
  /** Cuántos avisó una persona después de `desde`, aunque ya los haya borrado. */
  contar(vecino: string, desde: number): Promise<number>;
  borrar(id: string): Promise<void>;
  marcar(id: string, cambio: Partial<Pick<Fila, 'cerrado' | 'oculto' | 'revisado'>>): Promise<void>;
  /** Cada persona tiene un solo voto por aviso; sin `voto`, se quita. */
  votar(id: string, vecino: string, voto: Voto | null, momento: number): Promise<void>;
  /** Una por persona. */
  denunciar(id: string, vecino: string, motivo: Motivo, momento: number): Promise<void>;
  /** De avisos o de comentarios. */
  motivos(ids: string[]): Promise<Map<string, Motivos>>;
  /** Todos los de un aviso, del más viejo al más nuevo, con los ocultos y los borrados. */
  comentarios(aviso: string): Promise<FilaComentario[]>;
  comentario(id: string): Promise<FilaComentario | null>;
  comentar(c: NuevoComentario): Promise<void>;
  contarComentarios(vecino: string, desde: number): Promise<number>;
  marcarComentario(id: string, cambio: Partial<Pick<FilaComentario, 'oculto' | 'revisado' | 'borrado'>>): Promise<void>;
  denunciarComentario(id: string, vecino: string, motivo: Motivo, momento: number): Promise<void>;
  comentariosDenunciados(): Promise<FilaComentario[]>;
}

export interface Datos {
  vecinos: Vecino[];
  avisos: (Nuevo & { cerrado: boolean; oculto: boolean; revisado: boolean; borrado?: boolean })[];
  votos: { aviso: string; vecino: string; voto: Voto; momento: number }[];
  /** `aviso` puede ser también un comentario. */
  denuncias: { aviso: string; vecino: string; motivo: Motivo; momento: number }[];
  fotos: { aviso: string; vecino: string; foto: string }[];
  comentarios: Omit<FilaComentario, 'denuncias'>[];
}
export const vacio = (): Datos => ({ vecinos: [], avisos: [], votos: [], denuncias: [], fotos: [], comentarios: [] });

export function enMemoria(d: Datos = vacio(), alCambiar: (d: Datos) => void = () => {}): Almacen {
  const fila = ({ borrado: _, ...a }: Datos['avisos'][number], yo?: string): Fila => {
    const votos = d.votos.filter((v) => v.aviso === a.id);
    const sigue = votos.filter((v) => v.voto === 'sigue');
    return {
      ...a, punto: { ...a.punto }, sigue: sigue.length, termino: votos.length - sigue.length,
      visto: Math.max(a.creado, ...sigue.map((v) => v.momento)), miVoto: votos.find((v) => v.vecino === yo)?.voto,
      denuncias: denuncias(a.id), foto: d.fotos.some((f) => f.aviso === a.id),
      comentarios: d.comentarios.filter((c) => c.aviso === a.id && !c.oculto && !c.borrado).length,
    };
  };
  const denuncias = (id: string) => d.denuncias.filter((x) => x.aviso === id).length;
  const conDenuncias = (c: Datos['comentarios'][number]): FilaComentario => ({ ...c, denuncias: denuncias(c.id) });
  const denunciar = async (aviso: string, vecino: string, motivo: Motivo, momento: number) => {
    if (d.denuncias.some((x) => x.aviso === aviso && x.vecino === vecino)) return;
    d.denuncias.push({ aviso, vecino, motivo, momento });
    cambio();
  };
  const vivos = () => d.avisos.filter((a) => !a.borrado);
  const buscar = (id: string) => vivos().find((a) => a.id === id);
  const cambio = () => alCambiar(d);
  return {
    async vecinoPorHuella(huella) { return d.vecinos.find((v) => v.huella === huella) ?? null; },
    async crearVecino(v) { d.vecinos.push(v); cambio(); },
    async bloquear(id) { const v = d.vecinos.find((x) => x.id === id); if (v) v.bloqueado = true; cambio(); },
    async avisos(desde, yo) { return vivos().map((a) => fila(a, yo)).filter((a) => a.visto > desde); },
    async aviso(id, yo) { const a = buscar(id); return a ? fila(a, yo) : null; },
    async crear(a, foto) {
      d.avisos.push({ ...a, cerrado: false, oculto: false, revisado: false });
      if (foto) d.fotos.push({ aviso: a.id, vecino: a.vecino, foto });
      cambio();
    },
    async foto(id) { return d.fotos.find((f) => f.aviso === id)?.foto ?? null; },
    async contar(vecino, desde) { return d.avisos.filter((a) => a.vecino === vecino && a.creado > desde).length; },
    async borrar(id) { const a = buscar(id); if (a) Object.assign(a, { borrado: true, texto: '' }); d.fotos = d.fotos.filter((f) => f.aviso !== id); cambio(); },
    async marcar(id, c) { const a = buscar(id); if (a) Object.assign(a, c); cambio(); },
    async votar(aviso, vecino, voto, momento) {
      d.votos = d.votos.filter((v) => v.aviso !== aviso || v.vecino !== vecino);
      if (voto) d.votos.push({ aviso, vecino, voto, momento });
      cambio();
    },
    denunciar,
    denunciarComentario: denunciar,
    async comentarios(aviso) { return d.comentarios.filter((c) => c.aviso === aviso).sort((a, b) => a.creado - b.creado).map(conDenuncias); },
    async comentario(id) { const c = d.comentarios.find((x) => x.id === id); return c ? conDenuncias(c) : null; },
    async comentar(c) { d.comentarios.push({ ...c, oculto: false, revisado: false, borrado: false }); cambio(); },
    async contarComentarios(vecino, desde) { return d.comentarios.filter((c) => c.vecino === vecino && c.creado > desde).length; },
    async marcarComentario(id, c) { const x = d.comentarios.find((y) => y.id === id); if (x) Object.assign(x, c, c.borrado && { texto: '' }); cambio(); },
    async comentariosDenunciados() { return d.comentarios.filter((c) => !c.borrado && !c.revisado && denuncias(c.id) > 0).map(conDenuncias); },
    async motivos(ids) {
      const m = new Map<string, Motivos>();
      for (const x of d.denuncias) if (ids.includes(x.aviso)) { const c = m.get(x.aviso) ?? {}; c[x.motivo] = (c[x.motivo] ?? 0) + 1; m.set(x.aviso, c); }
      return m;
    },
  };
}

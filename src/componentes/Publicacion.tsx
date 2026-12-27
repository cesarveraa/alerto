import type { ReactNode } from 'react';
import { enMetros, estadoDe, haceCuanto, metros } from '../../nucleo/reglas.ts';
import { TIPOS, type AvisoMio, type Punto } from '../../nucleo/tipos.ts';
import { votar } from '../datos/avisos.ts';
import { compartir } from '../datos/telefono.ts';
import { Dibujo, DIBUJOS, ESTADOS, useTarea } from './comunes.tsx';
import { Fotos } from './Foto.tsx';
import { Senal } from './Senal.tsx';

interface Props { aviso: AvisoMio; ahora: number; centro?: Punto; mirando: boolean; alAbrir: (id: string) => void; alSenalar: (id?: string) => void; alDecir: (texto: string) => void }

/** Un aviso en el muro. Su señal es la misma que tiene en el mapa. */
function Publicacion({ aviso: a, ahora, centro, mirando, alAbrir, alSenalar, alDecir }: Props) {
  const { ocupado, hacer, error } = useTarea();
  const estado = estadoDe(a, ahora);
  return (
    <li className={`publicacion ${estado} ${mirando ? 'mirando' : ''}`} data-aviso={a.id} onMouseEnter={() => alSenalar(a.id)} onMouseLeave={() => alSenalar()}>
      <button type="button" className="abrir" onClick={() => alAbrir(a.id)}>
        <Senal tipo={a.tipo} />
        <span className="titulo">
          <strong>{TIPOS[a.tipo].nombre}{a.lugar && `, ${a.lugar}`}</strong>
          <small>{ESTADOS[estado]}, visto {haceCuanto(a.visto, ahora)}{centro && `, a ${enMetros(metros(a.punto, centro))}`}</small>
          <span className="dicho">{a.texto}</span>
        </span>
      </button>
      <Fotos aviso={a} />
      {(a.propio || estado === 'terminado') && <p className="cuenta">{a.propio ? `Tu aviso. ${a.sigue === 1 ? '1 vecino dice' : `${a.sigue} vecinos dicen`} que sigue` : `${a.termino} dicen que ya terminó`}</p>}
      <div className="pie">
        <button type="button" aria-label={a.comentarios === 0 ? 'Comentar' : a.comentarios === 1 ? '1 comentario' : `${a.comentarios} comentarios`} onClick={() => alAbrir(a.id)}><Dibujo trazo={DIBUJOS.comentar} />{a.comentarios > 0 && a.comentarios}</button>
        {!a.propio && estado !== 'terminado' && <button type="button" aria-pressed={a.miVoto === 'sigue'} disabled={ocupado} onClick={() => hacer(() => votar(a, 'sigue'))}>Sigue <b>{a.sigue}</b></button>}
        <button type="button" aria-label="Compartir" onClick={() => hacer(async () => { const dicho = await compartir(a); if (dicho) alDecir(dicho); })}><Dibujo trazo={DIBUJOS.compartir} /></button>
      </div>
      {error}
    </li>
  );
}

export function Muro({ titulo, vacio, avisos, mirando, ...resto }: { titulo: string; vacio: ReactNode; avisos: AvisoMio[]; mirando?: string } & Omit<Props, 'aviso' | 'mirando'>) {
  return (
    <div className="grupo">
      <h2>{titulo}</h2>
      {avisos.length === 0 ? <p>{vacio}</p> : <ul>{avisos.map((a) => <Publicacion key={a.id} aviso={a} mirando={mirando === a.id} {...resto} />)}</ul>}
    </div>
  );
}

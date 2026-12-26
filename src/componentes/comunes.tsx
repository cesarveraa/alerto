import { useState, type ReactNode } from 'react';
import { enMetros, estadoDe, haceCuanto, metros } from '../../nucleo/reglas.ts';
import { TIPOS, type AvisoMio, type Punto } from '../../nucleo/tipos.ts';
import { Senal } from './Senal.tsx';

export const ESTADOS = { nuevo: 'Sin confirmar', confirmado: 'Confirmado', terminado: 'Ya terminó' };

export const Volver = ({ alVolver }: { alVolver: () => void }) => <button type="button" className="boton borde" onClick={alVolver}>Volver</button>;

/** Hace algo que puede fallar, sin que se toque dos veces, y dice el error donde se tocó. */
export function useTarea() {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  async function hacer(tarea: () => Promise<unknown>) {
    setOcupado(true);
    setError('');
    try { await tarea(); } catch (e) { setError((e as Error).message); }
    setOcupado(false);
  }
  return { ocupado, hacer, error: error && <p className="fallo" role="alert">{error}</p> };
}

export function Grupo({ titulo, vacio, avisos, ahora, alElegir, centro }: { titulo: string; vacio: ReactNode; avisos: AvisoMio[]; ahora: number; alElegir: (id: string) => void; centro?: Punto }) {
  return (
    <div className="grupo">
      <h2>{titulo}</h2>
      {avisos.length === 0 ? <p>{vacio}</p> : (
        <ul>
          {avisos.map((a) => (
            <li key={a.id}>
              <button type="button" className={`fila ${estadoDe(a, ahora)}`} onClick={() => alElegir(a.id)}>
                <Senal tipo={a.tipo} />
                <span>
                  <strong>{TIPOS[a.tipo].nombre}{a.lugar && `, ${a.lugar}`}</strong>
                  <span>{a.texto}</span>
                  <small>{ESTADOS[estadoDe(a, ahora)]}, visto {haceCuanto(a.visto, ahora)}{centro && `, a ${enMetros(metros(a.punto, centro))}`}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

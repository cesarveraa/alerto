import { useState } from 'react';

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

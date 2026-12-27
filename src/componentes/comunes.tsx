import { useState, useSyncExternalStore, type ReactNode } from 'react';

export const ESTADOS = { nuevo: 'Sin confirmar', confirmado: 'Confirmado', terminado: 'Ya terminó' };

export const Volver = ({ alVolver }: { alVolver: () => void }) => <button type="button" className="boton borde" onClick={alVolver}>Volver</button>;

export const Dibujo = ({ trazo }: { trazo: string }) => <svg className="dibujo" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d={trazo} /></svg>;

export const DIBUJOS = {
  volver: 'M20 12H5M11 5.5 4.5 12l6.5 6.5',
  compartir: 'M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12v8.5h14V12',
  enviar: 'M4 12 20 4l-5 16-3.5-6.5L4 12Zm7.5 1.5L20 4',
  mapa: 'M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4ZM9 4v13.5M15 6.5V20',
  muro: 'M4 4.5h16v6.5H4ZM4 14.5h16M4 19h10',
  novedades: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2ZM10 21.3h4M12 5V3',
  comentar: 'M4 5h16v11.5h-8L7.5 20.5v-4H4Z',
  ubicar: 'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M12 17.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z',
  avisar: 'M12 5v14M5 12h14',
  telefono: 'M6 3.5h3.5l1.5 5-2.2 1.6a12 12 0 0 0 5.1 5.1l1.6-2.2 5 1.5V18a2.5 2.5 0 0 1-2.7 2.5C10.5 20 4 13.5 3.5 6.2A2.5 2.5 0 0 1 6 3.5Z',
};

/** El teléfono y la computadora reparten distinto la pantalla. Es el mismo ancho de estilos.css. */
export const ANGOSTO = matchMedia('(max-width: 52rem)');
export const useAngosto = () => useSyncExternalStore((f) => { ANGOSTO.addEventListener('change', f); return () => ANGOSTO.removeEventListener('change', f); }, () => ANGOSTO.matches);

/** Lo de arriba en una pantalla propia: volver, el título y lo que se puede hacer. */
export const Barra = ({ titulo, alVolver, children }: { titulo: string; alVolver: () => void; children?: ReactNode }) => (
  <div className="barra"><button type="button" className="boton redondo borde" aria-label="Volver" onClick={alVolver}><Dibujo trazo={DIBUJOS.volver} /></button><strong>{titulo}</strong>{children}</div>
);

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

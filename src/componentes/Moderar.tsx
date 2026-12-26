import { useState } from 'react';
import { haceCuanto } from '../../nucleo/reglas.ts';
import { MOTIVOS, TIPOS, type Denunciado, type Motivo } from '../../nucleo/tipos.ts';
import { conClave } from '../datos/pedir.ts';
import { useTarea, Volver } from './comunes.tsx';
import { Senal } from './Senal.tsx';

const ACCIONES = { dejar: 'Dejarlo', borrar: 'Borrarlo', bloquear: 'Borrar y bloquear el teléfono' };

/** Se abre agregando #moderar a la dirección. La clave no se guarda. */
export function Moderar({ ahora, alVolver }: { ahora: number; alVolver: () => void }) {
  const [clave, setClave] = useState('');
  const [lista, setLista] = useState<Denunciado[]>();
  const { ocupado, hacer, error } = useTarea();
  const cargar = async () => setLista(await conClave<Denunciado[]>(clave, 'GET', '/moderacion'));
  return (
    <>
      <h2 tabIndex={-1}>Moderar</h2>
      {!lista ? (
        <form onSubmit={(e) => { e.preventDefault(); hacer(cargar); }}>
          <label>Clave<input type="password" required autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} /></label>
          <button className="boton ancho" disabled={ocupado}>Entrar</button>
        </form>
      ) : lista.length === 0 ? <p>No hay avisos denunciados.</p> : (
        <ul className="denunciados">
          {lista.map((a) => (
            <li key={a.id}>
              <div className="letrero"><Senal tipo={a.tipo} /><div><strong>{TIPOS[a.tipo].nombre}{a.lugar && `, ${a.lugar}`}</strong><p>{a.oculto ? 'Escondido' : 'Visible'}, avisado {haceCuanto(a.creado, ahora)}</p></div></div>
              <p>{a.texto}</p>
              <p className="nota">{(Object.entries(a.motivos) as [Motivo, number][]).map(([m, n]) => `${MOTIVOS[m]}: ${n}`).join('. ')}</p>
              <div className="acciones">
                {Object.entries(ACCIONES).map(([accion, texto]) => <button key={accion} type="button" className="boton borde" disabled={ocupado} onClick={() => hacer(async () => { await conClave(clave, 'POST', `/moderacion/${a.id}`, { accion }); await cargar(); })}>{texto}</button>)}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error}
      <Volver alVolver={alVolver} />
    </>
  );
}

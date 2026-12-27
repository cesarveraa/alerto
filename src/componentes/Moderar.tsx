import { useEffect, useState } from 'react';
import { haceCuanto } from '../../nucleo/reglas.ts';
import { MOTIVOS, TIPOS, type ComentarioDenunciado, type Denunciado, type Motivo } from '../../nucleo/tipos.ts';
import { conClave } from '../datos/pedir.ts';
import { useTarea, Volver } from './comunes.tsx';
import { aImagen, Carrusel } from './Foto.tsx';
import { Senal } from './Senal.tsx';

const ACCIONES = { dejar: 'Dejarlo', borrar: 'Borrarlo', bloquear: 'Borrar y bloquear el teléfono' };

function FotoDenunciada({ id, n, clave }: { id: string; n: number; clave: string }) {
  const [foto, setFoto] = useState('');
  useEffect(() => { conClave<{ foto: string }>(clave, 'GET', `/moderacion/${id}/foto/${n}`).then((r) => setFoto(aImagen(r.foto)), () => {}); }, [id, n]);
  return <span className="foto">{foto && <img src={foto} alt="Foto del aviso denunciado" />}</span>;
}

/** Se abre agregando #moderar a la dirección. La clave no se guarda. */
export function Moderar({ ahora, alVolver }: { ahora: number; alVolver: () => void }) {
  const [clave, setClave] = useState('');
  const [lista, setLista] = useState<{ avisos: Denunciado[]; comentarios: ComentarioDenunciado[] }>();
  const { ocupado, hacer, error } = useTarea();
  const cargar = async () => setLista(await conClave<{ avisos: Denunciado[]; comentarios: ComentarioDenunciado[] }>(clave, 'GET', '/moderacion'));
  const todo = lista ? [
    ...lista.avisos.map((a) => ({ a, ruta: `/moderacion/${a.id}`, clase: 'Aviso', fotos: a.fotos })),
    ...lista.comentarios.map((a) => ({ a, ruta: `/moderacion/${a.id}/comentario`, clase: 'Comentario', fotos: 0 })),
  ] : [];
  return (
    <>
      <h2 tabIndex={-1}>Moderar</h2>
      {!lista ? (
        <form onSubmit={(e) => { e.preventDefault(); hacer(cargar); }}>
          <label>Clave<input type="password" required autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} /></label>
          <button className="boton ancho" disabled={ocupado}>Entrar</button>
        </form>
      ) : todo.length === 0 ? <p>No hay nada denunciado.</p> : (
        <ul className="denunciados">
          {todo.map(({ a, ruta, clase, fotos }) => (
            <li key={a.id}>
              <div className="letrero"><Senal tipo={a.tipo} /><div><strong>{TIPOS[a.tipo].nombre}{a.lugar && `, ${a.lugar}`}</strong><p>{clase}. {a.oculto ? 'Escondido' : 'Visible'}, publicado {haceCuanto(a.creado, ahora)}</p></div></div>
              <p>{a.texto}</p>
              {fotos > 0 && <Carrusel cuantas={fotos}>{Array.from({ length: fotos }, (_, n) => <FotoDenunciada key={n} id={a.id} n={n} clave={clave} />)}</Carrusel>}
              <p className="nota">{(Object.entries(a.motivos) as [Motivo, number][]).map(([m, n]) => `${MOTIVOS[m]}: ${n}`).join('. ')}</p>
              <div className="acciones">
                {Object.entries(ACCIONES).map(([accion, texto]) => <button key={accion} type="button" className="boton borde" disabled={ocupado} onClick={() => hacer(async () => { await conClave(clave, 'POST', ruta, { accion }); await cargar(); })}>{texto}</button>)}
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

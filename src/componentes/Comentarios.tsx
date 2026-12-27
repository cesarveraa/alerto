import { useEffect, useState } from 'react';
import { LETRAS } from '../../nucleo/api.ts';
import { haceCuanto } from '../../nucleo/reglas.ts';
import type { AvisoMio, Comentario } from '../../nucleo/tipos.ts';
import { borrarComentario, comentar } from '../datos/avisos.ts';
import { mirar } from '../datos/pedir.ts';
import { Dibujo, DIBUJOS, useTarea } from './comunes.tsx';

const quien = (c: Comentario) => `${c.vecino === 0 ? 'Quien avisó' : `Vecino ${c.vecino}`}${c.propio ? ' (tú)' : ''}`;

export function useComentarios(a: AvisoMio) {
  const [lista, setLista] = useState<Comentario[]>();
  const { hacer, error } = useTarea();
  // Cuando otro comenta, cambia la cuenta del aviso.
  useEffect(() => { if (a.comentarios !== lista?.length) hacer(async () => setLista(await mirar<Comentario[]>(`/avisos/${a.id}/comentarios`))); }, [a.comentarios]);
  return { lista, setLista, error };
}

export function Comentarios({ aviso: a, ahora, lista, alDenunciar }: { aviso: AvisoMio; ahora: number; lista?: Comentario[]; alDenunciar: (id: string) => void }) {
  const { ocupado, hacer, error } = useTarea();
  return (
    <section className="comentarios" aria-labelledby="t-comentarios">
      <h3 id="t-comentarios">Lo que cuentan los vecinos</h3>
      {error}
      {lista?.length === 0 && <p className="nota">Nadie comentó todavía. Si estás cerca, cuenta cómo va.</p>}
      {lista && lista.length > 0 && (
        <ul>
          {lista.map((c) => (
            <li key={c.id} className={c.vecino === 0 ? 'autor' : ''}>
              <p className="quien"><strong>{quien(c)}</strong> {haceCuanto(c.creado, ahora)}</p>
              <p>{c.texto}</p>
              {c.propio
                ? <button type="button" className="enlace" disabled={ocupado} onClick={() => hacer(async () => { await borrarComentario(c.id, a.id); })}>Borrar</button>
                : <button type="button" className="enlace" aria-label={`Denunciar el comentario de ${quien(c)}`} onClick={() => alDenunciar(c.id)}>Denunciar</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Queda siempre abajo, aunque se esté leyendo el principio de la publicación. */
export function Escribir({ aviso: a, alComentar }: { aviso: AvisoMio; alComentar: (lista: Comentario[]) => void }) {
  const [texto, setTexto] = useState('');
  const { ocupado, hacer, error } = useTarea();
  return (
    <form className="escribir" onSubmit={(e) => { e.preventDefault(); hacer(async () => { alComentar(await comentar(a.id, texto)); setTexto(''); }); }}>
      {error}
      <label><span className="oculto">Tu comentario</span><textarea required rows={1} maxLength={LETRAS} placeholder="Cuenta cómo va" value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <button className="boton redondo rojo" aria-label="Comentar" disabled={ocupado || !texto.trim()}><Dibujo trazo={DIBUJOS.enviar} /></button>
    </form>
  );
}

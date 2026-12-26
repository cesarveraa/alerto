import { useEffect, useState } from 'react';
import { LETRAS } from '../../nucleo/api.ts';
import { haceCuanto } from '../../nucleo/reglas.ts';
import type { AvisoMio, Comentario } from '../../nucleo/tipos.ts';
import { borrarComentario, comentar } from '../datos/avisos.ts';
import { mirar } from '../datos/pedir.ts';
import { useTarea } from './comunes.tsx';

const quien = (c: Comentario) => `${c.vecino === 0 ? 'Quien avisó' : `Vecino ${c.vecino}`}${c.propio ? ' (tú)' : ''}`;

export function Comentarios({ aviso: a, ahora, alEscribir, alDenunciar }: { aviso: AvisoMio; ahora: number; alEscribir: () => void; alDenunciar: (id: string) => void }) {
  const [lista, setLista] = useState<Comentario[]>();
  const [texto, setTexto] = useState('');
  const { ocupado, hacer, error } = useTarea();
  const carga = useTarea();
  const cargar = () => carga.hacer(async () => setLista(await mirar<Comentario[]>(`/avisos/${a.id}/comentarios`)));
  // Cuando otro comenta, cambia la cuenta del aviso.
  useEffect(() => { if (a.comentarios !== lista?.length) cargar(); }, [a.comentarios]);

  return (
    <section className="comentarios" aria-labelledby="t-comentarios">
      <h3 id="t-comentarios">Lo que cuentan los vecinos</h3>
      {carga.error}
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
      <form onSubmit={(e) => { e.preventDefault(); hacer(async () => { setLista(await comentar(a.id, texto)); setTexto(''); }); }}>
        <label><span className="oculto">Tu comentario</span><textarea required rows={2} maxLength={LETRAS} placeholder="Cuenta cómo va" value={texto} onFocus={alEscribir} onChange={(e) => setTexto(e.target.value)} /></label>
        {error}
        <button className="boton" disabled={ocupado || !texto.trim()}>{ocupado ? 'Enviando…' : 'Comentar'}</button>
      </form>
    </section>
  );
}

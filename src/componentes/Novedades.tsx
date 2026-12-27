import { contarNovedad, haceCuanto } from '../../nucleo/reglas.ts';
import { TIPOS, type AvisoMio, type Novedad } from '../../nucleo/tipos.ts';
import { Dibujo, DIBUJOS } from './comunes.tsx';
import { Senal } from './Senal.tsx';

/** Lo que hicieron los vecinos en tus publicaciones. `desde` es hasta dónde ya se había mirado. */
export function Novedades({ novedades, avisos, desde, ahora, alAbrir }: { novedades: Novedad[]; avisos: AvisoMio[]; desde: number; ahora: number; alAbrir: (id: string) => void }) {
  const lista = novedades.flatMap((n) => { const a = avisos.find((x) => x.id === n.aviso); return a ? [{ n, a }] : []; });
  return (
    <>
      <h2 tabIndex={-1}>Novedades</h2>
      {lista.length === 0 ? <p className="nota">Cuando un vecino comente o confirme algo que publicaste, aparece aquí.</p> : (
        <ul className="novedades">
          {lista.map(({ n, a }) => (
            <li key={`${n.aviso}-${n.clase}-${n.momento}`} className={n.momento > desde ? 'nueva' : ''}>
              <button type="button" onClick={() => alAbrir(a.id)}>
                {n.clase === 'comentario' ? <span className="clase"><Dibujo trazo={DIBUJOS.comentar} /></span> : <Senal tipo={a.tipo} />}
                <span className="titulo"><strong>{contarNovedad(n)}</strong>{n.texto && <span>{n.texto}</span>}<small>{TIPOS[a.tipo].nombre}{a.lugar && `, ${a.lugar}`}, {haceCuanto(n.momento, ahora)}</small></span>
                {n.momento > desde && <span className="oculto">Nueva</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

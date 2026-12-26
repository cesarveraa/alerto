import { useRef, useState } from 'react';
import { enMetros, estadoDe, haceCuanto, metros } from '../../nucleo/reglas.ts';
import { MOTIVOS, TIPOS, type AvisoMio, type Motivo, type Punto } from '../../nucleo/tipos.ts';
import { borrar, cerrar, denunciar, denunciarComentario, votar } from '../datos/avisos.ts';
import { Comentarios } from './Comentarios.tsx';
import { ESTADOS, useTarea, Volver } from './comunes.tsx';
import { Foto } from './Foto.tsx';
import { Senal } from './Senal.tsx';

export function Detalle({ aviso: a, ahora, centro, alEscribir, alVolver }: { aviso: AvisoMio; ahora: number; centro?: Punto; alEscribir: () => void; alVolver: (mensaje?: string) => void }) {
  const motivos = useRef<HTMLDialogElement>(null);
  /** El comentario que se está denunciando; sin él, se denuncia el aviso. */
  const [comentario, setComentario] = useState<string>();
  const { ocupado, hacer, error } = useTarea();
  const denunciarAlgo = (id?: string) => { setComentario(id); motivos.current?.showModal(); };
  const conMotivo = (m: Motivo) => hacer(async () => {
    motivos.current?.close();
    if (comentario) { await denunciarComentario(comentario, a.id, m); setGracias(true); return; }
    await denunciar(a.id, m);
    alVolver('Gracias. Lo vamos a revisar.');
  });
  const [gracias, setGracias] = useState(false);
  const estado = estadoDe(a, ahora);
  // Lo que venció o cerró quien avisó ya no se vota; lo que terminó por votos se puede corregir.
  const seVota = !a.cerrado && estadoDe({ ...a, termino: 0 }, ahora) !== 'terminado';
  return (
    <article className="detalle">
      <div className="letrero">
        <Senal tipo={a.tipo} tamano={84} />
        <div><h2 tabIndex={-1}>{TIPOS[a.tipo].nombre}</h2><p>{a.lugar || 'Lugar marcado en el mapa'}{centro && `, a ${enMetros(metros(a.punto, centro))} de tu zona`}</p></div>
      </div>
      <p className="texto">{a.texto}</p>
      {a.foto && <Foto aviso={a} />}
      <p><strong>{ESTADOS[estado]}.</strong> Avisado {haceCuanto(a.creado, ahora)}, visto por última vez {haceCuanto(a.visto, ahora)}.</p>
      {a.sigue + a.termino > 0 && (
        <div className="balanza" role="img" aria-label={`${a.sigue} dicen que sigue y ${a.termino} que ya terminó`}>
          <span style={{ flexGrow: a.sigue }} className="si" /><span style={{ flexGrow: a.termino }} className="no" />
        </div>
      )}
      {a.propio ? (
        <>
          <p className="nota">Este aviso es tuyo. Lo confirman los demás.</p>
          <div className="votos">
            {seVota && <button type="button" className="boton" disabled={ocupado} onClick={() => hacer(() => cerrar(a.id))}>Ya terminó</button>}
            <button type="button" className="boton borde" disabled={ocupado} onClick={() => hacer(async () => { await borrar(a.id); alVolver('Borraste tu aviso.'); })}>Borrar mi aviso</button>
          </div>
        </>
      ) : seVota && (
        <>
          <div className="votos">
            <button type="button" className="boton" aria-pressed={a.miVoto === 'sigue'} disabled={ocupado} onClick={() => hacer(() => votar(a, 'sigue'))}>Sigue <b>{a.sigue}</b></button>
            <button type="button" className="boton borde" aria-pressed={a.miVoto === 'termino'} disabled={ocupado} onClick={() => hacer(() => votar(a, 'termino'))}>Ya terminó <b>{a.termino}</b></button>
          </div>
          <p className="nota">{a.miVoto ? 'Gracias. Toca otra vez para quitar tu respuesta.' : 'Responde solo si lo estás viendo.'}</p>
        </>
      )}
      {error}
      <Comentarios aviso={a} ahora={ahora} alEscribir={alEscribir} alDenunciar={denunciarAlgo} />
      {gracias && <p className="mensaje" role="status">Gracias. Vamos a revisar ese comentario.</p>}
      <div className="acciones">
        <Volver alVolver={() => alVolver()} />
        {!a.propio && <button type="button" className="enlace" onClick={() => denunciarAlgo()}>Denunciar este aviso</button>}
      </div>

      <dialog ref={motivos} className="oscuro" aria-labelledby="t-denuncia">
        <h2 id="t-denuncia">¿Qué tiene de malo?</h2>
        <p>Con tres denuncias se esconde hasta que alguien lo revise.</p>
        {(Object.entries(MOTIVOS) as [Motivo, string][]).map(([m, texto]) => (
          <button key={m} type="button" className="boton ancho" onClick={() => conMotivo(m)}>{texto}</button>
        ))}
        <form method="dialog"><button className="boton borde ancho">Cancelar</button></form>
      </dialog>
    </article>
  );
}

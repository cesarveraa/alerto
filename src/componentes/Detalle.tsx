import { useRef, useState, type ReactNode } from 'react';
import { enMetros, estadoDe, haceCuanto, metros } from '../../nucleo/reglas.ts';
import { MOTIVOS, TIPOS, type AvisoMio, type Motivo, type Punto } from '../../nucleo/tipos.ts';
import { borrar, cerrar, denunciar, denunciarComentario, votar } from '../datos/avisos.ts';
import { compartir } from '../datos/telefono.ts';
import { Comentarios, Escribir, useComentarios } from './Comentarios.tsx';
import { Barra, Dibujo, DIBUJOS, ESTADOS, useTarea } from './comunes.tsx';
import { Fotos } from './Foto.tsx';
import { Senal } from './Senal.tsx';

interface Props { aviso: AvisoMio; ahora: number; centro?: Punto; /** Mensajes de la app, arriba de todo. */ children?: ReactNode; alVerEnMapa: () => void; alVolver: (mensaje?: string) => void }

/** La pantalla propia de una publicación. En el teléfono ocupa todo; en pantallas anchas queda al costado del mapa. */
export function Detalle({ aviso: a, ahora, centro, children, alVerEnMapa, alVolver }: Props) {
  const cuerpo = useRef<HTMLDivElement>(null);
  const comentarios = useComentarios(a);
  const motivos = useRef<HTMLDialogElement>(null);
  /** El comentario que se está denunciando; sin él, se denuncia el aviso. */
  const [comentario, setComentario] = useState<string>();
  const { ocupado, hacer, error } = useTarea();
  const denunciarAlgo = (id?: string) => { setComentario(id); motivos.current?.showModal(); };
  const conMotivo = (m: Motivo) => hacer(async () => {
    motivos.current?.close();
    if (comentario) { await denunciarComentario(comentario, a.id, m); setDicho('Gracias. Vamos a revisar ese comentario.'); return; }
    await denunciar(a.id, m);
    alVolver('Gracias. Lo vamos a revisar.');
  });
  const [dicho, setDicho] = useState('');
  const estado = estadoDe(a, ahora);
  // Lo que venció o cerró quien avisó ya no se vota; lo que terminó por votos se puede corregir.
  const seVota = !a.cerrado && estadoDe({ ...a, termino: 0 }, ahora) !== 'terminado';
  return (
    <article className="propia">
      <Barra titulo="Publicación" alVolver={() => alVolver()}>
        <button type="button" className="boton redondo borde" aria-label="Compartir" onClick={() => hacer(async () => setDicho(await compartir(a)))}><Dibujo trazo={DIBUJOS.compartir} /></button>
      </Barra>
      {/* Fuera de lo que se recorre, para que la respuesta se vea desde cualquier parte. */}
      {(error || dicho) && <div className="respuesta">{error || <p className="mensaje" role="status">{dicho}</p>}</div>}
      <div className="cuerpo" ref={cuerpo}>
        <div className="detalle">
          {children}
          <div className="letrero">
            <Senal tipo={a.tipo} tamano={84} />
            <div><h2 tabIndex={-1}>{TIPOS[a.tipo].nombre}</h2><p>{a.lugar || 'Lugar marcado en el mapa'}{centro && `, a ${enMetros(metros(a.punto, centro))} de tu zona`}</p><button type="button" className="enlace en-mapa" onClick={alVerEnMapa}>Ver en el mapa</button></div>
          </div>
          <p className="texto">{a.texto}</p>
          <Fotos aviso={a} />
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
          {!a.propio && <button type="button" className="enlace" onClick={() => denunciarAlgo()}>Denunciar este aviso</button>}
          {comentarios.error}
          <Comentarios aviso={a} ahora={ahora} lista={comentarios.lista} alDenunciar={denunciarAlgo} />
        </div>
      </div>
      <Escribir aviso={a} alComentar={(lista) => { comentarios.setLista(lista); requestAnimationFrame(() => cuerpo.current?.scrollTo(0, cuerpo.current.scrollHeight)); }} />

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

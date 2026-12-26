import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { TIPOS, type Aviso } from '../../nucleo/tipos.ts';
import { abrirFoto, comoTexto, tapar } from '../datos/foto.ts';
import { DEMO, direccionDeFoto, mirar } from '../datos/pedir.ts';
import { EN_APP } from '../datos/telefono.ts';
import { useTarea } from './comunes.tsx';

/** En la demostración los ejemplos traen la dirección de su foto. */
export const aImagen = (foto: string) => (foto.startsWith('./') ? foto : `data:image/jpeg;base64,${foto}`);

/** La foto de una publicación. En la demostración no hay servidor: se pide a los datos de este aparato. */
export function Foto({ aviso: a }: { aviso: Aviso }) {
  const [origen, setOrigen] = useState(DEMO ? '' : direccionDeFoto(a.id));
  const [falla, setFalla] = useState(false);
  useEffect(() => {
    if (!DEMO) return;
    let vigente = true;
    mirar<{ foto: string }>(`/avisos/${a.id}/foto`).then(({ foto }) => { if (vigente) setOrigen(aImagen(foto)); }, () => { if (vigente) setFalla(true); });
    return () => { vigente = false; };
  }, [a.id]);
  if (falla) return null;
  return <span className="foto">{origen && <img src={origen} loading="lazy" alt={`Foto del aviso: ${TIPOS[a.tipo].nombre.toLowerCase()}${a.lugar && `, ${a.lugar}`}`} onError={() => setFalla(true)} />}</span>;
}

const Archivo = ({ texto, camara, alElegir }: { texto: string; camara?: boolean; alElegir: (e: ChangeEvent<HTMLInputElement>) => void }) => (
  <label className="boton borde archivo">{texto}<input type="file" accept="image/*" capture={camara ? 'environment' : undefined} onChange={alElegir} /></label>
);

/** Agregar una foto y tapar en ella caras o placas antes de publicarla. */
export function ElegirFoto({ alCambiar }: { alCambiar: (jpeg?: string) => void }) {
  const [lienzo, setLienzo] = useState<HTMLCanvasElement>();
  const vista = useRef<HTMLCanvasElement>(null);
  const { hacer, error } = useTarea();

  function dibujar(l: HTMLCanvasElement) {
    const v = vista.current;
    if (!v) return;
    v.width = l.width;
    v.height = l.height;
    v.getContext('2d')!.drawImage(l, 0, 0);
  }
  useEffect(() => { if (lienzo) dibujar(lienzo); }, [lienzo]);

  function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (archivo) hacer(async () => { const l = await abrirFoto(archivo); alCambiar(comoTexto(l)); setLienzo(l); });
  }

  return (
    <div className="elegir-foto">
      {lienzo ? (
        <>
          <canvas ref={vista} role="img" aria-label="Tu foto" onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            tapar(lienzo, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
            dibujar(lienzo);
            alCambiar(comoTexto(lienzo));
          }} />
          <p className="nota">Si se ve una cara o una placa, tócala para taparla.</p>
          <button type="button" className="enlace" onClick={() => { setLienzo(undefined); alCambiar(); }}>Quitar la foto</button>
        </>
      ) : (
        <div className="acciones">
          {/* En el navegador del teléfono, un solo botón ya ofrece la cámara y las fotos. */}
          {EN_APP && <Archivo texto="Tomar foto" camara alElegir={elegir} />}
          <Archivo texto={EN_APP ? 'Elegir foto' : 'Agregar una foto'} alElegir={elegir} />
        </div>
      )}
      {error}
    </div>
  );
}

import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { FOTOS } from '../../nucleo/foto.ts';
import { TIPOS, type Aviso } from '../../nucleo/tipos.ts';
import { abrirFoto, comoTexto, tapar } from '../datos/foto.ts';
import { DEMO, direccionDeFoto, mirar } from '../datos/pedir.ts';
import { EN_APP } from '../datos/telefono.ts';
import { useTarea } from './comunes.tsx';

/** En la demostración los ejemplos traen la dirección de su foto. */
export const aImagen = (foto: string) => (foto.startsWith('./') ? foto : `data:image/jpeg;base64,${foto}`);

/** Una al lado de la otra: se pasan con el dedo. Los puntos dicen cuál se ve. */
export function Carrusel({ cuantas, children }: { cuantas: number; children: ReactNode }) {
  const [cual, setCual] = useState(0);
  return (
    <div className="carrusel">
      {/* Con el teclado se recorre con las flechas. */}
      <div className="tira" tabIndex={cuantas > 1 ? 0 : undefined} role={cuantas > 1 ? 'group' : undefined} aria-label={cuantas > 1 ? `${cuantas} fotos` : undefined}
        onScroll={(e) => setCual(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{children}</div>
      {cuantas > 1 && <div className="puntos" aria-hidden="true">{Array.from({ length: cuantas }, (_, i) => <span key={i} className={i === Math.min(cual, cuantas - 1) ? 'este' : ''} />)}</div>}
    </div>
  );
}

/** En la demostración no hay servidor: se pide a los datos de este aparato. */
function Foto({ aviso: a, n }: { aviso: Aviso; n: number }) {
  const [origen, setOrigen] = useState(DEMO ? '' : direccionDeFoto(a.id, n));
  const [falla, setFalla] = useState(false);
  useEffect(() => {
    if (!DEMO) return;
    let vigente = true;
    mirar<{ foto: string }>(`/avisos/${a.id}/foto/${n}`).then(({ foto }) => { if (vigente) setOrigen(aImagen(foto)); }, () => { if (vigente) setFalla(true); });
    return () => { vigente = false; };
  }, [a.id, n]);
  const cual = a.fotos > 1 ? `Foto ${n + 1} de ${a.fotos}` : 'Foto del aviso';
  return <span className="foto">{falla ? <span className="nota">No se pudo ver esta foto.</span> : origen && <img src={origen} loading="lazy" alt={`${cual}: ${TIPOS[a.tipo].nombre.toLowerCase()}${a.lugar && `, ${a.lugar}`}`} onError={() => setFalla(true)} />}</span>;
}

export const Fotos = ({ aviso: a }: { aviso: Aviso }) => (a.fotos > 0 ? <Carrusel cuantas={a.fotos}>{Array.from({ length: a.fotos }, (_, n) => <Foto key={n} aviso={a} n={n} />)}</Carrusel> : null);

const Archivo = ({ texto, camara, alElegir }: { texto: string; camara?: boolean; alElegir: (e: ChangeEvent<HTMLInputElement>) => void }) => (
  <label className="boton borde archivo">{texto}<input type="file" accept="image/*" multiple={!camara} capture={camara ? 'environment' : undefined} onChange={alElegir} /></label>
);

/** Una foto elegida. Se tapan en ella caras o placas antes de publicarla. */
function FotoElegida({ lienzo, numero, alTapar, alQuitar }: { lienzo: HTMLCanvasElement; numero: number; alTapar: () => void; alQuitar: () => void }) {
  const vista = useRef<HTMLCanvasElement>(null);
  function dibujar() {
    const v = vista.current!;
    v.width = lienzo.width;
    v.height = lienzo.height;
    v.getContext('2d')!.drawImage(lienzo, 0, 0);
  }
  useEffect(dibujar, [lienzo]);
  return (
    <div className="elegida-foto">
      <canvas ref={vista} role="img" aria-label={`Tu foto ${numero}`} onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        // La foto entra completa en su recuadro: a los lados puede sobrar espacio.
        const escala = Math.min(r.width / lienzo.width, r.height / lienzo.height);
        const x = (e.clientX - r.left - (r.width - lienzo.width * escala) / 2) / (lienzo.width * escala), y = (e.clientY - r.top - (r.height - lienzo.height * escala) / 2) / (lienzo.height * escala);
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        tapar(lienzo, x, y);
        dibujar();
        alTapar();
      }} />
      <button type="button" className="enlace" onClick={alQuitar}>Quitar esta foto</button>
    </div>
  );
}

export function ElegirFotos({ alCambiar }: { alCambiar: (jpegs: string[]) => void }) {
  const [lienzos, setLienzos] = useState<HTMLCanvasElement[]>([]);
  const { ocupado, hacer, error } = useTarea();
  const poner = (l: HTMLCanvasElement[]) => { setLienzos(l); alCambiar(l.map(comoTexto)); };

  function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivos = [...e.target.files ?? []];
    e.target.value = '';
    const caben = FOTOS - lienzos.length;
    hacer(async () => {
      poner([...lienzos, ...await Promise.all(archivos.slice(0, caben).map(abrirFoto))]);
      if (archivos.length > caben) throw new Error(`Entran hasta ${FOTOS} fotos.`);
    });
  }

  return (
    <div className="elegir-foto">
      {lienzos.length > 0 && (
        <>
          <Carrusel cuantas={lienzos.length}>{lienzos.map((l, i) => <FotoElegida key={i} lienzo={l} numero={i + 1} alTapar={() => alCambiar(lienzos.map(comoTexto))} alQuitar={() => poner(lienzos.filter((x) => x !== l))} />)}</Carrusel>
          <p className="nota">Si se ve una cara o una placa, tócala para taparla.</p>
        </>
      )}
      {lienzos.length < FOTOS && (
        <div className="acciones">
          {/* En el navegador del teléfono, un solo botón ya ofrece la cámara y las fotos. */}
          {EN_APP && <Archivo texto="Tomar foto" camara alElegir={elegir} />}
          <Archivo texto={ocupado ? 'Abriendo…' : lienzos.length ? 'Agregar otra' : EN_APP ? 'Elegir fotos' : 'Agregar fotos'} alElegir={elegir} />
        </div>
      )}
      {error}
    </div>
  );
}

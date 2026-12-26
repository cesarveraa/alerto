import { useState } from 'react';
import { LETRAS } from '../../nucleo/api.ts';
import { haceCuanto } from '../../nucleo/reglas.ts';
import { TIPOS, type AvisoMio, type Punto, type Tipo } from '../../nucleo/tipos.ts';
import { avisar, votar } from '../datos/avisos.ts';
import { miUbicacion } from '../datos/telefono.ts';
import { useTarea, Volver } from './comunes.tsx';
import { ElegirFoto } from './Foto.tsx';
import { Senal } from './Senal.tsx';

export const UsarUbicacion = ({ alUbicar }: { alUbicar: (p: Punto) => void }) => {
  const { ocupado, hacer, error } = useTarea();
  return <><button type="button" className="boton borde ancho" disabled={ocupado} onClick={() => hacer(async () => alUbicar(await miUbicacion()))}>{ocupado ? 'Buscando dónde estás…' : 'Usar mi ubicación'}</button>{error}</>;
};

export function ElegirTipo({ alElegir, alVolver }: { alElegir: (t: Tipo) => void; alVolver: () => void }) {
  return (
    <>
      <h2 tabIndex={-1}>¿Qué está pasando?</h2>
      <p>Si hay alguien en peligro, llama primero.</p>
      <ul className="tipos">
        {(Object.keys(TIPOS) as Tipo[]).map((t) => <li key={t}><button type="button" onClick={() => alElegir(t)}><Senal tipo={t} tamano={64} />{TIPOS[t].nombre}</button></li>)}
      </ul>
      <Volver alVolver={alVolver} />
    </>
  );
}

interface Props { tipo: Tipo; punto: Punto; igual?: AvisoMio; ahora: number; alMarcar: (p: Punto) => void; alEscribir: () => void; alVolver: () => void; alVer: (id: string, mensaje: string) => void }

export function Avisar({ tipo, punto, igual, ahora, alMarcar, alEscribir, alVolver, alVer }: Props) {
  const [texto, setTexto] = useState('');
  const [foto, setFoto] = useState<string>();
  const { ocupado, hacer, error } = useTarea();
  return (
    <>
      <div className="letrero"><Senal tipo={tipo} tamano={84} /><div><h2 tabIndex={-1}>{TIPOS[tipo].nombre}</h2><p>Toca el mapa para marcar dónde es.</p></div></div>
      <UsarUbicacion alUbicar={alMarcar} />
      {igual && (
        <div className="igual" role="status">
          <p><strong>Ya avisaron algo así muy cerca, {haceCuanto(igual.creado, ahora)}.</strong> «{igual.texto}»</p>
          {igual.propio
            ? <button type="button" className="boton amarillo" onClick={() => alVer(igual.id, '')}>Ver mi aviso</button>
            : <button type="button" className="boton amarillo" disabled={ocupado} onClick={() => hacer(async () => { if (igual.miVoto !== 'sigue') await votar(igual, 'sigue'); alVer(igual.id, 'Gracias por confirmarlo.'); })}>Es lo mismo, sigue</button>}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); hacer(async () => alVer(await avisar({ tipo, punto, texto, foto }), 'Listo, tus vecinos ya lo ven. Cuando tres lo confirmen, quedará confirmado.')); }}>
        <label>{TIPOS[tipo].pregunta}<textarea required rows={3} maxLength={LETRAS} value={texto} onFocus={alEscribir} onChange={(e) => setTexto(e.target.value)} /></label>
        <ElegirFoto alCambiar={setFoto} />
        <p className="nota">No pongas nombres, placas ni señas de personas.</p>
        {error}
        <button className="boton ancho" disabled={ocupado || !texto.trim()}>{ocupado ? 'Enviando…' : igual ? 'Es otra cosa, avisar' : 'Avisar a los vecinos'}</button>
      </form>
      <Volver alVolver={alVolver} />
    </>
  );
}

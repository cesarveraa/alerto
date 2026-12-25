import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Mapa } from './componentes/Mapa';
import { Senal } from './componentes/Senal';
import { borrar, cambiarZona, reportar, useDatos, votar } from './datos/almacen';
import { VECINOS, buscarIgual, enMetros, estadoDe, haceCuanto, metros, ordenar } from './datos/reglas';
import { NIVELES, TIPOS, type Nivel, type Punto, type Reporte, type Tipo } from './datos/tipos';

type Vista = { en: 'lista' } | { en: 'aviso'; id: string } | { en: 'reportar'; tipo?: Tipo } | { en: 'zona' } | { en: 'acerca' };
const CENTRO: Punto = { lat: -16.5045, lng: -68.1295 };
const RADIOS = [300, 600, 1200];
const ESTADOS = { nuevo: 'Sin confirmar', confirmado: 'Confirmado', terminado: 'Ya terminó' };

export function App() {
  const { reportes, votos, zona } = useDatos();
  const [vista, setVista] = useState<Vista>({ en: 'lista' });
  const [nivel, setNivel] = useState<Nivel | ''>('');
  const [terminados, setTerminados] = useState(false);
  const [marca, setMarca] = useState<Punto>(CENTRO);
  const [aviso, setAviso] = useState('');
  const [ahora, setAhora] = useState(Date.now);
  const emergencia = useRef<HTMLDialogElement>(null);
  const centroVisto = useRef<Punto>(CENTRO);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 30_000); return () => clearInterval(t); }, []);

  function ir(v: Vista, mensaje = '') {
    setVista(v);
    setAviso(mensaje);
    setAhora(Date.now());
    if (v.en === 'zona') setMarca(zona?.centro ?? CENTRO);
    requestAnimationFrame(() => { panel.current?.scrollTo(0, 0); if (v.en !== 'lista') panel.current?.querySelector<HTMLElement>('h2')?.focus(); });
  }

  const elegido = vista.en === 'aviso' ? reportes.find((r) => r.id === vista.id) : undefined;
  const lista = ordenar(reportes, zona).filter((r) => (!nivel || TIPOS[r.tipo].nivel === nivel) && (terminados || estadoDe(r, ahora) !== 'terminado'));
  const enZona = zona ? lista.filter((r) => metros(r.punto, zona.centro) <= zona.radio) : [];
  const resto = lista.filter((r) => !enZona.includes(r));
  const marcando = vista.en === 'reportar' || vista.en === 'zona';
  const enMapa = elegido && !lista.includes(elegido) ? [...lista, elegido] : lista;

  function marcar(p: Punto) {
    if (!marcando) return;
    setMarca(p);
    if (vista.en === 'zona') cambiarZona({ centro: p, radio: zona?.radio ?? 600 });
  }

  return (
    <div className="app">
      <header>
        <h1><button type="button" onClick={() => ir({ en: 'lista' })}><img src="./icono.svg" alt="" width="40" height="40" />Alerto</button></h1>
        <button type="button" className="boton emergencia" onClick={() => emergencia.current?.showModal()}>Emergencia</button>
      </header>

      <main>
        <Mapa
          reportes={enMapa} ahora={ahora} elegido={elegido?.id} zona={vista.en === 'zona' ? { centro: marca, radio: zona?.radio ?? 600 } : zona} marca={marcando ? marca : undefined}
          centro={centroVisto} alMarcar={marcar}
          alElegir={(r) => { if (marcando) marcar(r.punto); else ir({ en: 'aviso', id: r.id }); }}
        />

        <section className="panel" ref={panel} aria-label="Avisos">
          {aviso && <p className="mensaje" role="status">{aviso}</p>}

          {vista.en === 'lista' && (
            <>
              <button type="button" className="boton amarillo ancho" onClick={() => { setMarca(centroVisto.current); ir({ en: 'reportar' }); }}>Avisar algo</button>
              <fieldset className="filtros"><legend>Ver</legend>
                {([['', 'Todo'], ...Object.entries(NIVELES)] as [Nivel | '', string][]).map(([v, t]) => (
                  <label key={v}><input type="radio" name="nivel" checked={nivel === v} onChange={() => setNivel(v)} /><span>{t}</span></label>
                ))}
              </fieldset>
              {zona ? (
                <Grupo titulo={`En tu zona, a ${enMetros(zona.radio)} a la redonda`} vacio="Todo tranquilo por aquí." reportes={enZona} ahora={ahora} alElegir={(id) => ir({ en: 'aviso', id })} centro={zona.centro} />
              ) : null}
              <button type="button" className="boton borde ancho" onClick={() => { if (!zona) cambiarZona({ centro: CENTRO, radio: 600 }); ir({ en: 'zona' }); }}>{zona ? 'Cambiar mi zona' : 'Marcar mi zona'}</button>
              <Grupo titulo={zona ? 'En el resto de la ciudad' : 'En la ciudad'} vacio="No hay avisos de este tipo." reportes={resto} ahora={ahora} alElegir={(id) => ir({ en: 'aviso', id })} centro={zona?.centro} />
              <label className="casilla"><input type="checkbox" checked={terminados} onChange={(e) => setTerminados(e.target.checked)} />Mostrar también lo que ya terminó</label>
              <button type="button" className="enlace" onClick={() => ir({ en: 'acerca' })}>Cómo funciona Alerto</button>
            </>
          )}

          {vista.en === 'aviso' && (elegido
            ? <Detalle reporte={elegido} ahora={ahora} voto={votos[elegido.id]?.voto} centro={zona?.centro} alVolver={() => ir({ en: 'lista' })} alBorrar={() => { borrar(elegido.id); ir({ en: 'lista' }, 'Borraste tu aviso.'); }} />
            : <><h2 tabIndex={-1}>Este aviso ya no está</h2><Volver alVolver={() => ir({ en: 'lista' })} /></>)}

          {vista.en === 'reportar' && (
            <Reportar tipo={vista.tipo} punto={marca} igual={vista.tipo && buscarIgual(vista.tipo, marca, reportes, ahora)} ahora={ahora}
              alTipo={(tipo) => ir({ en: 'reportar', tipo })} alVolver={() => ir(vista.tipo ? { en: 'reportar' } : { en: 'lista' })} alVer={(id) => ir({ en: 'aviso', id })}
              alEnviar={(texto) => { const id = reportar({ tipo: vista.tipo!, punto: marca, texto }); setNivel(''); ir({ en: 'aviso', id }, `Listo. Cuando ${VECINOS} vecinos lo confirmen, tu aviso quedará confirmado.`); }} />
          )}

          {vista.en === 'zona' && zona && (
            <>
              <h2 tabIndex={-1}>Tu zona</h2>
              <p>Toca el mapa donde quieras el centro. Puede ser una esquina cercana, no hace falta marcar tu casa.</p>
              <fieldset className="filtros"><legend>Qué tan lejos</legend>
                {RADIOS.map((r) => <label key={r}><input type="radio" name="radio" checked={zona.radio === r} onChange={() => cambiarZona({ centro: marca, radio: r })} /><span>{enMetros(r)}</span></label>)}
              </fieldset>
              <button type="button" className="boton ancho" onClick={() => { cambiarZona({ ...zona, centro: marca }); ir({ en: 'lista' }); }}>Usar esta zona</button>
              <button type="button" className="boton borde ancho" onClick={() => { cambiarZona(); ir({ en: 'lista' }); }}>Quitar mi zona</button>
            </>
          )}

          {vista.en === 'acerca' && (
            <>
              <h2 tabIndex={-1}>Cómo funciona</h2>
              <p>Alguien ve algo y lo marca en el mapa. Los vecinos dicen si sigue o si ya terminó.</p>
              <h3>Cuándo se confirma</h3><p>Con {VECINOS} vecinos que digan «sigue». Hasta entonces dice «sin confirmar»: tómalo con cuidado.</p>
              <h3>Cuándo desaparece</h3><p>Cuando la mayoría dice que terminó, o cuando pasa su tiempo sin que nadie lo confirme: un choque dura 3 horas y una calle dañada, 3 días.</p>
              <h3>Qué escribir</h3><p>Qué pasa, dónde y por dónde pasar. No publiques nombres, placas ni señas de personas: un error puede dañar a alguien.</p>
              <h3>Esta es una demostración</h3><p>Los avisos son inventados y lo que publiques queda solo en este navegador. No reemplaza una llamada de emergencia.</p>
              <h3>Quiénes la hicieron</h3><p>Cesar Vera y Christian Mendoza. La idea salió de <a href="https://cesarveraa.github.io/husmow/">Husmow</a>, una página para encontrar mascotas perdidas.</p>
              <Volver alVolver={() => ir({ en: 'lista' })} />
            </>
          )}
          <p className="nota">Demostración con avisos inventados.</p>
        </section>
      </main>

      <dialog ref={emergencia} aria-labelledby="t-emergencia">
        <h2 id="t-emergencia">Llama primero, avisa después</h2>
        <p>Alerto no llama por ti ni le avisa a nadie. En La Paz:</p>
        <ul>
          {[['Policía', '110'], ['Bomberos', '119'], ['Ambulancia', '165']].map(([n, t]) => <li key={t}><a href={`tel:${t}`}>{n}<strong>{t}</strong></a></li>)}
        </ul>
        <form method="dialog"><button className="boton borde ancho">Cerrar</button></form>
      </dialog>
    </div>
  );
}

const Volver = ({ alVolver }: { alVolver: () => void }) => <button type="button" className="boton borde" onClick={alVolver}>Volver</button>;

function Grupo({ titulo, vacio, reportes, ahora, alElegir, centro }: { titulo: string; vacio: string; reportes: Reporte[]; ahora: number; alElegir: (id: string) => void; centro?: Punto }) {
  return (
    <div className="grupo">
      <h2>{titulo}</h2>
      {reportes.length === 0 ? <p>{vacio}</p> : (
        <ul>
          {reportes.map((r) => (
            <li key={r.id}>
              <button type="button" className={`fila ${estadoDe(r, ahora)}`} onClick={() => alElegir(r.id)}>
                <Senal tipo={r.tipo} />
                <span>
                  <strong>{TIPOS[r.tipo].nombre}{r.lugar && `, ${r.lugar}`}</strong>
                  <span>{r.texto}</span>
                  <small>{ESTADOS[estadoDe(r, ahora)]}, visto {haceCuanto(r.visto, ahora)}{centro && `, a ${enMetros(metros(r.punto, centro))}`}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Detalle({ reporte: r, ahora, voto, centro, alVolver, alBorrar }: { reporte: Reporte; ahora: number; voto?: string; centro?: Punto; alVolver: () => void; alBorrar: () => void }) {
  const estado = estadoDe(r, ahora);
  const total = r.sigue + r.termino;
  return (
    <article className="detalle">
      <div className={`letrero ${TIPOS[r.tipo].nivel}`}>
        <Senal tipo={r.tipo} tamano={84} />
        <div><h2 tabIndex={-1}>{TIPOS[r.tipo].nombre}</h2><p>{r.lugar || 'Lugar marcado en el mapa'}{centro && `, a ${enMetros(metros(r.punto, centro))} de tu zona`}</p></div>
      </div>
      <p className="texto">{r.texto}</p>
      <p><strong>{ESTADOS[estado]}.</strong> Avisado {haceCuanto(r.creado, ahora)}, visto por última vez {haceCuanto(r.visto, ahora)}.</p>
      {total > 0 && (
        <div className="balanza" role="img" aria-label={`${r.sigue} dicen que sigue y ${r.termino} que ya terminó`}>
          <span style={{ flexGrow: r.sigue }} className="si" /><span style={{ flexGrow: r.termino }} className="no" />
        </div>
      )}
      <div className="votos">
        <button type="button" className="boton" aria-pressed={voto === 'sigue'} onClick={() => votar(r.id, 'sigue')}>Sigue <b>{r.sigue}</b></button>
        <button type="button" className="boton borde" aria-pressed={voto === 'termino'} onClick={() => votar(r.id, 'termino')}>Ya terminó <b>{r.termino}</b></button>
      </div>
      <p className="nota">{voto ? 'Gracias. Toca otra vez para quitar tu respuesta.' : 'Responde solo si lo estás viendo.'}</p>
      <div className="acciones"><Volver alVolver={alVolver} />{r.propio && <button type="button" className="boton borde" onClick={alBorrar}>Borrar mi aviso</button>}</div>
    </article>
  );
}

interface ReportarProps { tipo?: Tipo; punto: Punto; igual?: Reporte; ahora: number; alTipo: (t: Tipo) => void; alVolver: () => void; alVer: (id: string) => void; alEnviar: (texto: string) => void }

function Reportar({ tipo, igual, ahora, alTipo, alVolver, alVer, alEnviar }: ReportarProps) {
  if (!tipo) {
    return (
      <>
        <h2 tabIndex={-1}>¿Qué está pasando?</h2>
        <p>Si hay alguien en peligro, llama primero.</p>
        <ul className="tipos">
          {(Object.keys(TIPOS) as Tipo[]).map((t) => <li key={t}><button type="button" onClick={() => alTipo(t)}><Senal tipo={t} tamano={64} />{TIPOS[t].nombre}</button></li>)}
        </ul>
        <Volver alVolver={alVolver} />
      </>
    );
  }
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const texto = String(new FormData(e.currentTarget).get('texto')).trim();
    if (texto) alEnviar(texto);
  };
  return (
    <>
      <div className={`letrero ${TIPOS[tipo].nivel}`}><Senal tipo={tipo} tamano={84} /><div><h2 tabIndex={-1}>{TIPOS[tipo].nombre}</h2><p>Toca el mapa para marcar dónde es.</p></div></div>
      {igual && (
        <div className="igual" role="status">
          <p><strong>Ya avisaron algo así muy cerca, {haceCuanto(igual.creado, ahora)}.</strong> «{igual.texto}»</p>
          <button type="button" className="boton amarillo" onClick={() => { votar(igual.id, 'sigue'); alVer(igual.id); }}>Es lo mismo, sigue</button>
        </div>
      )}
      <form onSubmit={enviar}>
        <label>{TIPOS[tipo].pregunta}<textarea name="texto" required rows={3} maxLength={200} /></label>
        <p className="nota">No pongas nombres, placas ni señas de personas.</p>
        <button className="boton ancho">{igual ? 'Es otra cosa, avisar' : 'Avisar a los vecinos'}</button>
      </form>
      <Volver alVolver={alVolver} />
    </>
  );
}

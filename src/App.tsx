import { useEffect, useRef, useState } from 'react';
import { buscarIgual, dentroDe, enMetros, estadoDe, haceCuanto, ordenar, VECINOS } from '../nucleo/reglas.ts';
import { NIVELES, TIPOS, type Nivel, type Punto, type Tipo } from '../nucleo/tipos.ts';
import { Avisar, ElegirTipo, UsarUbicacion } from './componentes/Avisar.tsx';
import { Volver } from './componentes/comunes.tsx';
import { Detalle } from './componentes/Detalle.tsx';
import { Mapa } from './componentes/Mapa.tsx';
import { Moderar } from './componentes/Moderar.tsx';
import { Muro } from './componentes/Publicacion.tsx';
import { useHoja } from './componentes/useHoja.ts';
import { buscarPorNumero, cambiarZona, empezar, useEstado } from './datos/avisos.ts';
import { DEMO } from './datos/pedir.ts';
import { alTocarNotificacion, alVolverAtras, PUEDE_NOTIFICAR, pedirNotificaciones } from './datos/telefono.ts';

type Vista = { en: 'lista' } | { en: 'aviso'; id: string } | { en: 'avisar'; tipo?: Tipo } | { en: 'zona' } | { en: 'acerca' } | { en: 'moderar' };
const LISTA: Vista = { en: 'lista' };
const CENTRO: Punto = { lat: -16.5045, lng: -68.1295 };
const RADIOS = [300, 600, 1200];

export function App() {
  const { avisos, zona, al, sinRed } = useEstado();
  const [vista, setVista] = useState<Vista>(location.hash === '#moderar' ? { en: 'moderar' } : LISTA);
  const [nivel, setNivel] = useState<Nivel | ''>('');
  const [terminados, setTerminados] = useState(false);
  const [marca, setMarca] = useState<Punto>(CENTRO);
  const [mensaje, setMensaje] = useState<{ texto: string; ver?: string }>();
  const [ahora, setAhora] = useState(Date.now);
  /** La publicación que se está mirando en el muro; su señal se agranda en el mapa. */
  const [mirando, setMirando] = useState<string>();
  const emergencia = useRef<HTMLDialogElement>(null);
  const centroVisto = useRef<Punto>(CENTRO);
  const panel = useRef<HTMLElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  /** Dónde iba el muro, para seguir ahí al volver de una publicación. */
  const lectura = useRef(0);
  const { alto, setAlto, agarre } = useHoja(panel);

  function ir(v: Vista, texto = '') {
    if (vista.en === 'lista') lectura.current = v.en === 'aviso' ? cuerpo.current?.scrollTop ?? 0 : 0;
    const hasta = v.en === 'lista' && vista.en === 'aviso' && !texto ? lectura.current : 0;
    setVista(v);
    setMirando(undefined);
    setMensaje(texto ? { texto } : undefined);
    setAhora(Date.now());
    if (v.en === 'zona') setMarca(zona?.centro ?? CENTRO);
    // Para marcar un lugar hace falta ver el mapa; para elegir el tipo o leer, no tanto.
    setAlto((v.en === 'avisar' && !v.tipo) || v.en === 'acerca' || v.en === 'moderar' ? 'alto' : 'medio');
    requestAnimationFrame(() => { cuerpo.current?.scrollTo(0, hasta); if (v.en !== 'lista') cuerpo.current?.querySelector<HTMLElement>('h2')?.focus(); });
  }

  /** Un paso atrás. Devuelve `false` si ya no hay a dónde volver. */
  function atras(): boolean {
    const dialogo = document.querySelector('dialog[open]');
    if (dialogo) { (dialogo as HTMLDialogElement).close(); return true; }
    if (vista.en === 'avisar' && vista.tipo) { ir({ en: 'avisar' }); return true; }
    if (vista.en !== 'lista') { ir(LISTA); return true; }
    if (alto === 'alto') { setAlto('medio'); return true; }
    return false;
  }

  const acciones = useRef({ ir, atras });
  useEffect(() => { acciones.current = { ir, atras }; });
  useEffect(() => {
    empezar((a) => { setAhora(Date.now()); setMensaje({ texto: `Nuevo en tu zona: ${TIPOS[a.tipo].nombre.toLowerCase()}${a.lugar && `, ${a.lugar}`}.`, ver: a.id }); });
    alTocarNotificacion(async (n) => { const a = await buscarPorNumero(n); if (a) acciones.current.ir({ en: 'aviso', id: a.id }); });
    const reloj = setInterval(() => setAhora(Date.now()), 30_000);
    const soltar = alVolverAtras(() => acciones.current.atras());
    return () => { clearInterval(reloj); soltar(); };
  }, []);

  const elegido = vista.en === 'aviso' ? avisos.find((a) => a.id === vista.id) : undefined;
  const lista = ordenar(avisos, zona).filter((a) => (!nivel || TIPOS[a.tipo].nivel === nivel) && (terminados || estadoDe(a, ahora) !== 'terminado'));
  const enZona = zona ? lista.filter((a) => dentroDe(a.punto, zona)) : [];
  const resto = lista.filter((a) => !enZona.includes(a));
  const marcando = vista.en === 'zona' || (vista.en === 'avisar' && Boolean(vista.tipo));
  const enMapa = elegido && !lista.includes(elegido) ? [...lista, elegido] : lista;
  const ver = (id: string) => ir({ en: 'aviso', id });

  /** Al recorrer el muro, el mapa va siguiendo la publicación que quedó arriba. */
  function seguir() {
    const c = cuerpo.current!;
    if (vista.en !== 'lista') return;
    const borde = c.getBoundingClientRect().top + 90;
    const arriba = c.scrollTop < 40 ? undefined : [...c.querySelectorAll<HTMLElement>('[data-aviso]')].find((e) => e.getBoundingClientRect().bottom > borde);
    setMirando(arriba && arriba.getBoundingClientRect().top < borde + 60 ? arriba.dataset.aviso : undefined);
  }

  /** Con ratón, pasar por encima de una publicación señala su lugar. */
  const senalar = (id?: string) => { if (matchMedia('(hover: hover)').matches) setMirando(id); };

  function marcar(p: Punto) {
    setMarca(p);
    if (vista.en === 'zona') cambiarZona({ centro: p, radio: zona?.radio ?? 600 });
  }

  async function usarZona() {
    cambiarZona({ centro: marca, radio: zona?.radio ?? 600 });
    const avisan = await pedirNotificaciones().catch(() => false);
    ir(LISTA, avisan ? 'Listo. Te avisamos cuando pase algo en tu zona.' : 'Listo. Lo de tu zona sale primero.');
  }

  return (
    <div className="app">
      <header>
        <h1><button type="button" onClick={() => ir(LISTA)}><img src="./icono.svg" alt="" width="40" height="40" />Alerto</button></h1>
        <button type="button" className="boton emergencia" onClick={() => emergencia.current?.showModal()}>Emergencia</button>
      </header>

      <main>
        <Mapa
          avisos={enMapa} ahora={ahora} elegido={elegido?.id} mirando={mirando} zona={vista.en === 'zona' ? { centro: marca, radio: zona?.radio ?? 600 } : zona} marca={marcando ? marca : undefined}
          centro={centroVisto} panel={panel} alMarcar={(p) => { if (marcando) marcar(p); }}
          alElegir={(a) => { if (marcando) marcar(a.punto); else ver(a.id); }}
        />

        <section className={`panel ${alto}`} ref={panel} aria-label="Avisos">
          <button type="button" className="agarre" aria-label={alto === 'alto' ? 'Achicar el panel' : 'Agrandar el panel'} {...agarre} />
          <div className="cuerpo" ref={cuerpo} onScroll={seguir}>
            {mensaje && <p className="mensaje" role="status">{mensaje.texto}{mensaje.ver && <button type="button" className="enlace" onClick={() => ver(mensaje.ver!)}>Ver</button>}</p>}
            {sinRed && <p className="mensaje oscuro" role="status">Sin conexión.{al ? ` Estos avisos llegaron ${haceCuanto(al, ahora)}.` : ' Los avisos aparecen cuando vuelva.'}</p>}

            {vista.en === 'lista' && (
              <>
                <button type="button" className="boton amarillo ancho" onClick={() => { setMarca(centroVisto.current); ir({ en: 'avisar' }); }}>Avisar algo</button>
                <fieldset className="filtros"><legend className="oculto">Ver</legend>
                  {([['', 'Todo'], ...Object.entries(NIVELES)] as [Nivel | '', string][]).map(([v, t]) => (
                    <label key={v}><input type="radio" name="nivel" checked={nivel === v} onChange={() => setNivel(v)} /><span>{t}</span></label>
                  ))}
                </fieldset>
                {!al && !sinRed ? <p className="nota" role="status">Buscando avisos…</p> : (
                  <>
                    {zona && <Muro mirando={mirando} alSenalar={senalar} titulo={`En tu zona, a ${enMetros(zona.radio)} a la redonda`} vacio="Todo tranquilo por aquí." avisos={enZona} ahora={ahora} alAbrir={ver} centro={zona.centro} />}
                    <button type="button" className="boton borde ancho" onClick={() => ir({ en: 'zona' })}>{zona ? 'Cambiar mi zona' : 'Marcar mi zona'}</button>
                    <Muro mirando={mirando} alSenalar={senalar} titulo={zona ? 'En el resto de la ciudad' : 'En la ciudad'} vacio="No hay avisos de este tipo." avisos={resto} ahora={ahora} alAbrir={ver} centro={zona?.centro} />
                  </>
                )}
                <label className="casilla"><input type="checkbox" checked={terminados} onChange={(e) => setTerminados(e.target.checked)} />Mostrar también lo que ya terminó</label>
                <button type="button" className="enlace" onClick={() => ir({ en: 'acerca' })}>Cómo funciona Alerto</button>
                {DEMO && <p className="nota">Demostración con avisos inventados.</p>}
              </>
            )}

            {vista.en === 'aviso' && (elegido
              ? <Detalle key={elegido.id} aviso={elegido} ahora={ahora} centro={zona?.centro} alEscribir={() => setAlto('alto')} alVolver={(texto) => ir(LISTA, texto)} />
              : <><h2 tabIndex={-1}>Este aviso ya no está</h2><Volver alVolver={() => ir(LISTA)} /></>)}

            {vista.en === 'avisar' && (vista.tipo
              ? <Avisar tipo={vista.tipo} punto={marca} igual={buscarIgual(vista.tipo, marca, avisos, ahora)} ahora={ahora} alMarcar={setMarca} alEscribir={() => setAlto('alto')}
                  alVolver={() => ir({ en: 'avisar' })} alVer={(id, texto) => { setNivel(''); ir({ en: 'aviso', id }, texto); }} />
              : <ElegirTipo alElegir={(tipo) => ir({ en: 'avisar', tipo })} alVolver={() => ir(LISTA)} />)}

            {vista.en === 'zona' && (
              <>
                <h2 tabIndex={-1}>Tu zona</h2>
                <p>Toca el mapa donde quieras el centro. Puede ser una esquina cercana, no hace falta marcar tu casa. Tu zona no sale de este aparato.</p>
                <UsarUbicacion alUbicar={marcar} />
                <fieldset className="filtros"><legend>Qué tan lejos</legend>
                  {RADIOS.map((r) => <label key={r}><input type="radio" name="radio" checked={(zona?.radio ?? 600) === r} onChange={() => cambiarZona({ centro: marca, radio: r })} /><span>{enMetros(r)}</span></label>)}
                </fieldset>
                <button type="button" className="boton ancho" onClick={usarZona}>Usar esta zona</button>
                {zona ? <button type="button" className="boton borde ancho" onClick={() => { cambiarZona(); ir(LISTA); }}>Quitar mi zona</button> : <Volver alVolver={() => ir(LISTA)} />}
              </>
            )}

            {vista.en === 'moderar' && <Moderar ahora={ahora} alVolver={() => { location.hash = ''; ir(LISTA); }} />}

            {vista.en === 'acerca' && (
              <>
                <h2 tabIndex={-1}>Cómo funciona</h2>
                <p>Alguien ve algo y lo marca en el mapa. Los vecinos dicen si sigue o si ya terminó, y cuentan cómo va en los comentarios. Cada señal del mapa es una publicación del muro.</p>
                <h3>Cuándo se confirma</h3><p>Con {VECINOS} vecinos que digan «sigue». Hasta entonces dice «sin confirmar»: tómalo con cuidado.</p>
                <h3>Cuándo desaparece</h3><p>Cuando la mayoría dice que terminó, cuando lo cierra quien avisó, o cuando pasa su tiempo sin que nadie lo confirme: un choque dura 3 horas y una calle dañada, 3 días.</p>
                <h3>Qué escribir</h3><p>Qué pasa, dónde y por dónde pasar. No publiques nombres, placas ni señas de personas: un error puede dañar a alguien. Si ves un aviso así, denúncialo.</p>
                <h3>Qué sabemos de ti</h3><p>Nada con tu nombre. No pedimos cuenta, correo ni teléfono. Tu zona se queda en este aparato.</p>
                {PUEDE_NOTIFICAR && <><h3>Notificaciones</h3><p>Con la app cerrada, el teléfono revisa tu zona cada quince minutos o más, según su ahorro de batería.</p></>}
                {DEMO && <><h3>Esta es una demostración</h3><p>Los avisos son inventados y lo que publiques queda solo en este aparato.</p></>}
                <p>Alerto no reemplaza una llamada de emergencia.</p>
                <h3>Quiénes la hicieron</h3><p>Cesar Vera y Christian Mendoza. La idea salió de <a href="https://cesarveraa.github.io/husmow/">Husmow</a>, una red para encontrar mascotas perdidas.</p>
                <Volver alVolver={() => ir(LISTA)} />
              </>
            )}
          </div>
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

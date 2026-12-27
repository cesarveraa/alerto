import L from 'leaflet';
import { useEffect, useRef, type RefObject } from 'react';
import { estadoDe } from '../../nucleo/reglas.ts';
import { TIPOS, type Aviso, type Punto, type Zona } from '../../nucleo/tipos.ts';
import { ANGOSTO } from './comunes.tsx';
import { senalHtml } from './Senal.tsx';

interface Props {
  avisos: Aviso[];
  ahora: number;
  elegido?: string;
  /** El que se está viendo en el muro. */
  mirando?: string;
  zona?: Zona;
  /** Dónde está la persona, si tocó el botón. Cada vez que cambia, el mapa va hacia ahí. */
  yo?: Punto;
  /** Punto que se está marcando; si existe, tocar el mapa lo mueve. */
  marca?: Punto;
  /** Aquí se deja el centro de lo que se está viendo. */
  centro: RefObject<Punto>;
  /** El panel que tapa una parte del mapa. */
  panel: RefObject<HTMLElement | null>;
  alMarcar: (p: Punto) => void;
  alElegir: (r: Aviso) => void;
}

export function Mapa({ avisos, ahora, elegido, mirando, zona, yo, marca, centro, panel, alMarcar, alElegir }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map>(null);
  const capas = useRef<{ avisos: L.LayerGroup; zona: L.LayerGroup; marca: L.LayerGroup; yo: L.LayerGroup }>(null);
  const funciones = useRef({ alMarcar, alElegir });
  useEffect(() => { funciones.current = { alMarcar, alElegir }; });

  /** Cuánto correr el mapa para que lo que se mira quede al centro de lo que sí se ve. */
  function corrido(m: L.Map): [number, number] {
    const p = panel.current?.getBoundingClientRect();
    if (!p) return [0, 0];
    // En el teléfono solo tapa la hoja; las demás pantallas van delante y al volver se ve el mapa entero.
    if (ANGOSTO.matches) return [0, panel.current!.classList.contains('hoja') ? Math.max(0, Math.min(m.getContainer().getBoundingClientRect().bottom - p.top, m.getSize().y * .6)) / 2 : 0];
    return [-p.right / 2, 0];
  }
  function irA(m: L.Map, p: Punto, zoom: number, animate: boolean) {
    m.setView(m.unproject(m.project(p, zoom).add(corrido(m)), zoom), zoom, { animate });
  }

  useEffect(() => {
    const elemento = caja.current!;
    const m = L.map(elemento, { zoomControl: false });
    irA(m, { lat: -16.508, lng: -68.118 }, 13, false);
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    m.on('click', (e) => funciones.current.alMarcar({ lat: e.latlng.lat, lng: e.latlng.lng }));
    m.on('moveend', () => { const { lat, lng } = m.containerPointToLatLng(m.getSize().divideBy(2).subtract(corrido(m))); centro.current = { lat, lng }; });
    mapa.current = m;
    capas.current = { zona: L.layerGroup().addTo(m), avisos: L.layerGroup().addTo(m), marca: L.layerGroup().addTo(m), yo: L.layerGroup().addTo(m) };
    const medidor = new ResizeObserver(() => m.invalidateSize({ animate: false }));
    medidor.observe(elemento);
    return () => { medidor.disconnect(); m.remove(); };
  }, []);

  const firma = JSON.stringify(avisos.map((r) => [r.id, estadoDe(r, ahora), r.id === elegido || r.id === mirando]));
  useEffect(() => {
    const capa = capas.current!.avisos.clearLayers();
    for (const r of avisos) {
      const nombre = `${TIPOS[r.tipo].nombre}${r.lugar && ` en ${r.lugar}`}`;
      const grande = r.id === elegido || r.id === mirando;
      const lado = grande ? 62 : 46;
      L.marker(r.punto, {
        icon: L.divIcon({ className: `marca-aviso ${estadoDe(r, ahora)} ${grande ? 'elegida' : ''}`, html: senalHtml(r.tipo, lado), iconSize: [lado, lado] }),
        title: nombre, alt: nombre, zIndexOffset: grande ? 1000 : 0,
      }).on('click', () => funciones.current.alElegir(r)).addTo(capa);
    }
  }, [firma]);

  useEffect(() => {
    const capa = capas.current!.zona.clearLayers();
    if (zona) L.circle(zona.centro, { radius: zona.radio, color: '#1f7bff', weight: 3, fillColor: '#1f7bff', fillOpacity: 0.14, interactive: false }).addTo(capa);
  }, [zona?.centro.lat, zona?.centro.lng, zona?.radio]);

  useEffect(() => {
    const capa = capas.current!.marca.clearLayers();
    if (marca) L.marker(marca, { icon: L.divIcon({ className: 'punto-marcado', iconSize: [34, 34] }), interactive: false, alt: 'Lugar marcado' }).addTo(capa);
    const m = mapa.current!;
    if (marca && (!m.getBounds().contains(marca) || tapado(m, marca))) irA(m, marca, m.getZoom(), false);
  }, [marca?.lat, marca?.lng]);

  useEffect(() => {
    const capa = capas.current!.yo.clearLayers();
    if (!yo) return;
    L.circleMarker(yo, { radius: 9, color: '#fff', weight: 3, fillColor: '#1f7bff', fillOpacity: 1, interactive: false }).addTo(capa);
    irA(mapa.current!, yo, Math.max(mapa.current!.getZoom(), 16), false);
  }, [yo]);

  // Al empezar a marcar, el punto queda al centro de lo que se ve.
  useEffect(() => { if (marca) irA(mapa.current!, marca, Math.max(mapa.current!.getZoom(), 14), false); }, [Boolean(marca)]);

  // Al abrir un aviso el mapa va hacia él.
  useEffect(() => {
    const r = avisos.find((x) => x.id === elegido);
    if (r) irA(mapa.current!, r.punto, Math.max(mapa.current!.getZoom(), 15), !matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [elegido]);

  // Al recorrer el muro solo se mueve si la señal no está a la vista.
  useEffect(() => {
    const m = mapa.current!, r = avisos.find((x) => x.id === mirando);
    if (r && !elegido && (!m.getBounds().contains(r.punto) || tapado(m, r.punto))) irA(m, r.punto, m.getZoom(), !matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [mirando]);

  function tapado(m: L.Map, p: Punto) {
    const { x, y } = m.latLngToContainerPoint(p);
    const [dx, dy] = corrido(m);
    return ANGOSTO.matches ? y < 0 || y > m.getSize().y - dy * 2 : x < -dx * 2;
  }

  return <div ref={caja} className="mapa" role="region" aria-label="Mapa de avisos" />;
}

import L from 'leaflet';
import { useEffect, useRef, type RefObject } from 'react';
import { estadoDe } from '../datos/reglas';
import { TIPOS, type Punto, type Reporte, type Zona } from '../datos/tipos';
import { senalHtml } from './Senal';

interface Props {
  reportes: Reporte[];
  ahora: number;
  elegido?: string;
  zona?: Zona;
  /** Punto que se está marcando; si existe, tocar el mapa lo mueve. */
  marca?: Punto;
  /** Aquí se deja el centro de lo que se está viendo. */
  centro: RefObject<Punto>;
  alMarcar: (p: Punto) => void;
  alElegir: (r: Reporte) => void;
}

/** En pantallas anchas el panel tapa la izquierda del mapa: lo que se mira queda al centro de lo que sí se ve. */
const desfase = () => (matchMedia('(max-width: 52rem)').matches ? 0 : 208);

function irA(m: L.Map, p: Punto, zoom: number, animate: boolean) {
  m.setView(m.unproject(m.project(p, zoom).subtract([desfase(), 0]), zoom), zoom, { animate });
}

export function Mapa({ reportes, ahora, elegido, zona, marca, centro, alMarcar, alElegir }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map>(null);
  const capas = useRef<{ avisos: L.LayerGroup; zona: L.LayerGroup; marca: L.LayerGroup }>(null);
  const funciones = useRef({ alMarcar, alElegir });
  useEffect(() => { funciones.current = { alMarcar, alElegir }; });

  useEffect(() => {
    const elemento = caja.current!;
    const m = L.map(elemento, { zoomControl: false });
    irA(m, { lat: -16.508, lng: -68.118 }, 13, false);
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(m);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    m.on('click', (e) => funciones.current.alMarcar({ lat: e.latlng.lat, lng: e.latlng.lng }));
    m.on('moveend', () => { const { lat, lng } = m.containerPointToLatLng(m.getSize().divideBy(2).add([desfase(), 0])); centro.current = { lat, lng }; });
    mapa.current = m;
    capas.current = { zona: L.layerGroup().addTo(m), avisos: L.layerGroup().addTo(m), marca: L.layerGroup().addTo(m) };
    const medidor = new ResizeObserver(() => m.invalidateSize({ animate: false }));
    medidor.observe(elemento);
    return () => { medidor.disconnect(); m.remove(); };
  }, []);

  const firma = JSON.stringify(reportes.map((r) => [r.id, estadoDe(r, ahora), r.id === elegido]));
  useEffect(() => {
    const capa = capas.current!.avisos.clearLayers();
    for (const r of reportes) {
      const nombre = `${TIPOS[r.tipo].nombre}${r.lugar && ` en ${r.lugar}`}`;
      const grande = r.id === elegido;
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
    if (marca && (!m.getBounds().contains(marca) || m.latLngToContainerPoint(marca).x < desfase() * 2)) irA(m, marca, m.getZoom(), false);
  }, [marca?.lat, marca?.lng]);

  // Al abrir un aviso el mapa va hacia él.
  useEffect(() => {
    const r = reportes.find((x) => x.id === elegido);
    if (r) irA(mapa.current!, r.punto, Math.max(mapa.current!.getZoom(), 15), !matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [elegido]);

  return <div ref={caja} className="mapa" role="region" aria-label="Mapa de avisos" />;
}

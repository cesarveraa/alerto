import { TIPOS, type Tipo } from '../../nucleo/tipos.ts';

/** Rombo de señal de tránsito. El color y el borde dicen el nivel. */
export function Senal({ tipo, tamano = 48 }: { tipo: Tipo; tamano?: number }) {
  const { nivel, dibujo } = TIPOS[tipo];
  return (
    <svg className={`senal ${nivel}`} viewBox="0 0 48 48" width={tamano} height={tamano} aria-hidden="true">
      <rect x="8" y="8" width="32" height="32" rx="4" transform="rotate(45 24 24)" />
      <path d={dibujo} transform="translate(12 12)" />
    </svg>
  );
}

/** La misma señal como texto, para los íconos de Leaflet. */
export const senalHtml = (tipo: Tipo, tamano: number) => `<svg class="senal ${TIPOS[tipo].nivel}" viewBox="0 0 48 48" width="${tamano}" height="${tamano}" aria-hidden="true"><rect x="8" y="8" width="32" height="32" rx="4" transform="rotate(45 24 24)"/><path d="${TIPOS[tipo].dibujo}" transform="translate(12 12)"/></svg>`;

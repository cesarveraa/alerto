import { useRef, useState, type PointerEvent, type RefObject } from 'react';

export type Alto = 'bajo' | 'medio' | 'alto';
const ALTOS: Alto[] = ['bajo', 'medio', 'alto'];
/** Qué parte de la pantalla ocupa cada altura. Son las mismas de estilos.css. */
const parte = (a: Alto, total: number) => ({ bajo: 112, medio: total * .5, alto: total - 80 })[a];

/** En el teléfono el panel es una hoja que se arrastra desde su borde. En pantallas anchas esto no hace nada. */
export function useHoja(panel: RefObject<HTMLElement | null>) {
  const [alto, setAlto] = useState<Alto>('medio');
  const desde = useRef<{ y: number; h: number; movio: boolean }>(null);
  const agarre = {
    onPointerDown(e: PointerEvent) {
      desde.current = { y: e.clientY, h: panel.current!.offsetHeight, movio: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent) {
      const d = desde.current;
      if (!d) return;
      const sube = d.y - e.clientY;
      if (Math.abs(sube) > 6) d.movio = true;
      if (d.movio) Object.assign(panel.current!.style, { height: `${Math.max(90, d.h + sube)}px`, transition: 'none' });
    },
    onPointerUp() {
      const d = desde.current;
      desde.current = null;
      const p = panel.current!;
      const h = p.offsetHeight;
      Object.assign(p.style, { height: '', transition: '' });
      if (d?.movio) setAlto([...ALTOS].sort((a, b) => Math.abs(parte(a, innerHeight) - h) - Math.abs(parte(b, innerHeight) - h))[0]);
    },
    onPointerCancel() { desde.current = null; Object.assign(panel.current!.style, { height: '', transition: '' }); },
    /** También sirve tocarlo o usar el teclado. */
    onClick(e: React.MouseEvent) { if (e.detail === 0 || !movido(e)) setAlto((a) => ({ bajo: 'medio', medio: 'alto', alto: 'medio' } as const)[a]); },
  };
  // El navegador manda un «click» al soltar, aunque se haya arrastrado.
  const ultimo = useRef(0);
  function movido(e: React.MouseEvent) { return Math.abs(e.clientY - ultimo.current) > 6; }
  const abajo = agarre.onPointerDown;
  agarre.onPointerDown = (e) => { ultimo.current = e.clientY; abajo(e); };
  return { alto, setAlto, agarre };
}

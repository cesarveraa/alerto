import { FOTO_MAXIMA } from '../../nucleo/foto.ts';

const LADO = 1280;

/** Abre la foto derecha y achicada, lista para tapar y mandar. */
export async function abrirFoto(archivo: File): Promise<HTMLCanvasElement> {
  let imagen: ImageBitmap;
  try { imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { throw new Error('No pudimos abrir esa foto. Prueba con otra.'); }
  const escala = Math.min(1, LADO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  return lienzo;
}

/** Cambia un cuadro por un solo color: lo de abajo no se puede recuperar. `x` e `y` van de 0 a 1. */
export function tapar(lienzo: HTMLCanvasElement, x: number, y: number) {
  const c = lienzo.getContext('2d')!;
  const lado = Math.round(Math.max(lienzo.width, lienzo.height) * .1);
  c.fillStyle = '#0c0f12';
  c.fillRect(x * lienzo.width - lado / 2, y * lienzo.height - lado / 2, lado, lado);
}

/** El JPEG en base64, con la calidad que haga falta para que entre. */
export function comoTexto(lienzo: HTMLCanvasElement): string {
  for (const calidad of [.8, .6, .4]) {
    const texto = lienzo.toDataURL('image/jpeg', calidad).split(',')[1];
    if (texto.length <= FOTO_MAXIMA) return texto;
  }
  throw new Error('La foto es muy pesada. Prueba con otra.');
}

/** Unos 450 KB. La página achica las fotos antes de mandarlas. */
export const FOTO_MAXIMA = 600_000;
/** Cuántas puede llevar una publicación. */
export const FOTOS = 4;

/**
 * Revisa que sea un JPEG y le quita los datos escondidos (lugar, teléfono, fecha exacta).
 * Recibe y devuelve base64; sin resultado, no es una foto que sirva.
 */
export function limpiarFoto(base64: string): string | undefined {
  if (base64.length > FOTO_MAXIMA || !/^[A-Za-z0-9+/]+=*$/.test(base64)) return undefined;
  let letras: string;
  try { letras = atob(base64); } catch { return undefined; }
  if (!letras.startsWith('\xff\xd8\xff')) return undefined;
  const partes = ['\xff\xd8'];
  for (let i = 2; i + 4 <= letras.length;) {
    if (letras[i] !== '\xff') return undefined;
    const marca = letras.charCodeAt(i + 1);
    // Desde aquí empieza la imagen misma.
    if (marca === 0xda) return btoa(partes.join('') + letras.slice(i));
    const fin = i + 2 + letras.charCodeAt(i + 2) * 256 + letras.charCodeAt(i + 3);
    // E1 a ED, EF y FE guardan datos sobre la foto; E0 y EE hacen falta para verla bien.
    const deMas = (marca > 0xe0 && marca <= 0xef && marca !== 0xee) || marca === 0xfe;
    if (!deMas) partes.push(letras.slice(i, fin));
    i = fin;
  }
  return undefined;
}

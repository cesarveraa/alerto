import type { Evento, Pedido, Respuesta } from '../../nucleo/api.ts';

/** En la demostración no hay servidor: las mismas reglas corren aquí, con avisos inventados. */
export const DEMO = import.meta.env.MODE === 'demo';
/** La web pide a su propio sitio; la app del teléfono necesita saber a dónde. */
export const SERVIDOR = (import.meta.env.VITE_SERVIDOR ?? '').replace(/\/$/, '');
const LLAVE = 'alerto-llave';

export const direccionDeFoto = (id: string, n: number) => `${SERVIDOR || '.'}/api/avisos/${id}/foto/${n}`;
/** Sin llave, este teléfono todavía no publicó ni votó nada. */
export const suLlave = () => localStorage.getItem(LLAVE) ?? undefined;

export class SinRed extends Error {}

async function alServidor({ metodo, ruta, cuerpo, llave }: Pedido): Promise<Respuesta> {
  let r: Response;
  try {
    r = await fetch(`${SERVIDOR || '.'}/api${ruta}`, {
      method: metodo, headers: { 'Content-Type': 'application/json', ...(llave && { Authorization: `Bearer ${llave}` }) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new SinRed('No hay conexión. Revisa tu internet y prueba de nuevo.');
  }
  return { estado: r.status, datos: r.status === 204 ? undefined : await r.json().catch(() => undefined) };
}

const demo = DEMO ? import('./demo.ts') : undefined;
const atender = async (p: Pedido) => (demo ? (await demo).atenderAqui(p) : alServidor(p));

function revisar<T>({ estado, datos }: Respuesta): T {
  if (estado >= 400) throw new Error((datos as { error?: string } | undefined)?.error ?? 'Algo falló. Prueba de nuevo.');
  return datos as T;
}

export const conClave = async <T>(clave: string, metodo: string, ruta: string, cuerpo?: unknown) => revisar<T>(await atender({ metodo, ruta, cuerpo, llave: clave }));

export const mirar = async <T>(ruta: string) => revisar<T>(await atender({ metodo: 'GET', ruta, llave: suLlave() }));

async function pedirLlave(): Promise<string> {
  const { llave } = revisar<{ llave: string }>(await atender({ metodo: 'POST', ruta: '/vecinos' }));
  localStorage.setItem(LLAVE, llave);
  return llave;
}

/** Para avisar o votar hace falta una llave. Se pide recién la primera vez, y otra si el servidor ya no la conoce. */
export async function participar<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const llave = suLlave() ?? await pedirLlave();
  const r = await atender({ metodo, ruta, cuerpo, llave });
  return revisar<T>(r.estado === 401 ? await atender({ metodo, ruta, cuerpo, llave: await pedirLlave() }) : r);
}

/** Se queda escuchando los cambios. Si se corta, el navegador vuelve a conectarse solo. */
export function escuchar({ alAbrir, alLlegar, alCortar }: { alAbrir: () => void; alLlegar: (e: Evento) => void; alCortar: () => void }) {
  if (demo) { alAbrir(); return; }
  const abrir = () => {
    const vivo = new EventSource(`${SERVIDOR || '.'}/api/vivo`);
    vivo.onopen = alAbrir;
    vivo.onmessage = (e) => alLlegar(JSON.parse(e.data) as Evento);
    vivo.onerror = () => {
      alCortar();
      if (vivo.readyState === EventSource.CLOSED) setTimeout(abrir, 10_000);
    };
  };
  abrir();
}

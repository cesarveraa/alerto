/**
 * Corre en el teléfono con Alerto cerrado, cada quince minutos o cuando Android lo permita.
 * Baja la lista de avisos, la misma para todos, y busca aquí los que caen en tu zona.
 */
import { dentroDe, estadoDe, numeroDe } from '../nucleo/reglas.ts';
import { TIPOS, type Aviso, type Zona } from '../nucleo/tipos.ts';

type Manejador = (resolver: () => void, rechazar: (e: unknown) => void, datos: { servidor: string; zona: Zona | null; vistos: string[] }) => void;
declare const addEventListener: (evento: string, f: Manejador) => void;
declare const CapacitorKV: { set(k: string, v: string): void; get(k: string): { value: string } | null; remove(k: string): void };
declare const CapacitorNotifications: { schedule(n: { id: number; title: string; body: string; smallIcon: string; autoCancel: boolean; actionTypeId: string }[]): void };

addEventListener('anotar', (resolver, rechazar, { servidor, zona, vistos }) => {
  try {
    if (zona && servidor) CapacitorKV.set('alerto', JSON.stringify({ servidor, zona, vistos }));
    else CapacitorKV.remove('alerto');
    resolver();
  } catch (e) { rechazar(e); }
});

async function revisar() {
  const guardado = CapacitorKV.get('alerto')?.value;
  if (!guardado) return;
  const { servidor, zona, vistos } = JSON.parse(guardado) as { servidor: string; zona: Zona; vistos: string[] };
  const { avisos, ahora } = await (await fetch(`${servidor}/api/avisos`)).json() as { avisos: Aviso[]; ahora: number };
  const nuevos = avisos.filter((a) => !vistos.includes(a.id) && dentroDe(a.punto, zona) && estadoDe(a, ahora) !== 'terminado');
  CapacitorKV.set('alerto', JSON.stringify({ servidor, zona, vistos: avisos.map((a) => a.id) }));
  if (nuevos.length) CapacitorNotifications.schedule(nuevos.slice(0, 5).map((a) => ({ id: numeroDe(a.id), title: `${TIPOS[a.tipo].nombre} en tu zona`, body: a.texto, smallIcon: 'ic_notificacion', autoCancel: true, actionTypeId: 'abrir' })));
}

addEventListener('revisar', (resolver, rechazar) => { revisar().then(resolver, rechazar); });

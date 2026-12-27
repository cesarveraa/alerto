/**
 * Corre en el teléfono con Alerto cerrado, cada quince minutos o cuando Android lo permita.
 * Baja la lista de avisos, la misma para todos, y busca aquí los que caen en tu zona. Después
 * pregunta si alguien hizo algo en tus publicaciones.
 */
import { contarNovedad, dentroDe, estadoDe, numeroDe } from '../nucleo/reglas.ts';
import { TIPOS, type Aviso, type Novedad, type Zona } from '../nucleo/tipos.ts';

interface Anotado { servidor: string; zona: Zona | null; vistos: string[]; llave: string | null; miradas: number }
type Manejador = (resolver: () => void, rechazar: (e: unknown) => void, datos: Anotado) => void;
declare const addEventListener: (evento: string, f: Manejador) => void;
declare const CapacitorKV: { set(k: string, v: string): void; get(k: string): { value: string } | null; remove(k: string): void };
declare const CapacitorNotifications: { schedule(n: { id: number; title: string; body: string; smallIcon: string; autoCancel: boolean; actionTypeId: string }[]): void };

addEventListener('anotar', (resolver, rechazar, { servidor, zona, vistos, llave, miradas }) => {
  try {
    if (servidor && (zona || llave)) CapacitorKV.set('alerto', JSON.stringify({ servidor, zona, vistos, llave, miradas }));
    else CapacitorKV.remove('alerto');
    resolver();
  } catch (e) { rechazar(e); }
});

const notificacion = (id: string, title: string, body: string) => ({ id: numeroDe(id), title, body, smallIcon: 'ic_notificacion', autoCancel: true, actionTypeId: 'abrir' });

async function revisar() {
  const guardado = CapacitorKV.get('alerto')?.value;
  if (!guardado) return;
  const { servidor, zona, vistos, llave, miradas = 0 } = JSON.parse(guardado) as Anotado;
  const { avisos, ahora } = await (await fetch(`${servidor}/api/avisos`)).json() as { avisos: Aviso[]; ahora: number };
  const nuevos = zona ? avisos.filter((a) => !vistos.includes(a.id) && dentroDe(a.punto, zona) && estadoDe(a, ahora) !== 'terminado') : [];
  const { novedades = [] } = llave ? await (await fetch(`${servidor}/api/novedades`, { headers: { Authorization: `Bearer ${llave}` } })).json() as { novedades?: Novedad[] } : {};
  // Vienen de la más nueva a la más vieja: de cada publicación se cuenta solo la última.
  const mias = novedades.filter((n, i) => n.momento > miradas && novedades.findIndex((x) => x.aviso === n.aviso) === i);
  CapacitorKV.set('alerto', JSON.stringify({ servidor, zona, vistos: avisos.map((a) => a.id), llave, miradas: Math.max(miradas, novedades[0]?.momento ?? 0) }));
  const lista = [
    ...nuevos.slice(0, 5).map((a) => notificacion(a.id, `${TIPOS[a.tipo].nombre} en tu zona`, a.texto)),
    ...mias.slice(0, 5).map((n) => notificacion(n.aviso, contarNovedad(n), n.texto ?? avisos.find((a) => a.id === n.aviso)?.texto ?? '')),
  ];
  if (lista.length) CapacitorNotifications.schedule(lista);
}

addEventListener('revisar', (resolver, rechazar) => { revisar().then(resolver, rechazar); });

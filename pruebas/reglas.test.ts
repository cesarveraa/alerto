import { describe, expect, it } from 'vitest';
import { enMemoria } from '../nucleo/almacen.ts';
import { crearEjemplos } from '../nucleo/ejemplos.ts';
import { barrioDe, buscarIgual, enLaCiudad, enMetros, estadoDe, haceCuanto, metros, ordenar, seMuestra } from '../nucleo/reglas.ts';
import type { Aviso } from '../nucleo/tipos.ts';

const AHORA = Date.UTC(2026, 11, 25, 18), HORA = 3_600_000;
const base: Aviso = { id: 'a', tipo: 'choque', punto: { lat: -16.5, lng: -68.13 }, lugar: '', texto: '', creado: AHORA, visto: AHORA, sigue: 0, termino: 0, cerrado: false, foto: false, comentarios: 0 };
const con = (c: Partial<Aviso>): Aviso => ({ ...base, ...c });
const estado = (c: Partial<Aviso>) => estadoDe(con(c), AHORA);

describe('estado de un aviso', () => {
  it('necesita tres vecinos para quedar confirmado', () => {
    expect([0, 2, 3].map((sigue) => estado({ sigue }))).toEqual(['nuevo', 'nuevo', 'confirmado']);
  });
  it('termina cuando más vecinos dicen que ya pasó', () => {
    expect(estado({ sigue: 5, termino: 3 })).toBe('confirmado');
    expect(estado({ sigue: 5, termino: 6 })).toBe('terminado');
    expect(estado({ sigue: 4, termino: 4 })).toBe('nuevo');
    expect(estado({ termino: 2 })).toBe('nuevo');
  });
  it('lo puede cerrar quien avisó', () => {
    expect(estado({ sigue: 9, cerrado: true })).toBe('terminado');
  });
  it('vence si nadie lo confirma, según su tipo', () => {
    expect(estado({ sigue: 9, visto: AHORA - 3 * HORA })).toBe('terminado');
    expect(estado({ sigue: 9, creado: AHORA - 9 * HORA, visto: AHORA - 2 * HORA })).toBe('confirmado');
    expect(estado({ tipo: 'calle', visto: AHORA - 24 * HORA })).toBe('nuevo');
  });
});

describe('avisos repetidos', () => {
  const cerca = { lat: -16.501, lng: -68.13 };
  it('encuentra el mismo tipo cerca y prefiere el más próximo', () => {
    const lejano = con({ id: 'b', punto: { lat: -16.4995, lng: -68.13 } });
    expect(buscarIgual('choque', cerca, [lejano, base], AHORA)?.id).toBe('a');
  });
  it('ignora otro tipo, lo terminado y lo que está lejos', () => {
    expect(buscarIgual('robo', cerca, [base], AHORA)).toBeUndefined();
    expect(buscarIgual('choque', cerca, [con({ termino: 4 })], AHORA)).toBeUndefined();
    expect(buscarIgual('choque', { lat: -16.51, lng: -68.13 }, [base], AHORA)).toBeUndefined();
  });
});

describe('orden, distancia y tiempo', () => {
  it('pone primero tu zona y después lo más grave', () => {
    const luz = con({ id: 'luz', tipo: 'luz' }), lejos = con({ id: 'lejos', punto: { lat: -16.55, lng: -68.08 } });
    expect(ordenar([lejos, luz, base], { centro: base.punto, radio: 600 }).map((r) => r.id)).toEqual(['a', 'luz', 'lejos']);
    expect(ordenar([luz, lejos]).map((r) => r.id)).toEqual(['lejos', 'luz']);
  });
  it('mide y escribe distancias', () => {
    expect(metros({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111_195, -1);
    expect([3, 214, 1260].map(enMetros)).toEqual(['10 m', '210 m', '1,3 km']);
  });
  it('dice hace cuánto', () => {
    expect([0, 59, 60, 1439, 1500, 2900].map((m) => haceCuanto(AHORA - m * 60_000, AHORA))).toEqual(['ahora mismo', 'hace 59 min', 'hace 1 h', 'hace 23 h', 'ayer', 'hace 2 días']);
  });
  it('nombra el barrio más cercano y conoce los bordes de la ciudad', () => {
    expect([barrioDe({ lat: -16.5115, lng: -68.129 }), barrioDe({ lat: -16.62, lng: -68.05 })]).toEqual(['Sopocachi', '']);
    expect([enLaCiudad({ lat: -16.49, lng: -68.2 }), enLaCiudad({ lat: -17.39, lng: -66.16 })]).toEqual([true, false]);
  });
  it('lo que terminó se puede ver un día más', () => {
    expect([26, 28].map((h) => seMuestra(con({ visto: AHORA - h * HORA }), AHORA))).toEqual([true, false]);
  });
  it('los ejemplos muestran los tres estados', async () => {
    expect(new Set((await enMemoria(crearEjemplos(AHORA)).avisos(0)).map((r) => estadoDe(r, AHORA)))).toEqual(new Set(['nuevo', 'confirmado', 'terminado']));
  });
});

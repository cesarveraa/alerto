// Recorre Alerto en Chrome con dos vecinos a la vez. Uso: node pruebas/navegador.mjs http://localhost:3002
// Hace falta Chrome, y el servidor corriendo con los ejemplos y con CLAVE_MODERACION=solo-para-pruebas.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:3002';
const navegador = await chromium.launch({ channel: 'chrome' });
const errores = [];

async function abrir(opciones) {
  const p = await (await navegador.newContext({ locale: 'es-BO', geolocation: { latitude: -16.5241, longitude: -68.1127 }, permissions: ['geolocation'], ...opciones })).newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errores.push(e.message));
  // Sin bajar el mapa: la prueba no carga el servidor de OpenStreetMap.
  await p.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await p.goto(url);
  await p.locator('.publicacion').first().waitFor();
  return p;
}
const paso = async (nombre, tarea) => { await tarea(); console.log(`bien: ${nombre}`); };
const boton = (p, name) => p.getByRole('button', { name });
const texto = `Dos autos en la esquina ${Date.now()}`;
const fila = (p) => p.locator('.publicacion', { hasText: texto });

try {
  const [ana, beto] = await Promise.all([abrir({ viewport: { width: 1360, height: 850 } }), abrir({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })]);

  await paso('Beto marca su zona donde está', async () => {
    await boton(beto, 'Marcar mi zona').click();
    await boton(beto, 'Usar mi ubicación').click();
    await boton(beto, 'Usar esta zona').click();
    await beto.getByText('En tu zona, a 600 m').waitFor();
  });

  await paso('Ana avisa y a Beto le llega en vivo', async () => {
    await boton(ana, 'Avisar algo').click();
    await ana.locator('.tipos').getByRole('button', { name: 'Choque' }).click();
    await boton(ana, 'Usar mi ubicación').click();
    await ana.locator('textarea').fill(texto);
    // Una foto de prueba, con una esquina tapada.
    await ana.locator('input[type=file]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: await ana.screenshot() });
    await ana.locator('canvas').click({ position: { x: 30, y: 30 } });
    await boton(ana, /Avisar a los vecinos|Es otra cosa, avisar/).click();
    await ana.getByText('Este aviso es tuyo').waitFor();
    await beto.getByText('Nuevo en tu zona: choque').waitFor();
    await boton(beto, 'Ver', { exact: true }).first().waitFor();
    await fila(beto).locator('.foto img').waitFor();
    await fila(beto).locator('.abrir').click();
  });

  await paso('Beto confirma y Ana lo ve; repetir el voto lo quita', async () => {
    await boton(beto, 'Sigue').click();
    await ana.getByRole('img', { name: '1 dicen que sigue y 0 que ya terminó' }).waitFor();
    await boton(beto, 'Sigue 1').click();
    await boton(beto, 'Sigue 0').waitFor();
  });

  await paso('conversan en la publicación', async () => {
    await beto.getByLabel('Tu comentario').fill('Ya llegó el tránsito');
    await beto.getByRole('button', { name: 'Comentar', exact: true }).click();
    await ana.locator('.comentarios li', { hasText: 'Ya llegó el tránsito' }).getByText('Vecino 1').waitFor();
    await ana.getByLabel('Tu comentario').fill('Siguen esperando la grúa');
    await ana.getByRole('button', { name: 'Comentar', exact: true }).click();
    await beto.locator('.comentarios li.autor', { hasText: 'Siguen esperando la grúa' }).waitFor();
    await beto.locator('.comentarios').getByRole('button', { name: 'Borrar' }).click();
    await ana.getByText('Ya llegó el tránsito').waitFor({ state: 'detached' });
  });

  await paso('el mapa señala la publicación que se está leyendo en el muro', async () => {
    await boton(beto, 'Volver').click();
    await beto.locator('.cuerpo').evaluate((c) => { c.scrollTop = c.querySelectorAll('.publicacion')[2].offsetTop - 60; });
    await beto.locator('.publicacion.mirando').waitFor();
    assert.equal(await beto.locator('.marca-aviso.elegida').count(), 1);
    await beto.locator('.cuerpo').evaluate((c) => { c.scrollTop = 0; });
    await fila(beto).locator('.abrir').click();
  });

  await paso('avisar lo mismo muy cerca propone confirmarlo', async () => {
    await boton(beto, 'Volver').click();
    await boton(beto, 'Avisar algo').click();
    await beto.locator('.tipos').getByRole('button', { name: 'Choque' }).click();
    await boton(beto, 'Usar mi ubicación').click();
    await boton(beto, 'Es lo mismo, sigue').click();
    await beto.getByText('Gracias por confirmarlo').waitFor();
    await boton(beto, 'Sigue 1').waitFor();
  });

  await paso('una denuncia llega a moderación y se resuelve', async () => {
    await boton(beto, 'Denunciar este aviso').click();
    await beto.locator('dialog[open] .boton').first().click();
    await beto.getByText('Lo vamos a revisar').waitFor();
    const mod = await abrir({ viewport: { width: 1000, height: 800 } });
    await mod.goto(`${url}/#moderar`);
    await mod.reload();
    await mod.getByLabel('Clave').fill('una-clave-equivocada');
    await boton(mod, 'Entrar').click();
    await mod.getByRole('alert').waitFor();
    await mod.getByLabel('Clave').fill('solo-para-pruebas');
    await boton(mod, 'Entrar').click();
    await mod.locator('.denunciados li', { hasText: texto }).getByRole('button', { name: 'Borrarlo' }).click();
    await fila(beto).waitFor({ state: 'detached' });
    await ana.getByText('Este aviso ya no está').waitFor();
  });

  await paso('el panel del teléfono se arrastra y nada se sale de la pantalla', async () => {
    const panel = beto.locator('.panel');
    const { x, width } = await beto.locator('.agarre').boundingBox();
    const y = (await beto.locator('.agarre').boundingBox()).y + 14;
    await beto.mouse.move(x + width / 2, y);
    await beto.mouse.down();
    await beto.mouse.move(x + width / 2, y + 320, { steps: 6 });
    await beto.mouse.up();
    assert.match(await panel.getAttribute('class'), /bajo/);
    await beto.locator('.agarre').click();
    assert.match(await panel.getAttribute('class'), /medio/);
    assert.equal(await beto.evaluate(() => document.documentElement.scrollWidth), 360);
  });

  assert.deepEqual(errores, []);
  console.log('Todo bien.');
} finally {
  await navegador.close();
}

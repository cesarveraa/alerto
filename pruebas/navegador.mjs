// Recorre Alerto en Chrome con dos vecinos a la vez. Uso: node pruebas/navegador.mjs http://localhost:3002
// Hace falta Chrome, y el servidor corriendo con los ejemplos y con CLAVE_MODERACION=solo-para-pruebas.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:3002';
const navegador = await chromium.launch({ channel: 'chrome' });
const errores = [];

async function abrir(opciones, donde = url) {
  const p = await (await navegador.newContext({ locale: 'es-BO', geolocation: { latitude: -16.5241, longitude: -68.1127 }, permissions: ['geolocation'], ...opciones })).newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errores.push(e.message));
  // Sin bajar el mapa: la prueba no carga el servidor de OpenStreetMap.
  await p.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await p.goto(donde);
  await p.locator('.marca-aviso').first().waitFor();
  return p;
}
const paso = async (nombre, tarea) => { await tarea(); console.log(`bien: ${nombre}`); };
const pestana = (p, name) => p.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name }).click();
const boton = (p, name) => p.getByRole('button', { name });
const texto = `Dos autos en la esquina ${Date.now()}`;
const fila = (p) => p.locator('.publicacion', { hasText: texto });

try {
  const [ana, beto] = await Promise.all([abrir({ viewport: { width: 1360, height: 850 } }), abrir({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })]);

  await paso('en el teléfono se empieza en el mapa, con las pestañas abajo', async () => {
    assert.equal(await beto.locator('.panel').isVisible(), false);
    await boton(beto, 'Ir a mi ubicación').click();
    await beto.locator('.leaflet-interactive, path').first().waitFor({ state: 'attached' });
    await pestana(beto, 'Muro');
    await beto.locator('.publicacion').first().waitFor();
    assert.equal(await ana.getByRole('button', { name: 'Mapa', exact: true }).count(), 0);
    await ana.locator('.publicacion').first().waitFor();
  });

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
    // Tres fotos de prueba: se tapa una esquina de la primera y se quita la última.
    const foto = { name: 'foto.png', mimeType: 'image/png', buffer: await ana.screenshot() };
    await ana.locator('input[type=file]').setInputFiles([foto, foto, foto]);
    await ana.locator('canvas').first().click({ position: { x: 100, y: 140 } });
    await ana.getByRole('button', { name: 'Quitar esta foto' }).last().click();
    assert.equal(await ana.locator('canvas').count(), 2);
    await boton(ana, /Avisar a los vecinos|Es otra cosa, avisar/).click();
    await ana.getByText('Este aviso es tuyo').waitFor();
    await beto.getByText('Nuevo en tu zona: choque').waitFor();
    await boton(beto, 'Ver', { exact: true }).first().waitFor();
    await fila(beto).locator('.foto img').first().waitFor();
    assert.equal(await fila(beto).locator('.foto').count(), 2);
    await fila(beto).locator('.tira').evaluate((t) => { t.scrollLeft = t.clientWidth; });
    await fila(beto).locator('.puntos span:nth-child(2).este').waitFor();
    await fila(beto).locator('.abrir').click();
  });

  await paso('en el teléfono la publicación ocupa toda la pantalla, con la caja para comentar siempre abajo', async () => {
    await beto.waitForFunction(() => Math.round(document.querySelector('.panel').getBoundingClientRect().height) === innerHeight);
    assert.equal(await boton(beto, 'Emergencia').isVisible(), false);
    const caja = beto.locator('.escribir');
    const antes = await caja.boundingBox();
    assert.equal(Math.round(antes.y + antes.height), 740);
    await beto.locator('.propia .cuerpo').evaluate((c) => { c.scrollTop = 300; });
    assert.deepEqual(await caja.boundingBox(), antes);
    const encimados = (p) => p.locator('.detalle').evaluate((d) => [...d.children].filter((e, i, t) => i && e.getClientRects().length && e.getBoundingClientRect().top < t[i - 1].getBoundingClientRect().bottom - 1).map((e) => e.className || e.tagName));
    for (const p of [ana, beto]) { await p.locator('.detalle .foto img').first().waitFor(); assert.deepEqual(await encimados(p), []); }
    // En la computadora queda al costado, con el mapa a la vista.
    assert.ok((await ana.locator('.panel').boundingBox()).width < 500);
    assert.equal(await boton(ana, 'Emergencia').isVisible(), true);
  });

  await paso('cada publicación tiene su enlace, y el «atrás» del navegador vuelve al muro', async () => {
    const enlace = beto.url();
    assert.match(enlace, /#aviso=[\w-]+$/);
    const caro = await abrir({ viewport: { width: 1000, height: 800 } }, enlace);
    await caro.locator('.propia .texto', { hasText: texto }).waitFor();
    await boton(caro, 'Volver').click();
    await caro.locator('.publicacion').first().waitFor();
    assert.equal(new URL(caro.url()).hash, '');
    await caro.goto(`${url}/#aviso=no-existe`);
    await caro.getByText('Este aviso ya no está').waitFor();
    await caro.context().close();
    await beto.goBack();
    await fila(beto).waitFor();
    assert.equal(new URL(beto.url()).hash, '');
    await fila(beto).locator('.abrir').click();
    await boton(beto, 'Ver en el mapa').click();
    await beto.locator('.marca-aviso.elegida').waitFor();
    assert.equal(await beto.locator('.panel').isVisible(), false);
    await pestana(beto, 'Muro');
    await fila(beto).locator('.abrir').click();
  });

  await paso('compartir copia el enlace donde no hay ventana para compartir', async () => {
    await ana.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copiado = t; } }, configurable: true }); });
    await boton(ana, 'Compartir').click();
    await ana.getByText('Enlace copiado').waitFor();
    assert.equal(await ana.evaluate(() => window.copiado.endsWith(location.href)), true);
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

  await paso('a Ana le llegan las novedades de lo suyo, y a Beto no', async () => {
    await boton(ana, 'Volver').click();
    await boton(beto, 'Sigue 0').click();
    await ana.getByText('1 vecino dice que sigue.').waitFor();
    await ana.getByRole('button', { name: /Novedades, 1 sin mirar/ }).click();
    await ana.locator('.novedades .nueva', { hasText: '1 vecino dice que sigue' }).waitFor();
    assert.equal(await ana.locator('.cuantas').count(), 0);
    await ana.locator('.novedades button').first().click();
    await ana.locator('.propia .texto', { hasText: texto }).waitFor();
    await boton(ana, 'Volver').click();
    await ana.locator('.novedades').waitFor();
    await ana.locator('.novedades button').first().click();
    await boton(beto, 'Sigue 1').click();
    await boton(beto, 'Volver').click();
    await pestana(beto, 'Novedades');
    await beto.getByText('Cuando un vecino comente').waitFor();
    await pestana(beto, 'Muro');
    await fila(beto).locator('.abrir').click();
  });

  await paso('una emergencia médica pide llamar primero y no lleva fotos', async () => {
    await boton(beto, 'Volver').click();
    await boton(beto, 'Avisar algo').click();
    await boton(beto, 'Emergencia médica').click();
    assert.equal(await beto.getByRole('link', { name: /Primero llama: Ambulancia/ }).getAttribute('href'), 'tel:165');
    assert.equal(await beto.locator('input[type=file]').count(), 0);
    await boton(beto, 'Volver').click();
    await boton(beto, 'Volver').click();
    await fila(beto).locator('.abrir').click();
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
    assert.equal(await beto.evaluate(() => document.documentElement.scrollWidth), 360);
    await boton(beto, 'Cambiar mi zona').click();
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

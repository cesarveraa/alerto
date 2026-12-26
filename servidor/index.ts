import { crearApp } from './app.ts';
import * as config from './config.ts';
import { conectar } from './postgres.ts';

const { almacen, cerrar } = await conectar(config.base);
const app = crearApp({ almacen, pagina: 'dist', claveModeracion: config.claveModeracion, https: config.https, intermedios: config.intermedios });
app.http.listen(config.puerto, () => {
  console.log(`Alerto en http://localhost:${config.puerto}`);
  if (!config.claveModeracion) console.log('Sin CLAVE_MODERACION nadie puede moderar.');
});

for (const senal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(senal, async () => {
    await app.cerrar();
    await cerrar();
    process.exit(0);
  });
}

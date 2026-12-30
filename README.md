# Alerto

Una app para saber qué pasa en tu zona: choques, bloqueos, incendios, cortes de luz y más. Cada aviso es una publicación con su lugar en el mapa: los vecinos la confirman, comentan cómo va, y vence sola. Tiene app de Android, versión web y servidor.

| El mapa | El muro | Una publicación | Novedades | Avisar algo |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/app-mapa.png" alt="Mapa de avisos en el teléfono" width="170"> | <img src="docs/app-muro.png" alt="Publicación con dos fotos en el muro" width="170"> | <img src="docs/app-aviso.png" alt="Una publicación en su propia pantalla, con fotos y votos" width="170"> | <img src="docs/app-novedades.png" alt="Lo que los vecinos comentaron y confirmaron" width="170"> | <img src="docs/app-avisar.png" alt="Elegir qué está pasando" width="170"> |

**[Descargar la app de demostración para Android](https://cesarveraa.github.io/alerto/alerto.apk)** o **[abrirla en el navegador](https://cesarveraa.github.io/alerto/)**. Las dos traen avisos inventados en calles de La Paz y funcionan sin servidor.

> Alerto no llama a nadie. En una emergencia, en La Paz: Policía **110**, Bomberos **119**, Ambulancia **165**.

## Qué se puede hacer

- **Avisar algo** en tres pasos: qué es, dónde y un detalle, con hasta cuatro fotos si quieres. El lugar se toca en el mapa o se toma de tu ubicación.
- **Pasar del mapa al muro.** En el teléfono son dos pestañas; en la computadora van juntos, y al recorrer el muro el mapa agranda la señal de lo que lees. Tocar una señal abre su publicación.
- **Abrir cada publicación en su propia pantalla**, con los comentarios debajo y la caja para escribir siempre a mano. «Ver en el mapa» te lleva a su señal.
- **Compartir una publicación** con su enlace, que se abre en la versión web.
- **Enterarte de lo tuyo.** En «Novedades» ves qué comentaron y cuántos confirmaron lo que publicaste, sin nombres.
- **Comentar** cómo va: si ya llegó la grúa, por dónde desviarse.
- **Decir si sigue o si ya terminó.** Un aviso queda confirmado con tres vecinos, y los votos se ven en vivo.
- **No repetir.** Si ya hay un aviso igual a menos de 250 metros, te propone confirmarlo en vez de crear otro.
- **Marcar tu zona** para ver primero lo cercano y recibir una notificación cuando pase algo. También te avisa si comentan o confirman lo tuyo, aunque la app esté cerrada.
- **Filtrar** por peligro, cuidado o servicios.
- **Ver lo último que llegó** cuando no hay internet.
- **Denunciar un aviso o un comentario.** Con tres denuncias se esconde hasta que alguien lo revise.

## Cuánto dura un aviso

Un aviso sale del mapa cuando lo cierra quien avisó, cuando la mayoría dice que ya terminó, con al menos tres personas, o cuando pasa su tiempo sin que nadie lo confirme. Cada confirmación reinicia la cuenta.

| Tipo | Horas |
| --- | ---: |
| Emergencia médica | 2 |
| Robo, choque | 3 |
| Incendio, inundación, corte de luz | 6 |
| Bloqueo o marcha | 8 |
| Corte de agua | 12 |
| Deslizamiento | 24 |
| Calle dañada | 72 |

Estos tiempos los elegimos nosotros, no salen de datos reales. Las reglas están en [`nucleo/reglas.ts`](nucleo/reglas.ts).

## Cuidar a las personas

- **No hay cuentas.** El servidor le da a cada teléfono una clave al azar y no pide nombre, correo ni número.
- **Tu zona no sale del teléfono.** La app baja la lista completa de avisos y busca ahí los que te tocan.
- **Las fotos salen sin datos escondidos**, como el lugar o el modelo del teléfono, y antes de publicarlas puedes tapar caras y placas con un toque. En una emergencia médica no se aceptan fotos.
- **En los comentarios no hay nombres:** dicen «Quien avisó», «Vecino 1», «Vecino 2».
- **La ubicación se lee solo cuando tocas el botón**, y el lugar de un aviso se guarda con unos diez metros de margen.
- **Se cuenta qué pasa, no quién fue.** La app pide no escribir nombres, placas ni señas de personas. Lo que nadie confirmó lleva un borde cortado y dice «sin confirmar».
- **Hay límites:** cinco avisos y veinte comentarios por hora desde cada teléfono, y nadie vota su propio aviso.

## Versión web

La misma app, para la computadora. En una pantalla ancha, el muro y las novedades quedan al costado del mapa.

![El muro y el mapa en la computadora](docs/web.png)

## Cómo está hecho

| Carpeta | Qué tiene |
| --- | --- |
| `nucleo/` | Las reglas y la API, sin depender de dónde corren |
| `servidor/` | Express y PostgreSQL, que también guarda las fotos. Los cambios llegan en vivo con eventos del servidor (SSE) |
| `src/` | La interfaz, con React y Leaflet |
| `android/` | La app, con Capacitor: ubicación, cámara, botón de atrás y notificaciones |
| `pruebas/` | Las mismas pruebas en memoria y en PostgreSQL, y un recorrido con dos vecinos en Chrome |

En la demostración, las reglas de `nucleo/` corren dentro del navegador o del teléfono, en lugar del servidor. El mapa es de [OpenStreetMap](https://www.openstreetmap.org/copyright). No hace falta ninguna clave de terceros. Las fotos de los ejemplos no son de La Paz; sus autores y licencias están en [`public/ejemplos/CREDITOS.md`](public/ejemplos/CREDITOS.md).

## Correrlo en tu computadora

Con Docker:

```bash
git clone https://github.com/cesarveraa/alerto.git
cd alerto
CLAVE_MODERACION=una-clave-larga docker compose up -d --build
docker compose exec alerto node servidor/ejemplos.ts   # opcional: avisos inventados
```

Queda en <http://localhost:3002>. Lo denunciado se revisa en <http://localhost:3002/#moderar> con esa clave.

Para cambiar el código, con Node.js 24:

```bash
npm install
docker compose up -d base   # solo PostgreSQL
npm run servidor            # en una terminal
npm run dev                 # en otra
```

`npm run demo` abre la demostración, sin servidor ni base de datos. `npm test` corre las pruebas; con `BASE_PRUEBAS=postgres://…` también corren en PostgreSQL.

## Compilar la app

Hace falta Java 21 y el SDK de Android.

```bash
npm run android:demo                                      # la demostración
VITE_SERVIDOR=https://tu-servidor.com npm run android     # conectada a tu servidor
cd android && ./gradlew :app:assembleDebug
```

El archivo queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

Para probarla con el servidor de tu computadora, compila con `VITE_SERVIDOR=http://localhost:3002` y, con el teléfono conectado, corre `adb reverse tcp:3002 tcp:3002`.

## Historia

Alerto nació de [Husmow](https://github.com/cesarveraa/husmow), nuestra red para encontrar mascotas perdidas. Un docente la vio y propuso llevarla a una incubadora de ideas de la universidad; ahí la idea creció, de avisar por una mascota a avisar por todo lo que pasa en el barrio.

La primera app se hizo en Flutter, a principios de 2024: tenía el mapa, el muro y una pantalla para cada publicación. Otra versión, del mismo año, usaba datos de la NASA para estimar el riesgo de sequías, inundaciones e incendios.

Esta versión retoma los avisos entre vecinos y el diseño de aquella primera app, en negro y rojo, con código nuevo.

## Límites

- No hay un servidor público: la app y la página de demostración guardan todo en tu aparato.
- Con la app cerrada, Android revisa la zona y tus publicaciones cada quince minutos o más, según el ahorro de batería. No sirve para enterarse al instante.
- En la demostración, lo que publicas no sale de tu aparato, así que se comparte el texto, sin enlace. Uno de los avisos inventados figura como tuyo, para mostrar las novedades.
- La clave es de cada teléfono: si borras la app, ya no puedes cerrar tus avisos anteriores.
- Las caras y las placas las tapa la persona a mano: la app no las busca sola.
- Solo cubre La Paz y El Alto, y no está conectada con la policía, los bomberos ni la alcaldía.
- Se probó en un emulador con Android 14 y en Chrome. Falta probarla en teléfonos reales y en iPhone.

## Equipo

- Cesar Vera
- Christian Mendoza
- Ignacio Garcia

## Contacto

Cesar Vera: [LinkedIn](https://www.linkedin.com/in/cesar-mateo-vera) o [cesar.vera.andrade@gmail.com](mailto:cesar.vera.andrade@gmail.com).

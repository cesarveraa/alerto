# Alerto

Un mapa para saber qué pasa en tu zona: choques, bloqueos, incendios, cortes de luz y más. Lo que alguien avisa lo confirman los vecinos, y cada aviso vence solo.

**[Ver la demostración](https://cesarveraa.github.io/alerto/)** (con avisos inventados en calles de La Paz)

![Mapa y lista de avisos](docs/inicio.png)

> Alerto no llama a nadie. En una emergencia, en La Paz: Policía **110**, Bomberos **119**, Ambulancia **165**.

## Qué se puede hacer

- **Avisar algo** en tres pasos: qué es, dónde y un detalle.
- **Decir si sigue o si ya terminó.** Un aviso queda confirmado con tres vecinos.
- **No repetir.** Si ya hay un aviso igual a menos de 250 metros, te propone confirmarlo en vez de crear otro.
- **Marcar tu zona** y ver primero lo que está cerca.
- **Filtrar** por peligro, cuidado al pasar o servicios.

| Un aviso | Avisar algo | En el celular |
| :---: | :---: | :---: |
| ![Detalle de un aviso](docs/detalle.png) | ![Tipos de aviso](docs/tipos.png) | <img src="docs/celular.png" alt="En el celular" width="220"> |

## Cuánto dura un aviso

Un aviso sale del mapa cuando la mayoría dice que ya terminó, con al menos tres personas, o cuando pasa su tiempo sin que nadie lo confirme. Cada confirmación reinicia la cuenta.

| Tipo | Horas |
| --- | ---: |
| Robo, choque | 3 |
| Incendio, inundación, corte de luz | 6 |
| Bloqueo o marcha | 8 |
| Corte de agua | 12 |
| Deslizamiento | 24 |
| Calle dañada | 72 |

Estos tiempos los elegimos nosotros, no salen de datos reales. Las reglas están en [`src/datos/reglas.ts`](src/datos/reglas.ts).

## Cuidar a las personas

La página pide contar qué pasa, no quién fue: nada de nombres, placas ni señas de personas. Lo que nadie confirmó lleva un borde cortado y dice «sin confirmar».

## Correrlo en tu computadora

Con Node.js 22 o más nuevo:

```bash
git clone https://github.com/cesarveraa/alerto.git
cd alerto
npm install
npm run dev
```

`npm test` corre las pruebas de las reglas, y `npm run build` deja la página lista en `dist/`.

Está hecho con React, TypeScript, Vite y Leaflet. El mapa es de [OpenStreetMap](https://www.openstreetmap.org/copyright).

## Historia

Alerto nació de [Husmow](https://github.com/cesarveraa/husmow), nuestra página para encontrar mascotas perdidas. Un docente la vio y propuso llevarla a una incubadora de ideas de la universidad; ahí la idea creció, de avisar por una mascota a avisar por todo lo que pasa en el barrio. Después hubo una app móvil, en 2024, que usaba datos de la NASA para estimar el riesgo de sequías, inundaciones e incendios.

Esta versión vuelve a la idea de los avisos entre vecinos. El código es nuevo.

## Límites

- Es una demostración sin servidor: lo que publiques queda en tu navegador y nadie más lo ve.
- No envía notificaciones ni está conectada con la policía, los bomberos ni la alcaldía.
- No hay moderación. Haría falta antes de usarla con gente.
- Se probó en Chrome, en tamaño de escritorio y de celular.

## Equipo

- Cesar Vera
- Christian Mendoza

## Contacto

Cesar Vera: [LinkedIn](https://www.linkedin.com/in/cesar-mateo-vera) o [cesar.vera.andrade@gmail.com](mailto:cesar.vera.andrade@gmail.com).

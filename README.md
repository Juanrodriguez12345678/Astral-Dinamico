# Carta astral dinámica

Carta natal con sus tránsitos, para recorrerlos en el tiempo. Corre en el navegador y, una vez instalada, sin internet. El chat es opcional y sí necesita conexión.

## Uso

Requiere Node 22.13 o posterior.

```bash
npm install
npm run dev
```

Abre `http://127.0.0.1:5173`. Los perfiles se guardan en ese navegador; expórtalos en JSON desde **Perfiles** para tener una copia.

Teclado: flechas para avanzar (10 minutos en Día, 1 día en Mes y Año, 1 mes en 10 años), espacio para reproducir y Escape para soltar lo fijado.

Los botones **Posiciones**, **Aspectos**, **Línea de tiempo** y **Chat** muestran u ocultan cada parte. Sin ninguna, queda solo la rueda.

## Chat

Un agente de Claude que ve lo mismo que las tablas, responde sobre la carta y los tránsitos y puede mover la rueda a otra fecha. No guarda memoria: la conversación se borra al recargar o con **Nuevo chat**. Usa la suscripción de Claude de quien lo instala, solo para su uso personal, y pide una clave.

Se configura en `.env` (ver `.env.example`): `CLAUDE_CODE_OAUTH_TOKEN` y `CHAT_CLAVE`, de 12 caracteres o más. En local, `npm run servidor` en una terminal y `npm run dev` en otra; antes, `npm ci --prefix servidor`.

## Pruebas

- `npm run check`: tipos, lint y pruebas de cálculo y del chat. Necesita `npm ci --prefix servidor`.
- `npm run test:e2e`: interfaz y rendimiento sobre la versión compilada. Usa el puerto 5173, así que cierra antes `npm run dev`. La primera vez en un equipo, ejecuta `npx playwright install chromium`. Deja capturas en `capturas/`.

## Servidor

Un contenedor nginx sirve `dist` en `127.0.0.1:8096`, y un segundo contenedor, opcional, lo conecta a un tunnel de Cloudflare cuyo servicio es `http://web:80`. El token va en `.env`, solo en el servidor.

Para actualizar, ejecuta en el servidor `git pull` y luego:

```bash
npm ci && npm run build && npm run build:servidor && docker compose up -d --build web chat && docker compose restart web
```

El reinicio de `web` hace falta si cambió `nginx.conf`. El contenedor `chat` no publica ningún puerto. Con el token puesto, el tunnel se inicia con `docker compose --profile tunnel up -d`.

Los perfiles se guardan en cada navegador y por dirección: para pasarlos de una a otra, expórtalos e impórtalos.

## Estructura

- `src/core`: cálculo en funciones puras. `busqueda.ts` encuentra fechas exactas y entradas y salidas de orbe.
- `src/trabajador.ts`: Web Worker de las búsquedas, con su propia instancia del motor.
- `servidor`: el agente del chat y sus herramientas.
- `src/componentes`: rueda, controles, paneles y línea de tiempo.
- `scripts/ciudades.mjs`: regenera `public/ciudades.tsv` desde GeoNames.

## Decisiones

- **Colores:** fondo blanco por defecto, con tema oscuro opcional. En la rueda, los astros llevan solo su símbolo y las conjunciones no tienen línea; el grado y ℞ están en las tablas.
- **Fechas:** calendario gregoriano en todo el rango, también antes de 1582. Se admiten de 1200 a 2399.
- **Oposición a un eje:** estar en oposición al Nodo Norte, AC o MC es estar en conjunción con el otro extremo, y se muestra solo la conjunción. Si ese extremo está oculto, se muestra la oposición.
- **Aplicativo o separativo:** según el movimiento en ese instante. Un astro puede estacionarse antes de llegar a la exactitud.
- **Carta nocturna:** según la altura geométrica del Sol, sin refracción.
- **Filtros:** la línea de tiempo y los saltos a aspectos exactos comparten filtros, y solo incluyen lo visible en la rueda.
- **Importar perfiles:** nunca sobrescribe. Un perfil distinto con el mismo identificador entra como copia.
- **Ciudades:** poblaciones de más de 5.000 habitantes. Las regiones conservan el nombre de GeoNames, a menudo en inglés.

## Licencias

- Este proyecto: [AGPL-3.0](LICENSE). Si ofreces una versión modificada por internet, debes ofrecer también su código.
- Swiss Ephemeris, © Astrodienst AG, a través de `swe3wasm`: AGPL o licencia profesional.
- Claude Agent SDK, que usa el servidor del chat: se instala aparte y tiene los términos de Anthropic.
- Ciudades: [GeoNames](https://www.geonames.org), CC BY 4.0.
- Tipografía B612: SIL Open Font License 1.1.

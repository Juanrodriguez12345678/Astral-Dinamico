# Construye la carta astral dinámica

Construye una app web local que muestre una carta natal y, a su alrededor, los tránsitos de cualquier fecha. Al mover un slider de tiempo, los astros en tránsito giran y sus aspectos se recalculan en vivo.

La uso para ver qué tránsitos vienen en los próximos días, meses y años, y cuándo son exactos. Por eso importan sobre todo la precisión, la fluidez del slider y la legibilidad de los aspectos. El punto de partida es https://carta-natal.es/transitos.php, que calcula tránsitos pero no permite recorrerlos en el tiempo.

`CLAUDE.md` contiene los límites del proyecto y las particularidades del motor. Este archivo define qué construir y cuándo está terminado.

**Stack:** React, TypeScript estricto, Vite, `swe3wasm` 3.2.0, Luxon, Vitest y Playwright. La rueda es SVG propio, sin librerías de cartas astrales.

**Fuera de alcance:** sinastría, carta compuesta, progresiones, revolución solar, textos de interpretación e integración con modelos de IA.

## Perfil

La primera vez, la app abre en la creación del perfil. Después carga el último usado.

- Nombre, fecha, hora y lugar de nacimiento. Con estos datos se calcula la carta natal.
- Buscador de ciudades sin conexión, con un extracto de GeoNames incluido en el proyecto (nombre, región, país, coordenadas y zona IANA). También acepta coordenadas manuales.
- Tipo de hora: local, UT o LMT. La local usa la zona IANA con sus reglas históricas. Muestra el desfase UTC aplicado y permite corregirlo. Avisa si la hora es ambigua o inexistente por un cambio de horario.
- Fecha inicial del tránsito (por defecto, ahora) y lugar del tránsito (por defecto, el de nacimiento).

Permite guardar, editar y borrar varios perfiles, y exportarlos e importarlos en JSON.

## Cálculo

Zodiaco tropical, posiciones geocéntricas aparentes y casas Placidus.

**Astros y puntos:** Sol, Luna, Mercurio, Venus, Marte, Júpiter, Saturno, Urano, Neptuno, Plutón, Nodo Norte, Nodo Sur, Lilith, Parte de Fortuna y Parte de Infortunio, más AC, DC, MC e IC natales. Cada uno se muestra u oculta por separado en natal y en tránsito.

**Interruptores**

- Nodo: verdadero (por defecto) o medio. El Nodo Sur es el Nodo Norte + 180°.
- Lilith: verdadera (por defecto) o media.
- Fortuna e Infortunio: "día = noche" (por defecto) o "día ≠ noche".

| Modo | Fortuna | Infortunio |
|---|---|---|
| Día = noche, y cartas diurnas en "día ≠ noche" | AC + Luna − Sol | AC + Marte − Saturno |
| Cartas nocturnas en "día ≠ noche" | AC + Sol − Luna | AC + Saturno − Marte |

Una carta es nocturna cuando el Sol está bajo el horizonte.

Como puntos natales, Fortuna e Infortunio siempre reciben tránsitos. En tránsito dan una vuelta completa al día, así que solo se pueden activar en la escala "Día" del slider. Allí se calculan con el AC y el horizonte del lugar del tránsito.

## Aspectos

Ocho, cada uno con interruptor y orbe editable: conjunción 0°, semisextil 30°, semicuadratura 45°, sextil 60°, cuadratura 90°, trígono 120°, quincuncio 150° y oposición 180°.

**Orbes iniciales**

| Aspecto | Natal con Sol o Luna | Natal, demás | Tránsito |
|---|---|---|---|
| 0°, 90°, 120°, 180° | 8° | 6° | Según el astro |
| 60° | 4° | 4° | Según el astro |
| 150° | 3° | 3° | Según el astro, máximo 1° |
| 30°, 45° | 2° | 2° | Según el astro, máximo 1° |

El orbe según el astro en tránsito es: Sol, Mercurio, Venus y Marte 3°; Júpiter a Plutón 2°; Luna, Nodos, Lilith y Partes 1°. Entre dos astros en tránsito se usa el menor.

**Capas**

| Capa | ¿Cambia con el slider? | Al iniciar |
|---|---|---|
| Tránsito → natal, incluye AC y MC | Sí | Visible |
| Tránsito ↔ tránsito | Sí | Oculta |
| Natal ↔ natal | No, es fija | Oculta |

Cada aspecto muestra su orbe actual. En las capas móviles indica además si es aplicativo o separativo, también cuando hay astros retrógrados.

Los ejes no generan aspectos repetidos: Nodo Norte–Nodo Sur, AC–DC y MC–IC no se listan entre sí. Frente a un eje, muestra la conjunción al extremo que corresponda y los demás aspectos solo respecto a Nodo Norte, AC o MC.

## Rueda

- La parte natal no gira: AC a la izquierda y zodiaco en sentido antihorario. Los astros en tránsito giran en un anillo exterior y se ubican en las casas natales.
- Cada astro muestra glifo, grado, minuto y ℞ si está retrógrado. Cuando se amontonan, se separan y una línea los une a su grado real, sin saltos entre cuadros.
- El color indica el tipo de aspecto, la intensidad su cercanía a la exactitud y el trazo si es aplicativo o separativo.
- Pasar por un astro o aspecto lo resalta con sus conexiones y muestra el detalle. Un clic lo deja fijo.
- Los glifos son trazos SVG. Los caracteres Unicode aparecen como emojis en algunos sistemas.

## Control de tiempo

- Fecha y hora del tránsito siempre visibles y editables, en la zona horaria del lugar del tránsito.
- Slider con escalas Día, Mes, Año y 10 años, centrado en la fecha actual. Al soltarlo en un extremo se vuelve a centrar, para poder seguir avanzando.
- Botones de ±1 hora, ±1 día y ±1 mes, "Ahora" y "Fecha inicial".
- Reproducir y pausar, hacia adelante y atrás, con velocidad ajustable.
- **Aspecto exacto anterior y siguiente:** salta al momento exacto y resalta el aspecto. Busca en tránsito → natal, por defecto de Júpiter a Plutón, y respeta los filtros. Si no encuentra ninguno en 10 años, lo dice.
- Teclado: flechas para avanzar, espacio para reproducir.

## Línea de tiempo

Gráfico tipo Gantt debajo de la rueda. Cada fila es un tránsito → natal, con su aspecto.

- La barra va de la entrada a la salida del orbe y marca cada fecha exacta. Una retrogradación puede producir tres o más.
- Un tránsito que empieza antes o termina después del rango lo indica en la barra. Uno que entra en orbe sin llegar a ser exacto también aparece.
- Rango de 1, 5 o 10 años, o personalizado. Por defecto, 1 año y de Júpiter a Plutón. La Luna solo está disponible en rangos de hasta 3 meses, y de Sol a Marte, hasta 2 años.
- Filtros por astro, aspecto y punto natal. Orden por fecha o por astro.
- Una línea vertical sigue al slider. Un clic en una marca lleva la rueda a esa fecha.

Dos exigencias para la búsqueda de fechas exactas:

- **Completa:** debe encontrar también los contactos breves junto a una estación, cuando el astro toca el aspecto y se devuelve entre dos muestras.
- **Rápida:** corre en un Web Worker y se cancela si cambian los parámetros. Calcula una vez las posiciones del rango y reutilízalas para todas las combinaciones. Un prototipo así encontró y refinó las fechas de 1 año, de Júpiter a Plutón, en unos 0,13 s; llamando al motor por cada combinación tardó más de 5 s.

## Paneles

- Posiciones natales y en tránsito: signo, grado, casa natal, velocidad y ℞.
- Aspectos activos ordenados por orbe, actualizados con el slider.
- **Copiar tránsitos:** copia en texto plano la fecha, las posiciones natales y en tránsito, y los aspectos activos con orbe y estado, para pegarlos en un chat.

## Diseño

Haz que se vea muy bien: quiero un instrumento de precisión, con la rueda como protagonista. Tema oscuro por defecto y opción clara, en computador desde 1280 px. Entre 768 y 1280 px, los paneles pasan debajo de la rueda.

Evita fondos estelares o con degradado morado, dorados, brillos, texturas de pergamino, tipografías ornamentales, botones en forma de píldora y tarjetas dentro de tarjetas. Los aspectos se deben distinguir también sin color.

## Criterios de aceptación

Está terminado cuando todo lo siguiente se cumple y está automatizado.

**1. Carta natal.** 1 de enero de 1986, 05:00:00 UTC, latitud 4,61, longitud −74,08 (medianoche en Bogotá; carta inventada). Tolerancia de 5″:

| Punto | Posición | Punto | Posición |
|---|---|---|---|
| Sol | Capricornio 10°28′42″ | Urano | Sagitario 19°30′44″ |
| Luna | Virgo 07°49′14″ | Neptuno | Capricornio 03°35′40″ |
| Mercurio | Sagitario 23°10′50″ | Plutón | Escorpio 06°55′01″ |
| Venus | Capricornio 06°04′00″ | Nodo Norte verdadero | Tauro 06°47′26″ ℞ |
| Marte | Escorpio 10°41′53″ | Nodo Norte medio | Tauro 05°48′36″ ℞ |
| Júpiter | Acuario 18°17′56″ | Lilith verdadera | Géminis 16°24′12″ |
| Saturno | Sagitario 05°10′54″ | Lilith media | Tauro 23°38′39″ |

Tolerancia de 1′:

| Punto | Posición |
|---|---|
| AC | Libra 12°04′ |
| MC | Cáncer 10°33′ |
| Casa 2 | Escorpio 13°03′ |
| Casa 3 | Sagitario 12°19′ |
| Casa 5 | Acuario 09°32′ |
| Casa 6 | Piscis 10°23′ |
| Fortuna, día = noche | Géminis 09°24′ |
| Infortunio, día = noche | Virgo 17°35′ |
| Fortuna, día ≠ noche | Acuario 14°43′ |
| Infortunio, día ≠ noche | Escorpio 06°33′ |

**2. Fechas exactas de 2027** para esa carta, en UTC. Tolerancia de 2 minutos, sin fechas adicionales para estas combinaciones:

| Tránsito → natal | Fechas exactas |
|---|---|
| Plutón sextil Saturno | 27 ene 16:10 · 3 sep 09:59 · 30 nov 08:02 |
| Neptuno trígono Saturno | 23 abr 21:04 · 30 sep 15:41 |
| Saturno sextil Júpiter | 12 abr 17:24 |
| Urano cuadratura Luna | 2 jul 21:59 · 3 dic 00:10 |

**3. Comportamiento**

- Al mover el slider cambian las dos capas de tránsito y la natal ↔ natal permanece idéntica.
- El paso por 0° Aries no produce saltos ni aspectos falsos.
- Los perfiles sobreviven a una recarga y al ciclo de exportar e importar.
- La versión compilada funciona sin acceso a internet.

**4. Rendimiento**, en la versión compilada: mediana de cuadro inferior a 16,7 ms al arrastrar con las tres capas activas, y línea de tiempo de 1 año, de Júpiter a Plutón, en menos de 1 s sin bloquear la interfaz.

**5. Revisión visual.** Mira capturas de ambos temas, a 1280 y 1920 px, incluida una fecha con varios astros amontonados, y corrige lo que se superponga o no se lea.

## Entrega

Empieza por `src/core` y pasa los criterios 1 y 2 antes de construir la interfaz, porque todo lo demás depende de esos números. Desde ahí, organiza el trabajo como prefieras y llega hasta el final sin pedir aprobación en cada etapa. Si algo menor no está definido, elige lo más sencillo y anótalo.

Al terminar, deja un README breve y dime qué criterios se cumplen, cuáles no y qué decisiones tomaste.

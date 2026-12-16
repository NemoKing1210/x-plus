# X Plus

<!-- xp:readme -->
<p align="center">

<img src="https://raw.githubusercontent.com/NemoKing1210/x-plus/main/site/src/assets/favicon.svg" width="72" height="72" alt="X Plus">

</p>

<p align="center">

[![CI](https://github.com/NemoKing1210/x-plus/actions/workflows/ci.yml/badge.svg)](https://github.com/NemoKing1210/x-plus/actions/workflows/ci.yml)
[![Sitio web](https://img.shields.io/badge/website-nemoking1210.github.io-1d9bf0?style=for-the-badge&labelColor=0f1419)](https://nemoking1210.github.io/x-plus/)
[![Instalar userscript](https://img.shields.io/badge/Install-userscript-0f1419?style=for-the-badge&labelColor=1d9bf0)](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/x-plus.user.js)
[![Licencia: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](https://github.com/NemoKing1210/x-plus/blob/main/LICENSE)
[![Versión](https://img.shields.io/badge/version-0.17.10-green?style=for-the-badge)](https://github.com/NemoKing1210/x-plus/blob/main/CHANGELOG.md)

</p>

<p align="center">

[English](https://github.com/NemoKing1210/x-plus/blob/main/README.md) · [Русский](https://github.com/NemoKing1210/x-plus/blob/main/README.ru.md) · [中文](https://github.com/NemoKing1210/x-plus/blob/main/README.zh.md) · **Español** · [Português](https://github.com/NemoKing1210/x-plus/blob/main/README.pt.md) · [Deutsch](https://github.com/NemoKing1210/x-plus/blob/main/README.de.md) · [Français](https://github.com/NemoKing1210/x-plus/blob/main/README.fr.md) · [日本語](https://github.com/NemoKing1210/x-plus/blob/main/README.ja.md)

</p>
<!-- /xp:readme -->

Un userscript para [X](https://x.com) (x.com / twitter.com) que añade
**traducción de publicaciones en el sitio**, **descarga de vídeos, GIF y fotos**,
una serie de **limpiezas de la interfaz** y un **editor de apariencia**, todo
configurable desde un único panel que sigue el tema claro, atenuado y oscuro de X.

Funciona tanto con el diseño actual de X como con el anterior: el script
detecta qué maquetación usa la página y se adapta solo.

> No está afiliado a X Corp. / Twitter.

## Capturas

Realizadas con el userscript compilado en una sesión real de x.com con sesión iniciada.

![Panel de ajustes de X Plus con las pestañas General, Traducción, Captura, Medios, Shorts, Apariencia, Interfaz, Filtrado, Caché, Copia de seguridad, Novedades y Acerca de](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/settings-panel.png)

| | |
|---|---|
| ![Publicación en ruso traducida en el sitio, con Mostrar original y el botón de cámara](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/translation.png)<br>**Traducción** — en el sitio, con *Mostrar original*, el botón de cámara y la imagen | ![Modo Shorts con la publicación actual centrada y las vecinas desenfocadas](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/shorts.png)<br>**Shorts** — una publicación a la vez, botones de flecha, vecinas desenfocadas |
| ![Selector de descarga con 1080p, 720p, 360p y 270p y sus bitrates](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/media-download.png)<br>**Descarga de medios** — cada versión con su bitrate, o la mejor / un límite de resolución / la más ligera | ![Pestaña Filtrado con reglas y condiciones](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/filtering.png)<br>**Filtrado** — un constructor de reglas con condiciones sobre autor, texto, idioma, medios y marcas |
| ![La pestaña Apariencia con un acento violeta, un fondo tintado y los colores aplicados a X](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/appearance.png)<br>**Apariencia** — temas, preajustes de acento, fondos, fuentes y efectos, para X Plus y opcionalmente para X | |

Además: artículos de X traducidos párrafo a párrafo, publicaciones copiadas al
portapapeles como PNG, galería rápida de fotos y vista previa de cada regla de
limpieza al pasar el ratón.

## Instalación

1. Instala un gestor de userscripts: [Tampermonkey](https://www.tampermonkey.net/),
   [Violentmonkey](https://violentmonkey.github.io/) o
   [ScriptCat](https://scriptcat.org/).
2. Instálalo desde la URL raw (el script se actualiza solo desde `main`):

```
https://raw.githubusercontent.com/NemoKing1210/x-plus/main/x-plus.user.js
```

| Gestor | Ruta |
|--------|------|
| Tampermonkey | Panel → **Utilidades** → **Instalar desde URL** |
| Violentmonkey | Panel → **+** → **Instalar desde URL** |
| ScriptCat | **Instalar desde URL** con la URL raw |
| Manual | Abre `x-plus.user.js`, cópialo, crea un script nuevo y pégalo |

Abre los ajustes desde la entrada **X Plus** del menú izquierdo de X o desde el
menú del gestor de userscripts.

## Funciones

### Traducción

El mismo motor que [x-translator](https://github.com/NemoKing1210/x-translator):

- Control **Traducir** en la cabecera de cada publicación, respuesta y cita
- **Artículos de X**: el botón Traducir de la cabecera del artículo (junto a
  Grok) lo traduce párrafo a párrafo (título, listas y pies de foto incluidos);
  los enlaces, los saltos de línea y los encabezados en negrita se conservan; se
  muestra bajo cada párrafo o en su lugar
- Modos: al pulsar el botón, o **automático** en cuanto una publicación es
  visible (opcionalmente solo para cuentas seleccionadas)
- Visualización: **sustituir** el texto en el sitio (por defecto), o un panel
  aparte con *Mostrar original*, *ver el original al pasar el ratón* o una vista
  *dividida* original + traducción
- Proveedores: Google (sin clave), DeepL, Microsoft, compatible con OpenAI,
  Yandex, LibreTranslate
- Lista de bloqueo por cuenta, listas de idiomas de origen permitidos y
  bloqueados, omitir publicaciones que X ya tradujo y entradas en el menú ⋮ de
  la publicación
- Los errores de traducción («No se pudo traducir. Inténtalo de nuevo.») se
  ocultan por defecto; un interruptor los vuelve a mostrar
- Enlaces y emojis intactos: las URL y los hashtags sobreviven a la traducción
- Caché local con TTL, medidor de uso y límite de tamaño flexible

### Capturas

- Botón de cámara junto a **Traducir** en la cabecera de la publicación: abre un
  menú de captura
- **Copiar imagen** pone la publicación —tal como se ve en la página, incluidos el
  tema actual, el texto traducido, los medios, la cita y la fila de acciones— en
  el portapapeles como PNG
- **Vista previa** abre primero el resultado en la galería integrada: amplía y
  luego guarda o copia desde allí
- **Guardar imagen** descarga la publicación como PNG o JPEG (JPEG pesa menos; un
  fondo transparente pasa a ser el color del tema)
- **Copiar texto** y **Copiar enlace** toman el texto o el enlace permanente
- Opciones rápidas en el menú: fondo (tema de la página, blanco, negro,
  transparente o cualquier color), escala de la imagen (automática, 1×, 2×, 3×) y
  la fila de acciones; los cambios se guardan
- **Ajustes de captura…** abre la pestaña completa; el menú se puede desactivar
  para copiar con un solo clic (y *Guardar como archivo* descarga el PNG)
- Los vídeos y GIF se capturan con su fotograma de portada
- Cuando el navegador no puede poner imágenes en el portapapeles (Firefox), el
  PNG se guarda como archivo
- Desactivado por defecto

### Descarga de medios

- Botón en la barra de acciones de la publicación y (opcionalmente) sobre cada
  vídeo o foto
- Vídeos, GIF y fotos; incluye las publicaciones citadas
- Calidad de vídeo: la mejor, hasta 1080 / 720 / 480p, el archivo más pequeño o
  **preguntar cada vez** (el selector muestra todas las versiones con su
  bitrate)
- Fotos en calidad original o grande; cada foto se puede descargar o copiar al
  portapapeles como PNG; varios archivos → preguntar o descargar todos
- Plantilla de nombre de archivo: `{user}` `{id}` `{date}` `{time}` `{n}`
  `{quality}` `{type}` `{text}`
- Aviso de progreso; funciona sin iniciar sesión mediante el endpoint público
  de sindicación de X y recurre a tu sesión para las publicaciones que no
  devuelve
- Fotos más grandes al navegar por la cronología (opcional); volver a «predeterminado»
  (o desactivar los medios) restaura las versiones propias de X
- Galería de fotos (opcional): al hacer clic en una foto de la publicación se
  abre una galería a pantalla completa en lugar de la página de foto de X, sin
  cargar respuestas ni cronología; todas las fotos con miniaturas (la tira se
  desplaza con la rueda), `←` / `→` (y `↑` / `↓` o los botones sobre las
  miniaturas para la publicación anterior / siguiente con fotos, a la que la
  página se desplaza suavemente),
  deslizamiento, zoom, descarga, copia al portapapeles y abrir original; los
  vídeos de la página se pausan mientras la galería está abierta (Ctrl /
  Cmd / Mayús + clic siguen abriendo el visor de X)
- Fotos con enlace (opcional): una foto envuelta en un enlace (una publicación
  promocionada o de producto) también se abre en la galería en lugar de seguir
  el enlace, y arriba aparece un botón de acento con el dominio de destino que
  abre el enlace; el interruptor está activado por defecto
- Zoom del visor de fotos: rueda, arrastre, doble clic, `+` / `-` / `0`, pellizco
  en pantallas táctiles

### Modo Shorts

Navega por el feed de una publicación en una, como YouTube Shorts (opcional).

- La rueda del ratón o `↑` / `↓` (también `J` / `K`) saltan a la publicación
  anterior o siguiente y la centran (`Espacio` avanza, `Mayús` + `Espacio`
  retrocede)
- La traducción automática (Traducción → modo automático) puede limitarse a la
  publicación actual: empieza cuando la publicación lleva un momento en el
  centro, así que las que pasas de largo no gastan solicitudes a la API; la
  siguiente puede traducirse por adelantado (una solicitud, nada se muestra
  hasta que llegas) para que el cambio sea instantáneo (activado por defecto; el
  botón Traducir sigue funcionando en todas partes)
- Los vídeos solo se reproducen en la publicación actual: los de las
  publicaciones vecinas permanecen en pausa, y un vídeo se pausa al alejarte de
  su publicación (se reanuda al volver)
- Botones redondos ↑ / ↓ junto a la publicación actual para cambiar con el ratón
- Las publicaciones unidas por la línea de hilo (una respuesta bajo su
  publicación, un hilo propio) cuentan como una sola: se resaltan, se centran y
  se recorren juntas
- La publicación actual crece un poco y las de alrededor se difuminan; el
  tamaño, el desenfoque, la opacidad de la anterior y la siguiente, y la
  velocidad de transición son ajustables
- Desplazamiento automático (opcional): pasa solo a la siguiente publicación tras
  un tiempo configurado (1–60 s); un vídeo más largo la retiene hasta que se ha
  reproducido de verdad hasta el final (un inicio tardío, el búfer o un salto no
  pueden hacer que se mueva antes), y la cuenta atrás espera mientras el puntero
  está sobre las flechas. Pausar el vídeo pausa la cuenta atrás, y pausar el
  desplazamiento pausa el vídeo; reanudar devuelve ambos. El progreso es un
  anillo alrededor del botón «siguiente», o una barra sobre la parte superior de
  la publicación cuando los botones están ocultos; el indicador se cambia en los
  ajustes; el botón de reproducir / pausar está bajo las flechas, y una tecla
  (`P` por defecto, configurable) pausa y reanuda el desplazamiento —junto a la
  barra, una pequeña etiqueta muestra la tecla—; la pausa se recuerda, así que se
  mantiene al abrir una publicación y volver o recargar la página (apagar y
  encender el desplazamiento automático lo vuelve a poner en marcha)
- Actívalo en los ajustes (pestaña Shorts) o con el interruptor junto al aviso
  de `Ctrl + M` en la esquina inferior izquierda
- Funciona en los feeds (Inicio, perfiles, búsqueda, listas), no en la página de
  una publicación; una publicación más alta que la pantalla se desplaza con
  normalidad hasta llegar a su borde

### Interfaz

Reglas de limpieza con interruptores: publicaciones promocionadas, recuentos de
vistas, insignias de verificación, botones de Grok, el cuadro de publicación y
las pestañas del feed, el bloque *A quién seguir* que X inserta en la cronología,
la columna derecha (búsqueda, oferta Premium, tendencias, *A quién seguir*,
enlaces del pie), entradas del menú izquierdo (logotipo, Explorar,
Notificaciones, Chat, Llamadas, Grok, Historial, Creator Studio, Premium, botón
de publicación, menú de cuenta…) y los paneles flotantes de Grok / Chat, y la
mini tarjeta de perfil que aparece al pasar el cursor sobre un nombre o avatar.
Pasa el
ratón sobre un ajuste para previsualizarlo: la atenuación y el desenfoque se
desvanecen y el elemento afectado de la página detrás del panel se delinea (se
muestra aunque esté oculto).

Si la introducción al iniciar está activada en General, una breve introducción
congela la página mientras se aplican los ajustes y luego las publicaciones
visibles aparecen una tras otra: la limpieza y los controles inyectados nunca
aparecen de golpe. Está desactivada por defecto y respeta la preferencia
`prefers-reduced-motion`.

Una sección **Publicación** aparte da estilo a una publicación y sus partes:
publicaciones como tarjetas (contorno, relleno o sombra, radio de esquina
ajustable), espacio entre publicaciones, relleno interior, sin separadores,
tamaño del texto, forma del avatar (círculo, redondeado o cuadrado) y ocultación
de avatares, publicaciones citadas, imágenes, vídeos, vistas previas de enlaces,
artículos, el aviso «Idioma de origen», @usuarios, la barra de acciones, los
recuentos de vistas, las insignias de verificación y el botón de Grok.

### Apariencia

Haz que X Plus —y, si quieres, X— se vea como tú prefieras.

- **Tema:** Auto (seguir a X), Claro, Tenue u Oscuro; se aplica al instante a la
  interfaz de X Plus, aunque X esté en otro tema
- **Acento:** nueve preajustes, selector de color y campo hexadecimal; el hover,
  los brillos suaves, los bordes y el texto de los botones rellenos se derivan
  del acento y siguen siendo legibles
- **Fondo:** el del tema, un tinte del acento o cualquier color: el texto, el
  texto atenuado, los bordes y las superficies elevadas se adaptan
- **Fuentes:** igual que X, sistema, con serifas, monoespaciada o tu propia pila,
  para X Plus y opcionalmente para X
- **Efectos:** paneles, menús y avisos de cristal (desenfocados), y movimiento
  reducido en la interfaz de X Plus
- **Estilo de toda la página:** la paleta se aplica a X —mediante sus variables
  de diseño en la versión actual y como fondo, texto y fuente en las antiguas
- Cada elección se previsualiza en el panel acoplado; **Cancelar** restaura el
  aspecto anterior y desactivar la pestaña elimina todo rastro

### Filtrado

Un creador de reglas para ocultar las publicaciones que no quieres ver, separado
de la limpieza de la interfaz.

- Una publicación se oculta cuando coincide con **cualquier** regla; dentro de
  una regla, las condiciones se combinan con **todas** (Y) o **cualquiera** (O)
- Condiciones sobre el nombre del autor, el @usuario, el texto, el idioma, los
  medios (foto, vídeo o GIF), los adjuntos (tarjeta de enlace, publicación
  citada, encuesta, artículo) y las marcas (promocionada, autor verificado,
  contexto de retuit / fijada)
- Operadores de texto: contiene / no contiene, palabra completa, empieza por /
  termina en, exactamente / no exactamente, vacío / no vacío, expresión regular
- Compatible con emojis: una bandera o un emoji en el nombre del autor o en el
  texto se compara tal como lo ves
- **Probar en esta página** delinea y cuenta las publicaciones coincidentes
  —incluidas las ya ocultas— antes de guardar
- El ocultado ocurre al desplazarte y elimina toda la celda de la publicación,
  sin dejar huecos; la publicación destacada en su página nunca se oculta
- Interruptor general y un interruptor por regla

### Filtros del historial

Una tarjeta de filtros en tus páginas de **Guardados** (`x.com/i/history`) y
**Me gusta** (`x.com/i/history/likes`), entre la cabecera y la lista.

- **Fecha:** cualquier momento, hoy, los últimos 7 / 30 / 90 días, este año o
  un intervalo personalizado Desde–Hasta (inclusive, en tu calendario local)
- **Multimedia:** fotos, vídeo, cualquier multimedia o publicaciones sin
  multimedia
- **Contiene:** enlaces, encuestas, citas o artículos — se conserva lo que
  coincida con cualquiera de los tipos elegidos
- **Búsqueda:** cada término debe aparecer en el texto, el nombre del autor o
  el @usuario
- La tarjeta indica cuántas publicaciones cargadas se muestran del total, se
  contrae a su cabecera y **Restablecer** borra todos los filtros con un clic;
  los filtros se mantienen hasta que los cambies, y la función tiene su propio
  interruptor en Ajustes → Historial
- Las fechas salen de la propia publicación: la página actual no muestra hora,
  así que la tarjeta lee la fecha de creación codificada en el id de X; las
  publicaciones anteriores a 2010 no tienen esa fecha y un filtro de fecha las
  omite

### Ajustes

- Ábrelos y ciérralos con **Ctrl + M** (un recordatorio tenue aparece en la
  esquina inferior izquierda; se desactiva en General), desde la entrada del
  menú izquierdo o desde el menú del gestor de userscripts
- Pestañas: **General · Apariencia · Traducción (incl. proveedor) · Captura ·
  Multimedia · Shorts · Interfaz · Filtrado · Historial · Caché · Copia de seguridad ·
  Novedades · Acerca de**; el panel se acopla a la derecha y desplaza la página,
  así que cada cambio se ve al instante — **Guardar** lo conserva y **Cancelar**
  restaura lo anterior; en una ventana estrecha el panel ocupa toda la pantalla
  en vez de apretar la página
- Idiomas de la interfaz: English, Русский, 中文, Español, Português, Deutsch,
  Français, 日本語 (o automático)
- Notificaciones: activadas / desactivadas, esquina, duración
- **Copia de seguridad:** exportar / importar todos los ajustes como JSON,
  restablecer los valores predeterminados
- **Novedades:** lo destacado de cada versión, con un punto en la pestaña cuando
  hay algo nuevo desde tu última visita

## Limitaciones

- La traducción de artículos conserva enlaces, saltos de línea y **líneas** en
  negrita / cursiva; las palabras en negrita o cursiva dentro de una frase se
  muestran como texto normal en la traducción.
- Solo se pueden guardar versiones **MP4**. Los vídeos que X publica únicamente
  como flujo HLS se indican como no descargables.
- El recurso GraphQL para publicaciones restringidas depende de la API interna
  de X y puede dejar de funcionar cuando X la cambie; la ruta principal
  (sindicación) no.
- X cambia su estructura a menudo. Si un botón, una regla de ocultación o una
  posición dejan de funcionar, los selectores que hay que ajustar están en
  [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#verifying-x-selectors).
- Las solicitudes de traducción van al proveedor que elijas (Google por defecto)
  desde tu navegador. Las claves de API se quedan en el almacenamiento del
  userscript —se incluyen en la exportación JSON, así que mantén ese archivo
  privado.

## Más scripts Plus

El mismo enfoque —un panel de ajustes y el mismo aspecto— para otros sitios.

| Script | Qué hace | Instalar |
| --- | --- | --- |
| [Steam Plus](https://github.com/NemoKing1210/steam-plus) | Traducción y panel de ajustes para la tienda y la comunidad de Steam. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/steam-plus/main/steam-plus.user.js) |
| [YouTube Plus](https://github.com/NemoKing1210/youtube-plus) | Quita el desorden y mejora el reproductor. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/youtube-plus/main/youtube-plus.user.js) |
| [GitHub Plus](https://github.com/NemoKing1210/github-plus) | Panel de ajustes y galería a pantalla completa para las imágenes del Markdown renderizado. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/github-plus/main/github-plus.user.js) |
| [Letterboxd Plus](https://github.com/NemoKing1210/letterboxd-plus) | Puntuaciones externas de películas y mejoras de interfaz. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/letterboxd-plus/main/letterboxd-plus.user.js) |
| [Backloggd Plus](https://github.com/NemoKing1210/backloggd-plus) | Información extra de juegos y una interfaz más rica. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/backloggd-plus/main/backloggd-plus.user.js) |

## Desarrollo

```bash
npm install
npm run build      # compila y actualiza x-plus.user.js / x-plus.user.min.js / x-plus.meta.js en la raíz
npm run ci         # comprobación de i18n y README + compilación + verificación de artefactos
npm run harness    # página simulada de x.com para pruebas manuales
```

Arquitectura, cómo añadir una función / proveedor / regla de limpieza y la lista
de comprobación de publicación: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [AGENTS.md](AGENTS.md).

## Licencia

[MIT](LICENSE)

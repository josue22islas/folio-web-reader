# Mi biblioteca — lector web de PDF y DOCX (v0.1)

## Google Drive V31: conexión sencilla para cada cuenta

**Flujo normal:** en Nube, pulsa **Conectar mi Google Drive** y autoriza el permiso limitado `drive.file` en Google. La PWA usa su propio ID de cliente OAuth público, identifica la cuenta elegida y recupera o crea una carpeta **Mi biblioteca** dentro del Drive de esa cuenta. Al pulsar **Guardar todos los libros locales en Drive**, confirma una sola vez el lote; la app crea las subcarpetas de categorías que hagan falta y sube cada PDF/DOCX. Las copias locales permanecen en IndexedDB. Los IDs de carpeta, mapas y cola se mantienen separados por cliente, cuenta y raíz. Si ya había una raíz vinculada en ese navegador, se conserva; un error al abrirla no crea otra por sorpresa.

La pantalla muestra el espacio que informa Google y enlaza a **Gestionar espacio en Google**. Un error `storageQuotaExceeded` se distingue de un error de permisos; los libros que no se hayan subido permanecen pendientes para reintento. Si alguien no tiene cuenta de Google, puede usar la biblioteca local o abrir **Crear cuenta** antes de conectar Drive. Los selectores de carpetas y archivos existentes siguen como opciones avanzadas y requieren configurar la clave restringida de Picker y el número de proyecto; el flujo normal no los pide.

El ID de cliente OAuth para una aplicación web es público y se incluye en `drive-library.js`; no se incluye un secreto OAuth, token, clave API de Picker ni identificador de carpeta privada en el repositorio. El token de Drive sigue en memoria. La app está todavía en **Testing** en Google Cloud: para que usuarios arbitrarios puedan autorizarla, el propietario debe pasarla a **In Production** y completar cualquier verificación que Google exija. Hasta entonces, solo los usuarios de prueba añadidos en Cloud pueden conectar Drive. Este cambio de audiencia no se realiza desde el código.

Archivos modificados: `drive-library.js` (conexión, raíz automática, subida en lote, cuota y errores), `index.html` (flujo simplificado), `sw.js` (caché V31) y este README. Registro: 2026-12-12, V31. La cuota llena y una cuenta externa requieren pruebas reales adicionales.

## Google Drive V26: categorías locales y comprobaciones

Una categoría personalizada vacía puede eliminarse desde **Mis categorías → seleccionar categoría → Eliminar categoría local**. La app impide eliminarla si contiene libros o subcategorías. Esta acción no elimina su carpeta de Google Drive ni archivos remotos. Los cambios se notifican a las otras pestañas abiertas.

Prueba real de V25 en Chrome y GitHub Pages: al crear **Prueba actualización entre pestañas** en una pestaña, apareció en la segunda sin recargar; un PDF importado en la primera apareció también en el catálogo de la segunda. La comprobación del borrado cruzado no se completó porque la herramienta de navegador dejó de responder tras aceptar el diálogo de confirmación. Tampoco se verificó aún un borrado remoto con la consulta periódica. Archivos modificados en V26: `library-store.js`, `index.html`, `style.css`, `sw.js` y este README. Registro de cambios: V26, 2026-12-09.

## Google Drive V25: actualización automática

Los cambios en libros y categorías locales se notifican de inmediato a las demás pestañas abiertas del mismo navegador mediante `BroadcastChannel` (con respaldo del evento `storage`). El catálogo local y la sección Nube se vuelven a dibujar al recibir el aviso. La lectura y los archivos originales se conservan en IndexedDB.

Mientras Nube está visible y la sesión OAuth sigue vigente, la PWA consulta Drive cada 15 segundos y también al volver a la pestaña o recuperar la conexión. Así refleja copias creadas o eliminadas desde otro lugar sin pulsar **Actualizar copias**. Revisa las carpetas vinculadas cada minuto; si una fue eliminada o dejó de estar dentro de la biblioteca, retira su vínculo local y avisa para volver a elegirla. No borra libros ni categorías locales por un cambio remoto.

GitHub Pages es un sitio estático, por lo que esta actualización de Drive es periódica y no una notificación instantánea del servidor. Solo ve los archivos autorizados para la PWA con `drive.file`; las categorías de Drive sin vincular no aparecen automáticamente. Tras recargar la página se debe renovar la sesión OAuth para reanudar la consulta. Archivos modificados: `library-store.js`, `drive-library.js`, `index.html`, `sw.js` y este README. Registro de cambios: V25, 2026-12-09. Pruebas: sintaxis JavaScript, revisión del diff y creación/importación entre pestañas en Chrome; borrado remoto pendiente de prueba real.

## Google Drive V24: configuración y estado (histórico)

El proyecto de Google Cloud **Mi biblioteca** quedó configurado con Drive API, Picker API, pantalla OAuth externa en modo de prueba, la cuenta propietaria como usuario de prueba, un cliente web para `https://josue22islas.github.io` y una clave de Picker restringida al sitio y a esa API. El ID de cliente, la clave restringida y el número de proyecto se introdujeron en la PWA en Chrome; no se publican aquí ni se incluye el identificador privado de la carpeta. La autorización `drive.file` y la vinculación de la carpeta existente se completaron en ese navegador.

En Chrome se importaron y abrieron un PDF y un DOCX de prueba, se guardaron localmente y se subieron a la subcarpeta existente **Sin clasificar**. La sección Nube mostró las dos copias como sincronizadas y la descarga de ambas volvió a abrirlas. Un segundo intento de subir el Word mantuvo dos copias en total. Esto verifica la ruta principal de subida y descarga en Chrome, no las demás plataformas ni todas las condiciones de red.

V24 agrega **Crear carpeta de esta categoría** para una categoría local nueva dentro de la carpeta principal existente. Para una subcategoría, vincula primero su categoría padre. El flujo revisa las carpetas a las que `drive.file` ya da acceso, pide confirmación y guarda el ID creado para no repetir la creación. Google puede ocultar carpetas preexistentes no autorizadas: si ya tienes una con ese nombre, usa **Vincular carpeta de esta categoría**. Los archivos de prueba permanecen en Drive; la app no borra contenido remoto. Tras publicar V24, se creó **Prueba de integración 2026-12-09** desde la app; el conector de Drive confirmó que su carpeta quedó dentro de la raíz existente y sin uso compartido.

La interfaz Nube usa Google Identity Services, Google Picker y Drive API v3 desde el navegador. Solicita únicamente `drive.file`. El token OAuth vive en memoria; el cliente OAuth público, la clave API restringida y el número de proyecto se guardan en el almacenamiento local del navegador. Nunca introduzcas un secreto OAuth en esta PWA. La carpeta principal se elige con Picker, sin incluir su ID privado en el repositorio. Las carpetas preexistentes de cada categoría se autorizan por separado con **Vincular carpeta de esta categoría**; la app no presupone acceso a todo el árbol.

En Google Cloud Console: crea o selecciona un proyecto, habilita Google Drive API y Google Picker API, configura la pantalla de consentimiento y agrega tu cuenta como usuario de prueba si la aplicación está en pruebas. Crea un cliente OAuth de **Aplicación web** con origen JavaScript `https://josue22islas.github.io`. Crea una clave API para Picker restringida por referente HTTP a `https://josue22islas.github.io/*` y por API a Google Picker API. Copia el ID de cliente, la clave API y el número de proyecto en **Nube → Configuración de Google Cloud**. Después, conecta Google, selecciona la carpeta existente y vincula las carpetas de categorías necesarias. En un servidor local, agrega también el origen de desarrollo al cliente OAuth y al referente de la clave.

Una subida confirmada entra en una cola local por cliente OAuth, cuenta y carpeta. La transferencia muestra porcentaje y, si falla, conserva la copia en IndexedDB y permite **Reintentar subidas pendientes**. Se consulta la huella SHA-256 en la carpeta de destino antes de crear una copia. No borres el almacenamiento del sitio mientras haya libros pendientes. La cola guarda identificadores de libros, nunca documentos ni tokens; las copias originales permanecen en IndexedDB. Las peticiones a Drive usan `no-store`, y el Service Worker solo almacena los recursos públicos enumerados y las bibliotecas PDF/Word. No se cambian permisos compartidos ni se borran archivos remotos.

**Verificación de esta revisión:** OAuth, Picker, importación, subida, descarga y deduplicación se probaron en Chrome y GitHub Pages con archivos pequeños. Se revisó la sintaxis JavaScript y el diff. Siguen pendientes una prueba real sin conexión, interrupción de red durante transferencia, expiración del token, persistencia tras cerrar Chrome y pruebas en Safari, Android y PWA de iPhone. La app no debe presentarse como sincronización completa entre dispositivos: progreso, favoritos, marcadores y categorías siguen siendo locales. Las subidas reanudables y la renovación silenciosa de tokens no están implementadas; si expira el token, hay que conectar de nuevo. En iOS, Safari puede liberar datos del sitio bajo presión de almacenamiento; conserva una copia de tus libros.

Archivos modificados en V24: `drive-library.js` (creación de carpeta para categoría nueva), `index.html` (acción de creación), `sw.js` (versión de caché) y este `README.md`. Registro de cambios: 2026-12-09, V24, se confirmó la integración real con Drive en Chrome y se agregó la creación explícita de una carpeta de categoría dentro de la raíz existente.

Prototipo inspirado en la grabación de la interfaz de lectura enviada por el usuario. Código original HTML, CSS y JavaScript, sin servidor de procesamiento de documentos.

[Abrir Mi biblioteca en GitHub Pages](https://josue22islas.github.io/folio-web-reader/)

## Inicio rápido en Windows

1. Extrae el ZIP en una carpeta.
2. Abre una terminal en la carpeta `folio-web`.
3. Ejecuta `py -m http.server 8000` (Python 3). Alternativa: `php -S localhost:8000` si tienes PHP disponible.
4. Abre `http://localhost:8000` en Chrome, Edge o Safari. Puedes usar también Live Server de VS Code o colocar los archivos en `htdocs/folio-web` de XAMPP.
5. Selecciona Importar documento para cargar un PDF o DOCX, o Volver a leer para ver el cuaderno de demostración.

La versión HTML de archivo único tiene el mismo código integrado. Es posible abrir la muestra directamente en un navegador; para la importación se recomienda HTTP local o HTTPS. Para acceder desde un teléfono, despliega la carpeta en un servidor estático HTTPS o usa tu servidor de desarrollo en la red local.

## Implementación

- `index.html`: biblioteca, lector, diálogos, controles e iconos SVG.
- `style.css`: diseño adaptable, temas, panel inferior y superficies de papel.
- `app.js`: importación, paginación, animación interactiva de papel curvado por segmentos, navegación, búsqueda, marcadores y preferencias.
- PDF.js 4.10.38: render de páginas bajo demanda; búsqueda mediante texto extraído; imágenes originales forman parte de la página.
- Mammoth 1.10.0: convierte Word a HTML semántico, con imágenes embebidas.
- DOMPurify 3.3.0: sanea el HTML importado. Se bloquean enlaces externos, estilos importados e imágenes remotas para evitar solicitudes externas desde el documento.

Las tres bibliotecas externas se descargan desde CDN cuando se importa un documento. Se necesita conexión para descargarlas. No se envía el archivo a esos CDN. No hay backend ni cuentas. El ejemplo incluido funciona sin descargar bibliotecas externas.

## Uso

- Desliza horizontalmente para pasar de página; toca el centro para ocultar/mostrar herramientas. También funcionan las flechas del teclado y los bordes de la página.
- `Aa`: seis temas, tamaño de letra (Word) o zoom (PDF), luminosidad visual, tipografía, interlineado, márgenes y modo vertical.
- El ejemplo y los DOCX usan un tamaño automático de 16 a 18 px con la configuración estándar del navegador. Los botones de tamaño de `Aa` permiten fijarlo manualmente. **Restablecer ajustes** recupera la escala automática.
- Marcador: guarda o elimina la página actual. Menú de contenido: capítulos y marcadores.
- Barra inferior: salto a una página; menú de tres puntos: búsqueda e importación.
- Preferencias y números de página se guardan localmente cuando el navegador admite localStorage. Los archivos no se guardan permanentemente: vuelve a importar el mismo archivo para recuperar su progreso.

## Alcance y limitaciones

- PDF conserva su composición y no tiene reflujo de texto. Los filtros de tema cambian visualmente la página, incluidas sus fotografías; no editan el PDF. Los PDF escaneados se ven, pero no se pueden buscar sin una capa de texto u OCR.
- Word se reorganiza en páginas según el tamaño de pantalla. Conserva texto, formato semántico básico, imágenes ráster compatibles, listas y tablas sencillas. No reproduce con exactitud las fuentes, posiciones absolutas, gráficos de Word, cuadros de texto, ecuaciones, encabezados ni pies de página complejos. Las tablas largas se dividen y los bloques demasiado grandes tienen desplazamiento interno.
- Los marcadores de Word están asociados al número de página; el cambio de tipografía o pantalla puede cambiar su correspondencia con el texto.
- La animación es una aproximación web de la curvatura observada en el video, no el motor nativo de Apple. No garantiza el mismo rendimiento en todos los teléfonos.
- Límite de importación de 100 MB; los documentos grandes pueden requerir tiempo y memoria. La biblioteca mantiene un solo documento activo.
- Pendiente: almacenamiento de biblioteca con IndexedDB, reanudar archivos sin reimportar, OCR opcional, marcadores por posición semántica, pruebas en iOS/Android reales y empaquetado local de dependencias para uso sin conexión.

## Validación realizada

- Validación original: sintaxis JavaScript con Node. Pruebas de interfaz en Chromium a 390 × 844 con la muestra, arrastre, tema, tamaño de letra, marcador y búsqueda.
- Validación para Pages: Chromium 131 a 390 × 844 con la aplicación servida bajo `/folio-web-reader/`. Se importaron por el selector de archivos un PDF de dos páginas y un DOCX de varias páginas. Ambos contenían una imagen PNG de prueba. Se comprobó la decodificación y el color de la imagen visible en ambos formatos, la curvatura al arrastrar la muestra y el avance animado por teclado en los documentos importados.
- En la prueba local se usaron copias de las cuatro dependencias exactas descargadas de sus CDN.
- Validación en GitHub Pages: Chrome cargó las dependencias directamente. Se importaron un PDF de dos páginas y un DOCX paginado en cuatro. Se comprobó la imagen incrustada de cada documento y el avance y retroceso de página con la animación de 28 segmentos.

## GitHub Pages

El sitio se sirve directamente desde los archivos estáticos del repositorio. En **Settings → Pages → Build and deployment** quedó configurado **Deploy from a branch**, con la rama **main** y la carpeta **/(root)**. El archivo `.nojekyll` permite publicar los archivos tal como están y las rutas relativas de `index.html` funcionan bajo `/folio-web-reader/`.

Después de desplegar, abre la URL que muestra Pages y comprueba que la biblioteca muestre el ejemplo. Importa un PDF de varias páginas con una imagen y un DOCX con una imagen insertada. Verifica que ambos muestren contenido e imágenes, y que se pueda avanzar y volver usando un arrastre horizontal o las flechas.

## PWA instalable (v11)
 
- Instala desde **Instalar Mi biblioteca** en la biblioteca, o desde Safari → Compartir → Agregar a inicio → Abrir como app web (si aparece). Android: Chrome → menú → Instalar aplicación.
- Iconos vectoriales SVG de 192 y 512 px para el manifiesto. La carga binaria de PNG no se completó; pendiente añadir apple-touch-icon PNG de 180 px y verificar la apariencia del icono en iOS. Icono de libro estático en la pantalla de inicio cuando el navegador lo admite; animación de hoja dentro de Folio instalado. Respeta reducción de movimiento. Manifiesto standalone con rutas relativas para GitHub Pages.
- Service worker: guarda interfaz y ejemplo tras primera carga en HTTPS; **Preparar sin conexión** descarga las dependencias PDF.js, worker, Mammoth y DOMPurify. La disponibilidad offline depende de conservar la caché; los archivos del usuario no se almacenan persistentemente y deben reimportarse. Actualizaciones no fuerzan recarga de un documento abierto.
- Validación de sintaxis y referencias; instalación, ejecución sin red y animación en dispositivos físicos pendientes.
 
## Registro de cambios

### 2026-12-09 · Google Drive — respaldo explícito (v22)

- Pestaña Nube con configuración local, Google Identity Services OAuth 2.0, permiso limitado drive.file, token temporal en memoria, desconexión y estado de conexión. No se almacenan tokens ni secretos en GitHub. Las credenciales públicas del proyecto (cliente OAuth, clave API restringida y número de proyecto) se introducen en la app.
- Configuración en Google Cloud: habilitar Google Drive API y Google Picker API; configurar pantalla de consentimiento y usuario de prueba; crear cliente OAuth tipo Aplicación web con origen JavaScript autorizado `https://josue22islas.github.io` (sin ruta); crear clave API restringida a Picker API y referente `https://josue22islas.github.io/*`; obtener número del proyecto. No se requiere secreto de cliente en el navegador. Usar un proyecto propio.
- Seleccionar carpeta existente vía Picker; con drive.file es necesario vincular explícitamente las subcarpetas por categoría, ya que la autorización de la carpeta superior no otorga acceso a todos sus hijos. Alternativa: crear carpeta administrada por la app y subcarpetas al subir; confirmar para evitar duplicar una carpeta existente. Se comprueba el árbol accesible y el permiso de escritura. Selección y mapas quedan locales y separados por cliente/cuenta/carpeta.
- Subida explícita por libro con confirmación, archivo original y propiedad SHA-256 para evitar duplicados en la carpeta destino. Catálogo de copias creadas por la app para esa raíz; selección de otros PDF/DOCX con Picker; descarga e importación con el lector existente e IndexedDB. No se sobrescribe ni borra contenido remoto. Las copias locales no se expulsan. No se sincronizan todavía progreso ni marcadores entre dispositivos. La descarga elige la categoría indicada; documentos previamente importados conservan su categoría.
- Dependencias Google se cargan bajo demanda online; el service worker no guarda solicitudes autenticadas. El lector y almacenamiento local siguen funcionando sin conexión si los recursos están preparados. Límite de 100 MB por archivo; multipart inicial sin reanudación, por lo que una interrupción puede exigir repetir.
- Pruebas de sintaxis, validación de identificadores, escape de consultas e integración estática. Pendiente configurar un cliente real y probar OAuth, Picker y transferencia en navegador/iOS. No se ha subido ningún libro privado durante el desarrollo.


### 2026-12-09 · Cuadrícula completa de categorías (v21)

- Mis categorías → Ver todas despliega tarjetas para las 15 categorías/subcategorías iniciales y todas las personalizadas, con iconos por temática, nombre, ruta superior cuando corresponde y contador real de libros (incluye descendientes). Ver menos recupera la vista rápida de seis grupos y carpetas personalizadas.
- Cada tarjeta mantiene el filtro y selecciona la categoría de la próxima importación. Se añade una indicación de categoría activa con Quitar filtro, incluso si se contrae la cuadrícula. Las categorías personalizadas sin icono temático utilizan carpeta.
- No se cambia IndexedDB, la organización de archivos, el lector ni los permisos de Drive. Se actualiza la caché PWA. Pruebas de lógica de cuadrícula, iconos, sintaxis y referencias HTML; pendiente comprobación visual en dispositivo.


### 2026-12-09 · Categorías personalizadas (v20)

- Mis categorías → + Nueva: permite crear carpetas de clasificación y subcategorías de hasta cuatro niveles. La nueva categoría aparece como mosaico con contador real, en el filtro y en los selectores de importación y reasignación de libros.
- IndexedDB versión 2 agrega únicamente el almacén `categories`, con clave de ruta normalizada para evitar duplicados; conserva `books` y `files` sin borrarlos. Los nombres admiten 1–60 caracteres y se validan antes de la escritura. El guardado funciona localmente sin internet.
- No se crean carpetas en Google Drive desde la PWA hasta conectar OAuth; el formulario indica esa limitación. Los nombres de categorías existentes se mantienen y no se altera el lector.
- Validación de sintaxis, referencias y reglas de nombres/jerarquía. Pendientes pruebas reales de migración IndexedDB y persistencia en iPhone.


### 2026-12-09 · Rediseño de biblioteca (v19)

- Recupera la propuesta visual original: crema y verde bosque, encabezado con nube y ajustes, buscador, filtros Todos/Favoritos/Sin conexión, tarjeta Continuar leyendo, seis grupos de categorías con cantidades reales, botón Agregar libro y barra inferior Biblioteca/Lectura/Descargas/Nube.
- Las categorías conservan la clasificación completa de 15 opciones; Otros agrupa las categorías fuera de los cinco grupos principales. Los mosaicos filtran el catálogo; Ver todas ofrece el selector completo. Se conservan filtros Leyendo/Terminados, edición de categoría, favoritos y eliminación confirmada.
- Continuar leyendo reabre el libro local más reciente y su progreso; cuando no hay libros, permite abrir la muestra. Descargas muestra las copias locales y la preparación offline; Nube muestra el estado real de OAuth pendiente; ajustes abre almacenamiento y PWA. No se muestran libros ni cantidades ficticias.
- No se cambia la base de datos IndexedDB, sus claves, los archivos guardados ni el motor de lectura. Se actualiza caché PWA. Validación de sintaxis, referencias de interfaz y lógica de agrupación; pendiente revisión visual/táctil real en iOS y Android.


### 2026-12-09 · Biblioteca local multidocumento (v18)

- Interfaz de importación por categoría, catálogo, búsqueda, favoritos, Leyendo/Terminados, progreso, reapertura y eliminación confirmada.
- IndexedDB: metadatos y originales en almacenes separados con escritura transaccional; SHA-256 cuando Web Crypto está disponible. Se valida el documento antes de guardarlo. Si falla el guardado, se permite leer con aviso. Límite por archivo: 100 MB.
- Progreso y marcadores locales, almacenamiento estimado, solicitud de persistencia y preparación offline de dependencias PDF/Word mediante el service worker. No se eliminan libros automáticamente mientras no exista respaldo en la nube.
- Se mantienen lector, animaciones CSS/WebGL y PWA. No se publican identificadores de carpetas privadas, archivos ni secretos. Google Drive aún no está conectado: OAuth y sincronización pendientes.
- Validación de sintaxis, filtros y conexiones estáticas. Pendiente prueba real de importación, IndexedDB, cuota y modo avión en iOS/Android.


### 2026-12-09 · Stable Text & Hybrid Rendering 3.1 (v17)

- En WebGL, la parte plana de la página de avance conserva el nodo HTML original, sin escalarlo, trasladarlo ni sustituirlo por una captura. Se recorta con un polígono obtenido de la misma línea de pliegue que utiliza el motor gráfico. En retroceso se usa una página HTML del contenido anterior recortada de igual manera.
- El renderizador divide los triángulos que cruzan la línea del pliegue en coordenadas materiales, comparte intersecciones entre aristas y dibuja únicamente la zona doblada. Los vértices nuevos permanecen en el plano exacto del papel, con UV coherentes. Se reutilizan buffers de trabajo; las mallas siguen adaptándose entre giros.
- Texturas más nítidas hasta DPR 2, límite 2048 px y 2.4 megapíxeles. Para la página actual se captura una copia del DOM visible y se conservan propiedades tipográficas adicionales. La captura sigue siendo una aproximación, especialmente para Word; no se garantiza fidelidad píxel a píxel en la región curva.
- Se conserva el respaldo CSS, el anclaje al dedo, el retroceso inverso, el límite lateral, los materiales y la PWA. Se limpian recortes al finalizar, cancelar o perder el contexto WebGL.
- Validación automatizada de sintaxis, recorte, área y coordenadas de las mallas. Pendiente verificación visual en navegador/dispositivo, alineación real de texturas, rendimiento y compatibilidad Safari.


### 2026-12-09 · Verificación de captura WebGL (v16b)

- Corrige el reconocimiento de colores RGB para preparar las texturas. Se comprueba el analizador con RGB real. El panel de animación indica el motor utilizado en el último giro (WebGL o CSS de respaldo) para verificar el funcionamiento en el dispositivo.


### 2026-12-09 · Real Paper Physics 3.0 — WebGL experimental (v16)

- Aa → Personalizar → Animación de lectura → Motor gráfico → WebGL (experimental). CSS permanece predeterminado y disponible como respaldo. La opción se conserva en preferencias locales.
- `paper-webgl.js`: malla indexada continua, textura única por hoja, profundidad y sombreado interpolado GLSL. Reutiliza contexto, buffers y textura; niveles 24×40, 40×60 y 64×96 adaptados entre giros por intervalo de fotogramas. Resolución limitada. Proyección ortográfica y vértice de agarre incluido en la malla. Radio variable y ligera variación transversal del pliegue para aproximar una flexión cónica; no es una simulación física exacta.
- Capturas anticipadas de hasta tres páginas: PDF por Canvas (temas con filtros no comprobados pasan a CSS); Word mediante copia de estilos calculados en SVG foreignObject, lectura de píxeles y rechazo de capturas vacías/contaminadas o contenido complejo. Safari puede rechazar este método, por lo que Word puede seguir usando CSS. No se envían documentos a servicios externos. El HTML original se conserva durante la lectura; no se sustituye contenido ni se cambia paginación.
- Si falta una textura, WebGL no está disponible, falla la inicialización o se pierde el contexto, se utiliza CSS. Se mantiene el anclaje, límite lateral de 50°, retroceso horizontal inverso, materiales, reducción de movimiento, sombras y PWA. Sombras proyectadas siguen usando el gradiente existente, no mapas de sombras 3D.
- Validación automatizada de sintaxis, malla, índices, coordenadas de agarre y extremos geométricos. Pendiente: compilación real de shaders, validación visual de capturas Word/PDF, medición de FPS y pruebas Safari/iPhone/Android. No se garantiza eliminación de todos los artefactos. Gravedad completa, nueva toma durante la liberación y texturas Word de fidelidad exacta permanecen pendientes.


### 2026-12-09 · Real Paper Physics 2.0 — primera integración (v15)

- Curvatura premium de radio variable: perfil continuo de flexión con tabla de integración reutilizable, mezcla gradual con la curvatura cilíndrica según inclinación y material. La inversa del mismo perfil mantiene el anclaje geométrico del dedo en el cono lateral permitido de 50°. Es una aproximación unidimensional mediante tiras, no una malla cónica 3D.
- Estabilidad: distribución de tiras con índice de costura estable durante el agarre, reutilización del cálculo de bordes compartidos, preparación anticipada de contenedores y reutilización de la página visible para el avance. Capas de iluminación de color fijo con opacidad cuantizada; sombra dependiente de altura y lomo discreto.
- Liberación desde la geometría exacta del último fotograma en ambos sentidos, flexión secundaria acotada que desaparece en los extremos, duración según el material. Mantiene retroceso horizontal inverso, cancelación, reducción de movimiento y límite lateral.
- Aa → Personalizar → Animación de lectura → Material del papel: clásico, fino, antiguo y grueso. Cambia radio, perfil de flexión y tiempo de asentamiento, no el color del tema ni el contenido. Preferencia local persistente.
- Se actualizan las versiones de JS/CSS y caché PWA; se conserva nombre, icono y datos existentes. Pendiente: malla cónica 3D/WebGL, recuperación de agarre durante el asentamiento, simulación de gravedad completa, pruebas visuales Safari/Android y medición real de FPS.


### 2026-12-09 · Cambio de nombre visible (v14)

- La aplicación pasa a llamarse **Mi biblioteca** en el manifiesto PWA, título de Safari, biblioteca, pantalla de apertura, instalación y actualización. Se conservan el icono, URL, identificador del manifiesto, alcance, claves de almacenamiento y motor de lectura. Se actualiza la versión de la caché y de los recursos modificados.
- Las instalaciones existentes pueden conservar el nombre anterior; para obtener el nombre nuevo puede ser necesario volver a agregar la app. Guardar los datos locales importantes antes de eliminar una instalación.


### 2026-12-09 · Icono de inicio iOS (v12)

- Se agrega `apple-touch-icon.png` opaco de 180 × 180 px a la raíz, rasterizado del libro original de Folio. Se sustituye la referencia SVG de Apple por PNG, se añade al manifiesto y se versionan la URL del icono, el manifiesto y la caché PWA. Android conserva los SVG de 192/512 px; los PNG adicionales de Android quedan pendientes.
- Si Safari conserva el icono genérico, cerrar el diálogo de instalación, abrir la URL actualizada y volver a Agregar a Inicio. Si ya se instaló, podría requerir reinstalación (puede perder datos locales; guardar la información necesaria antes). Pendiente verificar el icono en el iPhone físico.


### 2026-12-09 · PWA e icono animado de apertura
- Se añade manifiesto, service worker, controles de instalación/offline, iconos y animación de inicio. Se preserva app.js V10.


### 2026-12-09 · Tipografía adaptable (v10)

- Se redujo el título de la biblioteca a una escala de 32 a 52 px. En el lector, la escala de 16 a 18 px y las proporciones de los encabezados se aplican a la muestra y los DOCX, tanto en el cálculo de páginas como en la lectura. El texto se alinea al inicio y las tablas tienen un mínimo de 14 px con las preferencias estándar del navegador.
- El tamaño anterior de 19 px pasa al modo automático. Se conservan otros tamaños personalizados. El control `Aa` permite elegir tamaños manuales de 13 a 32 px. En PDF sigue controlando el zoom de la página.
- Se actualizaron las versiones de JavaScript y CSS en `index.html`.
- Validado en Chromium a 320, 390, 640 y 1280 px. Se comprobó el ajuste manual, el restablecimiento, la persistencia, la paginación con imágenes en DOCX y PDF y el zoom de PDF.

### 2026-12-09 · Movimiento continuo y asentamiento natural (v9)

- Corrige la sensación de giro brusco de v8: el modo premium sustituye la aceleración inicial intensa de ease-out cúbico por una curva quíntica monótona con velocidad inicial limitada según el impulso del gesto y frenado progresivo hasta velocidad cero. Duración natural nominal de 420–800 ms al avanzar y 340–700 ms al cancelar, según recorrido restante; ajustes Suave y Rápida conservados. La duración efectiva varía moderadamente con el impulso.
- La geometría exacta al soltar se interpola hasta el pliegue final sin saltar a la fórmula de arrastre anterior; se elimina el cierre anticipado que truncaba una hoja al tocar durante el último 10% del giro. Los botones conservan la cola acotada de cambios consecutivos.
- El sombreado premium mezcla gradualmente anverso y reverso en torno al punto de giro; se sustituye la sombra interna de gran tamaño por capas de color y se utiliza amortiguación temporal independiente de la frecuencia de pantalla.
- La calidad adaptativa considera el tiempo de CPU de pintura y el intervalo observado entre fotogramas, sin prometer una tasa de FPS específica. El anclaje táctil directo permanece sin retardo artificial; no se modifican el límite de 50°, el retroceso inverso, los documentos ni los demás modos.
- Validación: sintaxis y pruebas de continuidad, monotonía, extremos, duración e impulso de la curva real; referencia visual revisada mediante fotogramas del video original. Pendiente prueba visual/táctil en Safari/iPhone, medición de FPS y publicación.


### 2026-12-09 · Curvatura limitada al giro lateral de un libro (v8)

- Corrige el enrollamiento vertical de v7: el eje normal de la curvatura no supera ±50° respecto a la dirección horizontal, de modo que el avance siempre conserva una componente lateral.
- Desde las esquinas derechas o su punto medio, el avance premium requiere una tracción hacia la izquierda (más de 2 px y al menos 30% de la magnitud vertical al iniciar). Un gesto puramente vertical no activa la hoja ni cambia de página; si ya se está arrastrando, el exceso vertical se limita progresivamente según la distancia horizontal, y devolver el dedo al eje inicial relaja el pliegue.
- El punto de agarre sigue coincidiendo geométricamente con el dedo en los movimientos permitidos. Fuera del cono diagonal de ±50° se prioriza la forma del libro, limitando la componente vertical; no se promete coincidencia exacta con el dedo fuera de ese límite.
- El umbral de finalización y la velocidad de impulso del avance anclado dependen del desplazamiento horizontal; un tirón vertical no puede completar por sí solo el cambio de página. Se evita convertir pequeños arrastres verticales en pulsaciones accidentales.
- Se conservan el retroceso horizontal inverso, el cambio libre de diagonal al avanzar, el anclaje, las sombras y la configuración existente. Sin cambios en PDF/DOCX.
- Validación: sintaxis, geometría real del agarre y pruebas de límites, activación y decisión de avance. Pendiente comprobar la apariencia, sensación táctil y rendimiento en Safari/iPhone y otros dispositivos.


### 2026-12-09 · Anclaje directo al dedo (v7)

- El avance en curvatura premium conserva las coordenadas locales exactas del punto de agarre, incluso si no se toca el borde. El eje de curvatura se obtiene del vector real de arrastre hacia el interior; el pliegue se resuelve mediante la inversa de la proyección cilíndrica para que el punto material coincida con el destino del dedo en cada fotograma.
- Se coloca un límite de tira en la proyección del agarre para evitar el error de interpolación de los 16–28 segmentos. El seguimiento no aplica retraso intencionado, amortiguamiento del ángulo, ni resistencia al desplazamiento del punto de contacto mientras está sujeto. Se agrupan eventos en requestAnimationFrame.
- Umbral premium de 2 px para iniciar el gesto, antes de la finalización con inercia. El arrastre vertical/diagonal se inicia desde el borde derecho y la hoja puede cambiar de inclinación durante el avance. Un movimiento hacia afuera relaja la hoja o limita su componente horizontal: no se invierte el sentido del pliegue. El límite anterior de 65° no se aplica a un arrastre interior casi vertical.
- Mantener el dedo inmóvil ya no levanta automáticamente la hoja, para evitar que se separe del punto tocado; una pequeña tracción ofrece la previsualización. Al soltar, se interpola desde la geometría exacta del último fotograma hasta completar o cancelar el giro, sin recuperar bruscamente la fórmula anterior.
- El retroceso conserva la animación horizontal inversa existente; el anclaje de material descrito se aplica al avance premium. No se modifican los otros modos de animación ni la importación de documentos.
- Validación: sintaxis y pruebas geométricas del código real en puntos de agarre, desplazamientos horizontales, diagonales, verticales, límites de tiras y retorno. Pendiente comprobar renderizado, percepción de latencia y funcionamiento táctil en Safari/iPhone y otros dispositivos.


### 2026-12-09 · Curvatura libre desde el centro del borde derecho (v6)

- En curvatura premium, la zona central del 25% derecho de la hoja permite iniciar el avance con arrastre horizontal, diagonal o vertical hacia arriba/abajo. Se mantiene la detección especial de las esquinas derechas.
- El ángulo del pliegue se calcula de forma continua a partir de la trayectoria desde el punto de agarre: de horizontal a inclinación negativa o positiva, hasta 65°, con zona neutra de 7 px y suavizado. Es posible cambiar de diagonal en el mismo gesto y volver al giro recto sin soltar.
- Se ajusta de forma continua la distancia de referencia del gesto en el modo libre para evitar saltos al atravesar el ángulo medio; se conserva la proyección, la cancelación, el radio flexible y la finalización con inercia. Mantener pulsado el centro derecho también permite previsualizar la hoja en modo premium.
- El retroceso sigue siendo exclusivamente horizontal e inverso. No se cambia el comportamiento de las esquinas izquierdas, ni PDF/DOCX, ni los modos clásica/deslizamiento/sin animación.
- Se versiona JavaScript. Validación automatizada de sintaxis y lógica de activación, cambio de signo, zona neutra, límites, reconstrucción de tiras, retorno y retroceso. Pendiente comprobar la sensación táctil y la geometría visual en Safari/iPhone y documentos reales.


### 2026-12-09 · Folio Premium Page Curl Engine (v5)

- Motor premium predeterminado: ángulo variable limitado a las esquinas derechas al avanzar; radio flexible, resistencia cerca del final, velocidad de suelta, asentamiento amortiguado y cancelación. Retroceso horizontal reproduce la hoja anterior en tiempo inverso.
- Sombra de contacto/proyección, reflejo sutil y reverso semitransparente con papel adaptado al tema; borde de hojas opcional. Aproximación por tiras CSS, no simulación física 3D exacta.
- Mantener la esquina derecha pulsada 280 ms en modo inmersivo o zona libre de controles inicia una previsualización; soltar sin arrastrar cancela. Cola limitada a dos giros consecutivos de botones/teclado; al final de un giro comprometido se puede iniciar otro gesto.
- Se reutilizan hasta 28 contenedores de tiras, se clona una plantilla por giro, se liberan los nodos de contenido al terminar y se agrupan movimientos en requestAnimationFrame. Calidad premium adaptativa de 16–28 tiras según tiempo de CPU medido; no equivale a una medición de FPS/GPU. PDF precarga páginas vecinas y no inicia una transición si el destino aún está pendiente.
- En Aa → Personalizar → Animación de lectura: premium, clásica, deslizamiento o ninguna; velocidad suave/natural/rápida; sombras, bordes, sonido de papel sintetizado (apagado por defecto) y háptica (si existe navigator.vibrate). Preferencias locales y respeto de reducción de movimiento del sistema.
- Se versionan JavaScript y CSS. Se mantienen importación, paginación, imágenes, temas y controles existentes. Pendiente medición real de fluidez, pruebas táctiles Safari/Android y validación de PDF/DOCX en navegador.


### 2026-12-09 · Retroceso como desenrollado inverso (v4)

- Al avanzar se conserva la hoja actual como superficie móvil y la siguiente debajo; al retroceder, la hoja anterior es la superficie móvil y la actual permanece debajo hasta quedar cubierta.
- El retroceso reproduce la curvatura horizontal en tiempo inverso (plegada a la izquierda → extendida), sin dobleces diagonales a la izquierda. La proyección del arrastre hacia la derecha aumenta el progreso y la cancelación devuelve la hoja anterior a su estado plegado.
- Se conserva el giro diagonal superior/inferior únicamente al avanzar desde las esquinas derechas, además de los gestos, temas y procesamiento de PDF/DOCX. Se versiona `app.js` para evitar caché antigua.
- Validación geométrica: posiciones inicial/final de la hoja y sentido de arrastre. Pendiente prueba visual en navegador/dispositivo y despliegue de Pages.


### 2026-12-09 · Curvatura diagonal solo al avanzar (v3)

- Por solicitud del usuario, el doblez diagonal y la activación mediante arrastre vertical se limitan a las esquinas superior e inferior derechas, para avanzar.
- Retroceder conserva el giro horizontal original desde cualquier altura, incluidos los gestos horizontales desde las esquinas izquierdas. El arrastre puramente vertical a la izquierda ya no inicia un cambio de página. El giro desde el centro continúa siendo horizontal.
- Se actualiza la versión de JavaScript en `index.html` para invalidar la caché. Sin cambios al procesamiento de documentos ni a los temas.
- Validación lógica: comprobación de zonas de activación y del eje de giro en ambos sentidos. Pendiente prueba táctil en dispositivo y publicación de Pages.


### 2026-12-09 · Corrección del gesto de esquina (v2)

- Las cuatro esquinas seleccionan el sentido según el borde de origen y aceptan arrastres verticales hacia el centro o diagonales; no se exige desplazamiento horizontal mínimo en estas zonas. El eje se inclina hasta 45° y se conserva el giro horizontal en el centro.
- Los eventos se detectan también sobre las zonas de esquina de las barras superior e inferior, sin sustituir las pulsaciones normales de sus botones. Se añade respaldo táctil para WebKit sin Pointer Events, tratamiento de cancelación y supresión del clic accidental después del arrastre.
- PDF sin zoom permite el gesto diagonal; PDF ampliado conserva su desplazamiento. Se conservan los controles y el modo de desplazamiento vertical.
- `index.html` versiona las rutas de JavaScript y CSS para evitar reutilizar recursos anteriores tras desplegar.
- Validación: comprobación matemática de sentido y proyección de los gestos; pendiente prueba visual en Safari/iPhone, documentos reales y comprobación de Pages.


### 2026-12-09 · Curvatura diagonal desde las esquinas

- Motor de 28 tiras orientadas según la altura inicial del gesto: arriba y abajo inclinan el eje hasta 36°, centro conserva el giro recto. Funciona al avanzar y retroceder.
- La distancia proyectada sobre el eje del doblez controla el progreso; el gesto invertido o insuficiente devuelve la hoja a su posición. La sombra se orienta con el pliegue.
- Se ajusta `touch-action` para permitir el arrastre diagonal y conservar el desplazamiento de PDF ampliado y bloques desbordados.
- Validación previa a la publicación: Chromium con pantalla móvil simulada, arrastre con ratón desde las cuatro esquinas y el centro, avance, retroceso y cancelación. Sin errores JavaScript observados. Pendiente verificar en dispositivos físicos, documentos importados y sitio publicado.


### 2026-12-09 · Publicación de Folio v0.1 en Pages

- Se conservó el código fuente del paquete original y su iniciador de Windows.
- Se añadió `.nojekyll` y se documentó la publicación estática desde `main` y la comprobación posterior al despliegue.
- Se registraron las pruebas de importación, imágenes y cambio de página.
- Se publicó la aplicación desde la raíz de `main` y se repitieron las pruebas de PDF y DOCX en el sitio público.
- En cada modificación, actualiza las secciones afectadas de este README y deja constancia de los cambios y las pruebas ejecutadas.

## Referencias de dependencias

- https://mozilla.github.io/pdf.js/
- https://github.com/mwilliamson/mammoth.js
- https://github.com/cure53/DOMPurify


### 2026-12-10 · Real Paper Physics 4.0 — Rust experimental (v27)

- Conserva los cambios de Drive y lector existentes. Motor adicional Rust + WebGL, con selección Aa → Personalizar → Motor gráfico. El HTML plano sigue nativo y la zona curva usa WebGL.
- rust-paper contiene el núcleo Rust sin dependencias: perfil de papel de 96 muestras, deformación, recorte exacto de triángulos, vértices compartidos y buffers reutilizables. El puente paper-rust.js comparte vistas de memoria WASM con JavaScript; copia inicial de malla y subida GPU siguen necesarias. Si el binario falta, no compila o falla durante el giro, usa WebGL/JS; CSS sigue como respaldo de WebGL.
- Perfilador: tiempo medio de geometría y promedio de intervalo de fotogramas del último giro WebGL; no equivale a una medida de GPU ni a una garantía de FPS. Se conserva la calidad adaptativa y caché de texturas anteriores. WASM se cachea después de una descarga exitosa; no impide instalar la PWA si falta.
- Compilar: rustup target add wasm32-unknown-unknown; cargo test --manifest-path rust-paper/Cargo.toml; cargo build --manifest-path rust-paper/Cargo.toml --release --target wasm32-unknown-unknown; copiar rust-paper/target/wasm32-unknown-unknown/release/paper_physics.wasm a paper-physics.wasm en la raíz. El flujo de GitHub Actions compila y genera el artefacto; debe publicarse el binario en main para Pages. 
- Pendiente: confirmar compilación y paridad real del binario, comparar tiempos en Safari/Android y decidir si merece migrar deformación a vertex shaders o introducir SIMD explícito. No se activa Rust por defecto ni se promete mejora de FPS.

- Compilación CI confirmada: pruebas nativas, construcción wasm32, instanciación y ABI versión 1 superadas en Actions #48673766464. Binario publicado en main, SHA-256 según CI: fad52c793955548955a8b450aaf3196df290e8689eb85d5ec66424e1d3880dfa. La PWA precarga el binario junto al shell. Sigue pendiente la comparación visual y de rendimiento real.


### 2026-12-10 · Smart Adaptive Reading Engine 1.0 (v28)

- PDF: Ajuste inteligente por defecto (mediana ponderada del tamaño del texto estimado en pantalla; umbral 15 px; recorte conservador de márgenes claros con límites y relleno), Original sin recorte, Lectura adaptable bajo selección explícita en Aa. Render de alta densidad limitado a 4.2 megapíxeles y escala 4; zoom conserva proporciones.
- Reflow de páginas de texto sencillo mediante PDF.js y paginador HTML; lectura con 13–32 px, interlineado, fuente, márgenes y preferencias locales por libro. Páginas escaneadas, imágenes, formas, tablas potenciales, columnas, orden dudoso y páginas sin texto suficiente conservan render original. No OCR; máximo 500 páginas para reflow. Detección heurística conservadora, no garantía de estructura semántica perfecta.
- Ancla de página de origen y desplazamiento de texto aproximado; marcadores y progreso persistidos en números de página del PDF original, sin modificar los archivos ni Google Drive. Motor CSS/WebGL/Rust conservado; HTML puede usar respaldo CSS si la captura GPU falla. La página original es siempre recuperable.
- Dependencias offline existentes y nuevo módulo precacheado. Pruebas estáticas y lógica aislada; pendientes pruebas reales en Safari/iPhone con PDF de texto y documentos mixtos. No se promete nitidez por encima de la resolución de PDF escaneado.


### 2026-12-10 · Corrección de importación y categoría destino (v29)

- Se captura la categoría al abrir el selector de archivos o soltar el archivo, antes de cualquier operación asíncrona. La escritura de metadatos y Blob verifica la categoría en la misma transacción IndexedDB; no cae silenciosamente en Sin clasificar. Reimportar una copia SHA-256 actualiza la clasificación local sin duplicar el archivo ni perder favoritos o marcadores.
- Agregar libro incluye Guardar también en Google Drive, visible y habilitado cuando hay autorización activa y carpeta principal vinculada. Guarda primero localmente, luego intenta el respaldo en la categoría registrada. Si falla, conserva el libro y registra la subida pendiente en el ámbito de cuenta/carpeta; se puede reintentar desde Nube. También hay acción Subir a Drive por libro.
- Se comprueba la ruta exacta de la carpeta destino, se reutilizan carpetas accesibles y no se crean carpetas no autorizadas en una raíz existente. Las raíces administradas pueden crear sus subcarpetas. El estado de respaldo comprueba huella y carpeta, no solo la huella. No se mueven ni borran copias remotas anteriores. La autorización limitada sigue vigente; pueden requerirse Picker y acceso a padres. 
- Actualización PWA sin borrar IndexedDB; preserva lectura adaptable y motores de animación. Validación de sintaxis e integración; pendientes pruebas reales OAuth, importación y subida desde iPhone.

- v29b: protege la cuenta/carpeta seleccionada al iniciar la importación, evita compartir la exclusión de operaciones entre importaciones concurrentes y comprueba cambios de categoría antes de subir. Ocho pruebas de la lógica transaccional con dobles de IndexedDB (dos órdenes de resolución); no sustituyen una prueba real del navegador.


### 2026-12-10 · Confirmación de respaldo y diagnóstico de Drive (v30)

- Una subida solo se confirma tras consultar metadatos y comprobar carpeta padre, tamaño y huella SHA-256 registrada; el estado de catálogo también verifica esos datos. No se elimina la copia local.
- Se conserva la cola autorizada al guardar el original, incluso si expira el token durante la importación. No se transfiere a una cuenta/raíz distinta. Errores por libro persistentes, motivo de respuesta de Drive, acción Vincular categoría en Nube y acceso directo al destino al fallar una subida manual.
- No se tuvo acceso al IndexedDB ni a la sesión OAuth del iPhone, por lo que no se pudo recuperar el archivo ni reproducir el error concreto de autorización. Pruebas de lógica de confirmación y sintaxis; transferencia real pendiente.


### 2026-12-17 · Category Icon Library (v35)

- Nueva categoría incluye 62 iconos SVG locales, siete grupos temáticos, búsqueda por etiquetas y sinónimos en español, vista previa y sugerencia automática basada en nombre. Seleccionar una categoría existente permite Cambiar icono y restaurar el automático.
- IndexedDB v3 añade exclusivamente el almacén categoryIcons, separado de libros, archivos y categorías. Se preservan los registros existentes; la creación/eliminación de una categoría y su icono se escriben en una transacción. Los iconos personalizados son locales, no modifican las carpetas ni permisos de Drive. Catálogo propio sin CDN, incluido en precache PWA; funciona sin conexión.
- Se conservan el diseño, los filtros, el lector y la versión actual de Drive v34. Validación de sintaxis, búsqueda y sugerencias, IDs HTML y referencias de caché; pendiente verificar interacción y migración real en Safari/iPhone.


### 2026-12-18 · Adaptive Page Height (v36)

- Dimensiones compartidas entre página, texto, PDF y captura de la animación, basadas en el área del lector, viewport visible sin zoom y altura real de controles. En móvil se eliminan cabeceras/números duplicados dentro del papel, se reserva espacio para barras y se aprovecha el área restante. Recalcula tras rotación y cambios de viewport, aplazando durante importación o reflow. No fuerza una altura mínima superior al viewport.
- PDF: ajuste automático (página completa centrada), ajustar a altura y ajustar a ancho en Aa, preferencias por libro; no estira imágenes. Cuando el ajuste excede el área, permite desplazamiento interno y conserva navegación inferior. Modo inteligente solo recorta márgenes blancos si mejora el ajuste. Se mantiene modo original sin recorte y lectura adaptable; GPU usa respaldo CSS en páginas desplazables. Word se mide con sus preferencias propias al abrir desde un PDF; desplazamiento vertical utiliza altura real de las hojas.
- Conserva biblioteca, Google Drive, archivos originales, marcadores y motores existentes. Validación estática y pruebas de geometría con dimensiones y proporciones variadas; pendiente validar Safari/iPhone y Android con documentos reales.


### 2026-12-23 · Mis cuadernillos (v37)

- Crea y edita cuadernillos nativos .folionote (JSON v1 validado, sin HTML arbitrario). Editor por bloques: párrafo, título, subtítulo, listas, citas, negrita/cursiva por bloque, mover/eliminar. Guardado local con debounce, acción explícita Guardar, salida que guarda, control de conflictos por huella en IndexedDB. Se usa el almacén existente, no hay migración ni eliminación de libros. Leer usa el paginador HTML y los motores existentes; preferencias y categorías locales se conservan. Descarga e importación del original editable.
- Drive: respaldo explícito en la categoría seleccionada como versiones inmutables con SHA-256 y nombre fechado; no sobrescribe versiones anteriores. Las copias se pueden recuperar desde Nube. Verifica la huella del Blob y que la revisión local no haya cambiado durante la transferencia. Los reintentos explícitos respaldan la revisión local vigente. No es edición simultánea entre dispositivos; si se importa otra versión no se pisa la anterior. No exporta DOCX/PDF en esta primera versión; imágenes, edición por selección y colaboración son mejoras posteriores.
- Nuevo módulo precacheado para uso offline. Pruebas de formato y sintaxis, pendientes validación visual iOS y subida real OAuth.

- v37b: título interno independiente del nombre de respaldo, recuperación canónica de una versión desde Drive, lectura atómica de metadatos y contenido del cuadernillo, cierre desde lector hacia biblioteca y bloqueo de acciones durante respaldo. Pruebas transaccionales con dobles de IndexedDB, no sustituyen una prueba real.

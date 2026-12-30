# Arquitectura y geometría

La aplicación utiliza JavaScript, contratos TypeScript, Vite, Three.js y Manifold WASM. El cálculo
geométrico se ejecuta en un Web Worker; el hilo principal gestiona el formulario,
la previsualización y las descargas.

| Módulo de `src/` | Función |
| --- | --- |
| `geometry.js`, `kernel/mesh-validation.js` | Patrón hexagonal, recorte, anchura de huecos y validación de mallas. |
| `i18n.js`, `locales/`, `ui/language.js`, `model-text.js` | Selección de idioma, diccionarios ES/EN, formatos y textos del modelo. |
| `domain/options.js`, `domain/resolution/selection.js` | Compatibilidad entre opciones y valores iniciales compartidos por el editor y los lectores de archivos. |
| `matrix.js` | Memoria de las selecciones y transferencia de medidas entre borradores. |
| `recovery.js`, `local-storage.js`, `io/recovery.js` | Elección del trabajo, transacciones IndexedDB y lectura del formato local. |
| `application/session/reducer.js`, `editor.js`, `history.js` | Transiciones, revisión activa, borradores e historial de la sesión. |
| `application/session/jobs.js`, `proposals.js` | Turnos de cálculo, cancelación, caducidad y comprobación de propuestas. |
| `history.js`, `editor-history.js` | Adaptador del historial, botones, foco y atajos de teclado. |
| `io/config.js`, `io/legacy.js`, `io/historical.js`, `io/v5.js` | Lectura de archivos v1–v5, migración al estado del editor y escritura v5. |
| `domain/resolution/resolve.js` | Resolución de cotas, comprobaciones y colocación del grabado. |
| `domain/resolution/mount-profile.js`, `domain/resolution/mount-checks.js` | Diámetros, entrada, apoyo, recorrido de montaje, lente y precisión. |
| `domain/resolution/integrated.js`, `cartridge-solver.js` | Panal integrado, alojamiento del cartucho, aro, apoyos y tapón. |
| `domain/resolution/thread.js`, `domain/resolution/o-ring.js`, `domain/resolution/sleeve-ribs.js`, `slots.js` | Rosca, juntas, nervios, ranuras y banda de abrazadera. |
| `kernel/build.js`, `kernel/integrated.js`, `kernel/cartridge.js` | Construcción del cuerpo, cartucho y tapón. |
| `domain/resolution/coupon.js`, `kernel/coupon.js` | Selección de la superficie funcional y recorte de las probetas. |
| `kernel/thread.js`, `kernel/features.js` | Malla helicoidal, casquillo, gargantas, rebaje y ranuras. |
| `kernel/resources.js`, `adapters/manifold.js`, `adapters/sections.js` | Propiedad de los objetos nativos, operaciones de Manifold y extracción de secciones y mallas. |
| `assembly.js`, `cartridge.js` | Coordinación de la generación, resumen del montaje y presentación de las piezas. |
| `generator.worker.js` | Carga del kernel y transferencia de buffers. |
| `analysis/pairs.js`, `analysis/travel.js` | Interferencias permitidas, entrada y recorrido del cartucho. |
| `analysis/optics.js`, `analysis/rays.js`, `analysis/cells.js`, `analysis/features.js` | Paso por celda, proyección angular, atribución de pérdidas y curva. |
| `adapters/analysis.js` | Intersecciones y proyecciones en Manifold a partir de las mallas exportables. |
| `optical.worker.js`, `optical-view.js` | Ejecución del análisis y presentación del mapa y la curva. |
| `kernel/engraving.js`, `domain/resolution/mark.js` | Contorno, dimensiones y corte del rebaje lateral del cuerpo. |
| `domain/catalog.js`, `domain/options.js` | Definición de los parámetros, condiciones de edición, opciones y compatibilidad. |
| `domain/defaults.js`, `domain/bindings.js` | Valores iniciales por montaje y correspondencia con los archivos de diseño. |
| `controls.js`, `workspace.js`, `main.js` | Formulario, espacio de edición y conexión de la sesión con el navegador. |
| `worker-slot.js`, `corrections.js` | Temporizadores del navegador y conexión de la cola de propuestas con el generador. |
| `io/exports.js`, `exports.js`, `adapters/download.js` | Selección de piezas, nombres, notas traducidas y entrega del archivo al navegador. |
| `ui/form.js`, `ui/measurements.js`, `ui/summary.js` | Controles, referencias, perfiles de medida, leyendas y resumen de piezas. |
| `ui/section.js`, `ui/inspection.js`, `ui/section-types.ts` | Planos, cotas y vínculos entre la sección y los campos. |
| `ui/scene.js`, `ui/optics.js`, `ui/workspace.js` | Despiece, áreas ópticas y espacio útil de edición. |
| `controls.js`, `measurement-guide.js`, `field-text.js` | Controles HTML, guías SVG y adaptación de los textos al idioma activo. |
| `application/public.js`, `adapters/umami.js` | Enlace de contacto, clasificación de eventos y envío opcional a Umami. |
| `domain/resolution/validation.js`, `validation-ui.js` | Asociación de errores a campos y gestión del foco. |
| `viewer.js`, `fallback.js` | Vista 3D, planta SVG y sección longitudinal. |
| `silhouette.js` | Silueta según la cámara, solo para presentación; conserva intacta la malla exportable. |
| `io/stl.js`, `io/zip.js` | Serialización STL binaria y paquetes ZIP. |

## Contratos y dependencias

`src/domain/contracts.ts` define las medidas, sus unidades, los ejes, los
estados de edición y la resolución dimensional. Los tipos distinguen holguras
diametrales, espesores radiales y distancias axiales aunque todos se expresen
en mm. La validación numérica sigue en los cálculos de cada montaje.

`src/application/ports.ts` describe el archivo agrupado v5, las piezas, las
descargas y los mensajes. El dominio es independiente del navegador. La capa
de aplicación depende del dominio. Los adaptadores y los puntos de entrada
conectan estas capas con Manifold y el navegador. Los módulos de la raíz de
`src/` coordinan la aplicación y los workers. Las capas internas y los
adaptadores importan directamente los módulos que necesitan. El contrato de
perfiles y ajustes está en `domain/resolution/types.ts`. Solo se incluyen en
cada informe las interfaces presentes en ese montaje.

`npm run check:contracts` comprueba en modo estricto el dominio, la aplicación,
el kernel, el análisis, el intercambio de archivos, las proyecciones de interfaz, los adaptadores y
sus pruebas de tipos sin generar JavaScript. Recorre el grafo de módulos de
`src/`, incluidas las referencias de tipos en JSDoc, las reexportaciones,
las cargas dinámicas y las URL de workers. Rechaza ciclos, dependencias
prohibidas y módulos de la raíz que solo reexporten símbolos. Contrasta los identificadores y las
opciones del formulario con los tipos y comprueba los JSON generados para la
matriz y los ejemplos. Un cambio de campo debe actualizar su contrato.

El protocolo de los workers tiene versión propia. Cada petición identifica
la operación, el trabajo y la revisión. El generador, la comprobación de
propuestas y la óptica usan la revisión del editor y una secuencia de
trabajos por canal. Solo el turno activo puede entregar un resultado. Una
respuesta de otra tarea se descarta y un mensaje incompatible del trabajo
actual interrumpe el turno. Una corrección devuelve únicamente su veredicto.
El visor y la exportación reciben las mallas del generador validado.

## Comparación entre versiones

Se necesita Git con la etiqueta de referencia, Node compatible, las dependencias de
`npm ci` y la utilidad `tar`. En un clon superficial puedes descargar las etiquetas
con `git fetch origin tag v3.6.0 tag v4.0.0`.

| Comando | Comparación | Informe en `artifacts/equivalence/` |
| --- | --- | --- |
| `npm run test:control` | Dos copias de `v3.6.0` y doce alteraciones deliberadas en memoria para probar el comparador. | `control/` |
| `npm run test:equivalence` | `v3.6.0` frente a los fuentes locales de `src/`, incluidos los cambios sin commit. | `candidate/` |
| `npm run test:recovery` | `v4.0.0` frente al editor local tras clonar, leer y restaurar los 90 diseños de la matriz. | `recovery/` |

Cada ejecución comprueba el commit de referencia y la versión de Manifold.
Extrae la etiqueta en una carpeta temporal y ejecuta las dos copias en
procesos separados con el mismo motor y los mismos archivos de entrada.
Las firmas originales de la etiqueta se verifican antes de aceptar la base.
Se comparan decisiones, transiciones, ediciones numéricas, diagnósticos,
importaciones, cotas, auditorías de montaje, muestras ópticas, STL, JSON y
paquetes en ambos idiomas. Las pruebas de navegador cubren el transporte
real entre el editor y los workers.

Para cada conjunto, `presentation` conserva los planos de medida, una firma por
cota con su campo de edición y las proyecciones y cortes de cada pieza y
probeta. También compara guías, grupos y resúmenes en español e inglés. El
control incluye la alteración de una cota y de la guía en inglés.

La firma de referencia usa 9° de incidencia y 37° de acimut. El comparador
añade mapas a incidencia normal, a 9° con otro acimut, al 99,9 % del ángulo
de corte y en el propio corte. Con cartucho ensaya los dos extremos axiales
al máximo desplazamiento radial en tres direcciones y una curva desplazada.
Compara también la descripción, los límites, el volumen y la sección longitudinal
de cada probeta.

En los ZIP se reconstruye el resultado esperado con la firma vigente
de ALPHA WOLVES TACTICAL en la primera línea de `LEEME.txt`. En las llamadas
directas con parámetros v3 también se actualiza el nombre de la marca en la
nota de Manada. Las medidas y el resto de esa nota se comparan íntegramente. El comparador
exige igualdad de todos los bytes del archivo así reconstruido. El control
entre dos copias de la etiqueta conserva la firma histórica.

`scripts/equivalence/interchange.mjs` comprueba nombres, tipos, inventario,
CRC y contenido de los archivos. Compara los eventos en memoria en español
e inglés y verifica el título de la marca que corresponde a cada versión.
`reopen.mjs` entrega los JSON nuevos a un proceso que carga exclusivamente
los módulos de la etiqueta. La 3.6.0 debe reproducir el mismo JSON al guardar
y, para los modelos completos, los mismos STL de piezas y probetas.

`summary.json` recoge el resultado de la ejecución y `changes.json` localiza
las diferencias por caso y propiedad. `baseline.json` y `comparison.json`
contienen las mediciones y firmas. Los cambios inesperados hacen fallar el
comando. El control guarda sus diferencias deliberadas por separado
en `negative-controls.json`.

El comparador dimensional usa la semilla `360040`. Para cada límite observado
prueba la igualdad, ambos números contiguos en precisión doble, un paso del
control en cada sentido y la conversión a Float32. También varía tres entradas
por ensayo y prueba campos ausentes, vacíos, no finitos e inactivos. Cada
evaluación vuelve a calcular las cotas dependientes. Compara los errores, el
orden y el sentido de los límites, los valores derivados y muestras de los
perfiles axiales. Estos ensayos se ejecutan sin generar una malla por edición.

## Catálogo de parámetros

Cada parámetro tiene un identificador estable en `domain/contracts.ts` y una
entrada en `domain/catalog.js`. El formulario, las guías de medición, las
cotas y las correcciones consultan el catálogo. Las etiquetas localizadas
se resuelven en `ui/measurements.js` con las referencias del montaje activo.

| Consulta | Significado |
| --- | --- |
| `fieldFor(key)` | Tipo de control, unidad, paso, símbolo, grupo, claves de texto y rutas de archivo. |
| `field.show(p)` | Si se puede editar el campo en este montaje. |
| `automatic(key, p)` | Si otra elección determina la cota. |
| `editableField(key, p)` | Control al que conduce la cota interactiva. |
| `errorSources(key, p)` | Campos que permiten resolver un error sobre una medida calculada. |
| `field.persist(p)` | Si el formato v5 conserva el dato en la configuración activa. |
| `affectedBy(key)` | Parámetros que consultan esa entrada al decidir su visibilidad, opciones, mínimo del control, modo automático, destino del diagnóstico o persistencia. |

Al seleccionar el diámetro óptico de un cartucho con aro efectivo, la cota
del aro conduce a `opticalDiameter`. El archivo mantiene ambos valores.
En cambio, las dimensiones de una segunda junta se omiten cuando solo se
elige una. El diámetro interior independiente de la segunda junta solo se
guarda en superficies cónicas.

Las reglas de `domain/options.js` declaran los datos que leen. Al combinarlas
se reúnen sus dependencias. Los límites numéricos entre medidas se obtienen
del cálculo dimensional. El paso de edición indica el incremento del control.
Las comparaciones de geometría conservan la precisión del valor introducido.

La marca `measured` protege las medidas del visor frente a correcciones
automáticas. `transfer` identifica los valores compartidos al cambiar de
montaje. Un tamaño de ejemplo editado o importado queda protegido aunque
coincida con el valor inicial. Los campos opcionales distinguen una entrada
vacía válida de una cifra incompleta.

Al añadir un parámetro hay que definir su tipo, su valor inicial, sus reglas
y su ruta v5. `npm run check:contracts` contrasta el catálogo con los tipos
y el JSON generado. `tests/catalog.test.js` comprueba las dependencias, los
campos activos y la conservación de tamaños manuales.

## Resolución dimensional

`validateConfig` recibe un archivo o borrador. El adaptador de archivo lee los
grupos del JSON y `resolveDesign` recibe el diseño plano v5. El dominio comprueba
los ejes, calcula el modo y resuelve las medidas sobre una copia privada. El
editor y el worker usan el mismo cálculo. Las funciones de perfil se quedan en
el proceso que las creó.

1. `selection.js` aplica las restricciones de la matriz. `resolve.js` comprueba
   los selectores y las medidas opcionales y calcula el perfil de rosca.
2. El panal integrado y el cartucho comparten el perfil de ajuste. El primero
   dimensiona el paso a través del cuerpo y el apoyo. El segundo calcula antes
   el alojamiento, el desplazamiento radial, los apoyos y el diámetro disponible
   para el panal. La base numérica del inserto también admite las medidas
   históricas sin volver a leer un archivo.
3. Las comprobaciones de entrada, apoyo y precisión preceden al cálculo de
   las juntas. `fit.js` determina los márgenes de montaje y el recorrido del
   cartucho. El grabado se sitúa en la banda disponible una vez conocidas las
   gargantas. La comprobación de los sólidos se realiza después de generarlos.

La versión del archivo y `calculation` tienen funciones distintas. Al guardar
una configuración importada se mantiene su estrategia de cálculo.

| Estrategia | Referencia que conserva |
| --- | --- |
| `legacy` | Origen axial histórico y referencia de lente de los diseños migrados. |
| `resolved` | Referencia de apoyo actual. En el cartucho retenido por el visor, el alojamiento automático parte de la abertura y del apoyo exigido. |
| `housing` | Alojamiento calculado desde el cuerpo y el reborde del visor, con espesor mínimo de aro. |
| `extendedRing` | Cartucho con espesor efectivo de aro o diámetro de panal y prolongación trasera. |

## Matriz de montaje

El formulario consulta `choiceConflict` para cada alternativa. Esta función
prepara la selección de destino y aplica `conflict`. `resolveMatrix` comprueba
las mismas relaciones al cargar un JSON y antes de generar la malla. A partir
de los ejes deriva los identificadores internos `mode` y `design` que usan los
cálculos existentes. Las restricciones entre cotas se comprueban después.

El editor guarda borradores en memoria por posición, forma, construcción y
sujeción. Cambiar de posición recupera el último borrador de ese lado. Cambiar
la construcción o la sujeción conserva las medidas comunes del visor y del panal.
Los perfiles cilíndrico y cónico se guardan por separado. El JSON contiene
solo la configuración activa.

El panal integrado y los cartuchos usan el mismo perfil de acople. Primero se
resuelve la superficie de ajuste, luego los apoyos y el paso óptico. Cuando hay
juntas se calculan las gargantas sobre ese perfil. El recuento de piezas
impresas previsto por `componentIds` incluye el casquillo independiente. El
resumen y los archivos usan los sólidos generados. Cada garganta añade una junta
comercial y la falda ranurada añade una abrazadera al recuento del conjunto.

## Referencias de interfaz

Las funciones de `src/ui/` reciben el borrador o el modelo validado y
devuelven los datos que necesita cada vista. Solo dependen del dominio y
de los contratos de aplicación. Reciben los traductores y formatos como
argumentos. Los adaptadores de navegador conservan el foco, el estado de
los desplegables y la precisión de las medidas calculadas. Durante la
edición actualizan los controles existentes sin reescribir el número activo.

`formProjection` resuelve las alternativas disponibles, los motivos de
bloqueo y el texto de cada campo. El diagrama y el inspector consultan la
misma etiqueta por identificador. `dimensionFor` prioriza la holgura radial
al editar la holgura diametral y el juego del cartucho al editar su ajuste.
Una dimensión automática dirige al selector que gobierna su cálculo.

`sceneProjection` asigna a cada pieza una posición en el despiece antes
de ocultar componentes. WebGL y la planta SVG usan los mismos desplazamientos.
En la vista ensamblada SVG ordena las capas por su extremo frontal. Los
vértices, las coordenadas del inspector y los archivos conservan los valores
nominales. `workspaceProjection` y `revealDelta` calculan si cabe la vista
fija y cuánto desplazar el editor para mostrar el control con su etiqueta.

`groupsFor` distribuye los controles del catálogo según la construcción
y la sujeción. Los campos conservan su identificador y su valor al plegar
los apartados. La visibilidad de cada campo depende de su condición `show`.
`groupSummary` resume el borrador actual. Las cotas del visor y los archivos
proceden de la última generación validada.

`fullLengthCoupon` determina qué montajes necesitan conservar todo el tramo
de ajuste. El editor, la validación y la generación comparten ese criterio
para evitar que una longitud de probeta inactiva bloquee otro montaje.

`measurementGuideData` y `detailFields` seleccionan las cotas del borrador.
Cada botón usa el símbolo y la etiqueta de `fieldPresentation` y dirige el
foco al control por su identificador. La sección de la malla sigue mostrando
el último sólido validado.

`measurementPlanes` ordena los extremos de atrás hacia delante como la sección
longitudinal. En el inserto va de A2 a A1 y en el exterior de A1 a A2.
`seatDiameter` interpola el perfil del visor en el tope. `faceLimit` delimita
la cara plana del visor y `lensDatum` fija el origen de R, también al importar
un modelo antiguo. El detalle de rosca usa los flancos de `threadSection`.
Estas referencias se comparten con el cálculo geométrico.

`sectionDimensions` resuelve los extremos de cada cota en mm desde el modelo
validado y los vincula al campo que la controla. `inspector.js` usa el corte
Y = 0 de los sólidos ensamblados o la proyección del panal girada para
alinear las caras de la celda central. En faldas ranuradas se añade un
corte transversal en el tramo recto de la ranura y otro longitudinal a
mitad del sector para mostrar la banda. Las cotas nominales se calculan antes
de transformar el dibujo a píxeles. La ampliación solo cambia la vista.
Al invalidar el modelo se retiran el valor y las líneas de cota.

## Intercambio de archivos

`io/config.js` separa la lectura pública (`toEditorConfig`) del cálculo
(`validateConfig`). El estado plano v5 es interno al editor y al worker.
En un archivo v5, `io/v5.js` comprueba los grupos y la coherencia de los
ejes de montaje antes de aplicar los valores iniciales. Los lectores copian
solo los campos reconocidos. Una cota pendiente puede abrirse en el editor.
El cálculo exige que estén completas todas las medidas aplicables.

`io/legacy.js` conserva las reglas de v1–v3. `io/historical.js` lee v4
y transforma las versiones anteriores a v5 conservando sus referencias de
cálculo. `serializeConfig` usa el mismo escritor v5 para el JSON suelto y
el de cada ZIP. El formato de archivo es independiente de las rutas internas de los módulos.

`prepareDownload` selecciona las mallas del conjunto validado y produce
nombre, tipo, contenido y clase de descarga. El idioma afecta a las notas
del ZIP. La cámara, la separación visual y las piezas ocultas quedan fuera
del cálculo. `adapters/download.js` retira el enlace temporal después del
clic y revoca la URL diez segundos después para permitir la lectura del
archivo. Si falla la preparación o el clic, la revoca de inmediato.

## Coordenadas

XY define la sección y Z el eje de la pieza. En los montajes integrales, la rejilla ocupa Z=0..H; el marco
frontal, H..H+frameDepth; el acople vacío, −L..0. Un apoyo de posición P y espesor G ocupa
[−P, −P+G]. La pestaña del casquillo se prolonga por detrás de −L y el plano de
lente está en Z=−`lensDistance`.

En inserto, entrada y fondo del receptor corresponden a Z=0 y Z=−L. En exterior,
la entrada de la falda está en Z=−L y el fondo en Z=0. El cono interpola ambos
diámetros linealmente a lo largo de L. Su semíangulo entrada→fondo es
`atan((D_fondo − D_entrada) / (2L))`.

## Perfiles de ajuste

Los contornos son polígonos regulares de N segmentos. Sea K=cos(π/N), c la
holgura diametral y t el espesor radial de falda:

| Montaje | Diámetro funcional D | Radio interior I | Radio exterior O |
| --- | --- | --- | --- |
| Inserto | D_receptor − c | O·K − t | D/2 |
| Exterior rígido o ranurado | D_visor + c | D/(2K) | (I+t)/K |

El diámetro exterior del inserto se mide entre vértices; los agujeros de los
acoples exteriores se especifican entre caras. Esta discretización explica las
pequeñas diferencias entre el exterior resultante y D+2t.

El apoyo está en Z = −P, con P = 0 si no hay tope adicional. Para un cono,
el diámetro en ese plano es `A1 + (A2 − A1)·u`, con u = P/L en un inserto
y u = 1 − P/L en una falda. El reborde debe sobresalir incluso entre caras.
Los vértices interiores del hombro o del asiento del cuerpo con tapón deben
quedar dentro de la cara frontal continua del visor. El diámetro exterior del
casquillo no sirve de referencia para comprobar el apoyo sobre el visor.

En casquillo: `D_interior = D_visor + innerFit`,
`D_exterior = D_interior + 2·sleeveThickness` y
`D_interior_falda = D_exterior + outerFit`. Cuerpo y casquillo comparten fase
poligonal. Sus radios de perfil son los diámetros entre caras divididos por 2K.

### Rosca helicoidal

En cada plano de referencia, A mide las crestas del visor. Con altura radial
h y holgura diametral c, los diámetros nominales de la pieza son los siguientes.

| Pieza | Ø menor | Ø mayor |
| --- | --- | --- |
| Inserto macho | A − c | A − c + 2h |
| Falda hembra | A + c − 2h | A + c |

En un cono se aplica la misma operación a A1 y A2. Se interpola el radio
de fondo a lo largo de L. El filete crece hacia fuera en el inserto y hacia
dentro en la falda. En esta última el cálculo del paso libre y de la entrada
del cartucho usa el radio de cresta. El radio exterior se calcula desde el
fondo para conservar la pared. El reborde del inserto debe alcanzar la cara
continua más allá del Ø mayor del visor. En una falda, el hombro debe entrar
en el Ø menor. El avance sobre un cono inverso se comprueba por la variación
de diámetro en el recorrido hasta el apoyo y en el extremo del chaflán.

Para un paso T, ángulo α y plano de diámetro mayor F, cada flanco ocupa
`f = h·tan(α/2)` en el eje. El plano menor mide `T − F − 2f`. Se exige
anchura positiva en ambos planos. La fase es `Z − s·n·T·θ/(2π)` módulo T,
con n entradas, θ en radianes y s igual a +1 a derechas o −1 a izquierdas.
El centro del plano mayor corresponde a fase cero. Las posiciones de inicio
y fin son `−L + chamfer` y `−P − threadRelief`, con P = 0 sin tope.
En cada extremo la altura se atenúa hasta cero durante `threadRunout`.
Si queda menos de una vuelta completa por entrada se indica en el resumen.

`thread-mesh.js` sustituye una sola cara del perfil de revolución. En cada
meridiano incorpora los cuatro cambios de pendiente por paso y los límites
de las transiciones. Une meridianos contiguos por orden de fase, incluido el
cierre en 2π. Los bordes comparten vértices con el cuerpo. Manifold recibe la
malla indexada para las operaciones restantes y las comprobaciones finales.
El Ø máximo del conjunto roscado se obtiene del radio máximo de los vértices.
El cálculo exige cuatro segmentos angulares por entrada como mínimo y limita
la estimación de vértices de la superficie helicoidal a 100 000 por malla.
Son límites de discretización y recursos. Las pruebas de malla no caracterizan
la resistencia ni el par de apriete.

En el plano más ancho del tramo a plena altura se compara la cresta del
inserto entre caras o la de la falda entre vértices con el diámetro del
visor. Si el facetado puede consumir el solape radial se avisa sin variar
las cotas. Con holgura cero, dos perfiles nominalmente coincidentes pueden
interferir entre posiciones angulares de la discretización.

## Rejilla y sólidos

Para abertura s y pared normal w, el lado del hexágono es s/√3 y el paso normal
entre centros es s+w. En coordenadas axiales q,r:
`x = 1,5·((s+w)/√3)·q`, `y = (s+w)·(r+q/2)`.
El patrón se gira y se recorta contra el polígono interior del marco.

El radio máximo de recorte es `O(0)·K − rim`. Un paso óptico explícito Popt usa radio
`Popt/(2K)`; en automático se toma el mínimo compatible con marco, falda, casquillo
y hombro. El marco frontal circunscribe el recorte de la rejilla. La política
`close` rellena solo huecos parciales con anchura mínima de calibre inferior a
`residualWidth`, medida sobre las normales de sus aristas.

La sección de rejilla se extruye durante H. En montajes extendidos se revoluciona
un perfil meridional que integra marco, falda y apoyo. Las ranuras se restan con
cortadores abiertos por la boca y terminaciones semicirculares de 16 segmentos.
El rebaje de abrazadera usa rampas de hasta min(0,5 mm, anchura/4). El casquillo
es un sólido independiente.

### Cartuchos desmontables

Se resuelven las superficies mecánicas antes del paso óptico. Sean K=cos(π/N),
g la holgura diametral cartucho–cuerpo, b el apoyo radial solicitado, r el aro
mínimo y q=C/2, donde C es la abertura frontal medida del visor.
B es el límite exterior del apoyo rígido. Con `frontFace: flush` se usa A
en un cilindro y A2 en un cono. En la falda roscada se resta 2h para obtener
el diámetro menor del visor.

En dos piezas exteriores, `extendedRing` y el cálculo anterior `housing` usan

`Rp = min(I, O·K−cartridgeBodyWall, B/2−b)`.

El alojamiento se calcula antes del cartucho. En `housing` el aro podía crecer
hacia dentro de C y se limitaba el paso óptico para cumplir `Rc·K−q−δ ≥ b`.

Los archivos anteriores `calculation: resolved` conservan k=2K²−1 y su método:
`Rp = max(q+r, (q+b+g·K)/k, (q/K+b+g·K)/k)`.

En tres piezas exteriores, `Rp=min(I, O·K−cartridgeBodyWall)`. Un cartucho de diámetro
fijo Dc sustituye ambos cálculos por `Rp=(Dc/2+g/2)/K`.
El radio exterior del cartucho es `Rc=Rp·K−g/2`: diámetro mínimo del alojamiento
menos diámetro máximo del cartucho igual a g, para cualquier fase poligonal.
Una cota conservadora de excentricidad es `δ=Rp−Rc·K`; no representa un
recorrido disponible en todas las direcciones.

Con casquillo y tapón, el cálculo automático sustituye I en la fórmula de Rp
por A/(2K) o A2/(2K) en cono. Así, añadir espesor al casquillo ensancha la falda sin arrastrar
el tamaño del panal. Con retención por el visor se conserva el límite B/2−b.
En ambos casos se suma a δ el desplazamiento radial estimado por holguras
`u=(max(0, innerFit)+max(0, outerFit))/(2K)`. La interferencia de una cara
no cancela la holgura de la otra. Se comprueba el paso en las crestas y, si
el casquillo llega a Z=0 con retención por el visor, debe quedar libre la
entrada del cartucho.

En los cartuchos ranurados, las ranuras parten de −L y terminan en
`−L+slotLength`. Las gargantas auxiliares quedan entre ese extremo y Z=0.
El cuerpo de la probeta conserva ranuras, rebaje, gargantas y apoyos.

En `extendedRing`, el espesor efectivo e se mide entre caras paralelas de la
prolongación trasera. El radio de recorte del panal es `Rg=Rc·K−e`. Si se fija
su diámetro entre caras D, se usa `Rg=D/(2K)` y se deriva `e=Rc·K−Rg`.
Solo en dos piezas, la abertura C del visor interviene en las comprobaciones y en el paso común.
Cambiar solo C dentro del rango compatible conserva ambas mallas.

El labio delantero de dos piezas y los dos apoyos de tres piezas tienen
radio interior `Rs=(Rg+δ)/K`. Así dejan pasar el
recorte del panal incluso con desplazamiento lateral. Se exige
`Rc·K−δ−Rs ≥ b`. En dos piezas, para una superficie cilíndrica y ejes paralelos, la holgura
diametral cuerpo–visor c añade un desplazamiento de hasta `u=c/(2K)`.
El tope reserva b con el visor centrado y debe mantener contacto a lo largo
de todo el contorno, `B/2−u > Rp`. Para el apoyo trasero se exige
`Rc·K−max(Rg/K, q+δ+u) ≥ b`. El paso nominal centrado es `min(C, 2Rg·K)`.
La estimación conservadora sobre el eje del visor bajo ambos juegos es
`max(0, min(C, 2(Rg·K−δ−u)))`, antes de los tabiques.

En los cálculos anteriores a `extendedRing`, el aro se trata como mínimo y el
recorte se limita por los apoyos y, cuando procede, por C.

Con E=0 el cartucho se extruye de una sola vez. En dos piezas se avisa de
posible contacto si `Rg+δ+u ≥ C/2`. Se evalúa la envolvente del panal, sin
suponer que en un punto concreto haya un tabique. La probeta de ambos modelos
mantiene el mismo taladro y grosor de aro con o sin prolongación.

Para una prolongación E>0, el cartucho une mediante booleana un aro trasero al panal.
El taladro del aro circunscribe el recorte (Rg/K); el límite de paso conserva el
espesor mínimo incluso en esta transición. No se sueldan vértices ni se reducen
las comprobaciones de malla para resolver coincidencias de contornos.

En dos piezas exteriores, Z=0 es la cara rígida de apoyo del visor. En tres piezas,
es la cara trasera del asiento del cuerpo, cuya posición respecto al visor debe
establecerse al montar. La falda ocupa [−L,0] y la lente medida está en
Z=−lensRecess. Con juego axial j y espesor de asiento G:

- Dos piezas: aro desde j/2; panal desde j/2+E hasta j/2+E+H. El labio empieza
  en E+H+j y acaba en E+H+j+frameDepth. Hay j/2 libre a cada lado del cartucho nominal.
- Tres piezas: asiento [0,G]; aro desde G; panal desde G+E hasta G+E+H.
  La punta del tapón queda en G+E+H+j; su inserción termina tras retainerLength,
  en la cara del cuerpo. La cabeza añade retainerThickness y hace de tope.

**Inserto interior con cartucho**

Z=0 es la boca del alojamiento del visor y la punta está en −L. Sean
`M=min(O(−L), O(0))·K−skirt` y a el chaflán. El montaje de dos piezas usa
un escalón a Z=−L. El alojamiento cilíndrico se carga por la punta y tiene
radio automático `Rp=min(M, B/2−b, (O(−L)−a)·K−b)`. La pared varía en un
cono. El cálculo de las gargantas toma como límite interior el radio Rp.
El aro, el panal y el labio siguen las cotas anteriores desplazadas −L.
La longitud total es `max(L, E+H+j+frameDepth)`. Si el labio termina dentro del
alojamiento, el tubo abierto continúa hasta la boca. La lente se sitúa
en `−L−lensRecess`. El escalón solo se dibuja como referencia.

Con tapón, el frente se ensancha a `Rf=O(0)+flangeWidth`. Debe cumplir
`Rf·K>A1/2` (A en cilindro). El alojamiento automático tiene radio
`min(M, Rf·K−cartridgeBodyWall)`. La lente se mide desde Z=0. En ambos
insertos las gargantas quedan en el exterior entre el chaflán y Z=0.

**Recorrido de entrada en un cono con panal integrado o cartucho**

Los perfiles varían linealmente entre chaflán y apoyo. Para un inserto
el diámetro que debe atravesar A1 se comprueba en la punta achaflanada y
al terminar el chaflán. En exterior se comprueba el paso del frente A2 por
la boca y el final del chaflán. Las ranuras y las juntas no se utilizan
para justificar el paso de un diámetro rígido incompatible. Si A2 es mayor
que A1, el casquillo también se comprueba durante la entrada, incluyendo
los nervios. Una interferencia requiere aceptación explícita. Si hay un
tope a distancia P se comprueba el diámetro en su plano en lugar del extremo
nominal oculto. En una rosca se comprueba el avance helicoidal.

El paso lateral estimado en las construcciones con tapón y aro de espesor
efectivo descuenta tanto el juego del cartucho como el del acople en el visor.
Una vez fijados los planos de montaje, la separación mínima del panal a la
lente es `Z_inicio_panal − Z_lente`, menos j/2 si el cartucho se centra entre
el cuerpo y el visor. La distancia axial desde la punta del inserto es
`−L − Z_lente`. Una distancia negativa indica que la punta rebasa el plano.
La forma y el diámetro de la lente son desconocidos.

El plano de apoyo no se mueve al cambiar j, H o E. Las configuraciones antiguas
importadas mantienen el origen original mediante `calculation: legacy`.

Cuerpo, cartucho y tapón son sólidos independientes. El cuerpo integra sus
apoyos por revolución; el cartucho une aro y panal geométricamente. Se rechazan
intersecciones de volumen del cartucho con el cuerpo o el tapón. La interferencia
tapón–cuerpo es intencionada y no simula deformación. Su radio de ajuste es
`Rt=Rp+retainerInterference/(2K)`. La cabeza conserva el exterior del cuerpo.
El chaflán a debe dejar pared en la punta y tramo recto de ajuste. Para que la
punta entre con los polígonos alineados se exige `a·K ≥ retainerInterference/2`.
El radio exterior Rt debe quedar dentro de la envolvente del cuerpo.

El asiento trasero dispone de un ancho radial conservador `w = Rc·K−δ−Rs`.
En la punta del tapón, los polígonos interior y exterior tienen la misma
orientación. Su anchura radial mínima es la diferencia entre apotemas,
`(Rt−a−Rs)·K`. El apoyo disponible por delante es el menor entre esa anchura
y w. Ambos deben alcanzar b. Si falta apoyo se indica el extremo afectado
sin cambiar el aro ni el recorte. La cabeza hace tope en el cuerpo y el
cartucho puede recorrer j entre esos dos límites. El cálculo usa dimensiones
nominales, sin estimar la deformación que produce el ajuste a presión.

Las probetas desmontables mantienen los cuerpos funcionales, sin rebaje lateral,
y sustituyen el panal por un aro de idéntico exterior y longitud. Cada pieza pasa
la validación final. En los montajes integrales, conos, roscas, ranuras y apoyos conservan
toda la longitud funcional. Solo el acople cilíndrico sencillo admite una banda
corta. Sin acople se genera un aro de altura min(H, couponLength).

### Nervios interiores del casquillo

`domain/resolution/sleeve-ribs.js` mide x desde la boca de la falda, con Z = x − L.
El tramo útil empieza en max(0, chaflán − espesor axial de pestaña), tomando
espesor cero si no hay pestaña. Termina en L − `sleeveFrontGap`. Para una
longitud útil U, n nervios de anchura w dejan n+1 intervalos iguales de
longitud (U − n·w)/(n+1), estrictamente positiva.

En cada base, u recorre de 0 a 1. El diámetro interior entre caras es
`D_visor(x) + innerFit − ribHeight·(1 − cos(2πu))`. El perfil de 16 tramos
por nervio sigue el cilindro o el cono local. Se incorpora al contorno antes
de la revolución. El exterior del casquillo y los diámetros de falda siguen
calculándose desde la pared lisa. El mínimo de los diámetros muestreados
limita el recorte del panal con el mismo criterio conservador que el resto
del casquillo. La interferencia se mide en las crestas antes de deformación.

Se comprueba la resolución de alturas y separaciones en Float32. El presupuesto
de los nervios es de 120 000 vértices antes de simplificar (17·n·N), para
acotar el coste de revolución y validación. La probeta usa los mismos sólidos
de falda y casquillo, sin recortar los nervios.

### Gargantas para juntas tóricas

`domain/resolution/o-ring.js` resuelve los cinco perfiles antes de la revolución del cuerpo.
Cada probeta con juntas usa el mismo perfil de acople que el cuerpo.

#### Inserto con juntas exteriores

Se mide x desde la punta hacia el panal. Con L positiva, Z = −L+x y el
diámetro interior del alojamiento es `A(x)=A2+(A1−A2)·x/L` en el cono.
El reborde apoya a x = L−P. Su diámetro entre caras debe superar la boca
en ese plano. La punta y el final del chaflán deben poder atravesarla.
En un cilindro sin prolongación se mide x desde Z=0 hasta H. La probeta
reproduce el aro sin tabiques y el grabado del cuerpo se centra en la banda
sin gargantas más ancha.

Sean D el Ø interior libre, d el cordón libre y q la fracción de grosor que
queda tras comprimir. Se aproxima el cordón estirado como un círculo de
diámetro t. Se conserva el volumen del toro resolviendo por bisección
`t²·(A+(1−2q)·t)=d²·(D+d)`. Para D automático se toma `D=A−2qd` y t=d.
Se descarta un Ø libre mayor, que dejaría la junta suelta. La altura radial
es h=qt, el Ø del fondo entre vértices es B=A−2h y el estiramiento nominal
es B/D−1. La profundidad radial es h−c/2 y el ancho axial se obtiene con
`w=d²·(D+d)/(h·(A−h))`. La sección elíptica se adapta a la pendiente local.
En ambos bordes se comprueba la pared entre polígonos de la prolongación
o entre el fondo inscrito y el radio de recorte del panal.

#### Acoples con juntas interiores

La probeta del acople integrado usa la falda completa entre −L y 0 sin panal.
El cartucho, sus apoyos y el tapón siguen
sus cálculos independientes. La junta comercial es una referencia del visor 3D
y de la sección longitudinal.

Sean A el Ø exterior del visor, c la holgura diametral de la falda, D el Ø
interior libre de la junta, d el diámetro de su cordón y s la compresión
introducida dividida por 100. Con el visor centrado, la altura radial disponible
es `h = d·(1−s)`. La profundidad de la garganta entre caras es `h−c/2`.
El radio a vértices del fondo es `Rg=(A/2+h)/K`, con `K=cos(π/N)`.
La pared residual mínima es `(O−Rg)·K`, donde O es el radio exterior a vértices.
Ambas dimensiones deben ser positivas.

Este modelo admite juntas cuyo cordón en reposo abarca ambas superficies,
`D ≤ A` y `D+2d ≥ A+2h`. La anchura axial `w = d²·(D+d)/(h·(A+h))`
se obtiene igualando el volumen del toro libre con el de un toro de sección
elíptica de ejes h y w. Es una aproximación geométrica con diámetros nominales.
La deformación real, la fuerza de extracción y las tolerancias de fabricación
requieren ensayo. El paso estimado antes de introducir el visor es `A+2h−2d`,
suponiendo que el cordón conserve su sección circular contra el fondo.
En dos piezas se compara con el Ø máximo del cartucho para indicar el orden de montaje.

Cada centro queda en `minZ + x`, con x medido desde la entrada. El tramo
disponible va del final del chaflán o de las ranuras a `L−P` si hay hombro
o a L si no lo hay.
Las gargantas deben quedar dentro de ese tramo, ordenadas y separadas incluso
después de convertir las coordenadas a Float32.

En `slotted`, S es la longitud real de las ranuras con su extremo redondeado.
El límite de la banda de abrazadera es `S−slotWidth/2`. Para cada garganta
de ancho w se exige `S < x−w/2` y `x+w/2 < L−P` (P=0 sin hombro).
Con ranuras automáticas la longitud útil es `bridge−P`. Con ranuras
personalizadas es `L−S−P`, aunque el mínimo `bridge` sea menor.
Se mide el material axial que separa los cortes, distinto de la pared radial
bajo cada garganta. Cuerpo y probeta comparten el perfil de revolución y los
cortadores de ranura. La geometría se calcula antes del apriete.

En un cono con panal integrado se exige un hombro para fijar el montaje.
El diámetro nominal del visor es `A(x)=A1+(A2−A1)·x/L`. El plano del
hombro corresponde a `x=L−P`. Se comprueba que la abertura del hombro sea
menor que el diámetro nominal en ese plano. Si el perfil crece hacia el panal,
ese extremo debe poder atravesar el paso rígido más estrecho de la entrada.

Cada ancho se calcula con A en el centro de su junta. El fondo de la garganta
sigue la conicidad con profundidad radial constante. Se evalúan el radio de
fondo y la pared en ambos bordes, suficientes al ser perfiles lineales.
Para la referencia gráfica, el radio de cada punto de la elipse varía en
`ΔZ·(A2−A1)/(2L)` respecto del centro. Esta transformación conserva su área.

## Validación, estado y recursos

El editor observa una ejecución mediante
`observeLimits(ctx => validateConfig(borrador, ctx))`. Cada evaluación tiene
su propio registro, incluso dentro de otra evaluación. Sin observador se
aplican los mismos predicados sin guardar la traza.
Cada comparación registra el campo, el valor, la desigualdad
y la cota. Las relaciones inversas de `guide` solo orientan la edición.
El primer error detiene el cálculo. La comparación del borrador en **Cotas**
usa esos valores y se descarta al editar. Las cotas del conjunto proceden de
`sectionDimensions` y solo se activan al recibir el modelo validado.
Las comparaciones y los textos quedan fuera del JSON y del STL.

### Probetas y auditoría del conjunto

`couponPlan` resuelve la estrategia antes de construir las piezas. El inserto
sin prolongación ni juntas usa un anillo de altura limitada por el panal.
En un tramo cilíndrico recortable, si la longitud solicitada no supera el
chaflán, el corte se sitúa a mitad de camino entre el fin del chaflán y el
fondo. La pestaña trasera del casquillo se conserva fuera de esa longitud.
Conos, topes, ranuras, juntas, nervios y roscas conservan el contacto completo.
En los desmontables, el aro de prueba reproduce la posición y altura del
cartucho, incluida su prolongación. Se conserva el cuerpo sin grabado y,
cuando corresponda, el tapón y el casquillo.

`analysis/pairs.js` verifica que el modelo y la probeta contengan las piezas
previstas por la matriz, en el orden de exportación. El adaptador reconstruye
los sólidos de cada grupo a partir de sus triángulos Float32 y obtiene las
intersecciones por parejas dentro de ese grupo. Un error en cualquiera de
los dos grupos invalida la generación. El umbral numérico para distinguir el solape del
contacto es 10⁻⁶ mm³. Solo se admite interferencia en la banda del tapón
o entre cuerpo y casquillo con interferencia explícita y ajuste exterior
negativo. Se comprueban los límites axiales y el perfil radial por facetas.

Para comprobar la carga se recortan las caras del cuerpo al intervalo axial
entre la entrada y el asiento. La distancia mínima al eje en la proyección
de cada polígono debe permitir el paso centrado del cartucho. En el recorrido
axial completo se exige además el semijuego diametral en cualquier dirección
frente a cada pieza fija. El cálculo usa los planos de contacto redondeados
a Float32 y un margen numérico radial de cuatro épsilon de Float32 a escala
del radio. Las juntas y el casquillo pueden requerir cargar el cartucho
primero. La sección y el análisis angular usan la misma conversión entre
porcentaje del recorrido y desplazamiento en mm. La sección muestra una
traslación lateral con signo. El mapa descompone el desplazamiento radial
según la dirección elegida. Ambos conservan las coordenadas del STL.

`prediction.js` contrasta las relaciones inversas con el validador del
formulario. Solo varía el campo activo y vuelve a resolver los valores
automáticos. Si una relación cambia al mover el campo, acota localmente
la transición y conserva como referencia un valor comprobado. El paso
del control sirve para proponer alternativas a una desigualdad estricta.
No se añade una tolerancia a la geometría.

El editor ensaya hasta cuatro alternativas de un solo campo. El worker
genera las piezas y las probetas de cada opción antes de mostrarla.
En este modo devuelve únicamente el resultado de la comprobación. Editar
cancela las pruebas pendientes y descarta sus respuestas. Aplicar una opción
o deshacerla inicia la generación normal con las descargas bloqueadas.

Cada malla requiere coordenadas finitas, caras no degeneradas, dos incidencias
opuestas por arista, un solo ciclo de caras alrededor de cada vértice, un
componente conectado por aristas y volumen positivo. Su volumen se
contrasta con el del kernel usando tolerancia max(0,01 mm³, volumen·10⁻⁴).
El radio del recorte efectivo determina la búsqueda de celdas. Se mantienen los
límites de 12.000 candidatos y 2.000 aberturas. En las ranuras se aplica por
separado un presupuesto de 12.000 vértices de perfil (19 por corte) para limitar
el trabajo de las diferencias booleanas. La anchura debe ser menor que
`2r·sen(π/max(2,n))`, con n ranuras y r el menor radio inscrito del tramo
ranurado sin chaflán. Esta comprobación conservadora evita solapes entre cortes.

Las dimensiones deben ser finitas y representables en las coordenadas Float32
del STL. Una cota válida por separado puede perder precisión al combinarse con
otra mucho mayor. La validación de la malla final sigue siendo obligatoria.
El recorte de la probeta usa la envolvente de los sólidos y los planos de
profundidad del visor 3D se adaptan al tamaño del conjunto.

Cada edición bloquea las exportaciones y cancela el trabajo anterior. El cálculo
se inicia tras 550 ms. Los identificadores de trabajo descartan respuestas
obsoletas. El tiempo máximo es 25 s. Los errores dimensionales incluyen claves
`fields` que la interfaz asocia a los controles y a sus ayudas accesibles.

El generador y el análisis óptico tienen cada uno un worker reutilizable.
`application/session/jobs.js` permite una sola solicitud activa por worker. La siguiente
puede reutilizar el motor tras una respuesta completa. Un error o la cancelación
de trabajo en curso descartan el worker. Tras 24 solicitudes o 30 segundos
de inactividad se libera la instancia para acotar la memoria retenida por WASM.
Estos valores regulan la reutilización y no limitan las dimensiones del modelo.

### Construcción y propiedad de los sólidos

`kernel/ports.ts` distingue las secciones 2D, los sólidos y los datos de malla.
Las recetas reciben las operaciones mediante `Kernel`. El adaptador de Manifold
registra cada objeto nativo al crearlo. Una pieza que también sirve de
probeta puede compartir el sólido durante el cálculo. Cada exportación recibe
su propia copia de las posiciones y los índices.

El cuerpo integrado se genera a partir del perfil axial y los recortes del
panal. En el conjunto desmontable se construyen por separado panal con aro,
alojamiento y, cuando corresponda, tapón y casquillo. Ambas rutas comparten
el corte lateral del cuerpo. La probeta conserva su perfil funcional previo
al corte. El color y el texto se asignan por identificador al salir del kernel.

Cada operación de generación tiene un ámbito de recursos. Las proyecciones,
los cortes y las intersecciones de auditoría usan ámbitos más cortos. Al salir,
`finally` llama a `.delete()` en orden inverso dentro de cada ámbito. Si falla
un destructor, se intentan los demás y se propaga el fallo con su causa.
Una conversión que pierde su resultado por un error al liberar el vector
temporal también destruye ese resultado. Los sólidos de construcción se
liberan antes de la auditoría independiente de los triángulos Float32.

`adapters/sections.js` usa los enlaces nativos de Manifold 3.5.5. Al cambiar de versión,
revisa el constructor, la regla de relleno positivo y la propiedad de las
copias de vectores. `npm run test:kernel` registra en
`artifacts/kernel/audit.json` los objetos entregados por los enlaces, sus
liberaciones y el máximo simultáneo. Verifica el saldo tras cada montaje y
mide la profundidad del grabado sobre la malla. La capacidad reservada por
WASM se mide por separado con `npm run memory`.

Los contratos de `analysis/ports.ts` separan los cálculos de las operaciones
nativas. El adaptador libera cada intersección al terminar de revisar la pareja
y las regiones proyectadas al terminar cada incidencia. Un fallo de proyección
afecta al informe óptico y deja intactas las mallas validadas para descarga.
Los sólidos ópticos se conservan mientras
se inspecciona el mismo modelo. Al cerrar la vista o cambiar de modelo
se liberan los sólidos y se cierra el worker. Si está ocupado, se termina
directamente para descartar el cálculo y su memoria. Las URL de descarga
se revocan tras su uso.

Los STL contienen los buffers validados de cada pieza, en coordenadas nominales.
El ZIP STORE añade la configuración y las notas, con CRC32 y nombres UTF-8.
Las pruebas cubren cotas, conectividad, orientación, restricciones de montaje,
probetas y formatos de exportación; las [mallas de referencia](../tests/fixtures/README.md)
permiten comparar regresiones.

Los errores del worker contienen `code`, `params` y `fields`. El hilo principal
los traduce junto con los metadatos del modelo. Los diccionarios locales tienen
las mismas claves y sustituciones; cambiar de idioma actualiza textos y atributos
accesibles sin repetir el cálculo. Solo el idioma se guarda en `localStorage`,
con la clave `killflash.language`. La URL tiene prioridad sobre esa preferencia.

### Rutas de idioma

Vite genera los dos documentos desde `index.html`. El complemento
`scripts/site/pages.mjs` usa los mismos diccionarios que el editor para
traducir texto y atributos antes de servirlos. Cada documento declara su
propia URL canónica y los mismos enlaces alternativos. La raíz sirve inglés
y es el destino de `x-default`. El castellano se publica en `es/`.
`sitemap.xml` contiene únicamente esas dos direcciones.

Los enlaces de cabecera funcionan sin JavaScript. Con el editor abierto,
`navigation.js` usa `pushState` y `popstate` para cambiar de idioma sin
reiniciar la sesión. Las direcciones conservan la exclusión de analítica,
la vista SVG y los destinos de navegación del editor. Las medidas permanecen
en el navegador. La imagen de ejemplo procede del visor WebGL del modelo
inicial y se comparte en ambos idiomas.

## Recuperación local

IndexedDB usa la base `killflash.work` y el almacén `editor`. El formato
interno v1 es independiente del JSON público v5. Las importaciones pasan por
el lector v1–v5 antes de entrar al editor. Cada copia conserva los parámetros
sin resolver, los borradores por montaje, las medidas protegidas frente a cambios
automáticos y el contexto de corrección. La clonación estructurada distingue
un campo opcional vacío (`null`) de un número incompleto (`NaN`). No se
almacenan mallas, archivos, cámara, trabajos del motor ni pasos de deshacer.

Una edición, corrección, importación aceptada, restablecimiento o cambio de
historial inicia la escritura de `draft` sin esperar al generador. Solo una
respuesta válida de la revisión activa actualiza `valid`. La transacción incluye
ambas copias y `meta` con versión, revisión, fecha y preferencia de guardado.
El borrado conserva la preferencia y la revisión para impedir que una pestaña
antigua reponga datos eliminados. Ante un conflicto de revisión o un fallo de
escritura se detiene la cola de esa pestaña.

La lectura comprueba ambas copias por separado. Una versión desconocida
queda intacta. Al continuar, la sesión cancela tareas, bloquea las descargas,
restaura los parámetros y vuelve a ejecutar las comprobaciones y el generador.
La recuperación no cuenta como generación en las métricas.

## Biblioteca de diseños

`killflash.library` usa IndexedDB v1, independiente de `killflash.work`.
El almacén `designs` contiene la identidad, el nombre, las fechas de creación
y edición en milisegundos, el JSON público v5 y un identificador de escritura.
`thumbnails` guarda PNG por identificador y `meta` guarda la revisión global.
La lectura y la comprobación de revisión se hacen en transacciones coherentes.
Si cambia la revisión entre lectura y escritura, la operación se cancela.
La asociación del editor con una ficha dura en memoria y se comprueba por
identificador de escritura al volver a abrir la biblioteca.

`src/io/library.js` define el contenedor portátil `killflash-library`, versión 1.
Cada entrada de `designs` incluye `id`, `name`, `createdAt`, `updatedAt` y `config`.
Los archivos de un solo diseño pasan por el lector habitual y se normalizan a
v5. Los nombres se comparan en NFC y minúsculas. Se comprueban identificador,
nombre y parámetros para proponer las acciones antes de restaurar. La selección
no puede sustituir dos veces la misma ficha.

`src/library-import.js` genera secuencialmente los modelos elegidos en un
worker independiente del editor. Una sola transacción escribe el lote completo
y sus miniaturas. La generación en lote no lanza eventos de analítica ni cambia
la sesión. Al abrir una ficha se sigue el flujo de importación del editor,
incluidas la invalidación de descargas y la nueva revisión de geometría.

`src/thumbnail.js` proyecta los triángulos de los componentes validados con
un búfer de profundidad y una cámara fija. La caché se consulta al acercarse
cada ficha a la vista. Si Canvas 2D no está disponible, se conservan los
parámetros. Las copias portátiles omiten imágenes, mallas y revisiones locales.

## Comparador de diseños

`comparison.js` toma una revisión del editor y dos referencias a fichas o al
modelo vigente. Cada ficha se reconstruye con el generador de la biblioteca.
Las peticiones son secuenciales y se reutilizan los modelos comunes al par
anterior. Cambiar la selección cancela el trabajo pendiente. Cambiar la revisión
del editor cierra el comparador. Solo la apertura explícita de una ficha
comprobada contra su versión en IndexedDB entra en el historial.

`ui/comparison.js` obtiene los parámetros visibles de `formProjection` y las
cotas de `sectionDimensions` y de los sólidos finales. Cruza identificadores
semánticos y unidades independientes del idioma. La diferencia es B − A y el
cambio relativo es 100 × (B − A) / |A|. Las magnitudes porcentuales usan
puntos porcentuales. Las filas ausentes no se sustituyen por cero.

`comparison-scene.js` usa una cámara ortográfica para ambos encuadres.
El origen axial es el máximo Z del conjunto o el plano de `lensDatum`.
La traslación se aplica a los grupos de presentación. La sección Y = 0 y la
planta SVG usan los contornos de las mismas piezas. Al salir se liberan
controles, geometrías, materiales y contexto WebGL.

`comparison-optics.js` usa un trabajador por modelo distinto. Las curvas
se reutilizan al cambiar solo la incidencia. Una revisión común descarta
respuestas tardías y evita mezclar mapas de ángulos distintos. El área de
referencia de cada panal se conserva al pasar de panal a conjunto.

## Paso geométrico de rayos paralelos

`ui/optics.js` selecciona la superficie visible y las pérdidas que se
representan en el mapa y el desglose. La lectura principal usa
`100 × angular / aperture` para el panal y `100 × net / aperture` para el
conjunto. `aperture` es el área del polígono interior del marco, con el
mismo radio y número de segmentos que la rejilla. El desglose puede mostrar
también la pérdida relativa al panal a ese ángulo y la fracción de abertura
del visor cuando se conoce. Al cambiar de idioma se reutiliza el resultado
geométrico de la revisión activa.

El plano de referencia es la cara frontal del panal, a altura Zf. Para
incidencia α y acimut β, `u = tan(α) · (cos β, sen β)`. Al recorrer la celda
hacia −Z, el rayo avanza H·u en XY. Cada abertura convexa P se recorta
contra su propia copia desplazada, `P ∩ (P − H·u)`. Intersectar la rejilla
entera con su copia permitiría atravesar tabiques entre celdas distintas.
Los contornos proceden del recorte usado en la extrusión, con las coordenadas
Float32 del STL. Los huecos rellenados ya quedan excluidos.

En el sistema móvil del cartucho, un punto fijo (q, z) se proyecta en
`q − desplazamientoXY + (z − Zf − desplazamientoZ) · u`. El propio cartucho
conserva su posición relativa. Se proyecta toda la longitud de los sólidos
nominales, incluso detrás de la cara de apoyo. La referencia de lente,
las juntas comerciales y la abrazadera quedan fuera del cálculo. El visor
solo interviene si hay una abertura medida en su cara de apoyo. En ese caso
se recorta el paso con un disco de 4096 lados en el plano correspondiente.

Cada proyección de Manifold se resta del área aún libre en orden de montaje
del modelo, después del disco. Para desglosar una pieza se agrupan las caras
orientadas hacia los rayos según la altura de su centroide en zonas de
hombro, rosca, marco, apoyo o nervios. Es una atribución por zonas de la
sombra ya calculada. Las áreas compartidas se asignan una sola vez. Una
celda partida en varios fragmentos visibles sigue contando como una abertura.

El porcentaje principal usa el área del polígono de recorte del panal.
La pérdida adicional se divide por el área que deja pasar el panal aislado
al mismo ángulo, siempre que sea positiva. El porcentaje relativo al visor
usa el área del círculo de abertura indicado por el usuario.

La vista inicia un worker independiente bajo demanda. La curva toma 17
muestras hasta el límite geométrico de la diagonal máxima del hexágono,
`atan(2s / (√3·H))`. La incidencia seleccionada se calcula por separado.
Cambiar de vista, de modelo o de dirección cancela el trabajo anterior.
Solo la primera solicitud de cada instancia envía las mallas. El mapa
descuenta la proyección completa de cada sólido. La atribución de pérdidas
por zonas se calcula al desplegar el informe. La curva se reutiliza al variar
solo la incidencia y se descarta al cambiar la orientación, el desplazamiento
o el modelo. Las transformaciones de inspección no se serializan.

## Contornos de presentación

WebGL dibuja bajo demanda. La cámara, la inercia de los controles, el cambio
de tamaño y la edición de la escena solicitan fotogramas. Al separar piezas
se actualizan sus transformaciones y el encuadre. El visor libera las
geometrías y los materiales al sustituirlos.

«Solo aristas» combina las aristas con cambio de normal ≥25° con la silueta de
las superficies suaves según la cámara ortográfica. Esta última utiliza aristas
cuyas caras adyacentes quedan orientadas a lados opuestos de la dirección de
vista; excluye los pares coplanares para no recuperar las diagonales. La topología
se conserva en una caché y las líneas se actualizan cuando cambia la dirección
de cámara. Los buffers exportables se leen sin modificarlos.

El reborde del visor se representa siempre como contorno discontinuo, sin cara
rellena: comparte plano con el apoyo del cuerpo y dibujar ambos planos producía
interferencias visuales de profundidad. Esta referencia no pertenece a los STL.

## Pruebas de navegador

La vista `?view=svg` evita la descarga del visor WebGL y de Three.js. Si falla
la carga del módulo 3D, la aplicación también ofrece la planta SVG y conserva
las funciones de cálculo y descarga. La analítica está desactivada en local.

Playwright sirve `dist/` bajo `/killflash/` en el puerto local 4191
(configurable con `PLAYWRIGHT_PORT`). Cada prueba usa un contexto nuevo.
Los errores de página y las peticiones HTTP fuera de la aplicación hacen
fallar la prueba. El conjunto básico de Chromium se ejecuta con
`npx playwright test --project=chromium --grep "@smoke"`.

- `npm run test:browser` prueba la edición, las correcciones, el cambio de
  idioma, la navegación con teclado y táctil y las descargas en los tres
  motores. Comprueba WebGL en Chromium y la alternativa SVG en todos.
  Los recorridos de diseño cubren nueve tamaños de ventana desde 320 × 568
  hasta 1920 × 1080. Las comprobaciones con axe cubren reglas automatizables
  de WCAG A y AA hasta 2.2 en estados concretos del editor.
- `npm run test:full` recorre las 90 combinaciones en cada motor por dos vías.
  La primera parte del inserto inicial y acciona el formulario hasta obtener
  el JSON esperado. La segunda importa las medidas y descarga los conjuntos y
  probetas. Compara los STL byte a byte con la generación en Node, verifica
  los CRC del ZIP y coteja la configuración con el esquema actual.
  También comprueba el límite del historial con 105 ediciones y 100 pasos
  en cada sentido, incluida la identidad binaria del STL final.
- Las referencias de `browser/references/` comparan el dibujo a escala fija en
  Chromium. Las etiquetas se comprueban por separado para evitar diferencias
  tipográficas entre sistemas. Para revisar un cambio intencionado, ejecuta
  `npx playwright test visual.spec.js --project=chromium --update-snapshots`
  e inspecciona el cambio en los PNG antes de aceptarlos.

Las pruebas automáticas se complementan con revisión manual del foco, lector
de pantalla, teclado virtual y gestos en dispositivos reales.

## Sesión del editor

`application/session/reducer.js` calcula el estado siguiente a partir del
estado actual y un comando. `editor.js` coordina los efectos a través de
los contratos de `types.ts`. El reloj, la lectura del formulario, los
trabajos y la presentación se pueden sustituir por separado.

| Operación | Resultado |
| --- | --- |
| Editar | Abre una revisión, revoca las descargas y evalúa el borrador. El cálculo diferido usa esa evaluación. |
| Importar | Reserva una revisión al seleccionar el archivo. Solo la lectura vigente puede sustituir el borrador. Una lectura fallida deja el historial intacto. |
| Restablecer, deshacer o rehacer | Restaura los datos de edición y solicita un cálculo inmediato en otra revisión. |
| Comprobar propuestas | Mantiene los resultados en el lote hasta que termina o vence su plazo. Solo se puede aplicar una alternativa verificada del diagnóstico actual. |
| Descargar | El botón indica la revisión para la que se habilitó. La sesión entrega el conjunto únicamente si esa revisión sigue lista. |
| Salir | Cancela las tareas y cierra la sesión. Se descartan incluso las respuestas ya encoladas. |

El visor puede conservar la geometría anterior mientras se edita. Esa vista
no autoriza una descarga. Cambiar de idioma, manipular la cámara o seleccionar
una probeta conserva la revisión. Una proyección óptica fallida afecta solo
al informe angular.

### Historial del editor

Cada paso conserva los parámetros del borrador, los valores por montaje y
posición, las dimensiones editadas explícitamente, la referencia anterior
para las correcciones y el aviso de importación. Se copian los índices de
los mapas y se comparten los registros de parámetros sin mutarlos. El límite
es de 100 operaciones en memoria. Una sesión de escritura termina al salir
del campo o enviar el formulario. La generación automática no la interrumpe.

La restauración invalida el trabajo pendiente y vuelve a validar el borrador
antes de regenerar las mallas. Se mantienen los valores opcionales vacíos
y la precisión de las dimensiones derivadas. El historial no almacena
geometría, archivos cargados, estados de cámara ni recursos de WebGL.

`npm run test:history` importa los 90 diseños a través de la sesión y compara
los resultados autorizados para descarga al generar, deshacer y rehacer.
`node --test tests/session.test.js` comprueba la caducidad de lecturas,
propuestas y trabajos con reloj simulado. Para reproducir las 105 ediciones
y el límite de 100 pasos en los tres motores, compila y ejecuta
`npx playwright test browser/history.spec.js --grep "105 edits"`.

## Profundidad del grabado

En el cuerpo, el espesor disponible es la apotema exterior mínima de la banda
elegida menos el radio máximo de la abertura o del alojamiento del cartucho.
La profundidad objetivo es el 15 % de la altura del símbolo, limitada al
intervalo de 0,20 a 0,60 mm. El corte se limita además al 40 % del espesor
disponible. En paredes finas puede quedar por debajo de 0,20 mm.
El JSON registra la profundidad radial calculada en `derived.markDepth`.
Al importar un diseño anterior se recalcula a partir de sus dimensiones.

## Mediciones locales

- `npm run test:reference` compara las 90 configuraciones con
  `tests/fixtures/reference.json`. Cada firma resume la lista ordenada de
  STL del conjunto y la probeta, el JSON v5 y los resultados ópticos de
  referencia. Los tiempos se excluyen. La comparación identifica las
  configuraciones que cambian, faltan o se añaden. Si se espera un cambio,
  revisa sus medidas y mallas antes de modificar la referencia.
- `npm run test:reference -- --repeat` hace tres pasadas tras el calentamiento,
  exige resultados idénticos y conserva las muestras. Calcula la mediana
  por configuración antes de resumir los tiempos de toda la matriz.
- `npm run test:history` recorre la matriz, la recupera en orden inverso
  al deshacer y en orden directo al rehacer. Cada pasada compara las firmas
  y comprueba la profundidad del grabado sobre los triángulos del cuerpo.
- `npm run benchmark` recorre la matriz una vez tras el calentamiento. Informa
  de mediana, percentil 95 y máximo en ms entre configuraciones. Mide la
  generación con probetas y auditorías, preparación óptica, mapa detallado
  a 9° de incidencia y 37° de orientación, curva, STL y empaquetado de mallas.
  Con un informe anterior como argumento compara las huellas SHA-256 de cada
  STL, la configuración y los resultados ópticos. El informe lleva la versión
  del proyecto en el nombre y se reemplaza en cada ejecución.
- `npm run benchmark:paired` ejecuta tres pares de lotes, primero con
  `v3.6.0` y después con la copia local. Cada proceso calienta el motor
  y comprueba las firmas contra la misma matriz. En
  `artifacts/audit/performance/summary.json`, `alerts` recoge las operaciones
  cuyo p95 aumentó más del 10 % en al menos dos pares. Una alerta merece
  investigar los tiempos por diseño y repetir en condiciones estables.
  La verificación de las firmas es independiente de estos tiempos.
- `npm run benchmark:generation` aísla el tiempo de generación. Usa una
  instancia de Manifold por versión, alterna el orden para cada diseño y
  lo invierte en la pasada siguiente. Compara los STL fuera del intervalo
  cronometrado. `artifacts/audit/generation/` contiene las parejas y su
  resumen. El cambio mediano por pareja compara cada diseño consigo mismo.
  Los p95 se calculan sobre los 90 tiempos de cada versión por separado.
- `npm run test:resources` necesita la compilación local y Chromium.
  Recorre diez veces la matriz por importación. Registra el heap, los
  almacenes de datos del navegador, los nodos, los listeners, los workers y
  las altas y bajas de objetos WebGL en `artifacts/browser-resources.json`.
  Tras cada vuelta comprueba la misma escena. Al cerrar el visor verifica
  por separado la liberación de los recursos de las mallas y el cierre del
  contexto cuando Chromium ofrece `WEBGL_lose_context`. Son contadores de
  objetos, no una medición de memoria de vídeo.
- `npm run memory` observa la capacidad de la memoria lineal WASM y la memoria
  de Node tras la recolección de basura. Repite cinco modelos en el mismo
  motor después de una rejilla densa. La capacidad reservada puede permanecer
  en su máximo aunque el motor reutilice el espacio liberado.
- Para `npm run stress`, ejecuta antes `npm run build` y ten disponibles
  Playwright y Chromium en el entorno local. Puedes usar una instalación
  de Chrome con la variable `CHROME_CHANNEL=chrome`. La prueba sirve el
  build en la interfaz local bajo `/killflash/`. Ejecuta 100 ediciones con
  envío inmediato, 100 importaciones y 100 cambios de incidencia. Mide
  memoria JS del hilo principal tras recolección, nodos y workers activos.
  Con `--compare` reduce cada serie a seis muestras. Usa
  `npm run stress -- --compare --build=directorio` para otra compilación.

Compara ejecuciones en la misma máquina con una carga similar. Los tiempos
del navegador incluyen la interacción, el envío de datos y la actualización
de la página. Las mediciones de Node aíslan el cálculo.

## Ensayo de reversión

`npm run test:rollback` necesita Chromium y el historial de Git con
`v3.6.0` y `dd772f7` (3.6.0 con la identidad y los enlaces actualizados).
Compila las tres copias por separado y las sirve sucesivamente en
`127.0.0.1:4194/killflash/`. El recorrido empieza y acaba con el código local.
En cada cambio recarga la página completa, comprueba los workers de esa
compilación y abre el JSON v5 guardado en el paso anterior. Compara los
nombres y las firmas del JSON y los cuatro STL, además del área óptica.
El informe queda en `artifacts/audit/rollback/summary.json`.

Para cambiar de compilación, guarda el diseño válido en JSON y mantén juntos
el HTML, los scripts, los workers y sus recursos. Al recargar se pierde el
historial de la sesión. Los borradores con errores no se exportan.

## Métricas de uso

`application/public.js` limita los campos y las combinaciones de pieza y
formato admitidas. `adapters/umami.js` comprueba el entorno y las señales
de privacidad antes de cargar el script. Las pruebas de navegador simulan
la ruta pública con la compilación local e interceptan todas las peticiones.
Comprueban también que editar y descargar sigue siendo posible si se bloquea
el script.

Umami Cloud se carga solo en las dos rutas públicas del generador.
El identificador del sitio es público. Se registra una visita por carga
con la ruta y el idioma de entrada. El cambio de idioma dentro de la sesión
conserva esa visita.

| Evento | Significado y propiedades |
| --- | --- |
| `model_initial` | Primera generación automática validada; `mode`. |
| `model_generated` | Configuración posterior validada; `mode`. |
| `download_started` | Exportación iniciada; `mode`, `kind` y `format`. |
| `generation_error` | Categoría de error; `mode` y `category`. |

Las configuraciones correctas se deduplican en memoria durante cada carga de la
aplicación, incluida la inicial. Los errores se cuentan una vez por categoría y
montaje durante esa carga. Un ZIP cuenta como una exportación. Iniciar una descarga
no confirma que el usuario haya guardado el archivo ni que haya impreso una pieza.

Los eventos incluyen el idioma activo y la ruta normalizada `/killflash/`
o `/killflash/es/`. No se envían
medidas, configuraciones, mallas, nombres de archivo, mensajes de error, parámetros
de URL, fragmentos ni referencias de navegación. Umami procesa además los datos
técnicos de la conexión necesarios para sus métricas de visitantes.

La aplicación funciona sin Umami. El desarrollo, las copias en otros dominios y
las visitas con `?analytics=off` quedan excluidos. También se respetan las señales
Do Not Track y Global Privacy Control. La aplicación no publica el panel ni sus métricas.

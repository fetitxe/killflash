# Arquitectura y geometría

La aplicación utiliza JavaScript, Vite, Three.js y Manifold WASM. El cálculo
geométrico se ejecuta en un Web Worker; el hilo principal gestiona el formulario,
la previsualización y las descargas.

| Módulo de `src/` | Función |
| --- | --- |
| `geometry.js` | Patrón hexagonal, recorte, anchura de huecos y validación de mallas. |
| `i18n.js`, `locales/`, `model-text.js` | Diccionarios ES/EN, formatos y textos del modelo. |
| `config.js` | Parámetros, compatibilidad del JSON y dimensiones derivadas. |
| `assembly.js` | Sólidos completos, probetas y secciones. |
| `generator.worker.js` | Carga del kernel y transferencia de buffers. |
| `branding.js` | Contorno y dimensiones del rebaje lateral del cuerpo. |
| `controls.js`, `main.js` | Formulario, estado, cálculo y descargas. |
| `analytics.js` | Métricas opcionales de uso mediante Umami Cloud. |
| `validation.js`, `validation-ui.js` | Asociación de errores a campos y gestión del foco. |
| `viewer.js`, `fallback.js` | Vista 3D, planta SVG y sección longitudinal. |
| `stl.js`, `zip.js` | Serialización STL binaria y paquetes ZIP. |

## Coordenadas

XY define la sección y Z el eje de la pieza. La rejilla ocupa Z=0..H; el marco
frontal, H..H+F; el acople vacío, −L..0. Un apoyo de posición P y espesor B ocupa
[−P, −P+B]. La pestaña del casquillo se prolonga por detrás de −L y el plano de
lente está en Z=−`lensDistance`.

En inserto, entrada y fondo del receptor corresponden a Z=0 y Z=−L. En exterior,
la entrada de la falda está en Z=−L y el fondo en Z=0. El cono interpola ambos
diámetros linealmente a lo largo de L. Su semíangulo entrada→fondo es
`atan((D_fondo − D_entrada) / (2L))`.

## Perfiles de ajuste

Los contornos son polígonos regulares de N segmentos. Sea C=cos(π/N), c la
holgura diametral y t el espesor radial de falda:

| Montaje | Diámetro funcional D | Radio interior I | Radio exterior O |
| --- | --- | --- | --- |
| Inserto | D_receptor − c | O·C − t | D/2 |
| Exterior rígido o ranurado | D_visor + c | D/(2C) | (I+t)/C |

El diámetro exterior del inserto se mide entre vértices; los agujeros de los
acoples exteriores se especifican entre caras. Esta discretización explica las
pequeñas diferencias entre el exterior resultante y D+2t.

En casquillo: `D_interior = D_visor + innerFit`,
`D_exterior = D_interior + 2·sleeveThickness` y
`D_interior_falda = D_exterior + outerFit`. Cuerpo y casquillo comparten fase
poligonal. Sus radios de perfil son los diámetros entre caras divididos por 2C.

## Rejilla y sólidos

Para abertura s y pared normal w, el lado del hexágono es s/√3 y el paso normal
entre centros es s+w. En coordenadas axiales q,r:
`x = 1,5·((s+w)/√3)·q`, `y = (s+w)·(r+q/2)`.
El patrón se gira y se recorta contra el polígono interior del marco.

El radio máximo de recorte es `O(0)·C − rim`. Un paso óptico explícito A usa radio
`A/(2C)`; en automático se toma el mínimo compatible con marco, falda, casquillo
y hombro. El marco frontal circunscribe el recorte de la rejilla. La política
`close` rellena solo huecos parciales con anchura mínima de calibre inferior a
`residualWidth`, medida sobre las normales de sus aristas.

La sección de rejilla se extruye durante H. En montajes extendidos se revoluciona
un perfil meridional que integra marco, falda y apoyo. Las ranuras se restan con
cortadores abiertos por la boca y terminaciones semicirculares de 16 segmentos.
El rebaje de abrazadera usa rampas de hasta min(0,5 mm, anchura/4). El casquillo
es un sólido independiente.

Las probetas se obtienen del acople mediante un corte axial. Los conos, ranuras
y apoyos conservan toda L. Sin acople, la probeta es un aro del mismo exterior y
marco, de altura min(H, `couponLength`).

## Validación, estado y recursos

Cada malla requiere coordenadas finitas, caras no degeneradas, dos incidencias
opuestas por arista, un componente conectado y volumen positivo. Su volumen se
contrasta con el del kernel usando tolerancia max(0,01 mm³, volumen·10⁻⁴).
Los límites son 12.000 candidatos y 2.000 aberturas.

Cada edición cancela el trabajo anterior y bloquea las exportaciones. El cálculo
se inicia tras 550 ms; los identificadores de trabajo descartan respuestas
obsoletas. El tiempo máximo es 25 s. Los errores dimensionales incluyen claves
`fields` que la interfaz asocia a los controles y a sus ayudas accesibles.

Los objetos nativos de Manifold y CrossSection se registran en `own()` y se
liberan con `.delete()` en `finally`. El visor libera geometrías y materiales
al sustituirlos. Las URL de descarga se revocan tras su uso.

Los STL contienen los buffers validados de cada pieza, en coordenadas nominales.
El ZIP STORE añade la configuración y las notas, con CRC32 y nombres UTF-8.
Las pruebas cubren cotas, conectividad, orientación, restricciones de montaje,
probetas y formatos de exportación; las [mallas de referencia](../tests/fixtures/README.md)
permiten comparar regresiones.

Los errores del worker contienen `code`, `params` y `fields`. El hilo principal
los traduce junto con los metadatos del modelo. Los diccionarios locales tienen
las mismas claves y sustituciones; cambiar de idioma actualiza textos y atributos
accesibles sin repetir el cálculo. Solo el idioma se guarda en `localStorage`,
con la clave `killflash.language`.

## Métricas de uso

Umami Cloud se carga solo en la aplicación publicada en `fetitxe.github.io/killflash/`.
El identificador del sitio es público; no permite consultar el panel. Las visitas
se registran una vez por carga. Los eventos son:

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

Cada envío incluye el idioma seleccionado y la ruta fija `/killflash/`. No se envían
medidas, configuraciones, mallas, nombres de archivo, mensajes de error, parámetros
de URL, fragmentos ni referencias de navegación. Umami procesa además los datos
técnicos de la conexión necesarios para sus métricas de visitantes.

La aplicación funciona sin Umami. El desarrollo, las copias en otros dominios y
las visitas con `?analytics=off` quedan excluidos. También se respetan las señales
Do Not Track y Global Privacy Control. La aplicación no publica el panel ni sus métricas.

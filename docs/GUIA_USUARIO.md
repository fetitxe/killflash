# Guía de uso

El selector Español / English cambia el idioma y recuerda la elección. Las
medidas, la vista y el modelo calculado se conservan al cambiarlo.

## 1. Mide el visor

Elige el montaje según la superficie que recibirá la pieza:

| Montaje | Medida del visor | Ajuste |
| --- | --- | --- |
| Inserto interior rígido | Diámetro interior del alojamiento | El diámetro exterior del inserto es la medida menos la holgura diametral. |
| Acople exterior rígido | Diámetro exterior del visor | El diámetro interior de la falda es la medida más la holgura diametral. |
| Exterior con casquillo flexible | Diámetro exterior del visor | El casquillo tiene ajustes interior y exterior independientes. Se fabrica aparte. |
| Falda ranurada y abrazadera | Diámetro exterior del visor | La falda conserva una raíz continua entre las ranuras y la rejilla. La abrazadera se adquiere aparte. |

Para un cono, mide los diámetros de entrada y fondo y la distancia entre ellos.
En el inserto, la entrada del alojamiento corresponde al lado de la rejilla;
en los acoples exteriores, la entrada es el extremo libre de la falda.
La misma holgura diametral se aplica en ambos extremos.

## 2. Configura la pieza

Todas las medidas lineales están en milímetros. La abertura hexagonal se mide
entre caras opuestas y la pared entre celdas, perpendicularmente a sus caras.
La profundidad de la rejilla y la longitud de acople se definen por separado.
Un inserto con acople de longitud cero utiliza la propia rejilla como superficie
de inserción.

El marco radial rodea la rejilla. El marco axial añade un aro frontal sin celdas.
El paso óptico limita la abertura del marco y las transiciones; el valor cero
selecciona el máximo disponible. La referencia de lente necesita una distancia
axial medida desde la cara trasera de la rejilla.

El apoyo puede ser un reborde exterior en el inserto o un hombro interior en el
acople exterior. Su posición fija el plano de contacto axial. El chaflán tiene
igual alivio radial y longitud axial en la entrada del acople.

En el casquillo, los ajustes positivos dejan holgura y los negativos requieren
activar «Interferencia intencionada». El espesor indicado es el nominal sin
comprimir. Una pestaña opcional limita su desplazamiento axial.

«Rellenar residuos pequeños» cierra huecos perimetrales parciales cuya anchura
mínima sea menor que el umbral indicado. Las celdas completas se conservan.
Consulta los rangos y relaciones en [Parámetros](PARAMETROS.md).

## 3. Comprueba el ajuste

Descarga e imprime la probeta antes de fabricar la pieza completa. En acoples
cilíndricos sencillos reproduce una banda de la entrada, incluido el chaflán.
En conos, faldas ranuradas o montajes con apoyo conserva toda la longitud de
acople: acortarla modificaría el contacto o la unión de los sectores. La
descripción junto al estado del modelo indica la longitud efectiva.

Las cotas son nominales. Comprueba el encaje con tu visor, material e impresora.
Las ranuras y el casquillo no calculan deformación ni fuerza de retención; el
paso óptico por sí solo no permite descartar viñeteo.

## 4. Revisa y descarga

Arrastra para girar y usa la rueda o un gesto de pinza para acercar. Las vistas
Planta y Alzado facilitan comprobar la forma. Puedes ocultar componentes o
separar el casquillo; estas opciones cambian la vista. Los STL mantienen las
coordenadas de montaje.

La sección longitudinal muestra la rejilla, el acople, los apoyos y, cuando se
ha configurado, el plano de referencia de la lente. Si WebGL no está disponible,
se utiliza una planta SVG; también puedes solicitarla con `?view=svg`.

| Descarga | Contenido |
| --- | --- |
| STL del cuerpo | Pieza rígida completa. |
| STL del casquillo | Pieza flexible independiente, cuando corresponde. |
| Conjunto ZIP | Piezas completas, configuración JSON y notas. |
| Probeta de ajuste | STL de la probeta, o ZIP con cuerpo y casquillo. |
| Configuración JSON | Medidas para recuperar la configuración. |

Selecciona milímetros al abrir el STL en el laminador. El acople puede ocupar
coordenadas Z negativas; coloca la pieza sobre la cama sin cambiar su escala.
La lente y la abrazadera de referencia no forman parte de las descargas.

Las descargas se bloquean al editar y se habilitan cuando termina el cálculo.
Un modelo anterior puede permanecer visible mientras corriges las medidas.
Los mensajes indican los campos relacionados; «Revisar…» permite enfocarlos.
Al pulsar «Actualizar modelo» o importar una configuración inválida, el foco va
al campo implicado. La validación automática conserva el foco mientras escribes.

Si se supera el límite de celdas o el tiempo de cálculo, aumenta la abertura
hexagonal o reduce el diámetro. «Restablecer modo» recupera los valores iniciales
del montaje activo. Las medidas se conservan durante la sesión; guarda un JSON
para recuperarlas después. Puedes empezar con uno de los [ejemplos](EJEMPLOS.md).

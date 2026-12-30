# Guía de uso

La dirección principal abre el generador en inglés. Usa **Español** para
abrir la versión en castellano y guarda esa dirección en tus favoritos.
Al cambiar de idioma con los enlaces de la cabecera se conservan las medidas,
la vista, el modelo y el historial de edición. Ambos idiomas comparten el
guardado local en el mismo navegador.

## 1. Mide el visor

Elige el montaje según la superficie que recibirá la pieza:

| Montaje | Medida del visor | Ajuste |
| --- | --- | --- |
| Inserto interior rígido | Diámetro interior del alojamiento | El diámetro exterior del inserto es la medida menos la holgura diametral. |
| Acople exterior rígido | Diámetro exterior del visor | El diámetro interior de la falda es la medida más la holgura diametral. |
| Cuerpo roscado | Diámetro entre crestas del visor y perfil completo del filete | En el inserto se resta la holgura a ambos diámetros de rosca. En la falda se suma a ambos. |
| Exterior con casquillo flexible | Diámetro exterior del visor | El casquillo tiene ajustes interior y exterior independientes. Se fabrica aparte. |
| Falda ranurada y abrazadera | Diámetro exterior del visor y anchura de abrazadera | Raíz continua y ranuras redondeadas. Abrazadera aparte. |
| Cartucho retenido por el visor | Diámetro de montaje y límites de la superficie de apoyo | El cuerpo y el aro apoyan en zonas distintas de la cara frontal exterior o del escalón interior. |
| Cartucho con tapón a presión | Diámetro del alojamiento interior o de la superficie exterior | Asiento y tapón del propio cuerpo retienen el cartucho. |

Abre **Dónde medir** y pulsa una letra para ir al campo correspondiente.
Los esquemas indican dónde medir y se dibujan sin escala. Cambia las medidas
de ejemplo por las de tu visor antes de imprimir.

- **A** es el diámetro del visor en un montaje cilíndrico, antes de aplicar
  holguras. Con **L = 0** entra el propio aro del panal.
- En un cono, los dos diámetros están separados por la longitud axial **L**.
  En un inserto mide **A1** en la boca del alojamiento y **A2** hacia dentro,
  a la altura de la punta o del escalón. En un acople exterior mide **A1**
  en la boca trasera de la falda y **A2** hacia el frente del visor.
- Si hay tope, mide **P** desde la trasera del panal hasta la cara que apoya
  en el visor. El tramo que encaja mide **L − P**. En un cono prolonga el
  perfil hasta el panal siguiendo la línea discontinua para obtener **A1**
  en el inserto o **A2** en el exterior. Contrasta el diámetro que aparece
  en el tope con el que midas allí.
- Si el visor retiene el cartucho, **C** es la abertura de la cara plana
  frontal o del escalón interior. Mide **B** en su borde exterior si termina
  antes de la pared. Si llega hasta la pared, se calcula a partir de A o A2.
  En una falda roscada el límite es el diámetro menor de la rosca del visor.

Los detalles de cada apartado muestran las demás medidas aplicables.
En una rosca mide el paso axial **T**, la altura radial **h**, el ancho **F**
del plano de diámetro mayor y el ángulo **α** entre flancos. Para una junta,
mide en reposo el diámetro interior **J** y el diámetro del cordón **d**.
En un cono con dos juntas, **J1** y **J2** pueden diferir. **W** es el ancho
axial de la banda de abrazadera. Mide **R** desde el plano indicado hasta la
lente, hacia atrás. Deja el campo en blanco si desconoces su posición.

## 2. Configura la pieza

El formulario muestra primero **Montaje**, **Visor y zona de montaje** y
**Panal**. Abre **Dónde medir** para consultar el esquema. El botón **?**
junto a una medida explica su referencia y cómo se aplica al modelo.
Puedes consultar la ayuda sin interrumpir el cálculo.

Debajo del panal, cada apartado cerrado indica sus ajustes principales.
Abre **Cuerpo y ajuste** para cambiar la holgura, las paredes o el chaflán.
Si eliges una rosca, su holgura está en **Perfil de la rosca**. Con casquillo,
los ajustes interior y exterior se encuentran en **Casquillo flexible**.
El resto de apartados aparece según el montaje elegido.

En escritorio puedes desplazar el formulario mientras observas la pieza a su
derecha. En móvil la vista queda encima de los campos. Usa **Ver modelo**
para ampliarla y manejar la cámara o las piezas. **Configurar** recupera
la vista compacta y vuelve al último control del formulario si sigue disponible.
Si el teclado deja poco espacio, la vista deja de estar fija para que puedas
seguir editando. **Descargas** lleva directamente a los archivos.

Con el visor 3D enfocado, las flechas giran la pieza y **Mayús + flechas**
desplaza la vista. En planta y alzado las flechas desplazan directamente.
Usa **+** y **−** para acercar o alejar y **Inicio** para recuperar el
encuadre de la vista actual.

**Importar JSON** admite las versiones 1 a 5. Al abrir un archivo anterior,
el editor actualiza la configuración en memoria y conserva las referencias
originales de cálculo. Descarga el JSON para guardar una copia en v5.
Si tienes un ZIP, extrae primero el archivo de configuración y selecciona
ese JSON. El tamaño máximo admitido es de 100 000 bytes. Los archivos sin
versión deben incluir al menos un parámetro del inserto original.

Cada campo indica su unidad: milímetros (mm) para las medidas lineales y grados
(°) para el giro. Los recuentos se expresan en ranuras o segmentos.
La abertura hexagonal se mide
entre caras opuestas y la pared entre celdas, perpendicularmente a sus caras.
La profundidad de la rejilla y la longitud de acople se definen por separado.
Un inserto con acople de longitud cero utiliza la propia rejilla como superficie
de inserción.

En **Montaje**, elige las opciones en este orden.

1. **Posición en el visor**. Interior para un inserto y exterior para una falda que rodea el visor. Cada posición conserva sus propias medidas.
2. **Superficie del visor**. Cilíndrica si el diámetro es constante o cónica si varía a lo largo de L. Sustituye las medidas de ejemplo por las reales.
3. **Construcción del panal**. Elige panal integrado, cartucho retenido por la cara frontal del visor o cartucho con tapón a presión.
4. **Sujeción al visor**. Elige cómo sujetar el cuerpo. Un cartucho retenido dentro del cuerpo sigue necesitando que compruebes la sujeción del cuerpo al visor.
5. **Tope axial del cuerpo**. Cuando hay tramo de acople, puedes limitar la entrada del panal integrado. Con panal integrado y juntas en un cono, selecciona primero el tope. Los cartuchos ya tienen apoyo propio.

El selector indica el total de piezas que se descargan en STL, incluido el
casquillo si lo hay. El resumen enumera aparte las juntas y la abrazadera. Las opciones incompatibles se
muestran desactivadas. Al cambiar el hombro o el número de juntas se adapta
el espacio reservado en el ejemplo. Si has escrito esa medida o importado un
JSON, el editor la conserva y avisa cuando resulta insuficiente.

El marco radial rodea la rejilla. El marco axial añade un aro frontal sin celdas.
El paso óptico limita la abertura del marco y las transiciones. En automático
se usa el mayor compatible; en personalizado se introduce un diámetro concreto.
No equivale a la superficie abierta del panal ni garantiza ausencia de viñeteo.
La lente es opcional: deja el campo vacío si no has medido su referencia axial.
En dos piezas, se mide hacia atrás desde la cara de apoyo del visor, ya sea
el escalón del fondo o la cara frontal exterior. Con tapón se mide desde la cara trasera del asiento del
cuerpo: su posición respecto al visor debe establecerse al montar. En los
montajes integrales se mide desde la cara del tope orientada al visor, o desde
el plano trasero del panal si no hay tope. La ayuda del campo identifica la
referencia activa; el resumen define el origen Z de la sección.

En un inserto, comprueba también la distancia entre la punta del tubo y el
plano de la lente. Por ejemplo, sin tope, con un tubo de 14 mm y la lente
a 10 mm del panal, la punta rebasa ese plano en 4 mm. Para saber si hay
contacto hace falta comprobar el espacio radial alrededor de la lente.

El chaflán, las ranuras, la posición de abrazadera y el paso del hombro admiten
cálculo automático o medida exacta. El automático respeta los límites geométricos;
los valores resultantes aparecen en el resumen. No añade compensaciones de impresión.

El apoyo puede ser un reborde exterior en el inserto o un hombro interior en el
acople exterior. Su posición fija el plano de contacto axial. El chaflán tiene
igual alivio radial y longitud axial en la entrada del acople.

En el casquillo, los ajustes positivos dejan holgura y los negativos requieren
activar «Interferencia intencionada». El espesor indicado es el nominal sin
comprimir. Una pestaña opcional limita su desplazamiento axial.

Un cono puede encajar en su posición final y atascarse al intentar montarlo
o extraerlo. La comprobación tiene en cuenta la entrada, el chaflán y el
plano del tope. Si el casquillo necesita deformarse durante el recorrido,
se indica la interferencia diametral prevista. Autorizarla solo afecta al
casquillo. La falda rígida debe seguir dejando pasar el visor.

En **Sujeción al visor** elige **Casquillo flexible**. Deja el número de nervios
en 0 para un interior liso. Con uno o más nervios, ajusta la altura radial
desde la pared lisa y la anchura axial de la base completa. Los nervios
redondeados forman parte del casquillo. Se distribuyen a intervalos iguales
fuera del chaflán y de la pestaña.

El ajuste interior corresponde a la pared lisa. Resta dos veces la altura
para obtener el ajuste diametral en las crestas. Con un ajuste de +0,2 mm y
una altura de 0,1 mm hay contacto nominal. Con 0,15 mm de altura hay 0,1 mm
de interferencia diametral y debes autorizarla. La holgura exterior sigue
siendo independiente. El contacto con el visor por sí solo no garantiza que
la falda quede retenida.

Comprueba el paso óptico y la sección longitudinal. La probeta con nervios
incluye el casquillo entero y la falda completa sin panal.

«Rellenar residuos pequeños» cierra huecos perimetrales parciales cuya anchura
mínima sea menor que el umbral indicado. Las celdas completas se conservan.
Consulta los rangos y relaciones en [Parámetros](PARAMETROS.md).

### Sujeción por rosca

Selecciona **Rosca** cuando conozcas el perfil de la rosca existente en el visor.
El modelo admite una V simétrica con crestas y fondos planos. Si el fabricante
solo indica un diámetro comercial, falta información para reproducir el ajuste.

En cilindros, **Perfil métrico · paso axial** aplica el perfil básico de
una entrada para el paso elegido. Conserva A, el sentido y la holgura.
Puedes cambiar las medidas del perfil por separado. En conos se introducen
manualmente. Comprueba qué diámetro debes medir antes de usar una designación
comercial como referencia.

1. Mide **A** sobre las crestas, fuera del chaflán. En una boca roscada por
   dentro mide el Ø menor. El inserto llevará rosca macho. Sobre un visor
   roscado por fuera mide el Ø mayor. La falda llevará rosca hembra.
   En un cono utiliza **A1** y **A2** en los planos del esquema.
2. Comprueba el **paso** entre crestas consecutivas en dirección axial y el
   **sentido**. Cuenta las hélices que arrancan en la boca. Por ejemplo, dos
   entradas de paso 0,75 mm avanzan 1,5 mm por vuelta.
3. Obtén del perfil el ángulo entre flancos, la altura radial y la anchura del
   plano de diámetro mayor. Ese plano es la cresta del macho y el fondo de
   la hembra. La altura es la mitad de la diferencia entre ambos diámetros.
4. Comprueba la longitud disponible hasta el asiento. El filete empieza al
   terminar el chaflán. Ajusta el **tramo liso** para situar su final. Cada
   transición consume parte de la longitud roscada. El resumen indica las
   vueltas de perfil completo por entrada.
5. Prueba la **holgura diametral** con la probeta. Si la rosca entra cruzada,
   se atasca o toca fondo antes del asiento, detente y revisa las medidas.
   En dos piezas comprueba el juego del aro con el cuerpo enroscado. En un
   inserto enrasado verifica que podrás girar y retirar el cuerpo sin ejercer
   presión sobre el panal. Comprueba por separado la distancia a la lente.

Ejemplo de inserto con A de 40 mm, altura radial de 0,35 mm y holgura de
0,2 mm. La rosca del visor tiene diámetros 40 y 40,7 mm. La del inserto
queda en 39,8 y 40,5 mm. Sustituye los valores del ejemplo por las medidas de la rosca real.

### Rejilla desmontable

Selecciona dos o tres piezas. Si ya hay un tope adicional en el panal
integrado, quítalo antes de cambiar. La holgura diametral y el juego axial son independientes.
Un valor cero permite contacto nominal y deja el ajuste expuesto a las desviaciones de impresión. El cuerpo y sus apoyos definen el alojamiento; de él se calcula el cartucho
con su holgura, antes de dibujar el panal. «Diámetro fijo» permite reutilizar
una medida existente.

**Inserto interior**

- **Dos piezas**. Necesitas un escalón plano, rígido y anular dentro del
  alojamiento. Mide L desde la boca hasta él y C en su abertura. Comprueba
  que haya apoyo para el aro y para el cuerpo. Si la pared termina en un
  bisel, mide B sobre la superficie plana. Introduce el cartucho por detrás
  del cuerpo y lleva el conjunto hasta el escalón. El panal queda dentro de
  L total o parcialmente. Una vez retirado el cuerpo, el cartucho queda libre.
  Sin escalón o sin acceso para extraer el conjunto, descarta este montaje.
- **Tres piezas**. Mide la longitud L que puede entrar sin alcanzar la lente.
  El reborde del cuerpo apoya en la boca. Comprueba el espacio exterior para
  ese reborde. El cartucho y el tapón se introducen por delante.
- En ambos casos mide el diámetro interior en la boca. Si es cónico, toma A1
  allí y A2 a profundidad L. Puedes usar una o dos juntas exteriores.
  La probeta conserva el tramo de inserción y los apoyos.

**Acople exterior**

En un cono mide A1 en la posición de la boca trasera de la falda y A2
en el frente del visor, separados por L. En dos piezas, B y C se miden
en ese frente. Con tapón, comprueba que la cara rígida del visor llega
al asiento. Si A2 supera A1, verifica el recorrido completo con la probeta.
Un casquillo puede necesitar deformación durante la entrada incluso si
queda holgura al final.

Ambos cartuchos exteriores admiten las mismas opciones de **Sujeción al visor**.
El nombre de la construcción cuenta solo el cuerpo, el cartucho y, si lo
hay, el tapón.

- **Casquillo flexible**. Se imprimen tres piezas con retención por el visor
  o cuatro con tapón. El espesor y los dos ajustes del casquillo dimensionan
  la falda. La separación del casquillo se mide hasta la cara frontal del
  visor o la trasera del asiento, según la construcción. En el primer caso
  introduce el cartucho por detrás antes de colocar el casquillo. Con tapón,
  el cartucho entra por delante.
- **Falda ranurada**. Elige la anchura de la abrazadera y reserva una banda
  continua para las juntas opcionales. Comprueba con la probeta que al cerrar
  la abrazadera sigue habiendo juego en el alojamiento del cartucho.

La probeta conserva el cuerpo y sustituye el panal por su aro. Incluye el tapón
y el casquillo cuando corresponden. Las juntas y la abrazadera se compran aparte.

- **Retenida por el visor, dos piezas:** mide los diámetros interior y exterior de la cara
  frontal rígida, además del diámetro exterior de montaje. Excluye biseles y
  zonas blandas de la superficie de apoyo. Introduce el cartucho por detrás; al montar el cuerpo, su tope propio
  apoya en la zona exterior del reborde y la zona interior retiene el cartucho,
  dejando juego. Sin una superficie mecánica adecuada esta variante no sirve.
  La captura solo funciona mientras el cuerpo permanezca montado: necesitas
  resolver su retención axial sobre el visor; la holgura positiva no lo fija.
- **Tapón a presión, tres piezas:** el cartucho descansa en un asiento del cuerpo.
  Un tapón anular entra desde el frente; su cabeza apoya en el cuerpo y limita
  la inserción sin prensar el cartucho. Conserva el mismo diámetro exterior del
  cuerpo. Configura longitud de inserción, interferencia diametral, chaflán y
  espesor de cabeza. La interferencia del tapón es nominal. La aplicación no
  calcula la fuerza necesaria para introducirlo o extraerlo.

En **ambos modelos**, abre «Cartucho» y elige una de las dos medidas que definen
el panal. Con «Espesor radial del aro» la aplicación mantiene el grosor elegido
y calcula el diámetro del panal. Con «Diámetro del panal» calcula el espesor
del aro. Si falta apoyo en alguno de los extremos, revisa las medidas del aviso.
La aplicación conserva el espesor o el diámetro que has elegido.

La **prolongación trasera** se suma a la altura del cartucho. Puedes introducir
cero o una distancia positiva, por ejemplo 0,05 mm. Con cero, aro y tabiques
quedan enrasados. Si el panal alcanza la cara frontal del visor, los tabiques
podrían apoyarse en ella. Con el aro apoyado en una superficie plana, la
prolongación indica la separación nominal entre esa cara y los tabiques.
Prueba el ajuste impreso antes de montar la pieza en el visor.
En el ejemplo inicial, los 8 mm de panal y los 0,6 mm de prolongación dan
8,6 mm de cartucho dentro de un espacio de 8,8 mm.

En **dos piezas** el cartucho aparece centrado en su juego axial.
Con A de 40 mm, frente hasta A y aro de 1,2 mm, el panal mide 36,58 mm entre
caras. Si C mide 33 mm, el paso común centrado se limita a esos 33 mm.
Las celdas periféricas pueden quedar por delante del reborde. Comprueba
que la superficie de apoyo sea plana y que no haya salientes en esa zona.

En **tres piezas** el aro descansa en el asiento trasero y los 0,2 mm de juego
quedan delante, entre el aro y la punta del tapón. Con los valores iniciales,
el cartucho mide Ø40 mm y el panal Ø37,59 mm entre caras. Al mover el cartucho
de un extremo a otro, el apoyo radial disponible es de 0,987 mm en el asiento
y 0,947 mm en la punta del tapón, contando el juego lateral. Un chaflán mayor
reduce la superficie plana de la punta. Si falta apoyo delante, prueba a
reducir el chaflán sin perder la entrada del tapón.

La referencia de lente sigue siendo una medida aparte: el reborde del visor no
representa la lente. Comprueba que ninguna pieza llegue a tocarla durante todo
el juego del cartucho. El paso indicado no predice viñeteo.

El cartucho tiene su propio STL. Para sustituirlo sin modificar el cuerpo,
conserva el diámetro del aro, su longitud total y las superficies de apoyo.

### Sujeción al visor con juntas tóricas

**Inserto interior rígido**

Mide el diámetro **interior** del alojamiento. En **Sujeción al visor**,
elige **Juntas tóricas** y configura una o dos juntas exteriores. La holgura diametral se resta al diámetro
del alojamiento para dimensionar el cuerpo rígido.

- Con L = 0, mide la posición desde la trasera del panal hacia el frente.
  Las gargantas se tallan en su aro. La probeta conserva el aro durante toda
  la profundidad del panal. Al faltar los tabiques, su rigidez puede cambiar.
- Con L > 0, mide desde la punta que entra primero. Las juntas se alojan en la
  prolongación hueca, después del chaflán y antes del reborde o del panal.
  La probeta incluye toda la prolongación y el reborde si lo hay.
- En un cono con panal integrado, selecciona **Reborde exterior**. A2 corresponde a la punta
  y A1 al plano trasero del panal. El resumen calcula el diámetro de la boca
  en el plano del reborde, a P del panal.

Introduce el diámetro interior libre y el grosor del cordón de la junta
comercial. Dejar el diámetro vacío calcula una referencia sin estiramiento.
Una junta más pequeña se estira al colocarla. La aplicación estima cuánto se
afina el cordón y aplica la compresión elegida sobre ese grosor. Comprueba
el estiramiento admisible con el fabricante y revisa la pared que queda bajo
cada garganta. Prueba que la entrada del visor permita montar y extraer el
inserto sin pellizcar la goma. Comprueba la distancia a la lente antes de
introducirlo, especialmente si no hay reborde.

**Exterior ranurado con abrazadera**

En **Juntas auxiliares**, deja **Solo abrazadera** o añade una o dos juntas
interiores para ayudar a centrar el cuerpo. Mide el Ø exterior del visor en
la zona de contacto. En un cono, define A1 y A2. Solo con panal integrado
se necesita seleccionar **Hombro interior** para añadir juntas.

Las gargantas solo caben entre el final redondeado de las ranuras y la cara
del hombro, del asiento o del panal. Mide sus centros desde la boca trasera de la falda.
Con los centros en blanco, una junta queda a mitad del espacio disponible y
dos juntas a un cuarto y tres cuartos. Para ganar espacio:

- Con ranuras automáticas, aumenta **Longitud axial de la zona sin ranuras**.
  Así se acortan las ranuras. Comprueba que aún quepa la abrazadera.
- Con longitud personalizada, reduce **Longitud total de ranuras** o aumenta L.
  El mínimo de unión por sí solo no cambia una longitud personalizada.
- Con hombro, descuenta P de la longitud sin ranuras.

La probeta conserva toda la falda. Monta las juntas comerciales y comprueba
que no se pellizquen al insertar el visor. La compresión estimada corresponde
al montaje antes del apriete. Ensaya la retención con la abrazadera real y
revisa el material que queda junto a las puntas de las ranuras.

**Acople exterior rígido y cartuchos desmontables**

En **Acople exterior** con panal integrado y en los modelos de dos y tres
piezas, selecciona **Juntas tóricas** en **Sujeción al visor**. Puedes
elegir una o dos juntas comerciales. Cada una encaja en una garganta interior
de la falda y roza el exterior del visor.

1. En un cilindro mide A sobre el tramo donde apoyará la goma. En un cono
   define A1 y A2 según el esquema. Con panal integrado selecciona **Hombro
   interior**. Con cartucho, el cuerpo hace tope en el frente del visor.
2. Introduce el Ø interior y el Ø del cordón de la junta comercial en reposo.
   En blanco, el Ø interior sigue el diámetro local del visor. En un cilindro
   las dos juntas son iguales. En un cono pueden tener diámetros distintos
   con el mismo grosor de cordón. Contrasta los valores con el catálogo.
3. Ajusta la compresión radial prevista. Revisa en el resumen la pared de
   falda que queda bajo cada garganta. Si es demasiado fina para tu proceso,
   aumenta el espesor de falda o elige un cordón menor.
4. Para fijar la posición, mide desde la boca trasera de la falda hasta el
   centro de cada garganta. Deja los campos vacíos para repartirlas en el
   tramo entre el final del chaflán y el hombro o el final de la falda.

Con panal integrado, el hombro debe apoyar en una cara rígida del visor.
Si el extremo del visor es más ancho que el paso de entrada, la aplicación
avisa de que el montaje cónico no es viable. En el cilindro sin hombro,
comprueba la profundidad al montar para que el visor no alcance el panal.

La sección longitudinal muestra la goma en rojo con el visor centrado. En 3D,
desmarca **Juntas de referencia** para inspeccionar las gargantas. Los STL del
cuerpo y de la probeta incluyen los rebajes. La goma se representa de forma
aproximada y queda fuera de las exportaciones STL.

En dos piezas, comprueba el paso del cartucho antes de montar el cuerpo.
Si el aro tropieza con la goma, introduce el cartucho primero y después coloca
las juntas en sus gargantas, empezando por la más profunda. En tres piezas,
el cartucho y el tapón entran por delante.

Prueba el montaje y la extracción varias veces con la probeta y las juntas
reales. Comprueba que la falda conserve su forma. Al montar la pieza completa,
revisa que el panal integrado no se deforme o que el cartucho desmontable
mantenga su juego. La fuerza de retención depende del material, el acabado y las tolerancias.

## 3. Comprueba el ajuste

Descarga e imprime la probeta antes de fabricar la pieza completa. En acoples
cilíndricos sencillos reproduce una banda de la entrada, incluido el chaflán.
En conos, faldas ranuradas o montajes con rosca, apoyo o juntas tóricas, conserva
todo el tramo de ajuste. La probeta del modelo integrado incluye todas las
gargantas y prescinde del panal. La
descripción junto al estado del modelo indica la longitud efectiva. El campo
de longitud en **Detalle del panal y probeta** solo aparece cuando puedes
acortar la muestra.

En las construcciones desmontables, la probeta conserva el cuerpo y los apoyos
completos, pero sustituye el panal por un aro de las mismas medidas. Sirve para
probar inserción, juegos y retención; no prueba la resistencia de los tabiques.

Las cotas son nominales. El ajuste real depende de las tolerancias del conjunto.
Las ranuras y el casquillo no calculan deformación ni fuerza de retención; el
paso óptico por sí solo no permite descartar viñeteo.

## 4. Revisa y descarga

Al editar una medida verás los límites que se pueden calcular con los demás
valores actuales. Los signos **≤** y **≥** admiten la igualdad. Con **<** o **>**
hay que dejar margen. **≈** indica un valor redondeado. Cambiar una medida
puede modificar los límites de otras.

Una **referencia inferior** o **superior** es un valor que ha pasado el cálculo
dimensional con los demás campos fijos. Puede haber otros valores válidos.
En un cono o con dimensiones automáticas, varias superficies pueden cambiar a
la vez. La comprobación de las mallas se realiza al generar el conjunto.

En **Cotas**, elige una medida o entra en su campo del formulario. La línea
roja señala el tramo en la sección. La abertura y el tabique se muestran
en planta y el ancho de ranura en un corte transversal. Pulsa **Ampliar**
para distinguir juegos pequeños. Pulsa la línea de cota, el valor
o **Editar** para ir al campo que determina esa medida. La longitud total
se obtiene del conjunto y se muestra solo para consulta.

El trazo negro discontinuo representa la superficie nominal del visor.
Las holguras radiales se muestran por lado. En el cartucho de dos piezas
centrado, cada separación axial es la mitad del recorrido total.
Al editar, la cota desaparece hasta que el nuevo modelo sea válido.
Elige **3D**, **Planta** o **Alzado** para seguir editando con esa vista.
Vuelve a **Cotas** para recuperar el seguimiento del campo.

En **Cotas → Ensamblaje** del modelo completo, el selector muestra los
ajustes que intervienen en el montaje elegido. En el casquillo, un valor
negativo indica interferencia radial. La interferencia del tapón se expresa
como el exceso de radio sobre el alojamiento. La rosca se comprueba por
su perfil y avance teóricos, sin generar la rosca del visor.

Selecciona el juego del cartucho para desplazarlo en la sección. **X** lo
mueve lateralmente y **Z** hacia el visor o hacia el frente. Las cotas indican
el margen restante. El margen radial se calcula para cualquier orientación
del cartucho, por lo que puede quedar una pequeña separación visible entre
facetas incluso cuando marque cero. **Centrar** recupera la posición de diseño.
La vista 3D y los archivos conservan las coordenadas originales.

En **Dimensiones del conjunto** se compara cada pareja de piezas, tanto en
el modelo como en la probeta. Dos caras pueden tocarse sin compartir volumen.
Los mm³ de interferencia miden el volumen común antes de deformar las piezas.
Si hay un solape indebido o el paso del cartucho está bloqueado, se detiene
la generación. La lente solo se comprueba si indicas su posición.

### Paso óptico

Selecciona **Paso óptico** para ver el modelo completo desde el frente.
Empieza con **Incidencia** a 0° y alterna **Solo panal** y **Conjunto**.
El porcentaje principal usa siempre la misma superficie de referencia, el
interior del marco antes de descontar los tabiques. Así puedes comparar
ambas vistas aunque el reborde del visor sea más estrecho que el panal.

Abre **Áreas y obstrucciones** para leer el cálculo de tu modelo. El paso
óptico es la superficie blanca del mapa, medida en mm² en el plano frontal
del panal. Divide esa superficie por el área interior del marco y multiplica
por 100 para obtener el porcentaje principal. Una celda parcialmente tapada
aporta solo su parte libre.

En **Solo panal**, un rayo debe entrar y salir por la misma celda. A 0°
puede atravesar toda la abertura. Al inclinarlo, puede chocar con un tabique
antes de salir. En **Conjunto** se descuenta además la sombra del montaje
y del reborde del visor cuando se conoce. Si dos piezas tapan la misma
zona, esa superficie se descuenta una sola vez.

| Color | Interpretación |
|---|---|
| Blanco | Paso abierto en la dirección elegida. |
| Carbón | Tabiques y material que cierra huecos perimetrales. |
| Gris | Parte de las aberturas tapada por la profundidad de las celdas al inclinar los rayos. |
| Rojo óxido | Recorte adicional de las piezas y del reborde del visor si se ha definido. |
| Oliva | Límite del panal y flecha de orientación. El trazo discontinuo indica la abertura del visor cuando se conoce. |

**Incidencia** mide la inclinación respecto al eje. **Orientación** indica
hacia dónde avanza el rayo al acercarse al visor, con 0° a la derecha y 90°
hacia arriba. **Paso según la incidencia** compara las dos curvas para esa
orientación. Los puntos representan muestras y las líneas los unen.

El acople exterior cilíndrico de dos piezas con las medidas iniciales tiene
1.051,30 mm² dentro del marco. Con la orientación a 0° se obtienen estos valores.

| Incidencia | Solo panal | Conjunto | Paso del conjunto sobre el interior del marco |
|---|---:|---:|---:|
| 0° | 725,58 mm² | 596,53 mm² | 56,74 % |
| 9° | 353,92 mm² | 306,21 mm² | 29,13 % |

A 0°, el reborde de abertura Ø33 mm bloquea el 17,79 % de lo que deja
pasar el panal. Los 596,53 mm² restantes ocupan el 69,75 % de la abertura
del visor. Ambos porcentajes usan referencias distintas del 56,74 % principal.
Para comparar montajes con el mismo panal, usa el porcentaje principal
a la misma incidencia y orientación.

En **Conjunto → Desplazar cartucho** puedes combinar la distancia radial,
su dirección y el recorrido axial dentro de las holguras disponibles.
El mapa sigue al panal. La diferencia se calcula frente a la posición
nominal para la misma dirección de los rayos. **Restablecer vista** devuelve
los controles a cero. La inspección deja intactos el JSON y los STL.

El cálculo utiliza las piezas en posición de montaje y, cuando se conoce,
la abertura de la cara de apoyo del visor. El diámetro de montaje por sí
solo no indica la abertura de la lente. La gráfica no permite deducir
luminosidad, campo de visión ni ausencia de viñeteo.

### Vista 3D y descargas

Arrastra para girar y usa la rueda o un gesto de pinza para acercar. Las vistas
Planta y Alzado facilitan comprobar la forma. Puedes ocultar componentes o
ver las piezas separadas; estas opciones cambian la vista. Los STL mantienen las
coordenadas de montaje.

«Solo aristas» oculta las caras y muestra los bordes de las aberturas y los
cambios de superficie, incluidas las partes ocultas, con un color por componente.
Elimina las diagonales de triangulación entre caras coplanares y las pequeñas
facetas del cilindro. Puedes combinarlo con el despiece y la ocultación de piezas.
La silueta lateral se actualiza al girar la cámara, conservando la forma del
cilindro sin recuperar sus diagonales. El contorno rojo discontinuo representa
el reborde del visor, como referencia de montaje: no es otra pieza del conjunto.
No cambia la geometría ni los STL. Al desactivarlo se recupera la vista sólida
con la selección anterior de «Aristas».

La sección longitudinal muestra la rejilla, el acople, los apoyos y, cuando se
ha configurado, el plano de referencia de la lente. Si WebGL no está disponible,
se utiliza una planta SVG; también puedes solicitarla con `?view=svg`.

| Descarga | Contenido |
| --- | --- |
| STL del cuerpo | Pieza rígida completa. |
| STL del casquillo | Pieza flexible independiente, cuando corresponde. |
| STL del cartucho / tapón | Piezas desmontables independientes, cuando corresponden. |
| Conjunto ZIP | Piezas completas, configuración JSON y notas. |
| Probeta de ajuste | STL si consta de una pieza. Si tiene varias, un ZIP con sus STL, la configuración y las notas. |
| Configuración JSON | Medidas para recuperar la configuración. |

Selecciona milímetros al abrir el STL en el laminador. El acople puede ocupar
coordenadas Z negativas; coloca la pieza sobre la cama sin cambiar su escala.
La lente, el reborde del visor y la abrazadera de referencia no forman parte de las descargas.

Las descargas se bloquean al editar y se habilitan cuando termina el cálculo.
Un modelo anterior puede permanecer visible mientras corriges las medidas.
En **Dimensiones del conjunto**, pulsa una cota funcional para localizarla
en la sección del modelo completo. El juego radial se mide en un lado.
El juego axial total del cartucho incluye todo su recorrido.

Una advertencia permite descargar el modelo. Un error bloquea las descargas.
Cuando se conoce el límite, **Cotas** compara el valor del borrador con ese
límite. Por ejemplo, con el tope a 2 mm, un apoyo de 2,4 mm se excede en
0,4 mm. Pulsa una de las medidas de la comparación para editarla.

Si aparece **Aplicar una corrección**, cada botón muestra el campo que cambiará
y su nuevo valor. Elige solo una alternativa. Con un acople de 14 mm y ranuras
manuales de 10 mm quedan 4 mm de unión. Si pides 5 mm, puedes reducir la unión
a 4 mm, acortar las ranuras a 9 mm o alargar el acople a 15 mm. El resto de las
medidas introducidas se conserva y las automáticas se recalculan.

Las propuestas respetan las medidas del visor y la referencia de la lente.

**Revisar** abre el apartado correspondiente y lleva el foco a la medida
indicada. Si el error afecta a más de dos campos, **Más campos** muestra
las otras medidas relacionadas.
Al pulsar «Actualizar modelo» o importar una configuración inválida, el foco va
al campo implicado. La validación automática conserva el foco mientras escribes.

Si se supera el límite de celdas o el tiempo de cálculo, aumenta la abertura
hexagonal o reduce el diámetro. «Restablecer modelo» recupera los valores iniciales
del montaje activo. Puedes empezar con uno de los [ejemplos](EJEMPLOS.md).

## Retomar un diseño

**Guardado local** está activo por defecto. Conserva un trabajo en este navegador,
incluidas las medidas que dejaste en otros montajes. Guarda también el borrador
si falta una medida o el cálculo sigue en curso. Antes de cerrar, espera a ver
**Guardado en este navegador**.

Al volver verás el ejemplo inicial y la fecha de tu trabajo.

- **Continuar diseño** recupera el borrador y vuelve a comprobarlo. Si queda
  un error, puedes corregirlo o abrir **Guardado local** y elegir
  **Recuperar última versión válida** cuando esté disponible.
- **Nuevo diseño** deja el ejemplo en pantalla. El primer cambio sustituye
  la copia anterior. Si editas sin elegir, el guardado queda en pausa hasta
  que decidas qué diseño conservar.
- **Descartar recuperación** elimina las copias guardadas, previa confirmación.

En **Guardado local** puedes borrar el borrador y su última versión válida o
desactivar el guardado automático. Ambas acciones conservan **Mis diseños**.
El diseño abierto se mantiene en pantalla. Si otra pestaña ha guardado cambios
antes que esta, se detiene el guardado aquí para protegerlos.

El navegador puede eliminar datos al liberar espacio, borrar los datos del sitio
o cerrar una sesión privada. Descarga el JSON para conservar una copia del
diseño válido o abrirla en otro navegador.

## Mis diseños

Abre **Mis diseños** junto a **Guardado local**. Escribe un nombre y pulsa
**Guardar diseño** cuando el modelo esté validado. La ficha muestra el montaje,
las medidas principales, las fechas y una miniatura del conjunto completo,
incluso si estabas viendo la probeta o habías ocultado alguna pieza.

Busca por nombre, filtra por posición, forma, construcción o sujeción y ordena
por nombre o fecha. **Abrir** lleva las medidas al editor y regenera el modelo.
Puedes volver al anterior con **Deshacer**. Para conservar cambios en una
ficha abierta, pulsa **Actualizar** y confirma el nombre. Si quieres una
variante, dale otro nombre y pulsa **Guardar como nuevo**.

**Duplicar** crea una copia de la ficha guardada. **Renombrar** y **Eliminar**
solo actúan sobre la ficha seleccionada. El historial del editor no revierte
estas operaciones. Si otra pestaña ha cambiado la biblioteca, revisa la lista
actualizada antes de guardar.

### Comparar diseños

Guarda al menos un diseño y pulsa **Comparar diseños**. Elige A y B entre
las fichas guardadas y el modelo validado del editor. Si una medida del editor
es incorrecta, puedes seguir comparando dos fichas. **⇄** intercambia los lados.

- **Geometría** muestra el conjunto completo a escala común. Gira o amplía
  ambos a la vez. Alterna entre A y B para ver qué cambia sin mover la cámara.
  En la superposición, A es oliva y B rojo translúcido. Puedes ocultar piezas
  de cada lado o pasar a la sección por el eje. El frente coincide por defecto.
  Si ambos diseños tienen un tramo de acople, puedes hacer coincidir los planos
  de referencia del visor usados para medir la distancia a la lente.
- **Dimensiones** separa los parámetros de las cotas calculadas. Activa
  **Solo diferencias** para destacar lo que cambia. La columna **B − A**
  conserva las unidades de cada fila. El cambio relativo se divide por el
  valor absoluto de A y se omite si A vale cero. Un diámetro interior y uno
  exterior ocupan filas distintas. **No aplica** identifica un dato que no
  corresponde a ese modelo y **Sin medir** indica que falta una medida opcional.
- **Paso óptico** aplica la misma incidencia y orientación a ambos diseños.
  Mueve los controles o pulsa la curva para elegir el ángulo. Alterna entre
  **Solo panal** y **Conjunto** para localizar la obstrucción adicional del
  montaje. Los cartuchos están centrados. Cada porcentaje se refiere al área
  de su propio panal antes de descontar los tabiques. Si cambia el diámetro,
  mira también los mm². La diferencia entre porcentajes se da en puntos
  porcentuales. La curva une muestras y los mapas corresponden al ángulo elegido.
  Cuando dos sombras coinciden, el área común se atribuye solo al primer
  obstáculo en el orden indicado para cada diseño. Un cero significa que el
  componente está presente y no se le atribuye pérdida adicional apreciable.

**Volver al editor** conserva el trabajo en curso. **Editar A** o **Editar B**
abre la selección como cualquier otra ficha. Puedes deshacer la apertura.
Cambiar la vista o intercambiar los lados no modifica la biblioteca ni los STL.

### Copias de seguridad

- **Descargar JSON** guarda los parámetros de una ficha en el formato del
  editor. **Descargar copia completa** incluye todas las fichas legibles,
  con sus nombres y fechas, aunque haya un filtro activo.
- En el otro navegador abre **Mis diseños → Importar diseño o copia** y elige
  el JSON. Puedes importar archivos individuales de versiones anteriores.
- Revisa la selección. Los diseños nuevos se añaden y las coincidencias se
  omiten por defecto. **Guardar otra copia** conserva ambos. **Reemplazar**
  está disponible si el identificador o el nombre designa una sola ficha.
- Pulsa **Importar selección**. Se regeneran las piezas y miniaturas antes
  de guardar el lote. Cancelar durante la validación o recibir un error
  conserva la biblioteca anterior. Para editar una ficha importada, ábrela.

La biblioteca se comparte entre los dos idiomas del mismo sitio y perfil
de navegador. El guardado es local. Antes de borrar datos o cambiar de equipo,
descarga la copia completa. El borrador automático, el historial y los STL
quedan fuera de esa copia.

## Deshacer y rehacer

Las flechas junto a **Configuración** permiten recorrer los últimos 100 cambios.
Si importas otro diseño o restableces el modelo, puedes volver al anterior
con **Deshacer**. Al editar una medida también puedes pulsar **Deshacer cambio**
junto al campo. Escribir varias cifras seguidas cuenta como una sola edición.
Al deshacer la selección de un perfil de rosca se recuperan todas sus medidas en un solo paso.

| Acción | Windows y Linux | macOS |
| --- | --- | --- |
| Deshacer | Ctrl + Z | ⌘ + Z |
| Rehacer | Ctrl + Y o Ctrl + Mayús + Z | ⌘ + Mayús + Z |

Mientras escribes en un campo, el navegador gestiona los atajos de edición.
Usa las flechas del encabezado para recorrer diseños sin salir del editor.
El idioma, la cámara y las vistas se gestionan por separado.

Si vuelves a un borrador con errores, las descargas se bloquean hasta que
recuperes o generes un modelo válido. Una edición nueva descarta los pasos
que quedaban por rehacer. Al recargar o recuperar un diseño, el historial
empieza de nuevo.

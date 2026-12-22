# Ejemplos

Descarga un JSON de la tabla y ábrelo con «Importar configuración JSON» en la
aplicación. Las medidas están en milímetros. Los ejemplos muestran apoyos,
pestañas, rebajes y cartuchos con separación axial.

| Montaje | Cilíndrico | Cónico | Acople L | Rejilla H | Marco frontal | Longitud total | Piezas |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Inserto con reborde | [JSON](../examples/v2/insert_cylinder.json) | [JSON](../examples/v2/insert_cone.json) | 12 | 8 | 1 | 21 | 1 |
| Exterior con hombro | [JSON](../examples/v2/outer_cylinder.json) | [JSON](../examples/v2/outer_cone.json) | 14 | 8 | 1 | 23 | 1 |
| Casquillo con pestaña | [JSON](../examples/v2/sleeve_cylinder.json) | [JSON](../examples/v2/sleeve_cone.json) | 14 | 8 | 1 | 24 | 2 |
| Falda ranurada | [JSON](../examples/v2/slotted_cylinder.json) | [JSON](../examples/v2/slotted_cone.json) | 14 | 8 | 1 | 23 | 1 |

Los ejemplos comparten diámetro de entrada 40, abertura hexagonal 3, pared 0,6 y
marco radial 1,2. Los conos tienen diámetro de fondo 38. El paso óptico es 30 en
inserto y 32 en los demás, con 85 aberturas en cada caso.

Las probetas de estos ejemplos conservan toda la longitud de acople. Para una
probeta corta, utiliza un acople exterior cilíndrico sin apoyo ni juntas y ajusta su
longitud solicitada.

## Ejemplos v5

| Montaje | Configuración |
| --- | --- |
| [Inserto cónico](../examples/v5/insert-cone.json) | A1 de 40 mm, A2 de 38 mm, L de 12 mm, reborde y dos juntas exteriores. |
| [Inserto roscado](../examples/v5/thread-insert.json) | A de 40 mm, L de 8 mm y reborde. Rosca macho a derechas de paso 1 mm y altura radial 0,35 mm. |
| [Falda roscada con cartucho](../examples/v5/thread-cone-visor.json) | A1/A2 de 40/38 mm. Rosca hembra a izquierdas de dos entradas, paso 0,75 mm y avance 1,5 mm por vuelta. |
| [Inserto roscado con tapón](../examples/v5/thread-insert-plug.json) | A1/A2 de 40/38 mm y L de 14 mm. Rosca macho de paso 1,25 mm y altura radial 0,5 mm. |
| [Falda ranurada](../examples/v5/slotted.json) | Abrazadera de 4 mm y una junta en los 2 mm de zona continua. |
| [Casquillo flexible](../examples/v5/sleeve.json) | Pestaña y tres nervios de 0,1 mm de altura y 1,2 mm de anchura. |
| [Cartucho retenido por el visor](../examples/v5/captured.json) | A de 40 mm, frente enrasado, C de 33 mm y una junta interior. |
| [Cartucho con tapón](../examples/v5/plug.json) | A de 40 mm, L de 14 mm y dos juntas interiores. |
| [Retención por el visor y casquillo](../examples/v5/cartridge-sleeve-visor.json) | Casquillo con pestaña y tres nervios. Tres piezas impresas. |
| [Tapón y casquillo](../examples/v5/cartridge-sleeve-retainer.json) | Casquillo con pestaña y tres nervios. Cuatro piezas impresas. |
| [Retención por el visor y abrazadera](../examples/v5/cartridge-slotted-visor.json) | Seis ranuras, rebaje de 0,35 mm y una junta auxiliar. |
| [Tapón y abrazadera](../examples/v5/cartridge-slotted-retainer.json) | Seis ranuras, rebaje de 0,35 mm y dos juntas auxiliares. |
| [Inserto de dos piezas](../examples/v5/insert-visor.json) | Boca de 40 mm, escalón a 8 mm y abertura C de 33 mm. El frente sobresale 1,8 mm. |
| [Inserto con tapón](../examples/v5/insert-plug.json) | Boca de 40 mm, inserción de 8 mm y una junta exterior. |
| [Inserto cónico de dos piezas](../examples/v5/insert-cone-visor.json) | A1/A2 de 40/38 mm, escalón a 14 mm, B/C de 37,5/32 mm y dos juntas. |
| [Inserto cónico con tapón](../examples/v5/insert-cone-plug.json) | A1/A2 de 40/38 mm, L de 14 mm y dos juntas exteriores. |
| [Exterior cónico de dos piezas con casquillo](../examples/v5/outer-cone-visor.json) | A1/A2 de 40/38 mm, C de 33 mm y un casquillo con tres nervios. |
| [Exterior cónico con tapón y abrazadera](../examples/v5/outer-cone-plug.json) | A1/A2 de 40/38 mm, rebaje de 0,35 mm y dos juntas auxiliares. |

## Ejemplos v4

Al importar estos archivos, el editor recupera el montaje y el chaflán automático.
Comparten Ø de montaje 40, abertura hexagonal 3,5, pared 0,6 y profundidad 3.

| Modelo | JSON | Particularidades | Longitud total | Aberturas |
| --- | --- | --- | ---: | ---: |
| Inserto | [JSON](../examples/v4/insert.json) | Acople 12, reborde exterior y marco axial 1. | 16 | 85 |
| Exterior | [JSON](../examples/v4/outer.json) | Acople 14 y hombro con paso derivado. | 18 | 109 |
| Casquillo | [JSON](../examples/v4/sleeve.json) | Casquillo 1,2 y pestaña de posicionamiento. | 19 | 109 |
| Ranurado | [JSON](../examples/v4/slotted.json) | Banda 4 y rebaje 0,4; ranuras y posición automáticas. | 18 | 109 |
| Dos piezas | [JSON](../examples/v4/captured.json) | B de 39 y C de 33, aro de 1,2 con prolongación de 2 y lente a 4 del apoyo. | 20,2 | 85 |
| Tres piezas | [JSON](../examples/v4/plug.json) | Aro de 1,2 con prolongación de 2, lente a 4 de la cara trasera del asiento e interferencia del tapón de 0,1. | 24 | 91 |

Para probar el **inserto** desde los valores iniciales, deja L=0, A=40,
H=8, marco radial 1,2 y holgura 0,2. Selecciona dos juntas exteriores de
cordón 1 y compresión prevista del 15 %, con diámetros y posiciones en blanco.
Los centros quedan a 2 y 6 mm de la trasera del panal. El Ø de fondo es
38,3 mm y quedan unos 0,45 mm de pared. La probeta es un aro de 8 mm.

Para el **inserto cónico**, cambia a L=12, A1=40 y A2=38. Selecciona reborde
exterior con P=2, espesor axial 1 y anchura radial 2. Con chaflán de 0,4 mm,
los centros automáticos quedan a 2,8 y 7,6 mm de la punta. La probeta de
12 mm incluye el reborde. Ensaya estos valores antes de usarlos.

Para probar la sujeción con los ejemplos de dos o tres piezas, selecciona una
junta de Ø interior 40 y cordón 1, con compresión prevista del 15 %. Deja la
posición en automático. Con acople 14 y chaflán 0,4, el centro queda a 7,2 mm
de la entrada, la profundidad es 0,75 mm, el ancho 1,181 mm y la pared residual
0,853 mm. Con dos juntas, los centros pasan a 4,933 y 9,467 mm. Estos valores
sirven para probar la geometría y deben contrastarse con la probeta.

En **Acople exterior** con panal integrado, los mismos ajustes sobre un
cilindro de Ø40 sin hombro dan las mismas gargantas y una probeta de 14 mm.
Para probar el cono, fija A1=40, A2=38, L=14 y un hombro de 1 mm de espesor
a P=2 mm del panal. Con dos juntas, posiciones automáticas y chaflán de
0,4 mm, los centros quedan a 4,267 y 8,133 mm de la entrada. El perfil del
visor mide Ø39,390 y Ø38,838 mm en esos centros. Son referencias geométricas
para elegir los diámetros comerciales.

En **Exterior ranurado**, parte de los valores iniciales (A=40, L=14,
seis ranuras de 1,2 y banda de abrazadera de 4 mm). Selecciona una junta
interior de cordón 1 mm y compresión prevista del 15 %. Con las posiciones
automáticas y 2 mm de zona continua, las ranuras terminan a 12 mm de la boca
y la junta queda a 13 mm. Quedan unos 0,410 mm de material a cada lado de la
garganta y unos 0,853 mm de pared radial.

Para ensayar dos juntas, cambia la longitud sin ranuras a 3 mm. Los centros
quedan a 11,75 y 13,25 mm. Si añades un hombro a P=2, aumenta la zona sin
ranuras a 5 mm para conservar los mismos 3 mm útiles. En los tres casos la
probeta mide 14 mm. Estas medidas describen el modelo antes del apriete.

Los ejemplos v2 de la tabla anterior y v3 de la siguiente permiten comprobar la
compatibilidad de importación con sus referencias originales.

## Cartuchos v3

Estos ejemplos usan acople exterior rígido cilíndrico, diámetro de visor 40,
holgura de acople 0,2, L=14, falda 1,6 y chaflán 0,4. El panal tiene abertura
3,5, pared 0,6, profundidad H=3 y paso óptico 32. Su aro mide 1,2 radialmente;
la holgura diametral del cartucho es 0,2 y su juego axial, 0,2. Son medidas
reproducibles para explorar la construcción, no medidas verificadas en un visor.

| Construcción | Configuración | Medidas particulares | Longitud total |
| --- | --- | --- | ---: |
| Cuerpo + cartucho retenido por visor | [JSON](../examples/v3/cartridge_visor.json) | Reborde rígido medido Ø interior 33 y exterior 40; labio frontal de 1 mm. | 18,2 |
| Cuerpo + cartucho + tapón a presión | [JSON](../examples/v3/cartridge_retainer.json) | Asiento 1; inserción del tapón 3; cabeza 0,8; interferencia diametral 0,1; chaflán 0,3. | 22 |

Comprueba primero la probeta de cada conjunto: sustituye el panal por un aro y
conserva los apoyos y las holguras. Para contrastar la resistencia al lavado,
imprime además un cartucho pequeño con el mismo espesor y profundidad de celdas,
registrando exposición, líquido y duración del lavado, secado y retirada de
soportes. La probeta de encaje por sí sola no comprueba ese comportamiento.

## Regenerar los archivos

```sh
npm run examples
```

El comando lee los ejemplos de v2 a v5 y genera
STL, probetas, ZIP y resultados en `artifacts/examples/v5/`. Cada ZIP del generador de ejemplos
incluye la pieza completa y su probeta; en la interfaz se descargan por separado.

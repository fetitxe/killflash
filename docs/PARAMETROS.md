# Parámetros

El JSON v4 selecciona un producto con `design` y agrupa las cotas por propósito.
Las longitudes están en mm; la rotación, en grados. Las restricciones entre cotas
se comprueban además de sus rangos individuales.

| Grupo | Contenido |
| --- | --- |
| `optic` | Superficie medida, reborde frontal y referencia de lente. |
| `grid` | Panal, marco y paso libre. |
| `body` | Acople, apoyos, entradas, casquillo, ranuras y tapón. |
| `fit` | Holguras e interferencias explícitas. |
| `printing` | Resolución, giro, huecos perimetrales y probeta. |
| `derived` | Dimensiones de identificación calculadas; se recalculan al importar. |

`design` admite `insert`, `outer`, `sleeve`, `slotted`, `captured` y `plug`.
Los cuatro primeros son los montajes integrales; los dos últimos, cartuchos de
dos y tres piezas, solo sobre una superficie exterior cilíndrica. El formulario
no permite combinaciones incompatibles de montaje y construcción.

Las tablas siguientes usan el nombre de cada cota dentro de su grupo.

| Clave | Valor o rango | Significado |
| --- | --- | --- |
| `shape` | `cylinder`, `cone` | Superficie cilíndrica o cónica. |
| `diameter` | 5–150 | A en cilindro, A1 en cono. Diámetro del visor: interior en inserto, exterior en los demás. |
| `diameterEnd` | 5–150 | A2: diámetro del visor en el fondo del tramo cónico L; en cilindro se usa `diameter`. |
| `clearance` | 0–3 | Se resta en inserto y se suma en exterior rígido o ranurado. |
| `hexSize` | 0,5–25 | Abertura hexagonal entre caras. |
| `wall` | 0,2–5 | Espesor normal entre celdas. |
| `height` | 0,5–50 | Profundidad de la rejilla, H. |
| `rim` | 0,3–10 | Espesor radial nominal del marco, antes de rebajes locales. |
| `frameDepth` | 0–10 | Espesor axial adicional del marco frontal, F. |
| `opticalDiameter` | 0,2–145 | Paso óptico entre caras cuando `openingMode: custom`. |
| `rotation` | −180–180 | Rotación del patrón de celdas. |
| `segments` | 96, 192, 384 | Segmentos del contorno circular. |
| `mountLength` | 0–60 | Longitud de acople vacío, L. Exterior requiere ≥3; cono requiere ≥1. |
| `skirt` | 0,4–8 | Espesor radial de la falda. |
| `chamfer` | 0–3 | Alivio radial y longitud axial de entrada. |
| `stop` | `none`, `flange`, `shoulder` | Sin apoyo, reborde de inserto u hombro de exterior. |
| `stopPosition` | 0,4–L | Distancia desde Z=0 hacia la cara trasera del apoyo. |
| `stopThickness` | 0,4–5 | Espesor axial del apoyo; ≤`stopPosition`. |
| `stopOpening` | 1–145 | Paso libre del hombro. |
| `flangeWidth` | 0,4–8 | Proyección radial del reborde. |
| `sleeveThickness` | 0,4–6 | Espesor nominal del casquillo. |
| `innerFit` | −2–3 | Ajuste interior: Ø casquillo = Ø visor + ajuste. |
| `outerFit` | −2–3 | Ajuste exterior: Ø interior falda = Ø exterior casquillo + ajuste. |
| `interference` | Booleano | Habilita ajustes negativos del casquillo. |
| `sleeveFrontGap` | 0,3–L−1 | Separación axial entre casquillo y rejilla. |
| `sleeveLip` | Booleano | Activa la pestaña trasera del casquillo. |
| `lipWidth` | 0,3–5 | Proyección radial de la pestaña. |
| `lipThickness` | 0,4–4 | Espesor axial de la pestaña. |
| `slotCount` | Entero 2–16 | Número de ranuras. |
| `slotWidth` | 0,4–5 | Anchura de ranura; radio terminal = anchura/2. |
| `slotLength` | `slotWidth`–55 | Longitud total de ranura, incluida la terminación. |
| `bridge` | 1–10 | Longitud mínima de raíz continua junto a la rejilla. |
| `clampPosition` | 0–L | Inicio de la banda de abrazadera desde el extremo libre. |
| `clampWidth` | 0,5–15 | Anchura axial de esa banda. |
| `clampRecess` | 0–`skirt`−0,4 | Rebaje radial de la banda; cero lo desactiva. |
| `lensRecess` | `null` o 0–200 | Lente opcional: referencia indicada por el modelo (cara de apoyo, trasera del asiento o trasera del panal), positiva hacia atrás. Referencias antiguas pueden conservar valores negativos. |
| `perimeterPolicy` | `clip`, `close` | Recortar huecos perimetrales o rellenar residuos pequeños. |
| `residualWidth` | 0,1–5 | Anchura mínima de huecos parciales en modo `close`. |
| `couponLength` | 1–15 | Longitud solicitada para una probeta cilíndrica sencilla. |

## Relaciones entre cotas

### Construcción desmontable

`captured` genera cuerpo y cartucho, retenido por el reborde rígido del visor.
`plug` añade un tapón anular a presión. Solo admiten superficie exterior
cilíndrica; sus apoyos forman parte de la construcción y no llevan tope adicional.
El aro del cartucho usa `cartridgeRim`, no `rim`.

| Clave | Valor o rango | Significado |
| --- | --- | --- |
| `cartridgeRim` | 0,6–8 | Espesor radial mínimo del aro propio del cartucho. |
| `cartridgeClearance` | 0,05–2 | Ø mínimo del alojamiento menos Ø máximo del cartucho. |
| `cartridgeAxialPlay` | 0,05–2 | Juego axial adicional entre sus apoyos. |
| `cartridgeOverlap` | 0,2–3 | Apoyo radial mínimo sobre el aro con todo el juego radial. |
| `cartridgeBodyWall` | 0,6–5 | Reserva radial mínima del alojamiento frontal antes de rebajes locales. |
| `frontFace` | `flush`, `measured` | Frente hasta A o B medido por separado. En `flush`, B se deriva de A. |
| `visorRimOpening` | 1–149 | C: límite interior de la cara frontal rígida del visor; menor que B. |
| `visorRimOuter` | 2–150 | B: límite exterior de esa cara; en esta construcción no mayor que A. |
| `cartSizing` | `auto`, `fixed` | Diámetro derivado del encaje o fijado por el usuario. |
| `cartDiameter` | 3–190 | Diámetro exterior máximo del cartucho en modo fijo. |
| `gridStandOff` | 0 o 0,4–30 | Extensión del aro por detrás del panal; añade longitud sin cambiar la profundidad de celdas. |
| `frameDepth` | 0,4–10 | En `captured`, espesor axial del labio que retiene el cartucho por delante. No se usa en `plug`. |
| `cartridgeSeat` | 0,4–5 | En `plug`, espesor axial del asiento trasero. |
| `retainerThickness` | 0,4–4 | Espesor axial de la cabeza del tapón. |
| `retainerLength` | 1–10 | Longitud del tramo insertado en el cuerpo. |
| `retainerInterference` | 0,02–0,5 | Ø del tapón menos Ø del alojamiento, ambos entre caras. Interferencia intencionada y editable. |
| `retainerChamfer` | 0,05–2 | Alivio radial y longitud axial de la punta del tapón; menor que media inserción. |

Primero se resuelve el alojamiento del cuerpo; de él se deriva el cartucho y,
después, el panal. En dos piezas, el alojamiento automático ocupa el espacio
compatible con la falda, la reserva de pared frontal y el apoyo propio del cuerpo.
C comprueba el apoyo trasero del aro y limita el paso óptico. El aro puede crecer
hacia dentro de C: no se obliga a colocar todo su espesor fuera de esa abertura.
En tres piezas se aprovecha el alojamiento del cuerpo respetando su pared mínima. Cambiar solo el paso óptico no cambia el
diámetro exterior del cartucho: el material sobrante queda en el aro. Un diámetro
fijo permite reutilizar un tamaño existente y se valida contra el cuerpo.

El cuerpo llega a su propio apoyo sobre el visor sin prensar el cartucho.
En dos piezas, este se representa centrado en el juego axial. En tres piezas,
descansa en el asiento; el tapón llega a su tope con juego por delante del aro.
La interferencia pertenece exclusivamente al tapón y no garantiza una fuerza de
retención. La probeta conserva el montaje completo y sustituye el panal por un
aro; `couponLength` no interviene en las construcciones desmontables.

### Cálculos automáticos

| Opción | Automático | Personalizado |
| --- | --- | --- |
| `openingMode` | Mayor paso compatible con marco, falda y apoyos. | Usa `opticalDiameter`. |
| `chamferMode` | Hasta 0,4 mm, limitado por longitud y espesor. | Usa `chamfer`; cero lo elimina. |
| `shoulderSizing` | Paso que deja 0,3 mm de apoyo radial. | Usa `stopOpening`. |
| `slotSizing` | `min(55, mountLength − bridge)`. | Usa `slotLength`. |
| `clampSizing` | Centra la banda entre chaflán y terminación redondeada. | Usa `clampPosition`. |

Estos cálculos resuelven geometría nominal; no compensan contracción ni
establecen tolerancias validadas para un material. Las cotas resultantes se
muestran en el resumen y se conservan en el JSON junto con la opción elegida.

### Acoples integrales

- El paso óptico debe caber en el marco, la falda, el casquillo y el hombro.
- El chaflán es menor que L/2 y deja ≥0,25 mm de pared. En casquillo también es
  menor que la mitad de su longitud.
- El apoyo queda dentro del acople, separado del chaflán, las ranuras y el
  casquillo. El hombro sobresale ≥0,3 mm radialmente y conserva el paso óptico.
- `slotLength ≤ mountLength − bridge`. La banda de abrazadera queda dentro del
  tramo recto ranurado y fuera del chaflán; el rebaje deja ≥0,4 mm de pared.
- La pestaña supera la boca de la falda en ≥0,2 mm y su espesor axial no excede
  la longitud del casquillo. Los ajustes negativos requieren `interference`.

## Valores iniciales y compatibilidad

El inserto comienza con diámetro 40, abertura 3, pared 0,6, profundidad 8,
marco radial 1,2 y holgura 0,2; acople y marco axial valen cero. El resultado mide
Ø39,8 × 8 mm. Los otros montajes comienzan con acople 14 y falda 1,6; el paso libre y el
chaflán se calculan automáticamente. Dos piezas añade un labio axial de 1;
tres piezas usa asiento 1, tapón de inserción 3 y cabeza de 0,8. Los
ejemplos de dos piezas incluyen su cara frontal medida. El formulario de dos
piezas comienza con A=40 y C=33 mm; el exterior de la cara frontal se toma de A
sin repetir B. Estos valores permiten generar una referencia visual válida y
deben sustituirse por las medidas del visor. Si se elige definir B por separado,
se requiere introducir esa medida.
Los [ejemplos](EJEMPLOS.md) contienen configuraciones reproducibles.

Los archivos sin versión o v1 se interpretan como inserto interior. V2 conserva
la construcción integral; v3 conserva sus opciones desmontables. La importación
al editor v4 fija los valores calculados anteriormente, transforma la referencia
de lente y mantiene `calculation: legacy`, incluido el origen axial original.
Así se conserva el STL existente. Los diseños nuevos usan `calculation: housing`
en dos piezas y `resolved` en los demás, con la referencia axial descrita en
[Arquitectura](ARQUITECTURA.md). Cambiar opciones
automáticas después de importar sí puede modificar el modelo.

Las versiones desconocidas y el antiguo retenedor atornillado de revisión se
rechazan. Los parámetros de identificación importados no alteran su cálculo.

Los conjuntos nuevos de dos piezas registran `calculation: housing`. Los archivos
v4 anteriores conservan `resolved` y sus diámetros mediante el método anterior;
v1–v3 mantienen `legacy`. La elección `frontFace` también queda en el JSON.
La anchura de apoyo y las holguras son decisiones de diseño editables: no se
impone una diferencia fija A−C o B−C. Si no queda apoyo, el error cuantifica el
ancho calculado y el solicitado. La comprobación no valida resistencia física.

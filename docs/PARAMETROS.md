# Parámetros

El JSON v5 separa las decisiones de montaje de sus dimensiones. Las longitudes
están en mm y la rotación en grados.

| Grupo | Contenido |
| --- | --- |
| `mount` | `position` admite `internal` o `external`. `surface` admite `cylinder` o `cone`. |
| `construction` | `type` y `retainer` forman las parejas `integral/none`, `cartridge/visor` y `cartridge/plug`. |
| `retention` | `body` rígido (`rigid`) o ranurado (`slotted`). `clamp` es verdadero solo en el ranurado. `interface` admite `direct`, `rings`, `sleeve` o `threaded`. |
| `thread` | Perfil completo, obligatorio exclusivamente con `interface: threaded`. |
| `support` | `type` admite `none`, `flange` (reborde exterior) o `shoulder` (hombro interior). |
| `optic` | Diámetros medidos, reborde frontal y referencia de lente. |
| `grid` | Panal, marco y paso libre. |
| `body` | Acople, apoyos, entradas, casquillo, ranuras y tapón. |
| `fit` | Holguras e interferencias explícitas. |
| `printing` | Resolución, giro, huecos perimetrales y probeta. |
| `derived` | Dimensiones de identificación calculadas; se recalculan al importar. |

| Posición y panal | Sujeción | Tope opcional |
| --- | --- | --- |
| Interior integrado | Sin retención adicional, juntas exteriores o rosca macho | Reborde |
| Exterior integrado | Sin retención adicional, juntas interiores, casquillo, falda ranurada con abrazadera o rosca hembra | Hombro |
| Exterior con cartucho | Sin retención adicional, juntas interiores, casquillo, falda ranurada con abrazadera o rosca hembra | Apoyo propio en el frente del visor |
| Interior con cartucho | Sin retención adicional, juntas exteriores o rosca macho | Escalón interior del visor en dos piezas o reborde del cuerpo en tres |

En un cono las juntas requieren el tope correspondiente. La falda ranurada
admite juntas auxiliares en la zona continua. En ese caso combina `slotted`,
`clamp: true` y `rings`. La interfaz `rings` exige `fit.oRingCount` igual a
`one` o `two`. Los nervios son parte del casquillo y se definen en `body`.

En cartuchos, la rosca, el casquillo y la falda ranurada requieren `calculation: extendedRing`
y `support.type: none`. Los archivos antiguos conservan su cálculo original.
Para cambiar al aro de espesor efectivo, restablece el modelo y vuelve a
introducir las medidas. El casquillo sustituye la holgura rígida por sus dos
ajustes. Las juntas auxiliares solo se combinan con la falda ranurada.

Las tablas indican la condición individual de cada cota. Una medida también
debe ser compatible con las demás. Los valores automáticos son puntos de
partida editables. La precisión del STL y los [límites de cálculo](ARQUITECTURA.md#validación-estado-y-recursos)
pueden impedir generar geometrías extremas.

| Clave | Valor o rango | Significado |
| --- | --- | --- |
| `shape` | `cylinder`, `cone` | Superficie cilíndrica o cónica. |
| `diameter` | > 0 | A en cilindro, A1 en cono. Diámetro del visor: interior en inserto, exterior en los demás. |
| `diameterEnd` | > 0 | A2 en el extremo de inserción o en el frente del acople exterior, a L de A1. En cilindro se usa `diameter`. |
| `clearance` | ≥ 0 | Se resta en inserto y se suma en exterior rígido o ranurado. |
| `hexSize` | > 0 | Abertura hexagonal entre caras. |
| `wall` | > 0 | Espesor normal entre celdas. |
| `height` | > 0 | Profundidad de la rejilla, H. |
| `rim` | > 0 | Espesor radial nominal del marco, antes de rebajes locales. |
| `frameDepth` | ≥ 0 | Espesor axial adicional del marco frontal. |
| `opticalDiameter` | > 0 | Con `openingMode: custom` define el diámetro del panal entre caras en `extendedRing` y el paso óptico en los demás modelos. |
| `rotation` | Ángulo finito | Rotación del patrón de celdas. |
| `segments` | 96, 192, 384 | Segmentos del contorno circular. |
| `mountLength` | ≥ 0 | Longitud de acople L. En el inserto de dos piezas incluye el cartucho y se mide hasta el escalón. Solo admite cero el inserto cilíndrico integrado sin tope. |
| `skirt` | > 0 | Pared radial del acople antes de rebajes. Mínimo en el inserto con cartucho retenido por el visor. |
| `chamfer` | ≥ 0 | Alivio radial y longitud axial de entrada. |
| `stop` | `none`, `flange`, `shoulder` | Sin apoyo, reborde de inserto u hombro de exterior. |
| `stopPosition` | 0 < P < L | P desde la trasera del panal hasta la cara del tope que mira al visor. El tramo de encaje mide L − P. |
| `stopThickness` | 0 < espesor ≤ P | Espesor axial del apoyo; ≤`stopPosition`. |
| `stopOpening` | > 0 | Paso libre del hombro. |
| `flangeWidth` | > 0 | Proyección radial del reborde. En el inserto con tapón controla el ensanche del cuerpo en la boca. |
| `sleeveThickness` | > 0 | Espesor nominal del casquillo. |
| `ribCount` | Entero ≥ 0 | Número de nervios interiores del casquillo. 0 o ausente conserva el interior liso. |
| `ribHeight` | > 0 | Altura radial desde la pared lisa. Valor inicial 0,1 mm. |
| `ribWidth` | > 0 | Anchura axial completa de cada nervio. Valor inicial 1,2 mm. |
| `innerFit` | Con signo | Ajuste interior: Ø casquillo = Ø visor + ajuste. |
| `outerFit` | Con signo | Ajuste exterior: Ø interior falda = Ø exterior casquillo + ajuste. |
| `interference` | Booleano | Habilita ajustes negativos del casquillo, incluido el de las crestas (`innerFit − 2·ribHeight`). |
| `sleeveFrontGap` | 0 ≤ separación < L | Distancia axial del extremo delantero del casquillo a Z=0, plano trasero del panal integrado o plano de apoyo del cuerpo en los cartuchos. |
| `sleeveLip` | Booleano | Activa la pestaña trasera del casquillo. |
| `lipWidth` | > 0 | Proyección radial de la pestaña. |
| `lipThickness` | > 0 | Espesor axial de la pestaña. |
| `slotCount` | Entero ≥ 1 | Número de ranuras. |
| `slotWidth` | > 0 | Anchura de ranura; radio terminal = anchura/2. |
| `slotLength` | > radio terminal | Longitud total de ranura, incluida la terminación. |
| `bridge` | > 0 | Longitud mínima de raíz continua junto a la rejilla. |
| `clampPosition` | ≥ 0 | Inicio de la banda de abrazadera desde el extremo libre. |
| `clampWidth` | > 0 | W, anchura axial de esa banda. |
| `clampRecess` | 0 ≤ rebaje < espesor de falda | Rebaje radial de la banda; cero lo desactiva. |
| `lensRecess` | `null` o ≥ 0 | R, distancia axial a la lente desde la referencia indicada por el modelo (cara de apoyo, trasera del asiento o trasera del panal), positiva hacia atrás. Referencias antiguas pueden conservar valores negativos. |
| `perimeterPolicy` | `clip`, `close` | Recortar huecos perimetrales o rellenar residuos pequeños. |
| `residualWidth` | ≥ 0 | Anchura mínima de huecos parciales en modo `close`. |
| `couponLength` | > 0 | Longitud solicitada para una probeta cilíndrica sencilla. |

Con nervios se guardan los tres campos `rib*` en `body`.
El modelo liso los omite. La probeta con nervios ignora `couponLength`.

## Relaciones entre cotas

### Rosca del cuerpo rígido

En cilindros se ofrecen los pasos T de 0,5, 0,75, 1, 1,25, 1,5, 2, 2,5 y
3 mm. La selección aplica una entrada y el [perfil básico métrico ISO 68-1](https://cdn.standards.iteh.ai/samples/85107/2562fb7b223244f5a95c287e78f257a6/ISO-68-1-2023.pdf#page=6)
con α = 60°, F = T/8 y h = 5√3 T/16. El diámetro medido, el sentido y la
holgura se conservan. El paso por sí solo no determina una combinación
diámetro-paso ni una clase de tolerancia. El JSON contiene los valores
numéricos del perfil, incluida h sin el redondeo del formulario.

| Clave del grupo `thread` | Medida |
| --- | --- |
| `threadPitch` | T, paso axial entre crestas consecutivas, positivo en mm. |
| `threadDepth` | Altura radial positiva h en mm. La holgura diametral c cumple 0 ≤ c < 2h. |
| `threadAngle` | α, ángulo incluido de la V antes de aplicar la conicidad, mayor de 0° y menor de 180°. |
| `threadFlat` | F, ancho axial positivo en mm del plano de diámetro mayor. El plano de diámetro menor también debe conservar anchura positiva. |
| `threadHand` | `right` a derechas o `left` a izquierdas. |
| `threadStarts` | Número entero positivo de entradas. El avance por vuelta es el paso multiplicado por las entradas. |
| `threadRunout` | Transición axial positiva en mm en cada extremo del filete. |
| `threadRelief` | Longitud lisa en mm entre el final del filete y el tope o Z = 0. Puede ser cero salvo si el inserto de dos piezas queda enrasado y necesita esa superficie para el grabado. |

Con `body: rigid` y `clamp: false`, la rosca ocupa la superficie de ajuste
sin juntas, casquillo ni ranuras. La probeta conserva el tramo completo.
La pared `skirt` se mide desde el fondo del filete. En el acople exterior
de dos piezas el apoyo plano continuo se limita al diámetro menor del visor
en el frente, igual a A − 2h en cilindro o A2 − 2h en cono.

### Construcción desmontable

En JSON v5, `construction.type: cartridge` admite `retainer: visor` o
`retainer: plug`. Ambos usan `support.type: none` porque su apoyo ya está
incluido. En superficies interiores o cónicas requieren `calculation: extendedRing`.
El alojamiento del cartucho es cilíndrico incluso en un acople cónico.
El aro del cartucho usa `cartridgeRim`, no `rim`.

| Clave | Valor o rango | Significado |
| --- | --- | --- |
| `cartridgeRim` | > 0 | Espesor radial efectivo del aro en ambos cartuchos con `extendedRing`. En cálculos anteriores representa un mínimo. |
| `cartridgeClearance` | ≥ 0 | Ø mínimo del alojamiento menos Ø máximo del cartucho. |
| `cartridgeAxialPlay` | ≥ 0 | Juego axial adicional entre sus apoyos. |
| `cartridgeOverlap` | > 0 | Apoyo radial mínimo sobre el aro con todo el juego radial. |
| `cartridgeBodyWall` | > 0 | Reserva radial del alojamiento frontal. En el inserto de dos piezas se utiliza `skirt` en su lugar. |
| `frontFace` | `flush`, `measured` | En `flush`, B se deriva de A en cilindro y A2 en cono, restando 2h si la falda lleva rosca. En `measured`, B se mide por separado. |
| `visorRimOpening` | 0 < C < B | Abertura de la cara frontal exterior o del escalón interior del visor. |
| `visorRimOuter` | C < B ≤ límite de apoyo | El límite es A o A2. En la falda roscada se resta 2h. |
| `cartSizing` | `auto`, `fixed` | Diámetro derivado del encaje o fijado por el usuario. |
| `cartDiameter` | > 0 | Diámetro exterior máximo del cartucho en modo fijo. |
| `gridStandOff` | ≥ 0 | Prolongación del aro por detrás del panal. Cero deja aro y tabiques enrasados. |
| `frameDepth` | > 0 | Con `retainer: visor`, espesor axial del labio que retiene el cartucho por delante. No se usa en `plug`. |
| `cartridgeSeat` | > 0 | En `plug`, espesor axial del asiento trasero. |
| `retainerThickness` | > 0 | Espesor axial de la cabeza del tapón. |
| `retainerLength` | > 0 | Longitud del tramo insertado en el cuerpo. |
| `retainerInterference` | > 0 | Ø del tapón menos Ø del alojamiento, ambos entre caras. Interferencia intencionada y editable. |
| `retainerChamfer` | > 0 | Alivio radial y longitud axial de la punta del tapón. Debe permitir la entrada, dejar un tramo recto y conservar el apoyo solicitado sobre el aro. |

Primero se resuelve el alojamiento del cuerpo; de él se deriva el cartucho y,
después, el panal. En dos piezas, el alojamiento automático ocupa el espacio
compatible con la falda, la reserva de pared frontal y el apoyo propio del cuerpo.
C comprueba el apoyo trasero del aro y limita el paso óptico. El panal puede
extenderse por delante de la cara de apoyo. En `extendedRing`, `openingMode`
elige la cota independiente. En `auto` se introduce `cartridgeRim` y se calcula
`opticalDiameter`. En `custom` se introduce `opticalDiameter` y se calcula
`cartridgeRim`. Aquí `opticalDiameter` representa el recorte del panal entre
caras, que puede superar C. El JSON exportado recoge ambas cotas.

En tres piezas se aprovecha el alojamiento del cuerpo respetando su pared mínima.
El asiento y la punta del tapón limitan el recorrido del aro. B y C no intervienen.
El diámetro del panal y el espesor del aro se relacionan igual que en dos piezas.
Un diámetro exterior fijo permite reutilizar un tamaño existente y se valida contra el cuerpo.

En dos piezas, el cuerpo hace tope sobre el visor y el cartucho se representa centrado en el juego axial. En tres piezas,
descansa en el asiento; el tapón llega a su tope con juego por delante del aro.
La interferencia pertenece exclusivamente al tapón y no garantiza una fuerza de
retención. La probeta conserva el montaje completo y sustituye el panal por un
aro; `couponLength` no interviene en las construcciones desmontables.

### Juntas tóricas

Las juntas van por fuera del inserto y por dentro de la falda rígida o ranurada.
Se guardan en `fit` cuando están activadas. Los JSON v4 que omiten estas claves
conservan el montaje sin juntas. Los cilindros admiten juntas con o sin tope.
En un cono con panal integrado se exige reborde para el inserto y hombro para el
acople exterior. Con cartucho, el apoyo propio fija la profundidad de montaje.
Con juntas se ignora `couponLength`.

| Clave | Valor | Significado |
| --- | --- | --- |
| `oRingCount` | `none`, `one`, `two` | Sin juntas, una o dos con el mismo grosor de cordón. |
| `oRingID` | mm > 0 o `null` | J, Ø interior libre. En cilindro se comparte y en cono con dos juntas se identifica como J1. |
| `oRingSecondID` | mm > 0 o `null` | J2, Ø interior libre de la segunda junta en un cono. |
| `oRingSection` | mm > 0 | d, diámetro del cordón circular en reposo. |
| `oRingSqueeze` | 0 < % < 100 | Reducción radial prevista del diámetro del cordón con el visor centrado. |
| `oRingPosition` | mm > 0 o `null` | Primer centro desde la trasera de la pieza. |
| `oRingSecondPosition` | mm > 0 o `null` | Segundo centro desde la misma referencia, más cerca del frente. |

El tramo útil para las juntas comienza al terminar el chaflán, excepto en
`slotted`, donde empieza al final de las ranuras (`slotLength`, incluida la
punta redondeada). Acaba en la cara del tope a `L−P`, o a `L` sin tope.
En el inserto sin prolongación
abarca la profundidad H del panal, sin incluir el marco frontal. La probeta
conserva toda L o, si L es cero, el aro de altura H.

Con `null`, una junta se centra en el tramo útil. Dos se sitúan a 1/4 y 3/4
en insertos y faldas ranuradas, a 1/3 y 2/3 en los demás acoples exteriores.
El Ø automático en un inserto
es el del fondo de la garganta sin estiramiento. La compresión se refiere
al cordón ya instalado sobre ese fondo. En los acoples exteriores el Ø
automático coincide con el Ø local del visor. Cada garganta debe dejar
material a ambos lados y entre juntas.

### Cálculos automáticos

| Opción | Automático | Personalizado |
| --- | --- | --- |
| `openingMode` | En `extendedRing`, usa el espesor del aro. En los demás, mayor paso compatible con marco, falda y apoyos. | Usa `opticalDiameter`. |
| `chamferMode` | Hasta 0,4 mm, limitado por longitud y espesor. | Usa `chamfer`; cero lo elimina. |
| `shoulderSizing` | Reduce la abertura disponible en 0,6 mm de diámetro como punto de partida y la adapta al paso óptico y a la cara del visor. | Usa `stopOpening` entre caras. |
| `slotSizing` | `mountLength − bridge`. | Usa `slotLength`. |
| `clampSizing` | Centra la banda entre chaflán y terminación redondeada. | Usa `clampPosition`. |

Estos cálculos resuelven geometría nominal; no compensan contracción ni
establecen tolerancias validadas para un material. Las cotas resultantes se
muestran en el resumen y se conservan en el JSON junto con la opción elegida.

### Acoples integrales

- El paso óptico debe caber en el marco, la falda, el casquillo y el hombro.
- El chaflán deja pared y un tramo sin achaflanar en cada pieza.
- El apoyo cabe en el acople y respeta el chaflán, las ranuras y el casquillo.
  El hombro debe sobresalir radialmente sin invadir el paso óptico.
- En el casquillo, el límite de paso se obtiene entre la entrada y el extremo
  real en Z = −`sleeveFrontGap`, incluyendo las crestas de los nervios.
  La interferencia del recorrido puede ser mayor que la del ajuste final.
- `slotLength ≤ mountLength − bridge`. Las ranuras conservan material entre
  ellas. La abrazadera queda en la parte recta ranurada, fuera del chaflán.
  Su rebaje debe dejar pared.
- La pestaña debe superar la boca de la falda. Los ajustes negativos del
  casquillo requieren `interference` y diámetros resultantes positivos.
- La separación entre el panal y la lente, cuando se facilita la referencia,
  debe ser positiva. Las cotas nominales no incluyen tolerancias de fabricación.

## Valores iniciales y compatibilidad

El inserto comienza con diámetro 40, abertura 3, pared 0,6, profundidad 8,
marco radial 1,2 y holgura 0,2; acople y marco axial valen cero. El resultado mide
Ø39,8 × 8 mm. Los otros montajes comienzan con acople 14 y falda 1,6; el paso libre y el
chaflán se calculan automáticamente. El cartucho retenido por el visor añade un
labio axial de 1 mm. La variante con tapón usa un asiento de 1 mm, inserción
de 3 mm y cabeza de 0,8 mm. Ambos cartuchos
parten de un aro de 1,2 y una prolongación de 0,6. Los
ejemplos de dos piezas incluyen su cara frontal medida. El formulario de dos
piezas comienza con A=40 y C=33 mm.
En el ejemplo liso, el exterior de la cara frontal se toma de A
sin repetir B. Estos valores permiten generar una referencia visual válida y
deben sustituirse por las medidas del visor. Si se elige definir B por separado,
se requiere introducir esa medida.
Los [ejemplos](EJEMPLOS.md) contienen configuraciones reproducibles.

El JSON independiente y el incluido en cada ZIP se guardan en v5.
Los archivos planos sin versión deben contener al menos un campo del inserto
original (`diameter`, `hexSize`, `height`, `wall`, `rim`, `clearance`, `rotation` o
`segments`). Los valores numéricos se escriben como números JSON. Las cadenas
y listas no se convierten en medidas. Los archivos v1 se interpretan como
inserto interior. V2 conserva
la construcción integral; v3 conserva sus opciones desmontables. La importación
de estas versiones al editor v5 fija los valores calculados anteriormente, transforma la referencia
de lente y mantiene `calculation: legacy`, incluido el origen axial original.
Los diseños nuevos usan `calculation: extendedRing` en dos y tres piezas
y `resolved` en los demás, con la referencia axial descrita en
[Arquitectura](ARQUITECTURA.md). Cambiar opciones
automáticas después de importar sí puede modificar el modelo.

Las versiones desconocidas y el antiguo retenedor atornillado de revisión se
rechazan. Los parámetros de identificación importados no alteran su cálculo.

Al importar v4, `design` se convierte en los ejes de montaje. Se conservan
el método de cálculo, las juntas, los nervios y los diámetros originales.
También se comprueba la punta de los tapones antiguos. Si el chaflán
deja menos apoyo del solicitado, hay que corregir el ajuste antes de exportar.
«Restablecer modelo» carga el ejemplo actual de aro prolongado.
La elección `frontFace` también queda en el JSON.
La anchura de apoyo y las holguras son decisiones de diseño editables: no se
impone una diferencia fija A−C o B−C. Si no queda apoyo, el error cuantifica el
ancho calculado y el solicitado. La comprobación no valida resistencia física.

# Parámetros

El JSON utiliza `schemaVersion: 2` y un `mode` de montaje. Las longitudes están en
mm y la rotación en grados. Las holguras y ajustes son diametrales; los espesores
de marco, falda y casquillo son radiales. Los rangos individuales se combinan con
restricciones entre cotas.

| Clave | Valor o rango | Significado |
| --- | --- | --- |
| `mode` | `insert`, `outer`, `sleeve`, `slotted` | Inserto, exterior rígido, casquillo o falda ranurada. |
| `shape` | `cylinder`, `cone` | Superficie cilíndrica o cónica. |
| `diameter` | 5–150 | Diámetro medido en la entrada: interior en inserto, exterior en los demás. |
| `diameterEnd` | 5–150 | Diámetro de fondo del cono; en cilindro se usa `diameter`. |
| `clearance` | 0–3 | Se resta en inserto y se suma en exterior rígido o ranurado. |
| `hexSize` | 0,5–25 | Abertura hexagonal entre caras. |
| `wall` | 0,2–5 | Espesor normal entre celdas. |
| `height` | 0,5–50 | Profundidad de la rejilla, H. |
| `rim` | 0,3–10 | Espesor radial mínimo del marco. |
| `frameDepth` | 0–10 | Espesor axial adicional del marco frontal, F. |
| `opticalDiameter` | 0–145 | Paso óptico entre caras; cero selecciona el máximo disponible. |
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
| `lensKnown` | Booleano | Activa el plano de referencia de la lente. |
| `lensDistance` | 0,2–200 | Distancia desde Z=0 hasta ese plano, hacia Z negativo. |
| `perimeterPolicy` | `clip`, `close` | Recortar huecos perimetrales o rellenar residuos pequeños. |
| `residualWidth` | 0,1–5 | Anchura mínima de huecos parciales en modo `close`. |
| `couponLength` | 1–15 | Longitud solicitada para una probeta cilíndrica sencilla. |

## Relaciones entre cotas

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
Ø39,8 × 8 mm. Los otros montajes comienzan con acople 14, falda 1,6, marco axial 1,
paso óptico 32 y chaflán 0,4. Los [ejemplos](EJEMPLOS.md) contienen configuraciones
completas para los cuatro montajes.

Un JSON sin versión o con `schemaVersion: 1` importa `hexSize`, `diameter`,
`height`, `wall`, `rim`, `clearance`, `rotation` y `segments` como inserto
cilíndrico, con L=F=0. `diameter` conserva su significado de diámetro interior.
Las versiones desconocidas se rechazan.

El JSON exportado puede incluir valores calculados que se recalculan al importar.

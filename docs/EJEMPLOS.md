# Ejemplos

Descarga un JSON de la tabla y ábrelo con «Importar configuración JSON» en la
aplicación. Las medidas están en milímetros. Cada ejemplo incluye un apoyo,
una pestaña o un rebaje para mostrar las opciones del montaje.

| Montaje | Cilíndrico | Cónico | Acople L | Rejilla H | Marco F | Longitud total | Piezas |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Inserto con reborde | [JSON](../examples/v2/insert_cylinder.json) | [JSON](../examples/v2/insert_cone.json) | 12 | 8 | 1 | 21 | 1 |
| Exterior con hombro | [JSON](../examples/v2/outer_cylinder.json) | [JSON](../examples/v2/outer_cone.json) | 14 | 8 | 1 | 23 | 1 |
| Casquillo con pestaña | [JSON](../examples/v2/sleeve_cylinder.json) | [JSON](../examples/v2/sleeve_cone.json) | 14 | 8 | 1 | 24 | 2 |
| Falda ranurada | [JSON](../examples/v2/slotted_cylinder.json) | [JSON](../examples/v2/slotted_cone.json) | 14 | 8 | 1 | 23 | 1 |

Los ejemplos comparten diámetro de entrada 40, abertura hexagonal 3, pared 0,6 y
marco radial 1,2. Los conos tienen diámetro de fondo 38. El paso óptico es 30 en
inserto y 32 en los demás, con 85 aberturas en cada caso.

Las probetas de estos ejemplos conservan toda la longitud de acople. Para una
probeta corta, utiliza un acople exterior cilíndrico sin apoyo y ajusta su
longitud solicitada.

## Regenerar los archivos

```sh
npm run examples
```

El comando actualiza las configuraciones en `examples/v2/` y genera STL, probetas,
ZIP y resultados en `artifacts/examples/v2/`. Cada ZIP del generador de ejemplos
incluye la pieza completa y su probeta; en la interfaz se descargan por separado.

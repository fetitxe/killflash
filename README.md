# Killflash

**ALPHA WOLVES TACTICAL** · Un proyecto autogestionado de Alpha Wolves. *Autonomía en común.* [Uso de la identidad](docs/IDENTIDAD.md)

[Aplicación web](https://fetitxe.github.io/killflash/)

Generador de rejillas hexagonales para visores ópticos. Permite configurar un
inserto interior, un acople exterior, un casquillo independiente o una falda
ranurada, sobre superficies cilíndricas o cónicas. Incluye previsualización 3D,
cotas interactivas, probetas de ajuste y exportación STL en milímetros.

El configurador separa la posición, la superficie del visor, la construcción del
panal, la sujeción del cuerpo y el tope axial. En cilindros y conos puedes
montar un cartucho desmontable retenido por el visor o por un tapón a presión.
En un inserto de dos piezas, el visor debe tener un escalón rígido interior.
Con tapón, el reborde del cuerpo apoya en la boca. En el montaje exterior
también puedes elegir casquillo flexible o falda ranurada con abrazadera.
El resumen distingue las piezas impresas de los accesorios comerciales.

En **Cotas**, selecciona una medida para verla en la sección o la planta.
Pulsa el valor para editar el campo correspondiente. Si hay un conflicto,
puedes elegir una corrección comprobada. **Deshacer** y **Rehacer** recuperan
hasta 100 cambios de la sesión, incluidos montajes, importaciones y correcciones.
En **Cotas → Ensamblaje** puedes revisar los ajustes y desplazar el cartucho
en la sección. **Dimensiones del conjunto** muestra los solapes entre piezas
del modelo y de la probeta por separado.

**Paso óptico** compara el área abierta del panal con la del conjunto.
Elige la incidencia y la orientación de los rayos para localizar las
obstrucciones y consultar la curva angular. Las áreas son geométricas.

Con **Importar JSON** puedes recuperar configuraciones v1–v5. Las descargas
se guardan en JSON v5. Los [ejemplos](docs/EJEMPLOS.md) incluyen el inserto
inicial de Ø39,8 × 8 mm y conjuntos de hasta cuatro piezas independientes.

La sujeción por rosca genera un filete helicoidal en el cuerpo rígido,
macho en un inserto y hembra en una falda. Admite cilindros y conos,
panal integrado y ambos cartuchos. La probeta conserva el perfil de la rosca
y toda la longitud de acople.

El inserto admite una o dos juntas tóricas exteriores en la prolongación
hueca o en el aro del panal. El acople exterior rígido, los dos modelos
con cartucho y la falda ranurada admiten juntas interiores. En la falda
ranurada se alojan solo en la zona continua, fuera del alcance de la
abrazadera. La probeta reproduce las gargantas
y toda la zona de ajuste. En superficies cónicas se necesita un tope axial.

El casquillo flexible admite nervios anulares interiores integrados, con
altura radial, anchura axial y cantidad configurables. Su probeta incluye
la falda sin panal y el casquillo con todos los nervios.

## Documentación

- [Guía de uso](docs/GUIA_USUARIO.md)
- [Parámetros y formato JSON](docs/PARAMETROS.md)
- [Ejemplos](docs/EJEMPLOS.md)
- [Arquitectura y geometría](docs/ARQUITECTURA.md)

## Desarrollo

Requiere Node.js 22.12+ de la rama 22 o Node.js 24+.

```sh
npm ci
npm run dev
```

| Comando | Resultado |
| --- | --- |
| `npm test` | Ejecuta las pruebas geométricas y de exportación. |
| `npm run benchmark` | Mide el cálculo y la exportación de las 90 configuraciones. |
| `npm run memory` | Comprueba la memoria del motor con una rejilla densa y 100 generaciones. |
| `npm run test:browser` | Comprueba edición, accesibilidad y descargas en Chromium, Firefox y WebKit. |
| `npm run test:full` | Recorre también las 90 configuraciones desde el formulario y por importación en cada motor. |
| `npm run test:reference` | Compara los STL, el JSON y los resultados ópticos con la referencia versionada. |
| `npm run test:history` | Repite la comparación al deshacer y rehacer las 90 configuraciones. |
| `npm run stress` | Repite ediciones, importaciones y cambios de incidencia en Chromium. |
| `npm run build` | Compila la aplicación en `dist/`. |
| `npm run preview:subpath` | Sirve el build en `http://127.0.0.1:4175/killflash/`. |
| `npm run examples` | Genera STL y ZIP de los ejemplos en `artifacts/examples/v5/`. |

El generador de ejemplos usa la misma importación que el editor. El prefijo
de cada archivo indica la versión de origen. Los ZIP reúnen el modelo,
la probeta y la configuración actualizada a v5.

Los servidores de desarrollo y previsualización escuchan en `127.0.0.1`.
Para las pruebas de navegador instala los motores con
`npx playwright install --only-shell chromium firefox webkit` y ejecuta
`npm run build` después de cada cambio. Las pruebas sirven esa compilación
en local. El informe se abre con `npx playwright show-report artifacts/browser-report`.

Los informes de rendimiento se guardan en `artifacts/`. Para comparar los STL,
JSON y resultados ópticos con otra ejecución, conserva su informe y ejecuta
`npm run benchmark -- ruta/al/informe.json`. La [arquitectura](docs/ARQUITECTURA.md#mediciones-locales)
detalla cómo reproducir las mediciones.

`src/` contiene la aplicación y `tests/` las pruebas y mallas de referencia.
La geometría se calcula en el navegador mediante Manifold WASM y se visualiza con
Three.js. Los módulos y el archivo WASM se sirven por HTTP o HTTPS.

El enlace «Contacto» abre el formulario del proyecto en Tally. La URL
solo incluye el origen `project=killflash`. El destinatario se configura en Tally.
Para usar otro formulario, define `VITE_TALLY_FORM_ID` al compilar con su
identificador público. Un valor vacío oculta el enlace.

## Licencia

Código propio y Three.js bajo MIT; Manifold bajo Apache-2.0.
Consulta [LICENSE](LICENSE) y los [avisos de dependencias](public/licenses/NOTICE.txt).

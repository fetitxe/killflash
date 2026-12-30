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

**Guardado local** conserva el borrador y la última versión válida en el
navegador. Al volver, elige **Continuar diseño** para recuperar las medidas y
regenerar las piezas. Para llevarte el diseño a otro dispositivo, descarga el JSON.

**Mis diseños** guarda varios modelos validados con nombre y miniatura en
este navegador. Puedes buscar por nombre, filtrar por montaje y descargar
una [copia de la biblioteca](docs/GUIA_USUARIO.md#mis-diseños) para restaurarla
entera o elegir diseños concretos.

En **Mis diseños → Comparar diseños** puedes enfrentar dos fichas o comparar
una ficha con el modelo del editor. Revisa las piezas a la misma escala,
las [diferencias de medidas y el paso óptico](docs/GUIA_USUARIO.md#comparar-diseños)
antes de elegir qué variante editar.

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
| `npm test` | Comprueba los contratos y ejecuta las pruebas de Node, geometría y exportación. |
| `npm run check:contracts` | Comprueba tipos, dependencias, unidades del [catálogo](docs/ARQUITECTURA.md#catálogo-de-parámetros) y estructura del JSON v5. |
| `npm run test:equivalence` | Compara [cotas, perfiles, límites](docs/ARQUITECTURA.md#resolución-dimensional), geometría, archivos y eventos con la etiqueta Git `v3.6.0`. Reabre los JSON nuevos con esa versión y compara los STL regenerados. |
| `npm run test:control` | Contrasta dos copias de la etiqueta e introduce cambios deliberados en guías, cotas, errores, archivos, probetas, ensamblaje y mapas ópticos para verificar el comparador. |
| `npm run benchmark` | Mide el cálculo y la exportación de las 90 configuraciones. |
| `npm run benchmark:paired` | Alterna tres lotes de la etiqueta y del código local. Compara los tiempos y verifica las firmas de los 90 diseños por lote. |
| `npm run benchmark:generation` | Mide el mismo diseño en ambas versiones seguidas, alterna el orden y compara los STL de las tres pasadas. |
| `npm run memory` | Comprueba la memoria del motor con una rejilla densa y 100 generaciones. |
| `npm run test:kernel` | Recorre los 90 diseños con Manifold, mide el grabado y comprueba la liberación de recursos por diseño. Para diez vueltas usa `npm run test:kernel -- 10`. |
| `npm run test:browser` | Comprueba edición, accesibilidad y descargas en Chromium, Firefox y WebKit. |
| `npm run test:full` | Recorre también las 90 configuraciones desde el formulario, por importación y tras recargar en cada motor. |
| `npm run test:recovery` | Compara los 90 diseños recuperados con la etiqueta Git `v4.0.0`, incluidos los STL y las probetas. |
| `npm run test:library` | Exporta y restaura la biblioteca de 90 diseños y compara los resultados con la etiqueta Git `v4.1.0`. |
| `npm run test:comparison` | Verifica el comparador en ambos idiomas y contrasta los sólidos, archivos y resultados ópticos con `v4.2.0`. |
| `npm run test:reference` | Compara los STL, el JSON y los resultados ópticos con la referencia versionada. |
| `npm run test:history` | Compara los STL, el JSON y la óptica de 90 diseños al importar, deshacer y rehacer en la sesión del editor. |
| `npm run stress` | Repite ediciones, importaciones y cambios de incidencia en Chromium. |
| `npm run test:resources` | Recorre diez veces la matriz en Chromium y mide los recursos gráficos, la memoria y los workers. Requiere el build local. |
| `npm run test:rollback` | Abre un diseño de cuatro piezas en compilaciones aisladas de la 3.6.0 y de los fuentes locales y compara las descargas al regresar. |
| `npm run build` | Compila la aplicación en `dist/`. |
| `npm run test:seo` | Comprueba los dos HTML compilados, los recursos, los enlaces de idioma y el mapa del sitio. |
| `npm run seo:baseline` | Extrae las señales del HTML original de la 4.1.0 a partir del commit `0b82b19`. |
| `npm run seo:capture` | Actualiza la imagen de ejemplo a partir del visor de la compilación local con Chromium. Vuelve a compilar para incluirla. |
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

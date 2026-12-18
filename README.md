# Killflash

[Aplicación web](https://fetitxe.github.io/killflash/)

Generador de rejillas hexagonales para visores ópticos. Permite configurar un
inserto interior, un acople exterior, un casquillo independiente o una falda
ranurada, sobre superficies cilíndricas o cónicas. Incluye previsualización 3D,
probetas de ajuste y exportación STL en milímetros.

El selector ofrece seis modelos: los cuatro montajes anteriores y dos cartuchos
desmontables para acople exterior cilíndrico, retenidos por el visor o por un
tapón a presión. Las medidas habituales están a la vista; los desplegables
conservan ajustes exactos y opciones automáticas. Los JSON v1–v3 siguen siendo compatibles.

El acople exterior rígido con panal integrado y los dos modelos con cartucho
admiten una o dos juntas tóricas interiores. La probeta reproduce toda la
falda con sus gargantas. En el acople cónico se requiere un hombro interior
para situar las juntas.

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
| `npm run build` | Compila la aplicación en `dist/`. |
| `npm run preview:subpath` | Sirve el build en `http://127.0.0.1:4175/hexa/`. |
| `npm run examples` | Genera STL y ZIP de los ejemplos en `artifacts/examples/v4/`. |

`src/` contiene la aplicación; `tests/`, las pruebas y mallas de referencia.
La geometría se calcula en el navegador mediante Manifold WASM y se visualiza con
Three.js. Los módulos y el archivo WASM se sirven por HTTP o HTTPS.

El enlace «Contacto» abre el formulario de ALPHA TACTICAL en Tally. La URL
solo incluye el origen `project=killflash`. El destinatario se configura en Tally.
Para usar otro formulario, define `VITE_TALLY_FORM_ID` al compilar con su
identificador público. Un valor vacío oculta el enlace.

## Licencia

Código propio y Three.js bajo MIT; Manifold bajo Apache-2.0.
Consulta [LICENSE](LICENSE) y los [avisos de dependencias](public/licenses/NOTICE.txt).

# Guía de uso

Mide el diámetro interior del alojamiento que recibirá el inserto. Introduce las
medidas en milímetros y ajusta la holgura diametral: el diámetro exterior de la
pieza es el del alojamiento menos esa holgura.

| Parámetro | Significado |
| --- | --- |
| Abertura hexagonal | Luz entre caras opuestas. |
| Diámetro del alojamiento | Diámetro interior del receptor. |
| Altura | Altura de la pieza y profundidad de las celdas. |
| Pared de celda | Espesor normal entre hexágonos. |
| Pared exterior | Espesor radial mínimo del aro. |
| Holgura diametral | Diferencia entre el diámetro receptor y el inserto. |
| Rotación | Orientación de la rejilla. |
| Resolución | Segmentos del contorno circular. |

La aplicación recalcula la pieza al editar. «Actualizar modelo» inicia el cálculo
y «Restablecer» recupera las medidas iniciales. Si aparece un error, corrige las
cotas indicadas; la descarga queda bloqueada hasta obtener un modelo válido.

Arrastra para girar y usa la rueda o un gesto de pinza para acercar. Las vistas
Planta y Alzado permiten comprobar la forma. Si WebGL no está disponible, se
muestra una planta SVG y se mantiene la generación del STL.

Descarga el STL y ábrelo en el laminador seleccionando milímetros. La pieza ocupa
Z=0 hasta su altura; las cámaras y el zoom no modifican las coordenadas exportadas.
Las cotas son nominales: comprueba la holgura y las paredes con tu visor, material
e impresora antes de fabricar la pieza definitiva.

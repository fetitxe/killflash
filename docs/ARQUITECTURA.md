# Arquitectura y geometría

La aplicación utiliza JavaScript, Vite, Three.js y Manifold WASM. El cálculo se
ejecuta en un Web Worker y el hilo principal gestiona formulario, visor y descarga.

| Módulo de `src/` | Función |
| --- | --- |
| `geometry.js` | Parámetros, patrón hexagonal, recorte, extrusión y validación de la malla. |
| `generator.worker.js` | Carga del kernel y transferencia de buffers. |
| `main.js` | Formulario, cálculo y descarga. |
| `viewer.js`, `fallback.js` | Vista 3D y planta SVG. |
| `stl.js` | Serialización STL binaria. |

## Sección y extrusión

Todas las coordenadas están en mm. XY define la sección y Z ocupa el intervalo
0..H. El radio exterior es R=(D−c)/2, donde D es el diámetro interior del receptor
y c la holgura diametral. Con N segmentos y espesor de aro e, el radio del
polígono de recorte es R·cos(π/N)−e.

Para abertura hexagonal s y pared normal w, el lado del hexágono es s/√3 y el paso
normal entre centros es s+w. En coordenadas axiales q,r:
`x = 1,5·((s+w)/√3)·q`, `y = (s+w)·(r+q/2)`.
El patrón se gira y cada hueco se recorta contra el contorno interior del aro.
Manifold resta los huecos a la sección exterior y extruye el resultado durante H.

## Validación y exportación

La malla requiere coordenadas finitas, caras no degeneradas, dos incidencias
opuestas por arista, un componente conectado y volumen positivo. Su volumen se
contrasta con el área de la sección multiplicada por H. Los límites son 12.000
candidatos y 2.000 aberturas.

Cada edición cancela el cálculo anterior y bloquea la descarga. Los identificadores
de trabajo descartan respuestas obsoletas. Los objetos nativos se liberan con
`.delete()` en `finally`; el visor libera las geometrías y materiales sustituidos.
El STL binario utiliza directamente los buffers validados de la pieza.

`npm test` comprueba cotas, sección, topología, volumen y formato STL.
`npm run build` compila la aplicación en `dist/`.

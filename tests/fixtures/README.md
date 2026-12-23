# Mallas de referencia

`v2/` contiene veinte STL correspondientes a los ocho montajes de
`examples/v2/`: cuerpos, casquillos y probetas. `npm test` reconstruye sus índices
por coordenadas exactas y compara topología, cotas y volúmenes con el generador.

Las referencias preceden al rebaje lateral del cuerpo. Las comparaciones acotan
esa diferencia de volumen; casquillos y probetas conservan el volumen original.
`npm run examples` genera las mallas actuales en `artifacts/examples/v5/`.
La actualización de referencias requiere revisar las diferencias geométricas.

## Referencia de la matriz

`reference.json` conserva la firma de las 90 configuraciones de la versión
3.6.0. Cada fila resume los STL de piezas y probetas, el JSON y el mapa y
la curva de paso óptico. No contiene rutas, tiempos ni datos de usuario.
`npm run test:reference` compara con esta referencia sin modificarla.
Los ejemplos v2, v3 y v4 se conservan para las pruebas de migración.
Respecto a 3.5.0 solo cambian los STL del cuerpo y `derived.markDepth`.
Las demás piezas, las probetas y las muestras ópticas mantienen sus firmas.

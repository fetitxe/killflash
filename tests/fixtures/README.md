# Mallas de referencia

`v2/` contiene veinte STL correspondientes a los ocho montajes de
`examples/v2/`: cuerpos, casquillos y probetas. `npm test` reconstruye sus índices
por coordenadas exactas y compara topología, cotas y volúmenes con el generador.

Las referencias preceden al rebaje lateral del cuerpo. Las comparaciones acotan
esa diferencia de volumen; casquillos y probetas conservan el volumen original.
`npm run examples` genera las mallas actuales en `artifacts/examples/v2/`.
La actualización de referencias requiere revisar las diferencias geométricas.

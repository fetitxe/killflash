# Killflash · ALPHA WOLVES TACTICAL

**Alpha Wolves** es el colectivo fundador. **Autonomía en común** es el lema. La denominación de la herramienta y las direcciones de acceso se mantienen.

- [Firma de cabecera](../public/brand/alpha-wolves-tactical-white.svg) · Firma v2 aprobada con Manada y dos líneas de texto a bandera izquierda. Usa el archivo completo, sin recrear las letras con una fuente web.
- [Símbolo](../public/brand/manada.svg) · Su contorno coincide con [la geometría del grabado](../src/kernel/engraving.js). Conserva los puntos, su orden y la orientación.
- [Paleta](../src/palette.css) · Carbón y blanco mineral dominan. Oliva identifica acciones y rojo óxido se reserva para acentos.

## Contrato de la marca

El cuerpo principal lleva siempre Manada en el exterior. La aplicación calcula el tamaño y la profundidad a partir de las cotas. Si el espacio se reduce, el símbolo se adapta. La interfaz y los archivos importados no permiten desactivarlo ni configurarlo. La firma de texto queda fuera del grabado.

El nuevo nombre aparece en la interfaz, las traducciones y los textos de salida. La cabecera binaria STL de 80 bytes conserva la identificación histórica de 3.6.0 para reproducir los mismos archivos byte a byte. Conservar el formato de los proyectos, las unidades y la geometría. Guardar los modelos y pruebas anteriores como originales.

## Antes de publicar

Con Node 24, ejecutar `npm test` y `npm run build`. Revisar la cabecera en pantalla estrecha y ancha, alternar idiomas y abrir un proyecto anterior. Exportar una pieza y comprobar la marca en la vista 3D y en el laminador. Comprobar la firma en el despliegue bajo la ruta de Killflash y actualizar la caché de recursos con la misma versión.

[Volver a Killflash](../README.md)

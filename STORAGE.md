# Almacenamiento del evento

La versión 0.3.0 reserva 960 KiB de flash para copias del evento, en dos bancos alternos. Una copia comprimida admite hasta 491.456 bytes. El registro independiente de vueltas conserva sus 2 MiB.

Prueba sintética: 20 pilotos, 20 perfiles, 25 mangas completadas y 800 vueltas ocuparon 115.743 bytes en JSON y 3.773 bytes en gzip. La lectura física por USB devolvió exactamente los mismos datos después de reiniciar durante una sustitución incompleta.

Las gráficas RF completas permanecen en el navegador. El guardado del evento incluye pilotos, canales, calibración, configuración, mangas, intentos, resultados y cuadro.

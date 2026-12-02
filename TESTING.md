# Pruebas de firmware 0.2.0 · 2 de diciembre de 2026

Placa física: ESP32-C5HF4 rev. 1.2, 4 MB de flash XMC, sin PSRAM,
USB nativo Serial/JTAG. Firmware base widscan58 0.9.0; derivado Laptimer 0.2.0.
El firmware original completo se copió antes de escribir. Esa copia privada no
se publica porque puede contener configuración de la placa.

## Comprobado

- Compilación ESP-IDF 5.5.5 / pioarduino 55.03.312-1. Binario de aplicación:
  aproximadamente 698 KB. Las comprobaciones del enlazador mantienen IRAM,
  datos y BSS fuera del banco SRAM reservado para la captura RF.
- Grabación por USB, verificación de hash de esptool y arranque en la placa.
  Escrituras separadas en 0x2000, 0x8000 y 0x10000, sin borrado completo.
- 24 pruebas DSP heredadas: FFT, métricas, niveles, detector y planificador,
  ejecutadas en el ordenador, sin fallos.
- Motor de cronometraje C bajo AddressSanitizer y UndefinedBehaviorSanitizer:
  primer máximo de una meseta, vuelta corta, cierre al expirar el tiempo,
  salida individual/conjunta, objetivo de vueltas, ocho puestos, orden de
  pasos manuales y picos, umbrales en directo, validación y fallo de persistencia.
- En la placa: carreras por tiempo, entrenamiento al primer paso, final por
  vueltas y ocho puestos. Pasos **manuales** para comprobar reloj, reglas,
  vuelta mínima y umbrales; no se presentaron como cruces RF de drones.
- Recepción real de 24.762 tramas: 7.872 métricas, 1.574 espectros,
  15.156 muestras con instante de captura y 160 telemetrías. Cero errores CRC.
- Barrido sostenido durante 30 segundos: sin nuevas pérdidas de salida ni errores
  de captura. Aproximadamente 45–50 rotaciones/s, ocho canales, FFT 1024,
  14.468 bytes de heap libre en la telemetría final. No es una garantía de tasa
  constante para otras configuraciones. El contador de pérdidas acumulado ya
  incluía tramas enviadas cuando el puerto estaba cerrado en pruebas anteriores;
  el incremento durante el tramo sostenido fue cero.
- Lectura paginada del registro en flash y comparación con eventos recibidos.
- Reinicio forzado por USB con una manga activa: cambia el identificador de
  arranque, la manga queda interrumpida y se recuperan los mismos **71 eventos**
  de la última batería (incluidas las cuatro vueltas de la manga interrumpida).
- El parser JavaScript de la web procesó la captura física de 1.495.282 bytes
  fragmentada en trozos distintos: cero errores CRC y reconstrucción coherente
  de cuatro sesiones completas. Deduplicación comprobada.
- Pruebas web: reglas existentes, clasificación, cuadro, revisión, CSV, idioma
  y nuevos casos de protocolo USB, fragmentación, CRC, origen y recuperación.
  Transporte Web Serial probado con un puerto simulado; la captura real anterior
  prueba además el mismo formato de la placa con el parser de la web.

## Correcciones surgidas durante las pruebas

El límite de SRAM del C5 requirió trasladar el buffer de entrada de comandos al
heap, sin reducir ni invadir la memoria de captura. Una prueba física detectó
una pila insuficiente en la tarea de cronometraje al emitir el fin automático.
Se aumentó de 2 KB a 4 KB; se repitió la batería completa y pasó correctamente.

## Pendiente de prueba física

- Selección del puerto y recorrido completo en la web con permiso Web Serial
  concedido por el usuario en Chrome. El selector requiere una interacción manual.
- Cruces reales de drones/VTX por una meta y comparación con un reloj de referencia.
  En las pruebas de banco el nivel normalizado observado fue 10–31, sin VTX confirmado.
- Corte físico de alimentación durante una escritura, almacenamiento lleno y
  desgaste a largo plazo. Se verificó recuperación tras reinicio; no se afirma
  haber realizado una prueba de corte eléctrico durante programación de flash.
- Pruebas largas y mediciones de alcance, antena, interferencias y potencia.

## Repetir las comprobaciones automatizadas

```sh
npm test
npm run check
npm run test:firmware
```

La última orden requiere un compilador C y descomprime el archivo de fuentes si
`firmware/` no existe. La compilación del firmware completo se explica en su README.

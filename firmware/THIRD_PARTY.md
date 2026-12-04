# VRX: procedencia y licencia

Firmware unificado 0.3.8, ESP-IDF 5.5.5. El conjunto que incorpora D32 se distribuye bajo GPL-3.0-only.

- Laptimer y widscan58: CapnBry/widscan58, GPL-3.0-or-later, base `4b101a29dd6fe2708d93a4231944e56bd3af0a25`.
- Captura PARLIO, demodulador VFM/color y transporte USB: ESPsoup / Peter Holzhauser y colaboradores, GPL-3.0-or-later, [pit711/espsoup-firmware](https://github.com/pit711/espsoup-firmware) `0a7a405b370b349c056184950aa54db4e6e92c04` (derivado de ESPARGOS/esp-sdr). Se conservan avisos en las cabeceras.
- Programa BitScrambler D32: Twotoz/C5VRX y colaboradores, GPL-3.0-only, `8fd2055607b3a7b1f5f7a37f8e2583b0d55a3b7f`, sin modificar. SHA-256: `5a50b8695c60dd8bbccdec7b0c36a959ea78d672a7755cd0c3c9636283ddab56`.
  Proyecto: https://github.com/Twotoz/C5VRX · web oficial y acceso a Discord: https://twotoz.github.io/C5VRX/
- Adaptación de D32, fotogramas coherentes y controles de modo: diegomardev/esp32-c5-video-usb `3d532a11702f064b2c5b6588fd74c89bf1942c4e` y Laptimer, GPL-3.0-only.

Extiende la ruta de recepción investigada por Twotoz y colaboradores de C5VRX: bus MODEM_DIAG, GPIO, PARLIO RX y un solo BitScrambler RX. El flujo D32 son códigos CVBS de seis bits más estado, pareados a 40 MB/s (20 millones de valores únicos/s). No se emplea DAC ni salida AV. El ESP ensambla una imagen reducida de un campo PAL/NTSC y la envía completa por USB. No es una captura PAL/NTSC de resolución completa.

No se ha incorporado código del proyecto GPL-2.0-only de Panda. Esta adaptación no es una versión oficial de C5VRX ni tiene su aprobación implícita.

## Prueba de recuperación FFT

`firmware/test/test_vrx/fixtures/esp_dsp_twiddles.h` (ruta relativa a la raíz del
repositorio) conserva dos funciones de `dsps_fft2r_fc32_ansi.c`, ESP-DSP 1.6.4,
Copyright 2018–2019 Espressif Systems (Shanghai) PTE LTD, Apache-2.0. Se incluyen
sus avisos y licencia en `firmware/test/test_vrx/fixtures/ESP-DSP-LICENSE`.
La restauración de tablas usa las fórmulas del mismo componente fijado por el
proyecto. El resto del test es código del proyecto.

La corrección de sintonización `src/vrx/vrx_tuning.c` adapta la ruta 5 GHz de
`main/targets/esp32c5/tuning.h` de ESPsoup / Peter Holzhauser y colaboradores,
revisión `0a7a405b370b349c056184950aa54db4e6e92c04`, GPL-3.0-or-later. Añade
control de errores, lectura de frecuencia/banda y restauración del driver de
Laptimer. No cambia el programa D32 ni su procedencia C5VRX.

La 0.3.8 alinea el anillo DMA y la capacidad de buffers con el firmware independiente 0.3.0. Conserva los módulos DSP de la misma procedencia; añade exclusión de tareas y restauración de cachés en la integración.

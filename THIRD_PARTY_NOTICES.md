# Third-party notices

This distribution includes code from [CapnBry/widscan58](https://github.com/CapnBry/widscan58), licensed under **GPL-3.0-or-later**. The combined Laptimer ESP32 web application is distributed under GPL-3.0-or-later; see [LICENSE](LICENSE). Original Laptimer modules were released under MIT, whose notice is preserved in [LICENSE-MIT](LICENSE-MIT).

## widscan58 Panorama

Upstream revision: `4b101a29dd6fe2708d93a4231944e56bd3af0a25`.

- `dist/widscan-panorama.mjs` directly adapts [`web/src/views/panorama.ts`](https://github.com/CapnBry/widscan58/blob/4b101a29dd6fe2708d93a4231944e56bd3af0a25/web/src/views/panorama.ts).
- `dist/widscan-canvas.mjs` directly adapts [`web/src/util/canvas.ts`](https://github.com/CapnBry/widscan58/blob/4b101a29dd6fe2708d93a4231944e56bd3af0a25/web/src/util/canvas.ts).
- `dist/widscan-panorama.css` adapts the card, chart, legend and tooltip styles from [`web/src/styles.css`](https://github.com/CapnBry/widscan58/blob/4b101a29dd6fe2708d93a4231944e56bd3af0a25/web/src/styles.css).

Modified on 2026-12-02: TypeScript converted to readable JavaScript ES modules; imports adapted; theme mapped to Laptimer light/dark colors; Spanish/English labels and accessible toggle states added; styles scoped, panorama placed at full width and denser vertical grid adapted for the simulated dB range. Rendering, spectrum compositing, channel windows, hover readout, maximum hold, average, auto scale and waterfall remain derived from the upstream component.

`dist/panorama-feed.mjs` connects Laptimer's simulated spectrum to the interface expected by that component. Since 0.2.0, it also accepts actual device spectra. Its linear-power averaging follows the behavior required by the original Panorama interface.

The complete preferred editable source is the readable, unminified `.mjs` and `.css` files in this repository. No build step or external runtime dependency is needed. They are served directly by GitHub Pages; use Node.js 24 and `npm run dev` for local preview.

Credit: CapnBry and the contributors to widscan58. This is an adaptation, not an official widscan58 release. GPL license text and upstream notices are retained. The software is supplied without warranty; see LICENSE.

## Firmware and USB protocol · 2026-12-02

`firmware-source-0.3.0.zip` contains the complete preferred editable firmware source,
including CMake, PlatformIO configuration and dependency locks, derived from the
same widscan58 revision above. The package is extracted into `firmware/` to build.
The original GPL notices are retained. Changes add the Laptimer timing engine,
append-only flash journal, ASCII LT commands, binary capture-level frame 7,
and heap allocation for the command input buffer to preserve the RF SRAM aperture.

`dist/usb-parser.mjs` and `dist/usb-frames.mjs` are readable JavaScript conversions
of upstream `web/src/serial/parser.ts` and `web/src/proto/frames.ts` at that revision.
Their wire format, CRC parser and frame decoding retain upstream behavior.
`usb-device.mjs` and `device-session.mjs` are Laptimer integration code, GPL-3.0-or-later.
The firmware archive includes a copy of LICENSE. Build tools and SDK dependencies
are downloaded from their pinned official sources by PlatformIO; their own notices
remain in those distributions.

## Integrated web installer · 2026-12-02

`dist/esptool-v0.7.1.mjs` is an unmodified copy of the official `esptool-js@0.7.1`
NPM `bundle.js`, from [Espressif esptool-js v0.7.1](https://github.com/espressif/esptool-js/tree/v0.7.1),
licensed under Apache-2.0. It includes the official target loaders/stubs and its
pako and atob-lite dependencies. License and copyright texts for esptool-js,
pako (MIT/Zlib) and atob-lite (MIT) are retained in `dist/FLASHER-LICENSES.txt`.
The readable source of the official library is available at the pinned upstream tag.

`flasher-core.mjs` and `flasher-view.mjs` are original Laptimer integration code,
GPL-3.0-or-later. They limit installation to this project's ESP32-C5 4 MB images,
check SHA-256 before writing and after flash readback, and do not request a full
chip erase. Firmware images originate from the corresponding source archive in
this repository. `scripts/prepare-flasher.mjs` reproduces the copies and manifest.

Version 0.3.0 adds original transactional event snapshot storage, bounded USB transfer, revision conflict detection and browser synchronization. The original scan/radio code remains under its existing notices.


## Independent RF survey and signal estimates · 2026-12-04

`dist/signal-types.mjs`, `rf-survey.mjs` and `rf-coexistence.mjs` are original,
independently written Laptimer code under GPL-3.0-or-later. Research reference:
[Pwn3dP4nd4/FPVDesktopWiFiReceiver (FPV-PitScope)](https://github.com/Pwn3dP4nd4/FPVDesktopWiFiReceiver/tree/369da2792251b2b79e5d482f61233c4c9b5cf89b)
(commit `369da2792251b2b79e5d482f61233c4c9b5cf89b`, reviewed 2026-12-04),
particularly `digital_scan`, `channel_advisor` and `elrs_advisor`.
No code from that GPL-2.0-only project is incorporated. General ideas include
spectral width/shape estimates, 5-minute WiFi occupancy memory, mixed bandwidth
channel spacing, predicted third-order intermodulation and a 2.4 GHz environment
survey at 80 ExpressLRS reference frequencies. Laptimer does not implement its
video-sync decoder, raw-IQ TDD timing test, video decoder or packet-loss model.
DJI/HDZero/WiFi labels remain estimates, never protocol confirmations.

ExpressLRS operating-mode guidance links to the
[official transmitter Lua guide](https://www.expresslrs.org/quick-start/transmitters/lua-howto/).
The analyzer does not decode ELRS or measure receiver telemetry. The existing
widscan58 panorama adaptation retains its original attribution above.


## Passive WiFi beacon names · 2026-12-04

The 0.3.4 firmware's `scan/wifi_names.c` and `scan/wifi_beacon.h`, and the web's
`wifi-names.mjs`, are original GPL-3.0-or-later code. They use the existing pinned
ESP-IDF 5.5.5 WiFi driver in promiscuous mode for receive-only beacon discovery,
with bounded SSID parsing. No network association or active probes are performed.
API reference: [Espressif ESP32-C5 WiFi](https://docs.espressif.com/projects/esp-idf/en/v5.5.2/esp32c5/api-reference/network/esp_wifi.html).
No third-party WiFi sniffer implementation is incorporated.


## VRX unificado · 2026-12-04

Firmware unificado 0.3.8, ESP-IDF 5.5.5. El conjunto que incorpora D32 se distribuye bajo GPL-3.0-only.

- Laptimer y widscan58: CapnBry/widscan58, GPL-3.0-or-later, base `4b101a29dd6fe2708d93a4231944e56bd3af0a25`.
- Captura PARLIO, demodulador VFM/color y transporte USB: ESPsoup / Peter Holzhauser y colaboradores, GPL-3.0-or-later, [pit711/espsoup-firmware](https://github.com/pit711/espsoup-firmware) `0a7a405b370b349c056184950aa54db4e6e92c04` (derivado de ESPARGOS/esp-sdr). Se conservan avisos en las cabeceras.
- Programa BitScrambler D32: Twotoz/C5VRX y colaboradores, GPL-3.0-only, `8fd2055607b3a7b1f5f7a37f8e2583b0d55a3b7f`, sin modificar. SHA-256: `5a50b8695c60dd8bbccdec7b0c36a959ea78d672a7755cd0c3c9636283ddab56`.
  Proyecto: https://github.com/Twotoz/C5VRX · web oficial y acceso a Discord: https://twotoz.github.io/C5VRX/
- Adaptación de D32, fotogramas coherentes y controles de modo: diegomardev/esp32-c5-video-usb `3d532a11702f064b2c5b6588fd74c89bf1942c4e` y Laptimer, GPL-3.0-only.

Extiende la ruta de recepción investigada por Twotoz y colaboradores de C5VRX: bus MODEM_DIAG, GPIO, PARLIO RX y un solo BitScrambler RX. El flujo D32 son códigos CVBS de seis bits más estado, pareados a 40 MB/s (20 millones de valores únicos/s). No se emplea DAC ni salida AV. El ESP ensambla una imagen reducida de un campo PAL/NTSC y la envía completa por USB. No es una captura PAL/NTSC de resolución completa.

No se ha incorporado código del proyecto GPL-2.0-only de Panda. Esta adaptación no es una versión oficial de C5VRX ni tiene su aprobación implícita.

Los módulos `dist/vrx/` conservan nombres con hash y avisos GPL-3.0-only de esp32-c5-video-usb, revisión `3d532a11702f064b2c5b6588fd74c89bf1942c4e`. Las capas de integración `vrx-session.mjs` y `vrx-view.mjs` son GPL-3.0-only. El fuente preferido del firmware completo, incluido el ensamblador D32 y sus pruebas, se entrega en `firmware-source-0.3.8.zip`; no contiene imágenes ni respaldos privados de la placa.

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

## Comprobación de flash · web 0.5.4

`dist/md5.mjs` adapta js-md5 0.8.3 de Chen, Yi-Cyuan (emn178), MIT, del registro
npm (tarball SHA-1 `921bab7efa95bfc9d62b87ee08a57f8fe4305b69`). Solo se cambia
la envoltura UMD a ESM y se desactivan exportaciones globales y la vía Node;
el algoritmo se mantiene. Aviso y licencia: `dist/JS-MD5-LICENSE.txt`.
Fuente: https://github.com/emn178/js-md5

`dist/flash-verification.mjs` es un adaptador GPL-3.0-or-later del proyecto para
el protocolo público del stub Espressif. Consume el digest final de READ_FLASH
igual que esptool.py. No modifica el bundle esptool-js 0.7.1 distribuido.


### Visor compartido · web 0.5.5

La pestaña VRX utiliza el componente del repositorio independiente
[diegomardev/esp32-c5-video-usb](https://github.com/diegomardev/esp32-c5-video-usb),
web 0.5.2: `web/src/viewer.mjs` y `viewer-template.mjs`, GPL-3.0-only.
DOM, CSS aislado, controles, protocolo, receptor, renderer y demostración se
sirven localmente con las mismas huellas. `test/vrx-viewer-reference.json`
identifica todos los módulos de esa copia. El laptimer inyecta únicamente la
sesión de entrada/salida y su diagnóstico. No se carga un segundo visor remoto
ni se instala el firmware independiente al abrir VRX.


## Entorno del independiente y visor compartido · web 0.5.7 / firmware 0.3.11

El C5 unificado usa ESP-IDF 6.2 fijado a
`25fe69f946311abdaf9ad56591f25fedbc20ac98`, junto con el toolchain oficial
GCC 16.1 (`esp-16.1.0_20260609`), como el receptor independiente. Las licencias
y avisos propios de Espressif y del toolchain se conservan en sus respectivos
paquetes; no se atribuye al proyecto la autoría de esos componentes.

ESP-DSP oficial 1.6.4 se fija a `eedf2a50811195224f07f941250a99bf1368d69e`,
Apache-2.0, Copyright Espressif Systems. El script
`firmware/tools/build_c5_idf.py` materializa ese fuente y añade solamente
`#include <string.h>`, `#include <cstring>` y `#include <cmath>` a `ekf.h` para
compilar con el toolchain común. Se conservan las licencias y avisos originales.

Los módulos web compartidos corresponden al visor independiente 0.5.3 de
[diegomardev/esp32-c5-video-usb](https://github.com/diegomardev/esp32-c5-video-usb),
GPL-3.0-only. La referencia de archivos y huellas se mantiene en
`test/vrx-viewer-reference.json`. La telemetría VFS, las asignaciones de memoria
rápida y los controles de integración son ampliaciones de Laptimer; no cambian
la procedencia de D32, VFM ni el montaje de fotogramas. El programa D32 continúa
sin modificar y con el crédito C5VRX indicado arriba.

El fuente preferido completo de esta versión, las herramientas de compilación
y pruebas se entregan en `firmware-source-0.3.11.zip`. Las referencias anteriores
se conservan como historial y no afirman que el SDK de 0.3.11 sea IDF 5.5.5.

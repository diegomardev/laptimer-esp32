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

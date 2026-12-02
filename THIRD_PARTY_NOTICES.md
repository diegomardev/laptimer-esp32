# Third-party notices

This distribution includes code from [CapnBry/widscan58](https://github.com/CapnBry/widscan58), licensed under **GPL-3.0-or-later**. The combined Laptimer ESP32 web application is distributed under GPL-3.0-or-later; see [LICENSE](LICENSE). Original Laptimer modules were released under MIT, whose notice is preserved in [LICENSE-MIT](LICENSE-MIT).

## widscan58 Panorama

Upstream revision: `4b101a29dd6fe2708d93a4231944e56bd3af0a25`.

- `dist/widscan-panorama.mjs` directly adapts [`web/src/views/panorama.ts`](https://github.com/CapnBry/widscan58/blob/4b101a29dd6fe2708d93a4231944e56bd3af0a25/web/src/views/panorama.ts).
- `dist/widscan-canvas.mjs` directly adapts [`web/src/util/canvas.ts`](https://github.com/CapnBry/widscan58/blob/4b101a29dd6fe2708d93a4231944e56bd3af0a25/web/src/util/canvas.ts).
- `dist/widscan-panorama.css` adapts the card, chart, legend and tooltip styles from [`web/src/styles.css`](https://github.com/CapnBry/widscan58/blob/4b101a29dd6fe2708d93a4231944e56bd3af0a25/web/src/styles.css).

Modified on 2026-12-02: TypeScript converted to readable JavaScript ES modules; imports adapted; theme mapped to Laptimer light/dark colors; Spanish/English labels and accessible toggle states added; styles scoped, panorama placed at full width and denser vertical grid adapted for the simulated dB range. Rendering, spectrum compositing, channel windows, hover readout, maximum hold, average, auto scale and waterfall remain derived from the upstream component.

`dist/panorama-feed.mjs` connects Laptimer's simulated spectrum to the interface expected by that component. It does not import the upstream device protocol or firmware. Its linear-power averaging follows the behavior required by the original Panorama interface.

The complete preferred editable source is the readable, unminified `.mjs` and `.css` files in this repository. No build step or external runtime dependency is needed. They are served directly by GitHub Pages; use Node.js 24 and `npm run dev` for local preview.

Credit: CapnBry and the contributors to widscan58. This is an adaptation, not an official widscan58 release. GPL license text and upstream notices are retained. The software is supplied without warranty; see LICENSE.

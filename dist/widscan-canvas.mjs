// Adapted from CapnBry/widscan58, commit 4b101a29dd6fe2708d93a4231944e56bd3af0a25.
// SPDX-License-Identifier: GPL-3.0-or-later
// Modified 2026-12-02: JavaScript modules, Laptimer theme, Spanish labels and accessible controls.
// Original source and attribution: see THIRD_PARTY_NOTICES.md in the repository.
let cached = null;
export function theme() {
    if (cached) return cached;
    const cs = getComputedStyle(document.documentElement);
    const v = (n)=>cs.getPropertyValue(n).trim();
    const light = document.documentElement.dataset.theme === "light";
    cached = {
        surface: v("--surface"),
        surface2: v("--raised"),
        ink: light ? "#0b0b0b" : "#ffffff",
        ink2: v("--text"),
        muted: v("--muted"),
        grid: v("--line"),
        axis: v("--line"),
        accent: light ? "#2a78d6" : "#3987e5",
        series: light ? [
            "#2a78d6",
            "#eb6834",
            "#1baf7a",
            "#eda100",
            "#e87ba4",
            "#008300",
            "#4a3aa7",
            "#e34948"
        ] : [
            "#3987e5",
            "#d95926",
            "#199e70",
            "#c98500",
            "#d55181",
            "#008300",
            "#9085e9",
            "#e66767"
        ],
        good: "#0ca30c",
        warning: light ? "#a56800" : "#fab219",
        serious: "#ec835a",
        critical: "#d03b3b",
        seq: light ? [
            "#ffffff",
            "#cde2fb",
            "#9ec5f4",
            "#6da7ec",
            "#3987e5",
            "#1c5cab",
            "#0d366b"
        ] : [
            "#191e1b",
            "#0d366b",
            "#184f95",
            "#256abf",
            "#3987e5",
            "#6da7ec",
            "#b7d3f6"
        ]
    };
    return cached;
}
export function invalidateTheme() {
    cached = null;
}
export function channelColor(id) {
    const s = theme().series;
    return id < s.length ? s[id] : theme().muted;
}
export function prepare(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const bw = Math.max(1, Math.round(w * dpr));
    const bh = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return {
        ctx,
        w,
        h
    };
}
export function drawNotice(s, text) {
    const ctx = s.ctx;
    ctx.fillStyle = theme().muted;
    ctx.font = "13px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, s.w / 2, s.h / 2);
}
export const ISM_NOTICE = "Disabled in 2.4 GHz mode: see the panorama and waterfall";
export function niceStep(range, target) {
    const raw = range / Math.max(1, target);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}
export function axes(s, x0, x1, y0, y1, opts = {}) {
    const left = opts.left ?? 44;
    const right = s.w - (opts.right ?? 8);
    const top = opts.top ?? 8;
    const bottom = s.h - (opts.bottom ?? 20);
    return {
        x0,
        x1,
        y0,
        y1,
        left,
        right,
        top,
        bottom,
        sx: (v)=>left + (v - x0) / (x1 - x0) * (right - left),
        sy: (v)=>bottom - (v - y0) / (y1 - y0) * (bottom - top),
        ix: (px)=>x0 + (px - left) / (right - left) * (x1 - x0)
    };
}
export function drawGrid(s, a, fmtX, fmtY, xTarget = 8, yTarget = 5) {
    const t = theme();
    const { ctx } = s;
    ctx.font = "10px system-ui, sans-serif";
    ctx.lineWidth = 1;
    const ys = niceStep(a.y1 - a.y0, yTarget);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for(let v = Math.ceil(a.y0 / ys) * ys; v <= a.y1 + 1e-9; v += ys){
        const y = Math.round(a.sy(v)) + 0.5;
        ctx.strokeStyle = t.grid;
        ctx.beginPath();
        ctx.moveTo(a.left, y);
        ctx.lineTo(a.right, y);
        ctx.stroke();
        ctx.fillStyle = t.muted;
        ctx.fillText(fmtY(v), a.left - 6, y);
    }
    const xs = niceStep(a.x1 - a.x0, xTarget);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for(let v = Math.ceil(a.x0 / xs) * xs; v <= a.x1 + 1e-9; v += xs){
        const x = Math.round(a.sx(v)) + 0.5;
        ctx.strokeStyle = t.grid;
        ctx.beginPath();
        ctx.moveTo(x, a.top);
        ctx.lineTo(x, a.bottom);
        ctx.stroke();
        ctx.fillStyle = t.muted;
        ctx.fillText(fmtX(v), x, a.bottom + 4);
    }
    ctx.strokeStyle = t.axis;
    ctx.beginPath();
    ctx.moveTo(a.left, a.bottom + 0.5);
    ctx.lineTo(a.right, a.bottom + 0.5);
    ctx.stroke();
}
export function hexToRgb(hex) {
    const h = hex.replace("#", "");
    return [
        parseInt(h.slice(0, 2), 16),
        parseInt(h.slice(2, 4), 16),
        parseInt(h.slice(4, 6), 16)
    ];
}
export function seqLut() {
    const stops = theme().seq.map(hexToRgb);
    const lut = new Uint8ClampedArray(256 * 3);
    for(let j = 0; j < 256; j++){
        const x = j / 255 * (stops.length - 1);
        const k = Math.min(stops.length - 2, Math.floor(x));
        const f = x - k;
        for(let c = 0; c < 3; c++)lut[j * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * f;
    }
    return lut;
}
export function fmtMHz(v, digits = 1) {
    return v.toFixed(digits);
}
export function el(tag, attrs = {}, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)){
        if (k === "class") e.className = v;
        else e.setAttribute(k, v);
    }
    for (const c of children)e.append(c);
    return e;
}

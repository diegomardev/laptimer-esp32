// Adapted from CapnBry/widscan58, commit 4b101a29dd6fe2708d93a4231944e56bd3af0a25.
// SPDX-License-Identifier: GPL-3.0-or-later
// Modified 2026-12-02: JavaScript modules, Laptimer theme, Spanish labels and accessible controls.
// Original source and attribution: see THIRD_PARTY_NOTICES.md in the repository.
const isIsmProfile = (p)=>!!p && p.scale === 1 && p.channels.some((c)=>c.khz >= 2400000 && c.khz <= 2500000);
import { translate } from './i18n.mjs?v=20261204-wifinames1';
import { axes, channelColor, drawGrid, el, prepare, seqLut, theme } from "./widscan-canvas.mjs?v=20261202-usb";
export function bandRange(app) {
    const p = app.store.profile;
    if (isIsmProfile(p)) return [2400000,2483500];
    if (!app.store.segments.size) return [
        p.band_khz[0],
        p.band_khz[1]
    ];
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of app.store.segments.values()){
        const a = s.latest.loKhz + s.latest.startOffHz / 1000;
        const b = a + s.latest.db.length * s.latest.binHz / 1000;
        lo = Math.min(lo, app.store.deviceMode?Math.max(a,s.latest.loKhz-24000):a);
        hi = Math.max(hi, app.store.deviceMode?Math.min(b,s.latest.loKhz+24000):b);
    }
    return [
        lo,
        hi
    ];
}
export function composite(app, f0, f1, n) {
    const live = new Float32Array(n).fill(NaN);
    const max = new Float32Array(n).fill(NaN);
    const avg = new Float32Array(n).fill(NaN);
    const floor = new Float32Array(n).fill(NaN);
    const best = new Float32Array(n).fill(Infinity);
    const segs = [
        ...app.store.segments.values()
    ];
    for (const s of segs){
        const sp = s.latest;
        const start = sp.loKhz + sp.startOffHz / 1000;
        const bin = sp.binHz / 1000;
        const fl = app.store.floorByLo.get(sp.loKhz);
        for(let x = 0; x < n; x++){
            const f = f0 + (x + 0.5) / n * (f1 - f0);
            const k = Math.round((f - start) / bin);
            if (k < 0 || k >= sp.db.length) continue;
            const d = Math.abs(f - sp.loKhz);
            if ((app.store.deviceMode&&d>24000)||d >= best[x]) continue;
            best[x] = d;
            live[x] = sp.db[k];
            max[x] = s.maxHold[k];
            avg[x] = 10 * Math.log10(s.avg[k] + 1e-30);
            floor[x] = fl ?? NaN;
        }
    }
    return {
        f0,
        f1,
        live,
        max,
        avg,
        floor
    };
}
function strokeSeries(ctx, a, data, color, width, alpha = 1) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    let pen = false;
    const n = data.length;
    for(let x = 0; x < n; x++){
        const v = data[x];
        if (Number.isNaN(v)) {
            pen = false;
            continue;
        }
        const px = a.left + (x + 0.5) / n * (a.right - a.left);
        const py = a.sy(Math.max(a.y0, Math.min(a.y1, v)));
        if (pen) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        pen = true;
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
}
export class Panorama {
    app;
    el;
    canvas = el("canvas");
    water = el("canvas");
    tip = el("div", {
        class: "tooltip"
    });
    hoverX = null;
    lastAxes = null;
    lastComp = null;
    rows = [];
    rowTimes = [];
    rowWidth = 600;
    lastRowVersion = 0;
    lastRowRange = "";
    lut = null;
    lutKey = "";
    img = null;
    wfFloor = NaN;
    scratch = null;
    scratchCtx = null;
    constructor(app){
        this.app = app;
        const holdBtn = el("button", {}, "Reiniciar retenciones");
        holdBtn.onclick = ()=>app.store.resetHolds();
        const maxBtn = el("button", {}, "Máximo retenido");
        const avgBtn = el("button", {}, "Promedio");
        const sync = ()=>{
            maxBtn.classList.toggle("on", app.settings.showMaxHold);
            maxBtn.setAttribute("aria-pressed", String(app.settings.showMaxHold));
            avgBtn.classList.toggle("on", app.settings.showAverage);
            avgBtn.setAttribute("aria-pressed", String(app.settings.showAverage));
        };
        maxBtn.onclick = ()=>{
            app.settings.showMaxHold = !app.settings.showMaxHold;
            app.changed();
        };
        avgBtn.onclick = ()=>{
            app.settings.showAverage = !app.settings.showAverage;
            app.changed();
        };
        app.onChange(sync);
        sync();
        const autoBtn = el("button", {
            title: "Ajustar escala al espectro actual"
        }, "Autoescala");
        autoBtn.onclick = ()=>this.autoScale();
        const t = theme();
        const legend = el("div", {
            class: "legend"
        }, el("span", {}, el("i", {
            style: `background:${t.ink}`
        }), "Actual (máximo por punto)"), el("span", {}, el("i", {
            style: `background:${t.warning}`
        }), "Máximo retenido"), el("span", {}, el("i", {
            style: `background:${t.accent}`
        }), "Promedio"), el("span", {}, el("i", {
            style: `background:${t.muted}`
        }), "Ruido por punto del espectro"), el("span", {}, el("i", {
            class: "box",
            style: `background:${t.muted};opacity:.35`
        }), "Ventana RSSI"));
        const chart = el("div", {
            class: "chart h-pano"
        }, this.canvas, this.tip);
        const waterChart = el("div", {
            class: "chart h-water"
        }, this.water);
        this.el = el("section", {
            class: "card span-12"
        }, el("h2", {}, "Panorama de banda", el("span", {
            class: "tools"
        }, maxBtn, avgBtn, autoBtn, holdBtn)), chart, legend, el("h2", {
            style: "margin-top:10px"
        }, "Historial del espectro", el("span", {
            class: "tools muted"
        }, "Más reciente arriba · una fila por barrido")), waterChart);
        this.canvas.addEventListener("pointermove", (e)=>{
            this.hoverX = e.offsetX;
        });
        this.canvas.addEventListener("pointerleave", ()=>{
            this.hoverX = null;
            this.tip.style.display = "none";
        });
        this.canvas.addEventListener("click", (e)=>this.pick(e.offsetX));
        this.water.addEventListener("click", (e)=>this.pick(e.offsetX));
    }
    pick(px) {
        const a = this.lastAxes;
        const p = this.app.store.profile;
        if (!a || !p) return;
        const khz = a.ix(px);
        const signal=this.app.signals?.().find(s=>khz>=s.startMhz*1000&&khz<=s.endMhz*1000);
        this.app.onSignalPick?.(signal?.id??null);
        let best = 0;
        p.channels.forEach((c, i)=>{
            if (Math.abs(c.khz - khz) < Math.abs(p.channels[best].khz - khz)) best = i;
        });
        this.app.settings.selected = best;
        this.app.changed();
    }
    autoScale() {
        const c = this.lastComp;
        if (!c) return;
        let lo = Infinity;
        let hi = -Infinity;
        for(let j = 0; j < c.live.length; j++){
            const v = c.live[j];
            if (Number.isNaN(v)) continue;
            lo = Math.min(lo, v);
            hi = Math.max(hi, Number.isNaN(c.max[j]) ? v : c.max[j]);
        }
        if (!Number.isFinite(lo)) return;
        this.app.settings.dbMin = Math.floor((lo - 5) / 5) * 5;
        this.app.settings.dbMax = Math.ceil((hi + 5) / 5) * 5;
        this.app.changed();
    }
    render() {
        const app = this.app;
        const store = app.store;
        const p = store.profile;
        const s = prepare(this.canvas);
        if (!p || !store.segments.size) {
            s.ctx.fillStyle = theme().muted;
            s.ctx.font = "12px system-ui";
            s.ctx.fillText(translate("Inicia el barrido para ver el espectro…", this.app.language()), 50, 40);
            return;
        }
        const t = theme();
        const [f0, f1] = bandRange(app);
        const a = axes(s, f0, f1, app.settings.dbMin, app.settings.dbMax, {
            left: 44,
            top: 16
        });
        this.lastAxes = a;
        const ctx = s.ctx;
        const st = store.status;
        const chans = isIsmProfile(p) ? [] : p.channels;
        ctx.save();
        ctx.beginPath();
        ctx.rect(a.left, a.top, a.right - a.left, a.bottom - a.top);
        ctx.clip();
        chans.forEach((c, id)=>{
            const enabled = st ? (st.enabled & 1 << id) !== 0 : true;
            const rssi = (st?.rssi_hz ?? p.rssi_hz) / 1000;
            const search = (st?.search_hz ?? p.search_hz) / 1000;
            const col = channelColor(id);
            ctx.globalAlpha = enabled ? app.settings.selected === id ? 0.3 : 0.16 : 0.05;
            ctx.fillStyle = col;
            ctx.fillRect(a.sx(c.khz - rssi), a.top, a.sx(c.khz + rssi) - a.sx(c.khz - rssi), a.bottom - a.top);
            ctx.globalAlpha = enabled ? 0.55 : 0.15;
            ctx.strokeStyle = col;
            ctx.setLineDash([
                3,
                3
            ]);
            ctx.strokeRect(a.sx(c.khz - search) + 0.5, a.top + 0.5, a.sx(c.khz + search) - a.sx(c.khz - search), a.bottom - a.top);
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
        });
        ctx.restore();
        drawGrid(s, a, (v)=>(v / 1000).toFixed(1), (v)=>`${v}`, 10, 8);
        ctx.font = "600 11px system-ui";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        chans.forEach((c, id)=>{
            if (c.khz < f0 || c.khz > f1) return;
            ctx.fillStyle = t.ink2;
            ctx.fillText(app.channelName(id), a.sx(c.khz), a.top + 2);
        });
        if (st) {
            ctx.fillStyle = t.muted;
            for (const h of st.plan){
                const x = a.sx(h.lo_khz);
                ctx.beginPath();
                ctx.moveTo(x, a.bottom);
                ctx.lineTo(x - 4, a.bottom - 6);
                ctx.lineTo(x + 4, a.bottom - 6);
                ctx.fill();
            }
        }
        ctx.strokeStyle = t.serious;
        for (const sp of store.spursKhz){
            if (sp < f0 || sp > f1) continue;
            const x = Math.round(a.sx(sp)) + 0.5;
            ctx.beginPath();
            ctx.moveTo(x, a.bottom - 10);
            ctx.lineTo(x, a.bottom);
            ctx.stroke();
        }
        this.drawSignals(ctx,a);
        const n = Math.max(64, Math.floor(a.right - a.left));
        const comp = composite(app, f0, f1, n);
        this.lastComp = comp;
        ctx.setLineDash([
            4,
            3
        ]);
        strokeSeries(ctx, a, comp.floor, t.muted, 1);
        ctx.setLineDash([]);
        if (app.settings.showAverage) strokeSeries(ctx, a, comp.avg, t.accent, 1.5, 0.9);
        if (app.settings.showMaxHold) strokeSeries(ctx, a, comp.max, t.warning, 1, 0.7);
        strokeSeries(ctx, a, comp.live, t.ink, 1.2, 0.9);
        ctx.fillStyle = t.muted;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.font = "10px system-ui";
        ctx.fillText("dBFS/bin", 2, 1);
        this.hover(a, comp);
        this.renderWaterfall(a, comp);
    }
    drawSignals(ctx,a){
        const signals=this.app.signals?.()??[];
        ctx.save();ctx.beginPath();ctx.rect(a.left,a.top,a.right-a.left,a.bottom-a.top);ctx.clip();
        for(const signal of signals){
            const x0=Math.max(a.left,a.sx(signal.startMhz*1000)),x1=Math.min(a.right,a.sx(signal.endMhz*1000));if(x1<=x0)continue;
            const selected=this.app.selectedSignal?.()===signal.id;ctx.fillStyle=signal.color;ctx.globalAlpha=selected ? .16 : .055;ctx.fillRect(x0,a.top,x1-x0,a.bottom-a.top);
            ctx.globalAlpha=signal.present?1:.55;ctx.strokeStyle=signal.color;ctx.lineWidth=selected?3:1.5;ctx.beginPath();ctx.moveTo(x0,a.bottom-22);ctx.lineTo(x1,a.bottom-22);ctx.stroke();
            const label=`S${signal.number}`,kind=this.app.signalShortLabel?.(signal)??this.app.signalLabel?.(signal)??'?';
            const y=Math.max(a.top+4,a.bottom-17),width=Math.max(1,Math.min(a.right-x0-5,Math.max(100,x1-x0-5)));
            ctx.font='600 11px system-ui';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText(`${label} · ${kind}`,x0+4,y,width);
        }
        ctx.restore();
    }
    hover(a, comp) {
        if (this.hoverX === null || this.hoverX < a.left || this.hoverX > a.right) {
            this.tip.style.display = "none";
            return;
        }
        const t = theme();
        const ctx = this.canvas.getContext("2d");
        const x = Math.round(this.hoverX) + 0.5;
        ctx.strokeStyle = t.ink2;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(x, a.top);
        ctx.lineTo(x, a.bottom);
        ctx.stroke();
        ctx.globalAlpha = 1;
        const n = comp.live.length;
        const i = Math.max(0, Math.min(n - 1, Math.floor((this.hoverX - a.left) / (a.right - a.left) * n)));
        const khz = a.ix(this.hoverX);
        const p = this.app.store.profile;
        const chId = isIsmProfile(p) ? -1 : p.channels.findIndex((c)=>Math.abs(c.khz - khz) <= p.search_hz / 1000);
        const fmt = (v)=>Number.isNaN(v) ? "—" : `${v.toFixed(1)} dB`;
        const row = (color, value, label)=>{
            const r = el("div", {
                class: "row"
            }, el("i", {
                style: `background:${color}`
            }), el("b"), el("span"));
            r.children[1].textContent = value;
            r.children[2].textContent = label;
            return r;
        };
        const head = el("div", {
            class: "head"
        });
        head.textContent = `${(khz / 1000).toFixed(3)} MHz${chId >= 0 ? ` · ${this.app.channelName(chId)}` : ""}`;
        this.tip.replaceChildren(head, row(t.ink, fmt(comp.live[i]), "actual"), row(t.warning, fmt(comp.max[i]), "máximo retenido"), row(t.accent, fmt(comp.avg[i]), "promedio"), row(t.muted, fmt(comp.floor[i]), "ruido / punto"));
        const signal=this.app.signals?.().find(s=>khz>=s.startMhz*1000&&khz<=s.endMhz*1000);
        if(signal){const detail=el('div',{class:'head'});detail.textContent=`S${signal.number} · ${this.app.signalLabel?.(signal)??''} · ${signal.clipped?'≥ ':''}${signal.widthMhz.toFixed(1)} MHz`;this.tip.append(detail);}
        this.tip.style.display = "block";
        const w = this.tip.offsetWidth;
        this.tip.style.left = `${this.hoverX + 12 + w > a.right ? this.hoverX - 12 - w : this.hoverX + 12}px`;
        this.tip.style.top = `${a.top + 8}px`;
    }
    renderWaterfall(a, comp) {
        const store = this.app.store;
        const hops = store.status?.plan.length || 1;
        const range = `${comp.f0}:${comp.f1}`;
        if (range !== this.lastRowRange) {
            this.rows = [];
            this.rowTimes = [];
            this.lastRowRange = range;
        }
        if (store.waterfallVersion - this.lastRowVersion >= hops) {
            this.lastRowVersion = store.waterfallVersion;
            const floors = [
                ...store.floorByLo.values()
            ].filter(Number.isFinite).sort((x, y)=>x - y);
            if (floors.length) {
                const med = floors[floors.length >> 1];
                this.wfFloor = Number.isNaN(this.wfFloor) ? med : this.wfFloor + 0.1 * (med - this.wfFloor);
            }
            const floor = Number.isNaN(this.wfFloor) ? this.app.settings.dbMin : this.wfFloor;
            const lo = floor - 5;
            const span = 45;
            const row = new Uint8Array(this.rowWidth);
            for(let j = 0; j < this.rowWidth; j++){
                const v = comp.live[Math.floor(j / this.rowWidth * comp.live.length)];
                row[j] = Number.isNaN(v) ? 0 : Math.max(0, Math.min(255, Math.round((v - lo) / span * 255)));
            }
            this.rows.unshift(row);
            this.rowTimes.unshift(store.now());
        }
        const s = prepare(this.water);
        const wa = axes(s, a.x0, a.x1, 0, 1, {
            left: a.left,
            right: s.w - a.right,
            bottom: 16,
            top: 0
        });
        const plotW = Math.max(1, Math.floor(wa.right - wa.left));
        const plotH = Math.max(1, Math.floor(wa.bottom - wa.top));
        if (this.rows.length > plotH) {
            this.rows.length = plotH;
            this.rowTimes.length = plotH;
        }
        const key = theme().seq.join();
        if (!this.lut || key !== this.lutKey) {
            this.lut = seqLut();
            this.lutKey = key;
        }
        if (!this.img || this.img.width !== this.rowWidth || this.img.height !== plotH) this.img = new ImageData(this.rowWidth, plotH);
        const data = this.img.data;
        const bg = this.lut;
        for(let y = 0; y < plotH; y++){
            const row = this.rows[y];
            for(let x = 0; x < this.rowWidth; x++){
                const o = (y * this.rowWidth + x) * 4;
                const idx = row ? row[x] : 0;
                data[o] = bg[idx * 3];
                data[o + 1] = bg[idx * 3 + 1];
                data[o + 2] = bg[idx * 3 + 2];
                data[o + 3] = 255;
            }
        }
        if (!this.scratch || !this.scratchCtx) {
            this.scratch = new OffscreenCanvas(this.rowWidth, plotH);
            this.scratchCtx = this.scratch.getContext("2d", {
                willReadFrequently: true
            });
        } else if (this.scratch.width !== this.rowWidth || this.scratch.height !== plotH) {
            this.scratch.width = this.rowWidth;
            this.scratch.height = plotH;
        }
        this.scratchCtx.putImageData(this.img, 0, 0);
        s.ctx.imageSmoothingEnabled = false;
        s.ctx.drawImage(this.scratch, wa.left, wa.top, plotW, plotH);
        const t = theme();
        s.ctx.fillStyle = t.muted;
        s.ctx.font = "10px system-ui";
        s.ctx.textAlign = "right";
        s.ctx.textBaseline = "middle";
        const now = store.now();
        for (const y of [
            0,
            Math.floor(plotH / 2),
            plotH - 1
        ]){
            const tt = this.rowTimes[y];
            if (tt === undefined) continue;
            s.ctx.textBaseline = y === 0 ? "top" : y === plotH - 1 ? "bottom" : "middle";
            s.ctx.fillText(`-${(now - tt).toFixed(1)}s`, wa.left - 6, wa.top + y);
        }
        s.ctx.textBaseline = "top";
        const p = store.profile;
        s.ctx.textAlign = "center";
        s.ctx.textBaseline = "top";
        (isIsmProfile(p) ? [] : p.channels).forEach((c, id)=>{
            const x = wa.sx(c.khz);
            s.ctx.fillStyle = channelColor(id);
            s.ctx.fillRect(x - 1, wa.bottom, 2, 4);
            s.ctx.fillStyle = t.ink2;
            s.ctx.fillText(this.app.channelName(id), x, wa.bottom + 4);
        });
    }
}

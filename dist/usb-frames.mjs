export const FRAME_METRICS = 1;
export const FRAME_SPECTRUM = 2;
export const FRAME_TELEMETRY = 3;
export const FRAME_RAWIQ = 4;
export const FRAME_LOG = 5;
export const FRAME_LEVELS = 6;
const LEVELS_MODES = [
    "FULL",
    "RSSI",
    "SNR"
];
export const CHF = {
    SIGNAL: 1,
    SATURATED: 2,
    MASKED: 4,
    EDGE: 8,
    NO_CENTROID: 16,
    SPUR: 32
};
const METRICS_HDR = 34;
const CHANNEL_SIZE = 26;
export function parseMetrics(p) {
    const m = {
        seq: p.getUint32(0, true),
        tMs: p.getUint32(4, true),
        loKhz: p.getUint32(8, true),
        tuneUs: p.getUint32(12, true),
        captureUs: p.getUint32(16, true),
        dspUs: p.getUint32(20, true),
        saturated: p.getUint16(24, true),
        mode: "FULL",
        floorBin: p.getInt16(26, true) / 100,
        dc: p.getInt16(28, true) / 100,
        gain: p.getUint8(30),
        hopIndex: p.getUint8(31),
        hops: p.getUint8(32),
        channels: []
    };
    const nch = p.getUint8(METRICS_HDR - 1);
    for(let j = 0; j < nch; j++){
        const o = METRICS_HDR + j * CHANNEL_SIZE;
        if (o + CHANNEL_SIZE > p.byteLength) break;
        const clear = p.getInt16(o + 10, true);
        m.channels.push({
            id: p.getUint8(o),
            flags: p.getUint8(o + 1),
            rssi: p.getInt16(o + 2, true) / 100,
            rssiEma: p.getInt16(o + 4, true) / 100,
            floor: p.getInt16(o + 6, true) / 100,
            snr: p.getInt16(o + 8, true) / 100,
            clearFloor: clear === -32768 ? null : clear / 100,
            peak: p.getInt16(o + 12, true) / 100,
            peakOffHz: p.getInt32(o + 14, true),
            centroidOffHz: p.getInt32(o + 18, true),
            obwLoHz: p.getInt16(o + 22, true) * 1000,
            obwHiHz: p.getInt16(o + 24, true) * 1000
        });
    }
    return m;
}
const LEVELS_HDR = 32;
const LEVEL_SIZE = 4;
const levelDb = (code)=>code / 4 - 63.75;
const specDb = (code)=>code / 2 - 127.5;
export function parseLevels(p) {
    const mode = LEVELS_MODES[p.getUint8(29)] ?? "RSSI";
    const snrMode = mode === "SNR";
    const m = {
        seq: p.getUint32(0, true),
        tMs: p.getUint32(4, true),
        loKhz: p.getUint32(8, true),
        tuneUs: p.getUint32(12, true),
        captureUs: p.getUint32(16, true),
        dspUs: p.getUint32(20, true),
        saturated: p.getUint16(24, true),
        gain: p.getUint8(26),
        hopIndex: p.getUint8(27),
        hops: p.getUint8(28),
        mode,
        floorBin: snrMode ? specDb(p.getUint8(30)) : null,
        dc: null,
        channels: []
    };
    const nch = p.getUint8(LEVELS_HDR - 1);
    for(let j = 0; j < nch; j++){
        const o = LEVELS_HDR + j * LEVEL_SIZE;
        if (o + LEVEL_SIZE > p.byteLength) break;
        const rssi = levelDb(p.getUint8(o + 2));
        const snr = snrMode ? p.getUint8(o + 3) / 4 : null;
        m.channels.push({
            id: p.getUint8(o),
            flags: p.getUint8(o + 1),
            rssi,
            rssiEma: null,
            floor: snr === null ? null : rssi - snr,
            snr,
            clearFloor: null,
            peak: null,
            peakOffHz: null,
            centroidOffHz: null,
            obwLoHz: null,
            obwHiHz: null
        });
    }
    return m;
}
export function parseSpectrum(p) {
    const n = p.getUint16(16, true);
    const db = new Float32Array(n);
    for(let j = 0; j < n; j++)db[j] = p.getUint8(20 + j) / 2 - 127.5;
    return {
        seq: p.getUint32(0, true),
        loKhz: p.getUint32(4, true),
        startOffHz: p.getInt32(8, true),
        binHz: p.getUint32(12, true),
        detector: p.getUint8(18),
        db
    };
}
export function parseTelemetry(p) {
    return {
        tMs: p.getUint32(0, true),
        rotations: p.getUint32(4, true),
        hopsTotal: p.getUint32(8, true),
        rotationHz: p.getUint32(12, true) / 1000,
        hopUsAvg: p.getUint32(16, true),
        hopUsMax: p.getUint32(20, true),
        tuneUsAvg: p.getUint32(24, true),
        tuneUsMax: p.getUint32(28, true),
        captureUsAvg: p.getUint32(32, true),
        dspUsAvg: p.getUint32(36, true),
        dspUsMax: p.getUint32(40, true),
        linkFill: p.getUint16(44, true) / 1000,
        heapFree: p.getUint32(46, true),
        drops: p.getUint32(50, true),
        captureErrors: p.getUint32(54, true),
        running: p.getUint8(58) !== 0
    };
}
const RAWIQ_HDR = 14;
export function parseRawIqChunk(p) {
    return {
        loKhz: p.getUint32(0, true),
        rateHz: p.getUint32(4, true),
        n: p.getUint16(8, true),
        offset: p.getUint16(10, true),
        count: p.byteLength - RAWIQ_HDR >> 1,
        conjugated: p.getUint8(12) !== 0,
        shift: p.getUint8(13),
        p
    };
}
export function rawIqChunkIsLast(p) {
    const c = parseRawIqChunk(p);
    return c.offset + c.count >= c.n;
}
export class RawIqAssembler {
    cur = null;
    next = 0;
    add(p) {
        const c = parseRawIqChunk(p);
        if (c.offset === 0) {
            this.cur = {
                loKhz: c.loKhz,
                rateHz: c.rateHz,
                n: c.n,
                conjugated: c.conjugated,
                shift: c.shift,
                i: new Int8Array(c.n),
                q: new Int8Array(c.n)
            };
            this.next = 0;
        }
        const r = this.cur;
        if (!r || c.offset !== this.next || c.n !== r.n || c.offset + c.count > r.n) {
            this.cur = null;
            return null;
        }
        for(let j = 0; j < c.count; j++){
            r.i[c.offset + j] = p.getInt8(RAWIQ_HDR + 2 * j);
            r.q[c.offset + j] = p.getInt8(RAWIQ_HDR + 1 + 2 * j);
        }
        this.next = c.offset + c.count;
        if (this.next < r.n) return null;
        this.cur = null;
        return r;
    }
}

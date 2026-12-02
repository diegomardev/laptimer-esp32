const CRC_TABLE = (()=>{
    const t = new Uint32Array(256);
    for(let n = 0; n < 256; n++){
        let c = n;
        for(let k = 0; k < 8; k++)c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();
export function crc32(data, start = 0, end = data.length) {
    let c = 0xffffffff;
    for(let j = start; j < end; j++)c = CRC_TABLE[(c ^ data[j]) & 0xff] ^ c >>> 8;
    return (c ^ 0xffffffff) >>> 0;
}
const SYNC0 = 0xa5;
const SYNC1 = 0x52;
const MAX_PAYLOAD = 65535;
export class StreamParser {
    buf = new Uint8Array(1 << 16);
    len = 0;
    crcErrors = 0;
    resyncBytes = 0;
    bytes = 0;
    decoder = new TextDecoder();
    push(chunk) {
        this.bytes += chunk.length;
        if (this.len + chunk.length > this.buf.length) {
            const next = new Uint8Array(Math.max(this.buf.length * 2, this.len + chunk.length));
            next.set(this.buf.subarray(0, this.len));
            this.buf = next;
        }
        this.buf.set(chunk, this.len);
        this.len += chunk.length;
        const out = [];
        let pos = 0;
        while(pos < this.len){
            const b = this.buf[pos];
            if (b === SYNC0) {
                if (this.len - pos < 6) break;
                if (this.buf[pos + 1] !== SYNC1) {
                    pos++;
                    this.resyncBytes++;
                    continue;
                }
                const length = this.buf[pos + 4] | this.buf[pos + 5] << 8;
                const total = 6 + length + 4;
                if (length > MAX_PAYLOAD) {
                    pos++;
                    continue;
                }
                if (this.len - pos < total) break;
                const want = (this.buf[pos + 6 + length] | this.buf[pos + 7 + length] << 8 | this.buf[pos + 8 + length] << 16 | this.buf[pos + 9 + length] << 24) >>> 0;
                if (crc32(this.buf, pos, pos + 6 + length) !== want) {
                    this.crcErrors++;
                    pos++;
                    this.resyncBytes++;
                    continue;
                }
                const payload = this.buf.slice(pos + 6, pos + 6 + length);
                out.push({
                    kind: "frame",
                    type: this.buf[pos + 2],
                    payload: new DataView(payload.buffer)
                });
                pos += total;
                continue;
            }
            let end = pos;
            while(end < this.len && this.buf[end] !== 0x0a && this.buf[end] !== SYNC0)end++;
            if (end >= this.len) {
                if (this.len - pos > 4096) {
                    this.resyncBytes += this.len - pos;
                    pos = this.len;
                }
                break;
            }
            const text = this.decoder.decode(this.buf.subarray(pos, end)).replace(/\r$/, "");
            if (this.buf[end] === 0x0a) end++;
            if (/^[A-Z][A-Z0-9_?]*( |$)/.test(text)) out.push({
                kind: "text",
                line: text
            });
            else if (text.length) this.resyncBytes += text.length;
            pos = end;
        }
        this.buf.copyWithin(0, pos, this.len);
        this.len -= pos;
        return out;
    }
}
export function encodeFrame(type, payload) {
    const out = new Uint8Array(6 + payload.length + 4);
    out[0] = SYNC0;
    out[1] = SYNC1;
    out[2] = type;
    out[3] = 1;
    out[4] = payload.length & 0xff;
    out[5] = payload.length >> 8;
    out.set(payload, 6);
    const c = crc32(out, 0, 6 + payload.length);
    new DataView(out.buffer).setUint32(6 + payload.length, c, true);
    return out;
}

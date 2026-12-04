/* SPDX-License-Identifier: GPL-3.0-only
 * Queue a COMPLETE, immutable VFR picture in bounded USB chunks.
 * Called after each RX block; neither RF sampling nor DSP waits for USB.
 */
static void video_picture_pump(uint32_t *seq) {
    video_picture_t *f = &video_picture;
    if (!f->pending) return;
    ring_pump();
    if (!f->header_sent) {
        if (st_ring_size-ring_used()<128) return;
        char h[128];
        // Whole-picture CRC is still verified, but never scan 30-40 kB in
        // one RX deadline. The immutable buffer permits bounded continuation.
        unsigned n=f->bytes-f->crc_at;if(n>1024)n=1024;
        if(n){f->crc=esp_rom_crc32_le(f->crc,f->data+f->crc_at,n);f->crc_at+=n;}
        if(f->crc_at<f->bytes)return;
        int hl = snprintf(h,sizeof(h),"VFR %" PRIu32 " %" PRIu32 " %u %u %u %u %08" PRIx32 "\n",
                          *seq,f->stamp/16,f->width,f->height,f->standard,f->segments,f->crc);
        if (ring_used()+(unsigned)hl > st_ring_size) return;
        ring_put(h,(unsigned)hl); f->header_sent=true; (*seq)++;
    }
    unsigned free_bytes = st_ring_size-ring_used(), n=f->bytes-f->sent;
    if (n>512) n=512;
    if (n>free_bytes) n=free_bytes;
    if (n) { ring_put(f->data+f->sent,n); f->sent+=n; }
    if (f->sent==f->bytes) f->pending=false;
    ring_pump();
}

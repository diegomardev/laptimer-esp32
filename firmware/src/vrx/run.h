/* SPDX-License-Identifier: GPL-3.0-or-later
 * Adapted from ESPsoup / Peter Holzhauser; coherent USB extension by diegomardev. */
#define PFR 4u
static bool vf_parse(const char *args, vf_t *s) {
    unsigned D = 0, px = 128, st = 0, pol = 0, sel = 1, kb = 850, cs = 0, ce = 0, cst = 2; char x;
    int m = sscanf(args, "%u %u %u %u %u %u %u %u %u %c", &D, &px, &st, &pol, &sel, &kb, &cs, &ce, &cst, &x);
    if (m > 9 || st > 2 || pol > 2 || sel > 3) return false;
    if (cs && (cs < 4 || cs > 64 || ce > 625 || (cst != 1 && cst != 2 && cst != 4))) return false;
    memset(s, 0, sizeof(*s));
    s->D = D; s->px = px; s->std_force = st; s->pol_force = pol == 1 ? 2 : pol == 2 ? 1 : 0; s->sel = sel; s->rate_Bps = kb * 1000;
    memset(&vc_cfg, 0, sizeof(vc_cfg)); vc_cfg.nseg = cs; vc_cfg.every = ce; vc_cfg.step = cst;
    return true;
}
static unsigned vc_next_every(unsigned n, int dir) {
    do { n = dir > 0 ? n + 1 : n - 1; } while (n > 1 && (n % 3 == 0 || n % 5 == 0 || n % 7 == 0));
    return n;
}
#define VC_EVERY_MIN 2u
#define VC_EVERY_MAX 64u
#include "video_frame_usb.h"
static bool vfm_run_p8(vf_t *s) {
    prepare_rx();
    if(!rx_ready){reply("ERR vrx_tune\n");return false;}
    s->fin = 20000000; s->src = video_bs_selected ? 2 : 1;
    if (!vf_init(s)) { reply("ERR vfm_args\n"); return false; }
    dm_release(); video_usb_bytes=0;
    vc_t *vc = vc_cfg.nseg ? &vc_cfg : NULL; const bool cauto = vc && !vc->every;
    if (vc) {
        if (cauto) vc->every = 16;                      /* automatic: start moderate, the governor adapts within ~0.1 s */
        if (!vc_init(vc)) { reply("ERR vfm_args\n"); return false; }
    }
    memset(&video_picture,0,sizeof(video_picture));
    video_picture.segments = vc ? vc->nseg : 0;
    if (video_frame_mode) {
        video_picture.data = video_frame_buffer(s->px,video_picture.segments);
        if (!video_picture.data) { reply("ERR vframe_size\n"); return false; }
        // Coherent capture is selected per field, without a line token bucket.
        s->rate_Bps=0;
    }
    const unsigned rec = VF_REC + s->px, maxl = VIDEO_OUTPUT_LINES, crec = vc ? VC_REC + 2 * vc->nseg : 0;
    uint8_t *tab = dm_fast_alloc(256), *out = dm_fast_alloc(maxl * rec), *cout = vc ? dm_fast_alloc(maxl * crec) : NULL;
    int16_t *bins = dm_fast_alloc((VFP_KEEP + PE_BLK / 8 + 4) * sizeof(int16_t));
    vf_run_t *runs = dm_fast_alloc(384 * sizeof(vf_run_t));
    /* Preserve addresses after cleanup so Diagnostics describes the completed
     * attempt instead of asking the heap for a different allocation. */
    dm_layout.tab=(uintptr_t)tab;dm_layout.out=(uintptr_t)out;dm_layout.cout=(uintptr_t)cout;
    dm_layout.bins=(uintptr_t)bins;dm_layout.runs=(uintptr_t)runs;
    bool ring = tab && out && bins && runs && (!vc || cout);
    if(ring){
        /* A smaller TX queue changes backpressure/FPS, never image coherence. */
        ring=ring_open_sz(16384)||ring_open_sz(8192)||ring_open_sz(4096);
        if(ring)video_usb_bytes=st_ring_size;
    }
    if (!ring) {
        video_picture.data=NULL;
        dm_fast_free(tab); dm_fast_free(out); dm_fast_free(bins); dm_fast_free(runs); dm_fast_free(cout);
        char e[96]; snprintf(e, sizeof(e), "ERR vfm_memory largest %u free %u\n", (unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT),(unsigned)heap_caps_get_free_size(MALLOC_CAP_8BIT)); reply(e); return false;
    }

    s->tab = tab; s->bins = bins; s->runs = runs; s->maxruns = 384;
    if (vc) { vc->out = cout; vc->max = maxl; vc->n = 0; s->vc = vc; }
    uint32_t c_drop_seen = 0; unsigned quiet = 0; int32_t w_ema = 0;
    static pe_t e;
    char h[160];
    pc_level_robust = true;
    esp_err_t pe_err = pe_start_mode(&e, video_bs_selected != 0);
    pc_level_robust = false;
    if (pe_err) { ring_close(); dm_fast_free(tab); dm_fast_free(out); dm_fast_free(bins); dm_fast_free(runs); dm_fast_free(cout); video_picture.data=NULL; reply("ERR vfm_parlio\n"); return false; }
    /* Initialize the phase table after RF preparation, as the scanner's
     * entire transient aperture now belongs to the standalone capture path. */
    memcpy(tab, vf_ptab, 256);
    if (vc) {   /* colour: 4 more fields in the OK line (nseg, every or 0 = automatic, step, colour budget); own 1/8 of the USB budget */
        vc->rate = s->rate_Bps / 8;
        snprintf(h, sizeof(h), "OK VFM %u %u %u %u %u %u %u %u %u %u %u %" PRIu32 "\n", s->fin, s->D, s->px, s->std_force, s->pol_force, s->sel, s->rate_Bps, PE_BLK,
                 vc->nseg, cauto ? 0 : vc->every, vc->step, vc->rate);
        s->rate_Bps -= vc->rate;
    } else snprintf(h, sizeof(h), "OK VFM %u %u %u %u %u %u %u %u\n", s->fin, s->D, s->px, s->std_force, s->pol_force, s->sel, s->rate_Bps, PE_BLK);
    reply(h);
    uint32_t seq = 0, overruns = 0, pend_gap = 0, idle = 0; unsigned fnl = 0, fb = 0; int64_t ft_us = 0;
    const char *why = "stop";
    video_run_trace_t *trace=video_run_begin(&video_runs);
    trace->cpu_mhz=(unsigned)(esp_clk_cpu_freq()/1000000);
    uint32_t max_block_cyc=0;
    trace->stack_addr=(uint32_t)(uintptr_t)&max_block_cyc;
    int64_t next_stats_us=e.t_start+250000;
    trace->owner=REG_READ(SRAM_OWNER_REG);trace->dump_mode=REG_READ(DUMP_MODE);
    int64_t last_progress = esp_timer_get_time(); unsigned last_tail = 0;
    for (;;) {
        uint32_t gap; int64_t t16;
        const uint8_t *x = pe_next(&e, &gap, &t16);
        if (!x) { why = "capture_error"; break; }
        uint32_t c1 = esp_cpu_get_cycle_count();
        video_run_observe(trace,x,PE_BLK);
        if (!fb) ft_us = t16 / 16;
        pend_gap += gap;
        unsigned before_nl = fnl, before_nc = vc ? vc->n : 0;
        uint32_t before_late = e.late, before_complete = video_picture.complete;
        fnl += vf_block_p8(s, x, PE_BLK, gap, t16, out + fnl * rec, maxl - fnl);
        pe_done(&e);
        if (e.late != before_late) {
            // DMA lapped the CPU during this block: its rows and carried tail
            // are untrustworthy, even though a USB CRC would still be valid.
            if (video_frame_mode) { video_picture_abort(); if (video_picture.complete != before_complete) { video_picture.pending=false; video_picture.complete=before_complete; video_picture.dropped++; } }
            fnl = before_nl;
            if (vc) { vc->n = before_nc; vc->pb_ok = 0; }
            s->locked = s->vlocked = 0;
            s->prev_n = 0; s->pinit = 1; s->acq_wait = 0;
        }
        if (video_frame_mode) video_picture_pump(&seq);
        if (!video_frame_mode && (++fb >= PFR || fnl + 6 > maxl)) {
            if (fnl || ++idle >= 12) {        /* idle frames (nlines 0) keep the host informed while unlocked */
                unsigned bytes = fnl * rec;
                uint32_t crc = esp_rom_crc32_le(0, out, bytes);
                int hl = snprintf(h, sizeof(h), "VFL %" PRIu32 " %" PRId64 " %u %u %" PRIu32 " %08" PRIx32 " %" PRId32 " %" PRId32 " %u\n", seq, ft_us, fnl, s->px,
                                  pend_gap, crc, vf_khz(s, s->tip16), vf_khz(s, s->blank16), vf_state(s));
                if (!ring_frame(h, hl, out, bytes)) overruns++;
                seq++; pend_gap = 0; idle = 0;
            }
            if (vc && vc->n) {                /* colour records of the same blocks (VFMCOLOR) */
                unsigned cb = vc->n * crec;
                uint32_t crc = esp_rom_crc32_le(0, cout, cb);
                /* same layout as VFL where it matters: payload = n * (8 + f[4]) bytes, CRC in field 6, one seq for both */
                int hl = snprintf(h, sizeof(h), "VFC %" PRIu32 " %" PRId64 " %u %u %u %08" PRIx32 " %u\n", seq, ft_us, vc->n, crec - 8, vc->every, crc, vc->step);
                if (!ring_frame(h, hl, cout, cb)) overruns++;
                seq++; vc->n = 0;
            }
            fnl = 0; fb = 0;
        }
        if (video_frame_mode) {
            fnl=0; if (vc) vc->n=0;
            if (!video_picture.pending && !video_picture.active && ++idle>=48) {
                int hl=snprintf(h,sizeof(h),"VFL %" PRIu32 " %" PRId64 " 0 %u 0 00000000 0 0 %u\n",seq++,t16/16,s->px,vf_state(s));
                (void)ring_frame(h,hl,NULL,0); idle=0;
            }
        }
        /* Text counters may only follow a complete queued VFR payload.
         * Never interleave telemetry with a binary picture in the parser. */
        int64_t stats_now=esp_timer_get_time();
        if(video_frame_mode && !video_picture.pending && stats_now>=next_stats_us && st_ring_size-ring_used()>=512){
            video_stream_stats_t live={
                .elapsed_ms=(uint32_t)((stats_now-e.t_start)/1000),.blocks=e.blocks,.lines=s->lines,.vsyncs=s->vsyncs,
                .frames=video_picture.complete,.dropped=video_picture.dropped,.ny=video_picture.ny,
                .height=video_picture.height,.nc=video_picture.nc,.lost=e.lost,.late=e.late,.status=vf_state(s)};
            char report[512];
            if(video_stream_stats_format(report,sizeof(report),&live)&&ring_frame(report,strlen(report),NULL,0))next_stats_us=stats_now+250000;
        }
        uint32_t wc = esp_cpu_get_cycle_count() - c1;
        if (cauto && !video_frame_mode) {   /* colour line governor on the ring backlog after this block (the CPU keeps up <=> backlog ~0-1 block;
                        * interrupts add spikes; measured after the block, so ~1 block is normal): EMA (1/16) above 3 blocks, a backlog above 5 blocks or dropped colour records ->
                        * fewer colour lines; EMA below 1.5 blocks over 16 blocks -> more */
            uint32_t lag = pc_rx.prod - e.cons, dr = vc->drop_rate + vc->drop_full;
            w_ema += ((int32_t)lag - w_ema) / 16;
            if (lag > 5 * PE_BLK || dr != c_drop_seen || (++quiet >= 16 && w_ema > (int32_t)(PE_BLK * 3))) {
                if (vc->every < VC_EVERY_MAX) vc->every = vc_next_every(vc->every, 1);
                quiet = 0;
            } else if (quiet >= 16) {
                if (w_ema < (int32_t)(PE_BLK * 3 / 2) && vc->every > VC_EVERY_MIN) vc->every = vc_next_every(vc->every, -1);
                quiet = 0;
            }
            c_drop_seen = dr;
        }
        if(wc>max_block_cyc)max_block_cyc=wc;
        e.work_cyc += wc;
        char l[48]; if (burst_serial_poll_run_line(l, sizeof(l)) && video_run_command(trace,l)) {
            break;
        }
        if (st_tail != last_tail || !ring_used()) { last_tail = st_tail; last_progress = esp_timer_get_time(); }
        if (esp_timer_get_time() - last_progress > 2000000) { why = "stalled"; break; }
    }
    trace->produced=pc_rx.prod;trace->nodes=pc_rx.nodes;trace->eofs=pc_rx.eofs;
    pe_stop(&e);
    trace->elapsed_us=(uint32_t)(e.t_end-e.t_start);trace->blocks=e.blocks;trace->lost=e.lost;trace->late=e.late;
    uint64_t processed=(uint64_t)e.blocks*PE_BLK;
    if(processed){
        trace->work_cpb_x100=(uint32_t)(e.work_cyc*100/processed);
        trace->disc_cpb_x100=(uint32_t)(s->cyc_disc*100/processed);
        trace->sync_cpb_x100=(uint32_t)(s->cyc_sync*100/processed);
        trace->slice_cpb_x100=(uint32_t)(s->cyc_slice*100/processed);
        trace->color_cpb_x100=(uint32_t)(s->cyc_color*100/processed);
    }
    trace->max_block_us=trace->cpu_mhz?max_block_cyc/trace->cpu_mhz:0;
    trace->lines=s->lines;trace->vsyncs=s->vsyncs;trace->pictures=video_picture.complete;
    snprintf(trace->reason,sizeof(trace->reason),"%s",why);
    if (video_frame_mode) {
        int64_t flush_limit=esp_timer_get_time()+1000000;
        while(video_picture.pending && esp_timer_get_time()<flush_limit) video_picture_pump(&seq);
    }
    ring_close();
    video_picture.data=NULL;
    vf_last = *s; vf_have = true;
    if (vc) { vc_last = *vc; vc_last.out = NULL; vc_have = true; vf_last.vc = &vc_last; s->vc = NULL; }
    snprintf(h, sizeof(h), "END VFM %" PRIu32 " %" PRIu32 " %" PRIu64 " %" PRIu32 " %" PRIu32 " %" PRIu32 " %" PRIu32 " %s\n", seq, e.blocks, e.lost, overruns,
             s->lines, s->l_out, s->l_drop_rate, why);
    burst_serial_drain_stop();
    reply(h);
    dm_fast_free(tab); dm_fast_free(bins); dm_fast_free(runs); dm_fast_free(out); dm_fast_free(cout);
    return true;
}

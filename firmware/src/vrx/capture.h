/* SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 ESPsoup contributors / Peter Holzhauser
 *
 * ESP32-C5 gap-free I/Q path (ESPsoup extension, receive only):
 * modem diagnostic bus -> GPIO matrix -> PARLIO RX -> GDMA ring in SRAM bank 1.
 *
 * Attribution: the idea of routing the modem diagnostic (MODEM_DIAG) signals to
 * pads through the GPIO matrix and reading them back with PARLIO RX, and of
 * muting the Wi-Fi promiscuous filter during a run, comes from the C5VRX project
 * by konradit (GPL-3.0-only).  This file is an independent implementation; no
 * C5VRX code was copied.  Signal indices come from soc/gpio_sig_map.h
 * (MODEM_DIAG0_IDX), the dump registers from c5_engine.h; bit assignment, clock
 * and levels were determined by our own measurements.  See NOTICE.
 *
 * Measured on ESP32-C5 rev 1.0 boards:
 *  - MODEM_DIAG[0:19] carries the dump word: I = DIAG[0:9], Q = DIAG[10:19] (10-bit two's complement, device
 *    orientation like the dump; the host negates Q).  DIAG[20:31] are nearly static status bits.
 *  - With the pad output AND input enabled, PARLIO RX samples the pad level internally: no wires.
 *  - PARLIO RX delivers at most 40 MB/s (80/60 MHz requested -> 40.000 MB/s measured): 40 MS/s of 8 bits.
 *    PARLIO RX is at most 8 bits wide -> a 4-bit window of I and Q: byte = I[lsb+3:lsb] | Q[lsb+3:lsb] << 4
 *    (wraps when the signal exceeds the window, hence the level check / PLSB AUTO).
 *  - Infinite transaction with a soft delimiter (EOF every ring length) into a ring in SRAM bank 1 (the dump
 *    window, free while the CPU owns it): 62 s, 2.48e9 bytes, ~50000 ring wraps, bytes vs. esp_timer +0.006 ppm,
 *    i.e. no stall at the wraps; 0 overruns.
 *
 * CAUTION - side effect: during a PARLIO run the 8 data pads (default GPIO 0 1 3 4 5 7 10 23, see pc_pins,
 * change with PPINS) are driven as outputs and toggle at up to 40 MHz (lowest drive strength).  Do not use the
 * PARLIO path (VFMSRC 0, STRSRC 0, no PCAP/PRUN/PDIAG) on a board that has anything connected to those pins.
 */
#pragma once
#include "video_memory.h"
#include "driver/parlio_rx.h"
#include "video_bs_rx.h"
#include "driver/gpio.h"
#include "esp_private/gpio.h"
#include "soc/io_mux_reg.h"
#include "esp_rom_gpio.h"
#include "soc/gpio_sig_map.h"
#include "soc/gpio_reg.h"

/* ------------------------------------------------------------ routing */
/* Default pads: header pads on the ESP32-C5-DevKitC-1 and the XIAO ESP32-C5 (not USB 13/14, flash/PSRAM 15-22,
 * UART0 11/12, RGB LED 27, BOOT 28).  Measured loopback consistency (same DIAG signal on all lines):
 * GPIO 0-10, 23, 24 agree 100 %, GPIO 25 only 98.2 %, GPIO 26 94.8 % -> not used.  PPINS changes them. */
static int8_t pc_pins[8] = {0, 1, 3, 4, 5, 7, 10, 23};
static uint8_t pc_map[8] = {6, 7, 8, 9, 16, 17, 18, 19}; /* PMAP: data line k <- MODEM_DIAG[pc_map[k]] (default I[9:6], Q[9:6]) */
static unsigned pc_drive = 0;                             /* PDRIVE: GPIO_DRIVE_CAP_0..3 */
static int pc_lsb = -1;                                   /* PLSB: window I[lsb+3:lsb]; -1 = AUTO (level check before a run) */
static unsigned pc_edge;                                  /* PEDGE: 0 sample on the rising PARLIO clock edge, 1 falling */
static unsigned pc_last_lsb = 6, pc_last_peak;            /* last AUTO result (PSTAT?) */

static void pc_map_window(uint8_t *m, unsigned lsb) {
    for (unsigned k = 0; k < 4; k++) { m[k] = (uint8_t)(lsb + k); m[4 + k] = (uint8_t)(10 + lsb + k); }
}
static void pc_route(const uint8_t *map) {
    for (unsigned k = 0; k < 8; k++) {
        int p = pc_pins[k];
        if (p < 0) continue;
        gpio_func_sel(p, PIN_FUNC_GPIO);
        gpio_set_pull_mode(p, GPIO_FLOATING);
        gpio_set_drive_capability(p, (gpio_drive_cap_t)pc_drive);
        gpio_input_enable(p);
        esp_rom_gpio_connect_out_signal(p, MODEM_DIAG0_IDX + map[k], false, false);   /* also sets the output enable */
    }
}
static void pc_unroute(void) {
    for (unsigned k = 0; k < 8; k++) if (pc_pins[k] >= 0) gpio_reset_pin(pc_pins[k]);
}

/* ------------------------------------------------- modem bus kept running */
/* PMODEM flags: 1 = dump engine free-running (count > 65535 never completes, as in fast_capture's long counts),
 * 2 = with SRAM ownership given to the modem (else the CPU keeps bank 1 and the ring may live there),
 * 4 = selector 3 + dump-first bit instead of the software trigger.  0 = only divider/clock registers.
 * The bus toggles in every mode (PDIAG); 1 is the default (measured with it). */
static unsigned pc_modem_flags = 1;
static bool pc_modem_on; static uint32_t pc_owner_saved; static unsigned pc_analog[2];
static void pc_modem_start(unsigned div) {
    if (pc_modem_on) return;
    prepare_rx(); rx_analog_apply(pc_analog);
    pc_owner_saved = REG_READ(SRAM_OWNER_REG);
    if (pc_modem_flags & 1) {
        uint32_t owner;
        dump_arm(div, 0x1ffffu, false, &owner);                 /* div, clocks, packing, owner = modem */
        if (!(pc_modem_flags & 2)) {                            /* give bank 1 back to the CPU */
            REG_WRITE(SRAM_OWNER_REG, pc_owner_saved);
            __asm__ volatile("fence rw,rw" ::: "memory"); (void)REG_READ(SRAM_OWNER_REG);
        }
        if (pc_modem_flags & 4) {
            REG_WRITE(DUMP_MODE, (REG_READ(DUMP_MODE) & ~0x001e0000u) | (3u << 17));
            REG_WRITE(DUMP_CTRL, (REG_READ(DUMP_CTRL) & 0x1ffffu) | (1u << 17));
            REG_SET_BIT(DUMP_CTRL, 1u << 31);
        } else dump_go();
    } else {
        REG_WRITE(DUMP_MODE, (REG_READ(DUMP_MODE) & ~0x00e00000u) | ((div & 7u) << 21));
        REG_WRITE(0x600a9c04, 0xffffffffu); REG_SET_BIT(0x600a0800, 4);
    }
    pc_modem_on = true;
}
static void pc_modem_stop(void) {
    if (!pc_modem_on) return;
    if (pc_modem_flags & 1) dump_halt(pc_owner_saved);
    rx_analog_restore(pc_analog);
    pc_modem_on = false;
}

/* --------------------------------------------------- PARLIO RX unit */
typedef struct {
    parlio_rx_unit_handle_t unit; parlio_rx_delimiter_handle_t delim;
    volatile uint32_t prod;                /* bytes written by the GDMA (free-running, 32-bit: atomic reads) */
    volatile uint32_t nodes, eofs;         /* ISR counters */
    volatile int64_t t_first, t_last;      /* esp_timer at the first / last node completion */
    volatile uint32_t prod_first, prod_last;
    uint32_t clk;
} pc_rx_t;
static pc_rx_t pc_rx;

static bool IRAM_ATTR pc_on_partial(parlio_rx_unit_handle_t u, const parlio_rx_event_data_t *e, void *arg) {
    pc_rx_t *r = (pc_rx_t *)arg; (void)u;
    int64_t t = esp_timer_get_time();
    uint32_t p = r->prod + e->recv_bytes;
    r->prod = p; r->nodes++;
    if (!r->t_first) { r->t_first = t; r->prod_first = p; }
    r->t_last = t; r->prod_last = p;
    return false;
}
static bool IRAM_ATTR pc_on_done(parlio_rx_unit_handle_t u, const parlio_rx_event_data_t *e, void *arg) {
    (void)u; (void)e; ((pc_rx_t *)arg)->eofs++; return false;
}

/* Create + enable the unit; ring = DMA target of size bytes (<= 65535: the soft delimiter's EOF length). */
static esp_err_t pc_open_mode(uint32_t clk, unsigned size, bool cvbs) {
    pc_rx_t *r = &pc_rx;
    memset(r, 0, sizeof(*r));
    r->clk = clk;
    parlio_rx_unit_config_t cfg = {
        .trans_queue_depth = 2, .max_recv_size = size, .dma_burst_size = 32, .data_width = 8,
        .clk_src = PARLIO_CLK_SRC_PLL_F240M, .exp_clk_freq_hz = clk,
        .clk_in_gpio_num = -1, .clk_out_gpio_num = -1, .valid_gpio_num = -1,
    };
    for (unsigned k = 0; k < 8; k++) cfg.data_gpio_nums[k] = pc_pins[k];
    esp_err_t e = parlio_new_rx_unit(&cfg, &r->unit);
    if (e) return e;
    parlio_rx_soft_delimiter_config_t dc = {
        .sample_edge = pc_edge ? PARLIO_SAMPLE_EDGE_NEG : PARLIO_SAMPLE_EDGE_POS,
        .bit_pack_order = PARLIO_BIT_PACK_ORDER_LSB, .eof_data_len = size, .timeout_ticks = 0,
    };
    if ((e = parlio_new_rx_soft_delimiter(&dc, &r->delim))) { parlio_del_rx_unit(r->unit); r->unit = NULL; return e; }
    parlio_rx_event_callbacks_t cbs = { .on_partial_receive = pc_on_partial, .on_receive_done = pc_on_done };
    parlio_rx_unit_register_event_callbacks(r->unit, &cbs, r);
    if (cvbs && (e = video_bs_open())) { parlio_del_rx_delimiter(r->delim); parlio_del_rx_unit(r->unit); r->unit = NULL; return e; }
    if ((e = parlio_rx_unit_enable(r->unit, true))) { video_bs_close(); parlio_del_rx_delimiter(r->delim); parlio_del_rx_unit(r->unit); r->unit = NULL; return e; }
    return ESP_OK;
}
static esp_err_t pc_open(uint32_t clk, unsigned size) { return pc_open_mode(clk, size, false); }
static esp_err_t pc_receive(uint8_t *buf, unsigned size, bool endless) {
    parlio_receive_config_t rc = { .delimiter = pc_rx.delim, .flags.partial_rx_en = endless };
    parlio_rx_soft_delimiter_start_stop(pc_rx.unit, pc_rx.delim, true);
    return parlio_rx_unit_receive(pc_rx.unit, buf, size, &rc);
}
static void pc_close(void) {
    pc_rx_t *r = &pc_rx;
    if (!r->unit) { video_bs_close(); return; }
    parlio_rx_soft_delimiter_start_stop(r->unit, r->delim, false);
    parlio_rx_unit_disable(r->unit);
    parlio_del_rx_delimiter(r->delim);
    parlio_del_rx_unit(r->unit);
    r->unit = NULL;
    video_bs_close();
}

/* Bank 1 (the dump window) is free while the dump does not own it: ring / snapshot buffer there (no heap). */
#define PC_BANK1 ((uint8_t *)(VIDEO_RF_BASE+VIDEO_RX_OFFSET))
#define PC_BANK1_SIZE 65536u
static bool pc_use_bank1(void) { return !(pc_modem_flags & 2); }

/* One finite snapshot of n bytes with the given line map into buf (bank 1 or heap). */
static esp_err_t pc_snap(uint8_t *buf, unsigned n, const uint8_t *map, unsigned div, int64_t *t0) {
    memset(buf, 0xee, n);
    pc_modem_start(div);
    pc_route(map);
    esp_err_t e = pc_open(40000000, n);
    if (!e) {
        e = pc_receive(buf, n, false);
        if (!e) e = parlio_rx_unit_wait_all_done(pc_rx.unit, 200);
    }
    if (t0) *t0 = pc_rx.t_first;
    pc_close();
    pc_unroute();
    pc_modem_stop();
    return e;
}

/* ------------------------------------------- level check (PLSB AUTO) */
/* Two 16 KB snapshots of I[9:2] and Q[9:2] (8 lines each); peak = 99.9 % point of |x| (incl. DC, LSB);
 * window = the lowest lsb (2..6) with 7.5 * 2^lsb >= 1.15 * peak, so the 4-bit codes neither wrap nor waste range. */
static bool pc_level_robust;      /* set by the VFM run: window from the median amplitude (see below) */
static unsigned pc_level(unsigned *peak_lsb) {
    uint8_t *buf = pc_use_bank1() ? PC_BANK1 : heap_caps_malloc(16384, MALLOC_CAP_DMA | MALLOC_CAP_8BIT);
    if (!buf) { *peak_lsb = 0; return 6; }
    uint32_t h[129]; memset(h, 0, sizeof(h));
    for (unsigned c = 0; c < 2; c++) {
        uint8_t m[8]; for (unsigned k = 0; k < 8; k++) m[k] = (uint8_t)(c * 10 + 2 + k);
        if (pc_snap(buf, 16384, m, 0, NULL)) continue;
        for (unsigned j = 0; j < 16384; j++) { int v = (int8_t)buf[j]; h[v < 0 ? -v : v]++; }
    }
    if (!pc_use_bank1()) free(buf);
    uint32_t tot = 0, acc = 0; for (unsigned k = 0; k <= 128; k++) tot += h[k];
    unsigned pk = 128, med = 0; bool have_med = false;
    for (unsigned k = 0; k <= 128; k++) {
        acc += h[k];
        if (!have_med && acc * 2ull >= tot) { med = k; have_med = true; }
        if (acc * 1000ull >= tot * 999ull) { pk = k; break; }
    }
    unsigned peak = pk * 4 + 2;                                  /* LSB of the 10-bit word */
    /* VFM (pc_level_robust): the FM carrier is always there, bursts (Wi-Fi at 2.4 GHz) are not - a burst in the
     * snapshot made the 99.9 % point pick lsb 6 for a 14-90 LSB carrier (137 relocks in 60 s).  Constant envelope:
     * median |x| of one component ~ 0.7 A  ->  peak estimate 2.2 x median (incl. noise margin). */
    if (pc_level_robust) { unsigned pm = (med * 4 + 2) * 22 / 10; if (pm < peak) peak = pm; }
    unsigned lsb = 2;
    while (lsb < 6 && (15u << lsb) < peak * 23u / 10u) lsb++;    /* 7.5 * 2^lsb >= 1.15 * peak */
    *peak_lsb = peak;
    return lsb;
}

/* --------------------------------------------- continuous ring engine */
/* The ring (PE_RING bytes, 6 blocks of PE_BLK) is written by the GDMA without pause.  pe_next() hands out the
 * next complete block in place (no copy); if the consumer fell more than the ring minus one block behind, it
 * jumps to the newest complete block and reports the skipped bytes as gap (exact, counted in bytes = samples).
 * pe_done() checks afterwards that the producer did not overwrite the block while it was being processed. */
#define PE_RING VIDEO_RX_BYTES
#define PE_BLK 8192u
typedef struct {
    uint8_t *ring; unsigned lsb, peak;
    uint32_t cons;                  /* bytes consumed or skipped (32-bit, same wrap as pc_rx.prod) */
    uint64_t cons64; unsigned ri;   /* 64-bit total, ring offset of the next block */
    uint32_t blocks, overruns, late; uint64_t lost; uint32_t maxlag;
    uint64_t work_cyc; int64_t t_start, t_end;
} pe_t;
static pe_t pe_last; static bool pe_have;

static unsigned pc_dccal = 1;     /* PDC: hardware DC correction (dc_cal.h) before every PARLIO run (MANUAL gain only) */
/* During a run the Wi-Fi MAC must not hand received frames to the driver task (it preempts the main task for
 * long enough to overrun the ring on a busy 2.4 GHz channel): promiscuous filter 0 (idea: C5VRX), restored after. */
static wifi_promiscuous_filter_t pe_filter_saved; static bool pe_filter_have;
static void pe_quiet_wifi(bool on) {
    if (on) {
        pe_filter_have = esp_wifi_get_promiscuous_filter(&pe_filter_saved) == ESP_OK;
        wifi_promiscuous_filter_t f = { .filter_mask = 0 };
        (void)esp_wifi_set_promiscuous_filter(&f);
    } else if (pe_filter_have) { (void)esp_wifi_set_promiscuous_filter(&pe_filter_saved); pe_filter_have = false; }
}
static esp_err_t pe_start_mode(pe_t *e, bool cvbs) {
    memset(e, 0, sizeof(*e));
    pe_quiet_wifi(true);
    if (pc_dccal) dc_calibrate();   /* DC eats the 4-bit window: measured 30-43 ADC8 counts at 5 GHz / gain 60 -> < 0.5 */
    e->lsb = pc_lsb >= 0 ? (unsigned)pc_lsb : pc_level(&e->peak);
    if (pc_lsb < 0) { pc_last_lsb = e->lsb; pc_last_peak = e->peak; }
    e->ring = pc_use_bank1() ? PC_BANK1 : heap_caps_aligned_alloc(64, PE_RING, MALLOC_CAP_DMA | MALLOC_CAP_8BIT);
    if (!e->ring) return ESP_ERR_NO_MEM;
    uint8_t m[8]; pc_map_window(m, e->lsb);
    if (cvbs) for (unsigned k = 0; k < 4; k++) { uint8_t t = m[k]; m[k] = m[k+4]; m[k+4] = t; }
    pc_modem_start(0);
    pc_route(m);
    esp_err_t r = pc_open_mode(40000000, PE_RING, cvbs);
    if (!r) r = pc_receive(e->ring, PE_RING, true);
    if (r) { pc_close(); pc_unroute(); pc_modem_stop(); pe_quiet_wifi(false); if (!pc_use_bank1()) free(e->ring); e->ring = NULL; }
    e->t_start = esp_timer_get_time();
    return r;
}
static esp_err_t pe_start(pe_t *e) { return pe_start_mode(e, false); }
/* Next block or NULL (timeout).  *gap = bytes skipped before it, *t16 = time of its first byte in 1/16 us. */
static const uint8_t *pe_next(pe_t *e, uint32_t *gap, int64_t *t16) {
    int64_t lim = esp_timer_get_time() + 100000;
    while ((uint32_t)(pc_rx.prod - e->cons) < PE_BLK) { ring_pump(); if (esp_timer_get_time() > lim) return NULL; }
    uint32_t lag = pc_rx.prod - e->cons; *gap = 0;
    if (lag > e->maxlag) e->maxlag = lag;
    if (lag > PE_RING - PE_BLK) {                       /* lapped: skip to the newest complete block */
        uint32_t skip = (lag / PE_BLK - 1) * PE_BLK;
        e->cons += skip; e->cons64 += skip; e->ri = (e->ri + skip) % PE_RING;
        *gap = skip; e->lost += skip; e->overruns++;
    }
    const uint8_t *x = e->ring + e->ri;
    *t16 = pc_rx.t_first * 16 + ((int64_t)e->cons64 - (int64_t)pc_rx.prod_first) * 2 / 5;   /* 40 bytes per us */
    e->cons += PE_BLK; e->cons64 += PE_BLK; e->ri = (e->ri + PE_BLK) % PE_RING; e->blocks++;
    return x;
}
/* After processing the block from pe_next: was it overwritten meanwhile? */
static void pe_done(pe_t *e) { if ((uint32_t)(pc_rx.prod - (e->cons - PE_BLK)) > PE_RING) e->late++; }
static void pe_stop(pe_t *e) {
    e->t_end = esp_timer_get_time();
    pc_close(); pc_unroute(); pc_modem_stop();
    pe_quiet_wifi(false);
    if (e->ring && !pc_use_bank1()) free(e->ring);
    e->ring = NULL;
    pe_last = *e; pe_have = true;
}

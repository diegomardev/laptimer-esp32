/* SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 ESPsoup contributors / Peter Holzhauser
 *
 * ESP32-C5 register-level capture engine (ESPsoup extension, receive only).
 * Included by c5_opt.h; see docs/espsoup-c5.md.
 *
 * Hardware facts this relies on (measured on ESP32-C5 rev 1.0 boards):
 *  - The RF dump writes 32-bit words (I = bits 0-9, Q = bits 10-19, signed)
 *    into SRAM bank 1 (0x40820000-0x4083ffff) while SRAM_OWNER bits 8-11 = 2.
 *    Owner bit 16 selects the 64 KiB half (0 = 0x40820000, 1 = 0x40830000);
 *    the write address is  half + 4 * (position mod 16384).
 *  - DUMP_MODE bits 0-16 are the live write position.  Counts <= 65535 stop by
 *    themselves (CTRL bit 18 = done); larger counts never complete, i.e. the
 *    writer free-runs until CTRL bit 31 is cleared.
 *  - While the dump owns bank 1, neither the CPU nor the GDMA can read any
 *    part of it (stale words).  A finished dump re-arms within ~4 us, so the
 *    continuous engine (c5_cont.h) copies each block out between two dumps.
 *  - Every access to the "source-15 gate" register 0x600a20b4 stalls the bus
 *    for ~0.82 ms; the vendor adctrig() does a read-modify-write on every
 *    snapshot (the fixed ~1.7 ms overhead of the stock path).  The engine
 *    checks the bit once per boot instead.
 *  - phy_set_rf_freq_offset(xtal, MHz, offset) takes the offset in kHz.
 */
#pragma once
#include "esp_heap_caps.h"

#include <math.h>

#define DUMP_CTRL 0x600a9004u
#define DUMP_MODE 0x600a9008u
#define DUMP_PACK 0x600a9018u
#define DUMP_WORDS ((volatile uint32_t *)0x40820000u)
#define DUMP_BUF ((uint32_t *)0x40820000u)
#define HALF_WORDS 16384u
#define BIG_MAX 32704u            /* 2 x 16384 minus the worst accepted flip lag */
#define FLIP_MARGIN 64u
#define SENTINEL 0xa5a0055au

static bool opt_stock_engine;     /* ENGINE STOCK: vendor adctrig for <=16380 */
static uint32_t opt_seq;
static int64_t opt_last_t0;
static unsigned opt_last_lag, opt_last_p0, opt_last_p1;

/* ---------------------------------------------------------------- engine */
static inline uint32_t dump_pos16(void) { return REG_READ(DUMP_MODE) & 0xffffu; }

static uint32_t arm_prof[8], arm_gate_writes;
#define ARM_STAMP(k) arm_prof[k] = esp_cpu_get_cycle_count()
static void dump_arm(unsigned div, uint32_t count, bool upper, uint32_t *owner_saved) {
    ARM_STAMP(0);
    *owner_saved = REG_READ(SRAM_OWNER_REG);
    REG_WRITE(DUMP_CTRL, 0);
    ARM_STAMP(1);
    REG_WRITE(DUMP_MODE, (REG_READ(DUMP_MODE) & ~0x00e00000u) | ((div & 7u) << 21));
    REG_WRITE(0x600a9c04, 0xffffffffu);              /* dump clocks, as adctrig */
    REG_SET_BIT(0x600a0800, 4);
    ARM_STAMP(2);
    REG_WRITE(DUMP_CTRL, count & 0x1ffffu);
    REG_WRITE(DUMP_PACK, (REG_READ(DUMP_PACK) & ~0x00ffffffu) | 24u | (25u << 6) | (26u << 12) | (27u << 18));
    REG_SET_BIT(DUMP_PACK, 1u << 24);
    ARM_STAMP(3);
    REG_WRITE(SRAM_OWNER_REG, (*owner_saved & ~0x10f00u) | 0x200u | (upper ? 0x10000u : 0));
    ARM_STAMP(4);
    __asm__ volatile("fence rw,rw" ::: "memory"); (void)REG_READ(SRAM_OWNER_REG);
    ARM_STAMP(5);
    /* Source-15 gate at 0x600a20b4. Every access to this register stalls the
     * bus for ~0.82 ms (read) / 1.64 ms (read-modify-write, as in the vendor
     * adctrig) - this is the fixed ~1.7 ms per-snapshot overhead of the stock
     * firmware. The bit was found clear after boot and stays clear, so check
     * it once per boot only. */
    static bool gate_checked;
    if (!gate_checked) { if (REG_READ(0x600a20b4) & 1u) { REG_CLR_BIT(0x600a20b4, 1u); arm_gate_writes++; } gate_checked = true; }
    ARM_STAMP(6);
    REG_WRITE(DUMP_MODE, (REG_READ(DUMP_MODE) & ~0x001e0000u) | (15u << 17));
    ARM_STAMP(7);
}
static inline void dump_go(void) {
    REG_SET_BIT(DUMP_CTRL, 1u << 31);
    REG_SET_BIT(DUMP_CTRL, 1u << 19); REG_CLR_BIT(DUMP_CTRL, 1u << 19);
}
static void dump_halt(uint32_t owner_saved) {
    REG_CLR_BIT(DUMP_CTRL, 1u << 31);
    REG_WRITE(DUMP_CTRL, 0);
    REG_WRITE(SRAM_OWNER_REG, owner_saved);
    __asm__ volatile("fence rw,rw" ::: "memory"); (void)REG_READ(SRAM_OWNER_REG);
}

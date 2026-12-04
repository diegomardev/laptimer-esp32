/* SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 ESPsoup contributors / Peter Holzhauser
 *
 * ESP32-C5 continuous capture engine (ESPsoup extension, receive only),
 * included by c5_opt.h.  The dump runs back to back in 8192-word blocks; the
 * only gap per block is copying it out of the dump bank (see below), 91-96 %
 * of all samples at 4-10 MS/s.  Users: STREAM8/16 (decimated I/Q stream),
 * CSPEC (continuous spectrogram), CPKT (burst catcher), and the on-device
 * demodulators (c5_demod.h).  Every gap is measured and reported exactly.
 * See docs/espsoup-c5.md for the protocol and measurements. */

/* ------------------------------------------------- USB/UART output ring */
#define STREAM_RING 16384u
static uint8_t *st_ring; static unsigned st_ring_size = STREAM_RING;
static volatile unsigned st_head, st_tail;  /* free-running byte counters */
static bool st_isr;                         /* native USB: ISR drains the ring */
static inline unsigned ring_used(void) { return st_head - st_tail; }
static void ring_put(const void *p, unsigned n) {
    unsigned h = st_head, off = h & (st_ring_size - 1), k = n > st_ring_size - off ? st_ring_size - off : n;
    memcpy(st_ring + off, p, k);
    if (n > k) memcpy(st_ring, (const uint8_t *)p + k, n - k);
    __asm__ volatile("fence rw,rw" ::: "memory");
    st_head = h + n;
}
/* Non-blocking: hand ring bytes to the transport (ISR kick or FIFO polling). */
static void IRAM_ATTR ring_pump(void) {
    if (st_isr) { if (ring_used()) burst_serial_ring_kick(); return; }
    while (ring_used()) {
        unsigned t = st_tail & (st_ring_size - 1), k = ring_used();
        if (k > st_ring_size - t) k = st_ring_size - t;
        int s = burst_serial_try_send(st_ring + t, k);
        if (s <= 0) break;
        st_tail += s;
    }
}
/* Queue header + payload as one unit; false (nothing queued) when it does not fit. */
static bool ring_frame(const char *h, unsigned hl, const void *pl, unsigned bytes) {
    if (ring_used() + hl + bytes > st_ring_size) return false;
    ring_put(h, hl); if (bytes) ring_put(pl, bytes);
    ring_pump();
    return true;
}
static bool ring_open_sz(unsigned size) {   /* size: power of two */
    st_ring = heap_caps_malloc(size, MALLOC_CAP_8BIT); st_ring_size = size;
    if (!st_ring) return false;
    st_head = st_tail = 0;
    st_isr = burst_serial_ring_start(st_ring, size, &st_head, &st_tail);
    return true;
}
static bool ring_open(void) { return ring_open_sz(STREAM_RING); }
static void ring_close(void) {
    int64_t lim = esp_timer_get_time() + 3000000;
    while (ring_used() && esp_timer_get_time() < lim) ring_pump();
    if (st_isr) { burst_serial_ring_stop(); st_isr = false; }
    free(st_ring); st_ring = NULL;
}

/* SPDX-License-Identifier: GPL-3.0-only
 * GCC14 DMA adapter for the unchanged ESPsoup/C5VRX D32 discriminator.
 * Identical integer results; only known-aligned buffers take the word-load path.
 */
#pragma once
#include <stdint.h>
#include <string.h>
#include "video_cvbs_dsp.h"
static void __attribute__((noinline)) VFP_ATTR vf_disc_cvbs_aligned(
        const uint8_t *restrict x, unsigned nb, int16_t *restrict v) {
    /* PARLIO blocks start on a 64-byte boundary and advance by 8192.
     * Tell GCC14 what the DMA API guarantees, while keeping memcpy alias-safe. */
    x=__builtin_assume_aligned(x,4);
    for (unsigned b = 0; b < nb; b++, x += 8) {
        // D32 emits paired codes: read one 50 ns value per pair (20 MS/s),
        // rather than summing both copies. Odd-byte centres shift the previous
        // eight-byte boxcar by 12.5 ns; sync and burst are recovered together.
        uint32_t word0, word1;
        memcpy(&word0, x, 4); memcpy(&word1, x + 4, 4);
        const uint32_t lanes = (word0 & 0x3f003f00u) + (word1 & 0x3f003f00u);
        // Sum the two independent byte lanes without carries (each <=126).
        // Bit 23 is zero, so extracting at 23 also applies the factor of two.
        v[b] = (int16_t)((int32_t)((lanes + (lanes << 16)) >> 23) - 202);
    }
}
static inline __attribute__((always_inline)) void vf_disc_cvbs_dma(
        const uint8_t *restrict x,unsigned nb,int16_t *restrict v) {
    if(((uintptr_t)x&3u)==0)vf_disc_cvbs_aligned(x,nb,v);
    else vf_disc_cvbs(x,nb,v);
}

/* SPDX-License-Identifier: GPL-3.0-only
 * USB decoder adaptation for C5VRX's D32 six-bit composite codes.
 * D32 by Twotoz/C5VRX contributors: -6..9 MHz maps to code 0..63.
 * The two high bits carry state. Bytes remain paired at 40 MB/s.
 * This is not IQ and must never go through a phase discriminator again.
 */
#pragma once
#include <string.h>
static void __attribute__((noinline)) VFP_ATTR vf_disc_cvbs(
        const uint8_t *restrict x, unsigned nb, int16_t *restrict v) {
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
static inline __attribute__((always_inline)) void video_color_acc_unit(
        const uint8_t *restrict x,unsigned g,int32_t *restrict acc,const unsigned P) {
    for(unsigned m=0;m<P;m++)acc[m]=0;
    for(unsigned j=0;j<g;j++,x+=P){
#pragma GCC unroll 16
        for(unsigned m=0;m<P;m++)acc[m]+=x[m]&63u;
    }
}
static void __attribute__((noinline)) VFP_ATTR vc_acc_cvbs(
        const uint8_t *restrict x, unsigned g, int32_t *restrict acc,
        unsigned P, unsigned S) {
    if (S==1 && P==9) { video_color_acc_unit(x,g,acc,9); return; }
    if (S==1 && P==11) { video_color_acc_unit(x,g,acc,11); return; }
    for (unsigned m = 0; m < P; m++) acc[m] = 0;
    for (unsigned j = 0; j < g; j++, x += P * S) {
        for (unsigned m = 0; m < P; m++) acc[m] += x[m * S] & 63u;
    }
    // Keep exact integer codes here. Scaling every bucket used P divisions
    // per mixer group and rounded before removing DC. The linear scale is
    // folded into gc once per line instead (video_cvbs_gain below).
}
static inline unsigned video_cvbs_gain(unsigned std, unsigned step) {
    return (std == 2 ? 4320u : 4447u) * step;
}
// Phase of the MEAN discrete group, after whole subcarrier turns fold out.
// Using the unwrapped P*increment introduces a false half-turn when a group
// has an even number of samples and an odd number of nominal carrier turns.
static inline uint32_t video_color_group_phase(unsigned g,unsigned P,uint32_t incs) {
    return (uint32_t)((int64_t)(g-1)*(int32_t)(P*incs)/2);
}

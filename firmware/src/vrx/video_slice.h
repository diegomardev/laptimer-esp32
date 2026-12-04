/* SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 ESPsoup contributors / Peter Holzhauser
 * Area slicer from the pinned ESPsoup demod_dsp.h. Modification: exact 256
 * pixel pointer/carry path and noinline to retain its IRAM placement.
 */
#pragma once
static void __attribute__((noinline)) VFP_ATTR vf_slice(const vf_t *s, unsigned nb, int64_t a0l, int64_t L, uint8_t *o) {   /* IRAM on the device (hot with colour on) */
    (void)nb; const int16_t *v = s->bins; const unsigned px = s->px;    /* v[nb] = 0 (padding, set by vf_block) */
    const int32_t a0 = (int32_t)a0l, step = (int32_t)L / (int32_t)px;   /* Q16 bins, < 2^29: 32 bit is exact */
    int32_t den = s->blank16 - s->tip16; if (den < 16) den = 16;
    int32_t wq8 = step >> 8; if (wq8 < 1) wq8 = 1;
    /* 32-bit pixel mapping: r = pol*dU - (blanking level over one pixel), clamped so that
     * byte = 64 + K*r (K in Q22) stays inside 0..255 without a second clamp.  No 64-bit
     * division (ROM __divdi3 is slow): a = wq8*den < 2^27, K = floor(2^32 / a) exactly. */
    const uint32_t a = (uint32_t)wq8 * (uint32_t)den;
    const int32_t bq = s->blank16 * wq8 / 16;
    const int32_t K = (int32_t)(0xffffffffu / a + ((0u - a) % a == 0));
    const int32_t lo = -(int32_t)(a / 16), hi = (int32_t)(191 * (a / 1024) + (191 * (a % 1024)) / 1024);
    const int32_t sm = s->pol > 0 ? 0 : -1;                             /* (d ^ sm) - sm = pol * d */
    if (px == 256 && !(step & 255) && step >= 65536 && step < 131072) {
        // Exact area integration, with the current bin carried to the next
        // pixel. Every pixel crosses one boundary, occasionally two. Avoid
        // reloading the same bin and rebuilding an indexed loop each time.
        const int16_t *p = v + (a0 >> 16);
        int32_t cur=*p, frac=(a0 >> 8)&255, acc=0, Up=frac*cur;
        for(unsigned pixel=0;pixel<256;pixel++){
            frac += wq8; acc += cur; ++p; frac -= 256;
            if(frac>=256){acc+=*p++;frac-=256;}
            cur=*p;
            int32_t U=acc*256+frac*cur;
            int32_t r=(((U-Up)^sm)-sm)-bq;Up=U;
            r=r<lo?lo:r;r=r>hi?hi:r;
            o[pixel]=(uint8_t)(64+((K*r+(1<<21))>>22));
        }
        return;
    }
    unsigned jb = (unsigned)(a0 >> 16); int32_t acc = 0;
    int32_t Up = ((a0 >> 8) & 255) * v[jb], x = a0;
    for (unsigned p = 0; p < px; p++) {
        x += step;
        unsigned fl = (unsigned)(x >> 16);
        while (jb < fl) acc += v[jb++];
        int32_t U = acc * 256 + ((x >> 8) & 255) * v[fl];
        int32_t r = (((U - Up) ^ sm) - sm) - bq; Up = U;
        r = r < lo ? lo : r; r = r > hi ? hi : r;
        o[p] = (uint8_t)(64 + ((K * r + (1 << 21)) >> 22));
    }
}

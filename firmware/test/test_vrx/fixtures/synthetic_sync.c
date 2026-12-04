/* SPDX-License-Identifier: GPL-3.0-only
 * Synthetic paired D32 PAL/NTSC horizontal sync, no RF/vertical sync/burst.
 * Exercises the production acquisition/discriminator and 0.3.6 memory layout.
 */
#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include "demod_dsp.h"
#include "video_memory.h"
static uint8_t scratch[VIDEO_SCRATCH_BYTES] __attribute__((aligned(16))),raw[8192];
int main(void) {
 for(unsigned standard=1;standard<=2;standard++)
 for(unsigned px=64;px<=256;px*=2)
 for(unsigned phase=0;phase<=320;phase+=64){
  memset(scratch,0,sizeof(scratch));size_t used=0;
  vf_t s={.fin=20000000,.D=2,.px=px};assert(vf_init(&s));s.src=2;
  uint8_t *tab=video_scratch_take(scratch,&used,256);
  uint8_t *out=video_scratch_take(scratch,&used,VIDEO_OUTPUT_LINES*(VF_REC+px));
  (void)video_scratch_take(scratch,&used,VIDEO_OUTPUT_LINES*(VC_REC+32));
  s.bins=video_scratch_take(scratch,&used,(VFP_KEEP+8192/8+4)*sizeof(int16_t));
  s.runs=video_scratch_take(scratch,&used,384*sizeof(vf_run_t));
  s.maxruns=384;assert(s.runs);memcpy(tab,vf_ptab,256);s.tab=tab;
  for(unsigned block=0;block<80;block++){
   unsigned at=block*8192;
   for(unsigned j=0;j<8192;j++){
    // 20 MS/s, exact PAL 64 us or NTSC 572/9 us; paired 40 MB/s.
    unsigned position=((((at+j)/2)+phase)*9)%(standard==1?11520:11440);
    unsigned code=position<846?8:position<1890||position>=11340?22:44;
    raw[j]=code|((j&3)<<6);
   }
   unsigned lines=vf_block_p8(&s,raw,8192,0,(int64_t)at*2/5,out,VIDEO_OUTPUT_LINES);
   assert(lines<=VIDEO_OUTPUT_LINES);
  }
  assert(s.lines>200&&s.std==(int)standard&&s.locked&&s.l_out>200);
  // Horizontal sync alone must not invent a vertically locked picture.
  assert(!s.vlocked&&!video_picture.complete);
 }
 // Constant input cannot be mistaken for horizontal sync.
 vf_t s={.fin=20000000,.D=2,.px=128};assert(vf_init(&s));s.src=2;
 static int16_t bins[VFP_KEEP+8192/8+4];static vf_run_t runs[384];
 s.bins=bins;s.runs=runs;s.maxruns=384;s.tab=vf_ptab;
 memset(raw,22,sizeof(raw));
 for(unsigned b=0;b<80;b++)assert(!vf_block_p8(&s,raw,sizeof(raw),0,b*8192ll*2/5,scratch,6));
 assert(!s.lines&&!s.locked&&!s.std);
 return 0;
}

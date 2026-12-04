"""Production D32 discriminator: aligned DMA and unaligned fallback, no overread."""
from pathlib import Path
import shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]

@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class D32Alignment(unittest.TestCase):
 def test_random_d32_codes_all_alignments_with_undefined_behavior_checks_and_guards(self):
  source=r'''
#define _GNU_SOURCE
#include <assert.h>
#include <stdint.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <unistd.h>
#define VFP_ATTR
#include "video_cvbs_dsp.h"
#include "video_cvbs_dma.h"
static uint32_t seed=0x491c35e1u;
static uint8_t random_byte(void){seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;return (uint8_t)seed;}
static int16_t oracle(const uint8_t *p){
 return (int16_t)(2*((p[1]&63)+(p[3]&63)+(p[5]&63)+(p[7]&63))-202);
}
static void check(const uint8_t *data,unsigned bins,int16_t *out){
 vf_disc_cvbs_dma(data,bins,out);
 for(unsigned b=0;b<bins;b++)assert(out[b]==oracle(data+8*b));
}
int main(void){
 static uint8_t raw[8192+16] __attribute__((aligned(64)));
 static int16_t output[1024+8] __attribute__((aligned(64)));
 const unsigned lengths[]={0,1,2,3,7,31,255,1024};
 for(unsigned offset=0;offset<4;offset++)for(unsigned repeat=0;repeat<256;repeat++){
  for(unsigned j=0;j<sizeof(raw);j++)raw[j]=random_byte();
  for(unsigned n=0;n<sizeof(lengths)/sizeof(lengths[0]);n++){
   unsigned count=lengths[n];
   for(unsigned j=0;j<sizeof(output)/sizeof(output[0]);j++)output[j]=0x5a5a;
   check(raw+offset,count,output+1);
   assert(output[0]==0x5a5a);
   for(unsigned j=count+1;j<sizeof(output)/sizeof(output[0]);j++)assert(output[j]==0x5a5a);
  }
 }
 // State bits must never affect luminance; cover every six-bit value exactly.
 for(unsigned offset=0;offset<4;offset++)for(unsigned code=0;code<64;code++){
  for(unsigned j=0;j<8192;j++)raw[offset+j]=(uint8_t)(code|((j&3)<<6));
  vf_disc_cvbs_dma(raw+offset,1024,output);
  for(unsigned j=0;j<1024;j++)assert(output[j]==(int16_t)(8*code-202));
 }
 const size_t page=(size_t)sysconf(_SC_PAGESIZE);assert(page>=4096);
 // Both sides are guarded. At offset zero the final readable input byte is
 // exactly the last source byte. Unaligned cases leave only 1..3 readable
 // padding bytes, so an extra 32-bit read still crosses the guard page.
 uint8_t *in=mmap(NULL,page*5,PROT_NONE,MAP_PRIVATE|MAP_ANONYMOUS,-1,0);
 uint8_t *dst=mmap(NULL,page*3,PROT_NONE,MAP_PRIVATE|MAP_ANONYMOUS,-1,0);
 assert(in!=MAP_FAILED&&dst!=MAP_FAILED);
 assert(!mprotect(in+page,page*3,PROT_READ|PROT_WRITE));
 assert(!mprotect(dst+page,page,PROT_READ|PROT_WRITE));
 for(unsigned offset=0;offset<4;offset++)for(unsigned n=1;n<sizeof(lengths)/sizeof(lengths[0]);n++){
  unsigned count=lengths[n];size_t pad=(4-offset)&3;
  uint8_t *data=in+page*4-8*count-pad;
  assert(((uintptr_t)data&3)==offset);
  for(unsigned j=0;j<count*8;j++)data[j]=random_byte();
  int16_t *out=(int16_t *)(dst+page*2-count*sizeof(int16_t));
  check(data,count,out);
 }
 // Empty input cannot touch either protected pointer, in any input alignment.
 for(unsigned offset=0;offset<4;offset++)vf_disc_cvbs_dma(in+offset,0,(int16_t *)dst);
 assert(!munmap(in,page*5));assert(!munmap(dst,page*3));
 return 0;
}
'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'alignment.c').write_text(source)
   subprocess.run(['cc','-std=gnu11','-O2','-Wall','-Werror','-Wno-unused-function',
    '-fsanitize=undefined','-fno-sanitize-recover=all','-I'+str(ROOT/'src/vrx'),
    str(p/'alignment.c'),'-o',str(p/'alignment')],check=True)
   subprocess.run([str(p/'alignment')],check=True)

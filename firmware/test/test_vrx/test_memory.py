"""VRX reserved-bank bounds and scanner table recovery, without ESP hardware."""
from pathlib import Path
import re, shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]

@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class VideoMemory(unittest.TestCase):
 def run_c(self,source):
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'t.c').write_text(source)
   subprocess.run(['cc','-std=gnu11','-O2','-Wall','-Werror','-I'+str(ROOT/'src/vrx'),'-I'+str(ROOT/'test/test_vrx/fixtures'),str(p/'t.c'),'-lm','-o',str(p/'t')],check=True)
   subprocess.run([str(p/'t')],check=True)

 def test_standalone_rx_layout_all_resolutions_fit_without_heap_or_dma_overlap(self):
  dsp=(ROOT/'src/vrx/demod_dsp.h').read_text()
  constants='\n'.join(re.search(r'^#define '+name+r'[^\n]*',dsp,re.M)[0] for name in ['VF_REC','VC_REC','VFP_KEEP'])
  run_type=re.search(r'typedef struct \{ int32_t e8; int32_t len; \} vf_run_t;',dsp)[0]
  self.run_c(r'''
#include <assert.h>
#include <stdint.h>
#include <string.h>
#include "video_memory.h"
'''+constants+'\n'+run_type+r'''
static uint8_t bank[0x20000] __attribute__((aligned(16)));
int main(void){
 assert(VIDEO_RX_OFFSET==0&&VIDEO_RX_BYTES==57344&&VIDEO_OUTPUT_LINES==24);
 assert(VIDEO_RX_OFFSET+VIDEO_RX_BYTES<=VIDEO_PICTURE_OFFSET);
 for(unsigned width=64;width<=256;width*=2)for(unsigned color=0;color<=16;color+=16){
  memset(bank,0xa5,sizeof(bank));memset(bank+VIDEO_RX_OFFSET,0x44,VIDEO_RX_BYTES);size_t used=0;
  uint8_t *base=bank+VIDEO_SCRATCH_OFFSET;
  size_t sizes[]={256,VIDEO_OUTPUT_LINES*(VF_REC+width),color?VIDEO_OUTPUT_LINES*(VC_REC+2*color):0,(VFP_KEEP+8192/8+4)*sizeof(int16_t),384*sizeof(vf_run_t)};
  for(unsigned j=0;j<5;j++)if(sizes[j]){
   void *ptr=video_scratch_take(base,&used,sizes[j]);assert(ptr);
   assert(((uintptr_t)ptr&15)==0);memset(ptr,0x33,sizes[j]);
  }
  assert(used<=VIDEO_SCRATCH_BYTES);
  size_t bytes=video_picture_bytes(width,color);assert(bytes==144*(width+color));
  memset(bank+VIDEO_PICTURE_OFFSET,0x77,bytes);
  for(unsigned j=VIDEO_RX_OFFSET;j<VIDEO_RX_OFFSET+VIDEO_RX_BYTES;j++)assert(bank[j]==0x44);
  for(unsigned j=VIDEO_RX_OFFSET+VIDEO_RX_BYTES;j<VIDEO_PICTURE_OFFSET;j++)assert(bank[j]==0xa5);
  for(unsigned j=VIDEO_PICTURE_OFFSET+bytes;j<VIDEO_SCRATCH_OFFSET;j++)assert(bank[j]==0xa5);
  // Repeated startup can reuse exactly the same memory; no fragmentation.
  for(unsigned cycle=0;cycle<1000;cycle++){used=0;assert(video_scratch_take(base,&used,VIDEO_SCRATCH_BYTES)==base);assert(!video_scratch_take(base,&used,1));assert(used==VIDEO_SCRATCH_BYTES);}
 }
 assert(video_picture_bytes(256,16)==39168);
 assert(!video_picture_bytes(256,64));assert(!video_picture_bytes(100,16));
 size_t used=0;assert(!video_scratch_take(bank,&used,SIZE_MAX));assert(used==0);
 return 0;
}
''')

 def test_borrowed_fft_tables_restored_without_heap_churn(self):
  psd=(ROOT/'src/dsp/psd.c').read_text()
  restore=psd[psd.index('void psd_restore_rf_region(void) {'):psd.index('static void window_setup(')]
  self.run_c(r'''
#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#define ESP_OK 0
#define ESP_ERR_DSP_INVALID_LENGTH 1
typedef int esp_err_t;
static bool dsp_is_power_of_two(int n){return n>0&&!(n&(n-1));}
#include "esp_dsp_twiddles.h"
static float bank[0x10000/4],before[0x10000/4];
static uint8_t *region;
static bool loaded_r4,loaded_r2;
static float *dsps_fft4r_w_table_fc32=bank,*dsps_fft_w_table_fc32=bank+24*1024/4;
static int dsps_fft4r_w_table_size=2048,dsps_fft_w_table_size=1024;
static unsigned window_n;
'''+restore+r'''
static unsigned reversed(unsigned n){unsigned out=0;for(unsigned i=0;i<9;i++){out=(out<<1)|(n&1);n>>=1;}return out;}
int main(void){
 region=(uint8_t*)bank;loaded_r4=loaded_r2=true;
 for(unsigned i=0;i<2048;i++){
  double angle=2*M_PI*i/2048;
  before[2*i]=cos(angle);before[2*i+1]=sin(angle);
 }
 // Independent index-based oracle for the radix-2 permuted table.
 for(unsigned i=0;i<512;i++){
  double angle=2*M_PI*reversed(i)/1024;
  before[24*1024/4+2*i]=cos(angle);before[24*1024/4+2*i+1]=sin(angle);
 }
 for(unsigned cycle=0;cycle<100;cycle++){
  memset(bank,0x55,sizeof(bank));window_n=1024;psd_restore_rf_region();assert(window_n==0);
  for(unsigned j=0;j<4096;j++)assert(fabsf(bank[j]-before[j])<1e-6f);
  for(unsigned j=24*1024/4;j<28*1024/4;j++)assert(fabsf(bank[j]-before[j])<1e-6f);
  // The cache after the borrowed area remains byte-identical.
  const uint8_t *bytes=(uint8_t*)bank;
  for(unsigned j=0xa000;j<0x10000;j++)assert(bytes[j]==0x55);
 }
 loaded_r4=loaded_r2=false;bank[0]=123;window_n=42;psd_restore_rf_region();assert(bank[0]==123&&window_n==0);
 region=NULL;window_n=42;psd_restore_rf_region();assert(window_n==42);
 return 0;
}
''')

 def test_overwritten_gain_cache_is_invalidated_before_timing_reuses_it(self):
  radio=(ROOT/'src/radio/c5/radio_c5.c').read_text()
  start=radio.index('static void invalidate_gain_cache(void) {')
  end=radio.index('\n}',start)+2
  reset=radio[start:end]
  self.run_c(r'''
#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#define GAIN_SLOTS 8u
typedef struct {uint16_t mhz;uint32_t gen,used,w0[84],w1[84];uint8_t w2[84],agc_max[3];} gain_slot_t;
static gain_slot_t slots[GAIN_SLOTS],*gain_slots=slots,*gain_rec;
static unsigned gain_rec_n,gain_clock,gain_mhz,gain_gen;
static bool gain_rec_ok;
'''+reset+r'''
int main(void){
 for(unsigned cycle=0;cycle<1000;cycle++){
  memset(slots,0x55,sizeof(slots));gain_rec=slots;gain_rec_n=84;gain_rec_ok=true;gain_clock=gain_mhz=gain_gen=123;
  invalidate_gain_cache();
  const uint8_t *bytes=(uint8_t*)slots;for(unsigned j=0;j<sizeof(slots);j++)assert(bytes[j]==0);
  assert(!gain_rec&&!gain_rec_n&&!gain_rec_ok&&!gain_clock&&!gain_mhz&&!gain_gen);
 }
 gain_slots=NULL;invalidate_gain_cache();return 0;
}
''')

"""Production DSP allocator: DMA heap preference, bounded RF fallback and cleanup."""
from pathlib import Path
import re, shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]
@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class HotAlloc(unittest.TestCase):
 def test_heap_first_mixed_fallback_and_1000_failed_start_cleanups(self):
  source=(ROOT/'src/vrx/vrx.c').read_text()
  layout=re.search(r'typedef struct \{\n    size_t dma_bytes,rf_bytes;.*?\} dm_layout_t;',source,re.S)[0]
  helpers=source[source.index('static size_t dm_used;'):source.index('static uint8_t *video_frame_buffer')]
  code=r'''#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <inttypes.h>
#include "video_memory.h"
static uint8_t rf[0x20000] __attribute__((aligned(64)));
#undef VIDEO_RF_BASE
#define VIDEO_RF_BASE ((uintptr_t)rf)
#define MALLOC_CAP_DMA 1u
#define MALLOC_CAP_8BIT 2u
static void *live[16];static unsigned live_n,calls,frees,mode;
static void *heap_caps_malloc(size_t size,unsigned caps){
 assert(caps==(MALLOC_CAP_DMA|MALLOC_CAP_8BIT));unsigned call=calls++;
 if(mode==1||(mode==2&&(call&1)))return NULL;
 void *out=malloc(size);assert(out&&live_n<16);live[live_n++]=out;return out;
}
static void tracked_free(void *ptr){
 assert(ptr);assert(!((uintptr_t)ptr>=VIDEO_RF_BASE&&(uintptr_t)ptr<VIDEO_RF_BASE+sizeof(rf)));
 unsigned i=0;while(i<live_n&&live[i]!=ptr)i++;assert(i<live_n);
 live[i]=live[--live_n];frees++;free(ptr);
}
'''+layout+r'''
static dm_layout_t memory;
#define dm_layout memory
#define free tracked_free
'''+helpers+r'''
#undef free
int main(void){
 const size_t sizes[]={256,24*(8+128),24*(10+32),(340+8192/8+4)*sizeof(int16_t),384*8};
 for(unsigned cycle=0;cycle<1000;cycle++)for(unsigned scenario=0;scenario<3;scenario++){
  mode=scenario;assert(!live_n);calls=frees=0;dm_release();
  assert(!dm_used&&!memory.dma_bytes&&!memory.rf_bytes&&!memory.tab&&!memory.bins);
  void *items[5];size_t dma=0,rf_bytes=0;
  for(unsigned i=0;i<5;i++){
   items[i]=dm_fast_alloc(sizes[i]);assert(items[i]);
   if(mode==1||(mode==2&&(i&1))){assert(dm_is_rf_pointer(items[i]));rf_bytes+=(sizes[i]+15)&~(size_t)15;}
   else{assert(!dm_is_rf_pointer(items[i]));dma+=sizes[i];}
  }
  assert(calls==5&&memory.dma_bytes==dma&&memory.rf_bytes==rf_bytes&&dm_used==rf_bytes);
  memory.tab=(uintptr_t)items[0];memory.out=(uintptr_t)items[1];memory.cout=(uintptr_t)items[2];memory.bins=(uintptr_t)items[3];memory.runs=(uintptr_t)items[4];
  char report[192];dm_memory_report(report,sizeof(report));assert(strstr(report,"hot_dma ")&&strstr(report,"hot_bins "));
  // Same cleanup is valid after success and any later PARLIO/ring startup error.
  for(unsigned i=0;i<5;i++)dm_fast_free(items[i]);
  dm_fast_free(NULL);assert(!live_n);assert(frees==(mode==0?5:mode==1?0:3));
  // Diagnostic allocation totals/addresses survive cleanup until next attempt.
  assert(memory.tab==(uintptr_t)items[0]&&memory.dma_bytes==dma&&memory.rf_bytes==rf_bytes);
  dm_release();assert(!dm_used&&!memory.dma_bytes&&!memory.rf_bytes&&!memory.tab&&!memory.runs);
  // RF fallback exhaustion must return NULL and must never be passed to free.
  mode=1;calls=frees=0;void *first=dm_fast_alloc(VIDEO_SCRATCH_BYTES-16);assert(first);
  assert(!dm_fast_alloc(64));dm_fast_free(first);dm_fast_free(NULL);assert(!live_n&&!frees);
  dm_release();assert(!dm_fast_alloc(SIZE_MAX));assert(!live_n&&!dm_used&&!memory.rf_bytes);
  dm_release();
 }
 // Repeat a mixed allocation/failed-start cycle with every partially allocated prefix.
 for(unsigned cycle=0;cycle<1000;cycle++)for(unsigned failed_at=0;failed_at<5;failed_at++){
  mode=2;calls=frees=0;dm_release();void *items[5]={0};
  for(unsigned i=0;i<failed_at;i++)items[i]=dm_fast_alloc(sizes[i]);
  // Force the next allocation to fail in both allocators, preserving earlier buffers.
  mode=1;dm_used=VIDEO_SCRATCH_BYTES;
  items[failed_at]=dm_fast_alloc(256);assert(!items[failed_at]);
  for(unsigned i=0;i<5;i++)dm_fast_free(items[i]);assert(!live_n);
  dm_release();assert(!dm_used&&!memory.dma_bytes&&!memory.rf_bytes);
 }
 assert(!dm_is_rf_pointer(NULL));assert(!dm_is_rf_pointer((void *)(VIDEO_RF_BASE-1)));
 assert(dm_is_rf_pointer((void *)VIDEO_RF_BASE));assert(dm_is_rf_pointer((void *)(VIDEO_RF_BASE+sizeof(rf)-1)));
 assert(!dm_is_rf_pointer((void *)(VIDEO_RF_BASE+sizeof(rf))));
 memory=(dm_layout_t){.dma_bytes=SIZE_MAX,.rf_bytes=SIZE_MAX,.tab=UINTPTR_MAX,.out=UINTPTR_MAX,.cout=UINTPTR_MAX,.bins=UINTPTR_MAX,.runs=UINTPTR_MAX};
 char report[192];dm_memory_report(report,sizeof(report));assert(strlen(report)<sizeof(report)-1);
 return 0;
}'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'alloc.c').write_text(code)
   subprocess.run(['cc','-std=c11','-O2','-Wall','-Werror','-Wno-misleading-indentation','-fsanitize=undefined','-I'+str(ROOT/'src/vrx'),str(p/'alloc.c'),'-o',str(p/'alloc')],check=True)
   subprocess.run([str(p/'alloc')],check=True)

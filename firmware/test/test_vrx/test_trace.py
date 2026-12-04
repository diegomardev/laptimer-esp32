"""Bounded production run history, raw code sampling and exact stop attribution."""
from pathlib import Path
import shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]
@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class RunTrace(unittest.TestCase):
 def test_history_sampling_limits_stop_input_and_wire_line(self):
  source=r'''#include <assert.h>
#include "video_run_trace.h"
int main(void){
 video_run_history_t history={0};char report[700];
 video_run_report(&history,0,report,sizeof(report));assert(!strcmp(report,"VRUN 0 none\n"));
 static uint8_t raw[8192];
 for(unsigned run=1;run<=1000;run++){
  video_run_trace_t *r=video_run_begin(&history);assert(r->id==run);
  for(unsigned j=0;j<sizeof(raw);j++)raw[j]=((j/2)%64)|((j%4)<<6);
  for(unsigned j=0;j<1000;j++)video_run_observe(r,raw,sizeof(raw));
  assert(r->sampled==64&&r->min==16&&r->max==47);
  assert(r->equal[0]==r->pairs[0]&&r->equal[1]==0);
  assert(!video_run_command(r,"")&&!r->command[0]);
  assert(video_run_command(r,"STOP")&&!strcmp(r->command,"STOP"));
  video_run_report(&history,0,report,sizeof(report));
  assert(strstr(report,"command_hex 53544f50")&&strlen(report)<sizeof(report)-1);
  assert(strstr(report,"codes 32")&&strchr(report,'\n')==report+strlen(report)-1);
  unsigned saved=0;for(unsigned i=0;i<VIDEO_TRACE_RUNS;i++){
   const video_run_trace_t *past=video_run_get(&history,i);
   if(past){assert(past->id==run-i);saved++;}
  }assert(saved==(run<4?run:4));assert(!video_run_get(&history,4));
 }
 video_run_trace_t *r=video_run_begin(&history);
 memset(raw,0xff,sizeof(raw));video_run_observe(r,raw,sizeof(raw));
 assert(r->codes==(UINT64_C(1)<<63)&&r->min==63&&r->max==63);
 assert(video_run_command(r,"123456789012345678901234567890"));assert(strlen(r->command)==23);
 return 0;
}'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'trace.c').write_text(source)
   subprocess.run(['cc','-std=c11','-O2','-Wall','-Werror','-I'+str(ROOT/'src/vrx'),str(p/'trace.c'),'-o',str(p/'trace')],check=True)
   subprocess.run([str(p/'trace')],check=True)

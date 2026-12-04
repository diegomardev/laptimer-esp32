"""Production VFS formatter: independent JSON oracle and bounded failure output."""
from pathlib import Path
import json, shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]

@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class StreamStatistics(unittest.TestCase):
 def test_default_maximum_values_and_all_truncation_boundaries(self):
  source=r'''
#include <assert.h>
#include <stdint.h>
#include <string.h>
#include "video_stream_stats.h"
static void check(const video_stream_stats_t *s){
 char full[512];assert(video_stream_stats_format(full,sizeof(full),s));
 size_t length=strlen(full);assert(length<sizeof(full)-1);
 assert(full[length-1]=='\n'&&strchr(full,'\n')==full+length-1);
 fputs(full,stdout);
 for(size_t capacity=0;capacity<=length+2;capacity++){
  char arena[514];memset(arena,0x7d,sizeof(arena));char *out=arena+1;
  bool fits=video_stream_stats_format(out,capacity,s);
  assert(arena[0]==0x7d&&out[capacity]==0x7d);
  assert(fits==(capacity>length));
  if(fits)assert(!strcmp(out,full));
  else assert(out[0]==(capacity?'\0':0x7d));
 }
}
int main(void){
 video_stream_stats_t s={0};check(&s);
 s=(video_stream_stats_t){
  .elapsed_ms=UINT32_MAX,.blocks=UINT32_MAX,.lines=UINT32_MAX,
  .vsyncs=UINT32_MAX,.frames=UINT32_MAX,.dropped=UINT32_MAX,
  .ny=UINT32_MAX,.height=UINT32_MAX,.nc=UINT32_MAX,
  .lost=UINT64_MAX,.late=UINT32_MAX,.status=15};check(&s);
 char out[512];memset(out,'x',sizeof(out));
 assert(!video_stream_stats_format(NULL,sizeof(out),&s));
 assert(!video_stream_stats_format(out,0,&s)&&out[0]=='x');
 assert(!video_stream_stats_format(out,sizeof(out),NULL)&&!out[0]);
 for(uint32_t status=16;status<32;status++){
  s.status=status;out[0]='x';
  assert(!video_stream_stats_format(out,sizeof(out),&s)&&!out[0]);
 }
 return 0;
}
'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'stats.c').write_text(source)
   subprocess.run(['cc','-std=c11','-O2','-Wall','-Werror','-I'+str(ROOT/'src/vrx'),str(p/'stats.c'),'-o',str(p/'stats')],check=True)
   lines=subprocess.check_output([str(p/'stats')],text=True).splitlines()
  self.assertEqual(len(lines),2)
  names=['elapsed_ms','blocks','lines','vsyncs','frames','dropped','ny','height','nc','lost','late','status']
  expected=[dict.fromkeys(names,0),{name:(2**64-1 if name=='lost' else 15 if name=='status' else 2**32-1) for name in names}]
  for line,want in zip(lines,expected):
   self.assertTrue(line.startswith('VFS '))
   self.assertEqual(json.loads(line[4:]),want)
   self.assertLess(len(line)+1,512)

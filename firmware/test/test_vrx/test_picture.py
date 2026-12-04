from pathlib import Path
import shutil,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[2]
@unittest.skipUnless(shutil.which('cc'),'C compiler needed')
class CompletePictures(unittest.TestCase):
 def test_no_mixed_fields_no_partial_frames_no_pending_buffer_mutation(self):
  source=r'''
#include <assert.h>
#include <stdint.h>
#include <string.h>
#define VF_F_VLOCK 8u
#define VF_F_VBI 4u
#define VF_F_FIELD2 2u
typedef struct {int std;unsigned lineno,fieldcnt,px;} vf_t;
#include "video_frames.h"
static uint8_t bytes[144*(256+32)],pixels[256],color[74];
static void line(vf_t *s,unsigned row,unsigned value,int skip){
 s->lineno=(s->std==2?22:23)+row;
 video_picture_line(s,8,100+row);
 memset(pixels,value,sizeof(pixels));
 if(!skip)video_picture_luma(s,8,pixels);
 int col,pre;video_picture_color_select(s,8,&col,&pre);
 if(col){memset(color,value,sizeof(color));color[3]=32;video_picture_chroma(s,8,color);}
}
int main(void){
 video_frame_mode=true;video_picture.data=bytes;video_picture.segments=32;
 vf_t s={.std=2,.px=256,.fieldcnt=1};
 for(unsigned row=0;row<240;row++)line(&s,row,10,0);
 assert(video_picture.pending&&video_picture.ny==120&&video_picture.nc==30);
 for(unsigned i=0;i<120*(256+32);i++)assert(bytes[i]==10);
 // The immutable completed picture cannot be modified while USB sends it.
 s.fieldcnt=2;for(unsigned row=0;row<240;row++)line(&s,row,200,0);
 for(unsigned i=0;i<120*(256+32);i++)assert(bytes[i]==10);
 video_picture.pending=false;
 // A missing row prevents completion. The next field cannot fill its hole.
 s.fieldcnt=3;for(unsigned row=0;row<240;row++)line(&s,row,20,row==40);
 assert(!video_picture.pending&&video_picture.ny==119);
 s.fieldcnt=4;for(unsigned row=0;row<240;row++)line(&s,row,30,0);
 assert(video_picture.pending&&video_picture.dropped==1);
 for(unsigned i=0;i<120*(256+32);i++)assert(bytes[i]==30);
 // Explicit capture gaps abort; a later partial field cannot restart mid-image.
 video_picture.pending=false;s.fieldcnt=5;
 for(unsigned row=0;row<80;row++)line(&s,row,40,0);
 video_picture_abort();for(unsigned row=80;row<240;row++)line(&s,row,40,0);
 assert(!video_picture.pending);
 // A missing V-sync may leave fieldcnt unchanged. A row wrap must still
 // discard the incomplete old scan instead of filling its holes later.
 s.fieldcnt=6;
 for(unsigned row=0;row<240;row++)line(&s,row,60,row==40);
 assert(!video_picture.pending);
 for(unsigned row=0;row<240;row++)line(&s,row,70,0);
 assert(video_picture.pending);
 for(unsigned i=0;i<120*(256+32);i++)assert(bytes[i]==70);
 video_picture.pending=false;s.fieldcnt=7;
 line(&s,0,80,0);s.lineno=23;
 video_picture_line(&s,8,100+18001u*16u);
 assert(!video_picture.active&&!video_picture.pending);
 // PAL, mono, and field counter rollover stay bounded and coherent.
 s.std=1;s.px=128;s.fieldcnt=0;video_picture.segments=0;
 for(unsigned row=0;row<288;row++)line(&s,row,50,0);
 assert(video_picture.pending&&video_picture.height==144&&video_picture.bytes==144*128);
 return 0;
}
'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'t.c').write_text(source)
   subprocess.run(['cc','-O2','-Wall','-Werror','-I'+str(ROOT/'src/vrx'),str(p/'t.c'),'-o',str(p/'t')],check=True)
   subprocess.run([str(p/'t')],check=True)

 def test_complete_usb_packet_is_queued_in_bounded_chunks(self):
  source=r'''
#include <assert.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>
#include <stdio.h>
#include <inttypes.h>
#define VF_F_VLOCK 8u
#define VF_F_VBI 4u
#define VF_F_FIELD2 2u
typedef struct {int std;unsigned lineno,fieldcnt,px;} vf_t;
#include "video_frames.h"
static unsigned st_ring_size=16384,used=16384,wire_n,crc_calls,max_put;
static bool draining;
static uint8_t wire[65536];
static unsigned ring_used(void){return used;}
static void ring_put(const void *p,unsigned n){assert(used+n<=st_ring_size);memcpy(wire+wire_n,p,n);wire_n+=n;used+=n;if(n>max_put)max_put=n;}
static void ring_pump(void){if(draining)used=0;}
static uint32_t esp_rom_crc32_le(unsigned c,const void *p,unsigned n){
 assert(n<=1024);crc_calls++;uint32_t crc=~c;const uint8_t *b=p;
 for(unsigned j=0;j<n;j++){crc^=b[j];for(unsigned k=0;k<8;k++)crc=(crc>>1)^((crc&1)?0xedb88320u:0);}
 return ~crc;
}
#include "video_frame_usb.h"
int main(void){
 (void)video_picture_line;(void)video_picture_luma;(void)video_picture_chroma;
 static uint8_t image[32640],copy[32640];for(unsigned j=0;j<sizeof(image);j++)image[j]=(uint8_t)(j*31);
 memcpy(copy,image,sizeof(image));
 for(st_ring_size=4096;st_ring_size<=16384;st_ring_size*=2){
 used=st_ring_size;wire_n=crc_calls=max_put=0;draining=false;
 video_picture=(video_picture_t){.data=image,.bytes=sizeof(image),.width=256,.height=120,.segments=16,.standard=2,.stamp=16000,.pending=true};
 uint32_t seq=7;
 video_picture_pump(&seq);assert(crc_calls==0&&wire_n==0&&seq==7&&video_picture.pending);
 used=0;draining=true;unsigned calls=0;
 while(video_picture.pending){video_picture_pump(&seq);assert(++calls<100);}
 assert(crc_calls==32&&seq==8&&max_put<=512);assert(!memcmp(copy,image,sizeof(image)));
 const char *header="VFR 7 1000 256 120 2 16 b181ce70\n";
 assert(wire_n==strlen(header)+sizeof(image));assert(!memcmp(wire,header,strlen(header)));
 assert(!memcmp(wire+strlen(header),image,sizeof(image)));
 }
 return 0;
}
'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'t.c').write_text(source)
   subprocess.run(['cc','-O2','-Wall','-Werror','-I'+str(ROOT/'src/vrx'),str(p/'t.c'),'-o',str(p/'t')],check=True)
   subprocess.run([str(p/'t')],check=True)

 def test_fast_area_slicer_matches_pinned_prefix_sum_oracle(self):
  source=r'''
#include <assert.h>
#include <stdint.h>
#include <string.h>
#define VFP_ATTR
typedef struct {int16_t *bins;unsigned px;int pol;int32_t tip16,blank16;} vf_t;
#include "video_slice.h"
#include "slice_reference.h"
int main(void){
 int16_t bins[1024];uint8_t expected[256],actual[256];uint32_t rng=12345;
 vf_t s={.bins=bins};
 for(unsigned trial=0;trial<4096;trial++){
  for(unsigned j=0;j<1024;j++){rng=rng*1664525u+1013904223u;bins[j]=(int16_t)((rng>>20)&1023)-512;}
  s.px=trial%4==0?64:trial%4==1?128:256;s.pol=trial&1?1:-1;
  s.tip16=-1600+(int)(trial%321);s.blank16=s.tip16+64+(int)(trial%1900);
  int64_t start=(64ll<<16)+((trial*109+23)&65535),length=(trial&2?260ll:263ll)<<16;
  if(trial%7==0)length+=trial&1023; // fallback for non-Q8-exact geometry
  vf_slice_reference(&s,1024,start,length,expected);vf_slice(&s,1024,start,length,actual);
  assert(!memcmp(expected,actual,s.px));
 }
 return 0;
}
'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'t.c').write_text(source)
   subprocess.run(['cc','-O2','-Wall','-Werror','-I'+str(ROOT/'src/vrx'),'-I'+str(ROOT/'test/test_vrx/fixtures'),str(p/'t.c'),'-o',str(p/'t')],check=True)
   subprocess.run([str(p/'t')],check=True)

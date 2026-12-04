"""Validate the new CVBS data representation independently of RF and ESP-IDF."""
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[2]

@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class CompositeDSP(unittest.TestCase):
    def test_six_bit_codes_state_mask_and_colour_units(self):
        source=r'''
#include <assert.h>
#include <stdint.h>
#include <math.h>
#define VFP_ATTR
#include "video_cvbs_dsp.h"
int main(void) {
 uint8_t x[1024], changed[1024];int16_t a[129],b[129];
 for(unsigned j=0;j<1024;j++){x[j]=(j*7u)&63u;changed[j]=x[j]|((j&3u)<<6);}
 for(unsigned size=1;size<=128;size++) {
  a[size]=12345;
  vf_disc_cvbs(x,size,a);vf_disc_cvbs(changed,size,b);
  assert(a[size]==12345);
  for(unsigned j=0;j<size;j++){
   unsigned sum=0;for(unsigned k=0;k<4;k++)sum+=x[j*8+k*2+1]&63u;
   assert(a[j]==(int)(sum*2u)-202);
   assert(a[j]==b[j]);
  }
 }
 for(unsigned j=0;j<128;j++)assert(a[j]==b[j]);
 for(unsigned code=0;code<64;code++){
  for(unsigned j=0;j<1024;j++)x[j]=code|192u;
  vf_disc_cvbs(x,128,a);
  assert(a[0]==8*(int)code-202);
 }
 // The recovered carrier phase must match the mean of discrete phasors,
 // including even groups; a false half-turn would invert PAL colours.
 for(unsigned std=1;std<=2;std++)for(unsigned S=1;S<=4;S*=2){
  const unsigned P=std==1?9:11;const uint32_t inc=(std==1?476056188u:384350767u)*S;
  int32_t slip=(int32_t)(P*inc);unsigned limit=357913941u/(unsigned)(slip<0?-slip:slip);
  if(limit>64)limit=64;
  for(unsigned g=1;g<=limit;g++){
   double re=0,im=0;
   for(unsigned j=0;j<g;j++){double angle=(double)(int32_t)(j*P*inc)*2*3.141592653589793/4294967296.;re+=cos(angle);im+=sin(angle);}
   double wanted=atan2(im,re),got=(double)(int32_t)video_color_group_phase(g,P,inc)*2*3.141592653589793/4294967296.;
   assert(fabs(wanted-got)<1e-7);
  }
 }
 // Exhaust all sums of four unique 50 ns codes; state bits never contribute.
 for(unsigned sum=0;sum<=252;sum++){
  unsigned remaining=sum;for(unsigned j=0;j<4;j++){unsigned c=remaining>63?63:remaining;x[2*j]=x[2*j+1]=c|192u;remaining-=c;}
  vf_disc_cvbs(x,1,a);assert(a[0]==(int)(sum*2u)-202);
 }
 for(unsigned P=9;P<=11;P+=2)for(unsigned S=1;S<=4;S*=2){
  const unsigned g=8;int32_t acc[11],other[11];
  for(unsigned j=0;j<1024;j++){x[j]=20+(unsigned)lround(8+7*cos(j*.57));changed[j]=x[j]|((j&3u)<<6);}
  vc_acc_cvbs(x,g,acc,P,S);vc_acc_cvbs(changed,g,other,P,S);
  for(unsigned m=0;m<P;m++){
   unsigned expected=0;for(unsigned j=0;j<g;j++)expected+=x[(j*P+m)*S];
   assert(acc[m]==(int)expected);assert(acc[m]==other[m]);
   for(unsigned std=1;std<=2;std++){
    const double base=std==2?4320:4447;
    double before=expected*96.0*S/63.0*base*21.0/32.0;
    double after=acc[m]*(double)video_cvbs_gain(std,S);
    assert(fabs(after-before)<=before*.0001);
   }
  }
 }
 return 0;
}
'''.replace('#include <math.h>', '#include <math.h>\n#include <stdlib.h>')
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp);(path/'test.c').write_text(source)
            subprocess.run(['cc','-O2','-Wall','-Wshadow','-Werror','-I'+str(ROOT/'src/vrx'),str(path/'test.c'),'-lm','-o',str(path/'check')],check=True)
            subprocess.run([str(path/'check')],check=True)

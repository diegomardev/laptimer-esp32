"""Exercise the production band/tuning handover with a strict fake PHY driver."""
from pathlib import Path
import shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]

@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class DriverTuning(unittest.TestCase):
 def test_band_setup_exact_frequency_readback_errors_and_restore(self):
  source=r'''
#include <assert.h>
#include <stdint.h>
#include <string.h>
#include <sys/lock.h>
#include "vrx_tuning.h"
unsigned char phy_param[1024];
static int phase,locked,fail_stage,readback_bad,sets,changes,locks;
static wifi_band_mode_t band=WIFI_BAND_MODE_2G_ONLY;
static uint8_t channel=1;
static wifi_second_chan_t second=WIFI_SECOND_CHAN_NONE;
int esp_wifi_get_band_mode(wifi_band_mode_t *out){assert(!locked);if(fail_stage==1)return 71;*out=band;return ESP_OK;}
int esp_wifi_get_channel(uint8_t *out,wifi_second_chan_t *sec){assert(!locked);if(fail_stage==2)return 72;*out=channel;*sec=second;return ESP_OK;}
int esp_wifi_set_band_mode(wifi_band_mode_t value){assert(!locked);if(fail_stage==3)return 73;band=value;phase=1;sets++;return ESP_OK;}
int esp_wifi_set_channel(uint8_t value,wifi_second_chan_t sec){assert(!locked&&phase==1);if(fail_stage==4)return 74;assert(value<30||band!=WIFI_BAND_MODE_2G_ONLY);channel=value;second=sec;phase=2;return ESP_OK;}
_lock_t phy_get_lock(void){return 1;}
void _lock_acquire(_lock_t *lock){assert(*lock==1&&!locked);locked=1;locks++;}
void _lock_release(_lock_t *lock){assert(*lock==1&&locked);locked=0;}
void phy_change_channel(int mhz,int a,int b,int mode){
 assert(locked&&phase==2&&band==WIFI_BAND_MODE_AUTO&&channel==140);
 assert(a==1&&b==0&&mode==0);changes++;
 uint16_t applied=readback_bad==1?5700:mhz;memcpy(phy_param+288,&applied,2);
 phy_param[42]=readback_bad==2?0:1;
}
int main(void){
 vrx_tuning_t s={0};
 assert(vrx_tuning_apply(&s,5843)==ESP_OK);assert(s.saved&&s.applied_mhz==5843&&s.band_5g);
 assert(s.band==WIFI_BAND_MODE_2G_ONLY&&s.channel==1);
 assert(vrx_tuning_apply(&s,5658)==ESP_OK);assert(s.channel==1&&s.applied_mhz==5658);
 assert(vrx_tuning_restore(&s)==ESP_OK&&!s.saved&&channel==1&&band==WIFI_BAND_MODE_2G_ONLY);
 // No persistent writes and no nested public WiFi APIs under the private lock.
 assert(changes==2&&locks==2&&!locked);
 for(unsigned f=1;f<=4;f++){
  memset(&s,0,sizeof(s));fail_stage=f;unsigned before=changes;
  assert(vrx_tuning_apply(&s,5843)==(int)(70+f));assert(s.error==(int)(70+f));assert(changes==before);
  fail_stage=0;assert(vrx_tuning_restore(&s)==ESP_OK);
 }
 for(readback_bad=1;readback_bad<=2;readback_bad++){
  memset(&s,0,sizeof(s));assert(vrx_tuning_apply(&s,5843)==ESP_ERR_INVALID_STATE);
  assert(vrx_tuning_restore(&s)==ESP_OK);
 }
 readback_bad=0;
 for(unsigned cycle=0;cycle<1000;cycle++){
  assert(vrx_tuning_apply(&s,cycle&1?5342:5948)==ESP_OK);
  fail_stage=3;assert(vrx_tuning_restore(&s)==73&&s.saved);
  fail_stage=4;assert(vrx_tuning_restore(&s)==74&&s.saved);
  fail_stage=0;assert(vrx_tuning_restore(&s)==ESP_OK&&!s.saved);
  assert(channel==1&&band==WIFI_BAND_MODE_2G_ONLY&&!locked);
 }
 unsigned before=sets;assert(vrx_tuning_restore(&s)==ESP_OK&&sets==before);
 assert(vrx_tuning_apply(&s,2412)==ESP_ERR_INVALID_ARG&&sets==before&&!s.saved);
 // An existing AUTO-band environment is restored exactly, not forced to 2G.
 band=WIFI_BAND_MODE_AUTO;channel=36;second=1;
 assert(vrx_tuning_apply(&s,5843)==ESP_OK);
 assert(vrx_tuning_restore(&s)==ESP_OK&&band==WIFI_BAND_MODE_AUTO&&channel==36&&second==1);
 return 0;
}
'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'sys').mkdir();(p/'esp_private').mkdir()
   (p/'esp_wifi.h').write_text('''#pragma once
#include <stdint.h>
typedef int esp_err_t;
#define ESP_OK 0
#define ESP_ERR_INVALID_ARG 0x102
#define ESP_ERR_INVALID_STATE 0x103
typedef int wifi_band_mode_t;
typedef int wifi_second_chan_t;
#define WIFI_BAND_MODE_2G_ONLY 1
#define WIFI_BAND_MODE_AUTO 3
#define WIFI_SECOND_CHAN_NONE 0
int esp_wifi_get_band_mode(wifi_band_mode_t*);
int esp_wifi_get_channel(uint8_t*,wifi_second_chan_t*);
int esp_wifi_set_band_mode(wifi_band_mode_t);
int esp_wifi_set_channel(uint8_t,wifi_second_chan_t);
''')
   (p/'sys/lock.h').write_text('#pragma once\ntypedef int _lock_t;\nvoid _lock_acquire(_lock_t*);\nvoid _lock_release(_lock_t*);\n')
   (p/'esp_private/phy.h').write_text('#pragma once\n#include <sys/lock.h>\n_lock_t phy_get_lock(void);\n')
   (p/'t.c').write_text(source)
   subprocess.run(['cc','-std=c11','-O2','-Wall','-Werror','-I'+str(p),'-I'+str(ROOT/'src/vrx'),str(p/'t.c'),str(ROOT/'src/vrx/vrx_tuning.c'),'-o',str(p/'t')],check=True)
   subprocess.run([str(p/'t')],check=True)

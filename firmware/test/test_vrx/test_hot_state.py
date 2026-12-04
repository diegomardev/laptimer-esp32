"""Exercise production ENTER/EXIT and allocation failure with actual mode ownership."""
from pathlib import Path
import shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]
@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class HotState(unittest.TestCase):
 def test_state_is_allocated_after_handover_in_dma_ram_and_oom_keeps_recovery_safe(self):
  text=(ROOT/'src/vrx/vrx.c').read_text()
  leave=text[text.index('static esp_err_t leave(void) {'):text.index('static void stats(void) {')]
  prefix=text[text.index('bool vrx_command(const char *line) {'):text.index('    if(!strncmp(line,"LT ",3))')]
  code=r'''#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include "vrx_mode.h"
typedef int esp_err_t;
#define ESP_OK 0
#define ESP_FAIL -1
#define ESP_ERR_NO_MEM 0x101
#define MALLOC_CAP_DMA 1u
#define MALLOC_CAP_INTERNAL 2u
#define MALLOC_CAP_8BIT 4u
#define GPIO_OUT_NONE 0
static vrx_mode_t mode;
static bool radio,usb_direct,queue_live=true,fail_alloc,fail_exit,fail_restore,timing,pin_busy;
static unsigned allocations,frees,live,workmode_calls;
static bool rx_ready,dc_forced,vf_have,vc_have,video_frame_mode;
static unsigned video_bs_selected;
static int tuning;
static int8_t pc_pins[8]={0,1,3,4,5,7,10,23};
typedef struct {unsigned marker;} vrx_stats_t;
static vrx_stats_t *vrx_stats;
static bool acquire_radio(void){assert(!radio);radio=true;return true;}
static bool enter_usb(void){assert(radio&&!usb_direct&&queue_live);usb_direct=true;queue_live=false;return true;}
static bool exit_usb(void){assert(radio&&usb_direct&&!queue_live);if(fail_exit)return false;usb_direct=false;queue_live=true;return true;}
static void release_radio(void){assert(radio&&!usb_direct&&queue_live);radio=false;}
static const vrx_mode_ops_t mode_ops={acquire_radio,enter_usb,exit_usb,release_radio};
static bool lt_device_running(void){return timing;}
static int gpio_out_get(int pin,bool unused){(void)unused;return pin_busy&&pin==0?1:0;}
static esp_err_t vrx_tuning_restore(int *unused){(void)unused;return fail_restore?ESP_FAIL:ESP_OK;}
static void phy_pbus_workmode(void){workmode_calls++;}
static const char *esp_err_to_name(int value){return value==ESP_OK?"ESP_OK":"ESP_FAIL";}
static char response[256];
static void link_text(const char *line){snprintf(response,sizeof(response),"%s",line);}
static void link_printf(const char *fmt,...){va_list ap;va_start(ap,fmt);vsnprintf(response,sizeof(response),fmt,ap);va_end(ap);}
static void reply(const char *line){assert(usb_direct);link_text(line);}
static void *heap_caps_calloc(size_t count,size_t size,unsigned caps){
 // This is the contract under test: queue must be gone before requesting main RAM.
 assert(radio&&usb_direct&&!queue_live&&mode.active);
 assert(caps==(MALLOC_CAP_DMA|MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT));allocations++;
 if(fail_alloc)return NULL;
 void *ptr=calloc(count,size);assert(ptr);live++;return ptr;
}
static void state_free(void *ptr){if(ptr){assert(live);live--;frees++;free(ptr);}}
#define free state_free
'''+leave+prefix+r'''
    return false;
}
#undef free
static void idle(void){assert(!mode.active&&!radio&&!usb_direct&&queue_live&&!vrx_stats&&!live);}
int main(void){
 for(unsigned cycle=0;cycle<1000;cycle++){
  idle();unsigned before=allocations,old_frees=frees;
  assert(vrx_command("VRX ENTER"));assert(vrx_stats&&live==1&&mode.active);
  assert(!strcmp(response,"OK VRX ENTER\n"));assert(allocations==before+1);
  assert(vrx_command("VRX ENTER"));assert(allocations==before+1);
  assert(vrx_command("VRX EXIT"));assert(frees==old_frees+1);idle();
  // OOM with successful rollback returns to the ordinary driver safely.
  fail_alloc=true;assert(vrx_command("VRX ENTER"));assert(!strcmp(response,"ERR vrx_memory\n"));idle();
  // Failed USB rollback keeps recovery commands usable with NULL DSP state.
  fail_exit=true;assert(vrx_command("VRX ENTER"));assert(mode.active&&!vrx_stats&&usb_direct&&radio&&!live);
  assert(strstr(response,"ERR vrx_memory rollback"));
  for(unsigned j=0;j<4;j++){
   const char *commands[]={"INFO","CAPS","DSTAT?","PCFG?"};
   assert(vrx_command(commands[j]));assert(!strcmp(response,"ERR vrx_memory\n"));
  }
  fail_exit=false;assert(!vrx_command("LT INFO"));idle();
  // A retry can allocate after an earlier rollback failure, without reacquiring radio.
  fail_exit=true;assert(vrx_command("VRX ENTER"));assert(mode.active&&!vrx_stats);
  fail_alloc=false;assert(vrx_command("VRX ENTER"));assert(vrx_stats&&live==1);
  fail_exit=false;assert(vrx_command("VRX EXIT"));idle();
  // Tuning restore failure also leaves NULL state safe until a later EXIT succeeds.
  fail_alloc=fail_restore=true;assert(vrx_command("VRX ENTER"));assert(mode.active&&!vrx_stats);
  assert(vrx_command("DSTAT?"));assert(!strcmp(response,"ERR vrx_memory\n"));
  fail_restore=false;assert(vrx_command("VRX EXIT"));idle();fail_alloc=false;
  // Denied heats/pins never allocate state or take USB/radio ownership.
  before=allocations;timing=true;assert(vrx_command("VRX ENTER"));assert(allocations==before);idle();timing=false;
  pin_busy=true;assert(vrx_command("VRX ENTER"));assert(allocations==before);idle();pin_busy=false;
 }
 assert(allocations>1000&&frees==2000&&!live);
 return 0;
}'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'state.c').write_text(code)
   subprocess.run(['cc','-std=c11','-O2','-Wall','-Werror','-fsanitize=undefined','-I'+str(ROOT/'src/vrx'),str(p/'state.c'),str(ROOT/'src/vrx/vrx_mode.c'),'-o',str(p/'state')],check=True)
   subprocess.run([str(p/'state')],check=True)

"""Exercise the production early command-stack reservation and failure rollback."""
from pathlib import Path
import shutil, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[2]

@unittest.skipUnless(shutil.which('cc'), 'Host C compiler required')
class CommandStack(unittest.TestCase):
 def test_main_sram_caps_failure_rollback_idempotence_and_other_targets(self):
  source=(ROOT/'src/proto/commands.c').read_text()
  reservation=source[source.index('#define COMMAND_STACK_BYTES'):source.index('esp_err_t commands_task_start(void) {')]
  fixture=r'''
#include <assert.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
typedef int esp_err_t;
typedef uint8_t StackType_t;
typedef struct {char fields[192];} StaticTask_t;
typedef void *TaskHandle_t;
#define ESP_OK 0
#define ESP_ERR_NO_MEM 257
#define MALLOC_CAP_INTERNAL 1
#define MALLOC_CAP_8BIT 2
#define MALLOC_CAP_DMA 4
static unsigned calls,fail_at,live;
static void *allocated[2];
static void *heap_caps_calloc(size_t count,size_t size,unsigned caps){
 calls++;
 if(size==6144){assert(count==1&&caps==7);}
 else {assert(count==1&&size==sizeof(StaticTask_t)&&caps==3);}
 if(calls==fail_at)return NULL;
 void *p=calloc(count,size);assert(p);assert(live<2);allocated[live++]=p;return p;
}
static void heap_caps_free(void *p){
 if(!p)return;
 unsigned i;for(i=0;i<live;i++)if(allocated[i]==p)break;
 assert(i<live);allocated[i]=allocated[--live];free(p);
}
'''+reservation+r'''
int main(void){
 assert(!command_task_handle);
#if CONFIG_IDF_TARGET_ESP32C5
 for(unsigned cycle=0;cycle<1000;cycle++){
  for(unsigned failure=1;failure<=2;failure++){
   calls=0;fail_at=failure;
   assert(commands_task_prepare()==ESP_ERR_NO_MEM);
   assert(!command_task_stack&&!command_task_tcb&&!live);
  }
  calls=0;fail_at=0;
  assert(commands_task_prepare()==ESP_OK&&live==2&&calls==2);
  StackType_t *stack=command_task_stack;StaticTask_t *tcb=command_task_tcb;
  assert(stack&&tcb);
  assert(commands_task_prepare()==ESP_OK&&calls==2);
  assert(stack==command_task_stack&&tcb==command_task_tcb);
  command_reservation_release();assert(!live&&!command_task_stack&&!command_task_tcb);
 }
#else
 assert(commands_task_prepare()==ESP_OK&&calls==0&&live==0);
#endif
 return 0;
}
'''
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);(p/'stack.c').write_text(fixture)
   for target in [0,1]:
    binary=p/('stack'+str(target))
    subprocess.run(['cc','-std=c11','-O2','-Wall','-Werror','-Wno-unused-function','-DCONFIG_IDF_TARGET_ESP32C5='+str(target),str(p/'stack.c'),'-o',str(binary)],check=True)
    subprocess.run([str(binary)],check=True)

/* Native timing and append-only power-loss journal. SPDX-License-Identifier: GPL-3.0-or-later */
#include "lt_device.h"
#include "lt_engine.h"
#include "lt_store.h"
#include "lt_gain.h"
#include "wifi_names.h"
#include "esp_mac.h"
#include "link.h"
#include "esp_partition.h"
#include "esp_rom_crc.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include <inttypes.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define MAGIC 0x31544c44u
typedef struct {uint32_t magic,seq,boot;lt_event_t event;uint8_t reserved[20];uint32_t crc;} record_t;
_Static_assert(sizeof(record_t)==64,"Journal record size");
static lt_engine_t *engine;
static SemaphoreHandle_t mutex;
static const esp_partition_t *journal,*workspace;
static lt_store_t *workspace_store;
#define store (*workspace_store)
static uint8_t board_mac[6];
static bool store_read(void *ctx,uint32_t at,void *data,size_t n){return esp_partition_read(ctx,at,data,n)==ESP_OK;}
static bool store_write(void *ctx,uint32_t at,const void *data,size_t n){return esp_partition_write(ctx,at,data,n)==ESP_OK;}
static bool store_erase(void *ctx,uint32_t at,size_t n){return esp_partition_erase_range(ctx,at,n)==ESP_OK;}
static void store_info(void){link_printf("LT STORE {\"schema\":2,\"board\":\"%02x%02x%02x%02x%02x%02x\",\"revision\":%"PRIu32",\"snapshot_revision\":%"PRIu32",\"delta_count\":%"PRIu32",\"patch_capacity\":%"PRIu32",\"length\":%"PRIu32",\"crc\":%"PRIu32",\"capacity\":%"PRIu32",\"partition\":%"PRIu32",\"used\":%"PRIu32",\"append_free\":%"PRIu32",\"chunk\":192,\"fault\":%s}\n",board_mac[0],board_mac[1],board_mac[2],board_mac[3],board_mac[4],board_mac[5],store.revision,store.snapshot_revision,store.patches,lt_store_patch_capacity(&store),store.length,store.crc,workspace?store.bank_size-64:0,workspace?workspace->size:0,store.next[0]+store.next[1],workspace?store.bank_size-store.next[store.bank]:0,(!workspace||store.failed)?"true":"false");}
static bool store_command(const char *line){
 if(strncmp(line,"LT STORE ",9))return false;
 unsigned a,b,c,d;char tail,hex[385];bool ok=false;
 if(!strcmp(line,"LT STORE INFO")){store_info();return true;}
 if(!workspace){link_text("LT ERR store_unavailable\n");return true;}
 if(sscanf(line,"LT STORE BEGIN %u %u %u %c",&a,&b,&c,&tail)==3){
  if(a!=store.revision){link_text("LT ERR store_conflict\n");return true;}
  ok=!engine->running&&lt_store_begin(&store,a,b,c,true);
 }else if(sscanf(line,"LT STORE PATCH %u %u %u %c",&a,&b,&c,&tail)==3){
  ok=!engine->running&&lt_store_patch(&store,a,b,c);
 }else if(sscanf(line,"LT STORE DELTA INFO %u %u %c",&a,&b,&tail)==2){
  uint32_t length,crc;if(a==store.revision&&lt_store_delta_info(&store,b,&length,&crc)){link_printf("LT DELTA {\"revision\":%u,\"length\":%"PRIu32",\"crc\":%"PRIu32"}\n",b,length,crc);return true;}
 }else if(sscanf(line,"LT STORE DELTA GET %u %u %u %u %c",&a,&b,&c,&d,&tail)==4&&d&&d<=192){
  uint8_t bytes[192];if(a==store.revision&&lt_store_read_delta(&store,b,c,bytes,d)){char out[385];for(unsigned i=0;i<d;i++)snprintf(out+i*2,3,"%02x",bytes[i]);link_printf("LT DELTA DATA %u %u %s\n",b,c,out);return true;}
 }else if(sscanf(line,"LT STORE PUT %u %384s %c",&a,hex,&tail)==2){
  size_t n=strlen(hex);uint8_t bytes[192];ok=n&&n%2==0;
  for(size_t i=0;ok&&i<n/2;i++){char pair[3]={hex[i*2],hex[i*2+1],0},*end;unsigned long v=strtoul(pair,&end,16);if(*end||v>255)ok=false;else bytes[i]=v;}
  if(ok)ok=lt_store_chunk(&store,a,bytes,n/2);
 }else if(!strcmp(line,"LT STORE COMMIT")){ok=lt_store_commit(&store);if(ok){store_info();return true;}
 }else if(!strcmp(line,"LT STORE ABORT")){store.uploading=false;ok=true;
 }else if(sscanf(line,"LT STORE GET %u %u %u %c",&a,&b,&c,&tail)==3&&c&&c<=192){
  uint8_t bytes[192];if(lt_store_read(&store,a,b,bytes,c)){char out[385];for(unsigned i=0;i<c;i++)snprintf(out+i*2,3,"%02x",bytes[i]);link_printf("LT DATA %u %u %s\n",a,b,out);return true;}
 }
 link_text(ok?"LT OK\n":"LT ERR store_invalid_or_busy\n");return true;
}
static uint32_t slot,boot,last_session;
static bool interrupted,storage_fault;
static uint64_t now_ms(void){return esp_timer_get_time()/1000;}
static bool valid(const record_t *r){return r->magic==MAGIC&&r->seq&&esp_rom_crc32_le(0,(const uint8_t *)r,60)==r->crc;}
static void print_record(const record_t *r,bool live){const lt_event_t *v=&r->event;
 (live?link_try_printf:link_printf)("LT EVENT {\"seq\":%"PRIu32",\"boot\":%"PRIu32",\"session\":%"PRIu32",\"kind\":%u,\"seat\":%u,\"at\":%"PRIu32",\"lap_ms\":%"PRIu32",\"count\":%"PRIu32",\"level\":%u,\"manual\":%u,\"value\":%"PRIu32",\"extra\":%"PRIu32"}\n",r->seq,r->boot,v->session,v->kind,v->seat,v->at,v->lap_ms,v->count,v->level,v->manual,v->value,v->extra);
}
static bool emit(const lt_event_t *event,void *ctx){(void)ctx;
 if(!journal||storage_fault||slot>=journal->size/64){storage_fault=true;link_text("LT FAULT journal_full_or_unavailable\n");return false;}
 record_t r={.magic=MAGIC,.seq=slot+1,.boot=boot,.event=*event};r.crc=esp_rom_crc32_le(0,(const uint8_t *)&r,60);
 esp_err_t err=esp_partition_write(journal,slot*64,&r,64);slot++;
 if(err!=ESP_OK){storage_fault=true;link_text("LT FAULT journal_write\n");return false;}
 last_session=event->session;interrupted=event->kind!=LT_STOP;print_record(&r,true);return true;
}
static void status(void){link_printf("LT STATUS {\"version\":\"0.3.11\",\"vrx\":1,\"wifi_names\":1,\"gain_store\":1,\"protocol\":1,\"boot\":%"PRIu32",\"now\":%"PRIu64",\"running\":%s,\"start_at\":%"PRIu64",\"session\":%"PRIu32",\"last_session\":%"PRIu32",\"interrupted\":%s,\"journal_next\":%"PRIu32",\"journal_free\":%"PRIu32",\"fault\":%s,\"seats\":%u}\n",boot,now_ms(),engine->running?"true":"false",engine->start_at,engine->session,last_session,interrupted?"true":"false",slot+1,journal?(uint32_t)(journal->size/64-slot):0,(storage_fault||engine->failed)?"true":"false",engine->n);}
static TaskHandle_t ticker_task;
static volatile bool clock_paused;
void lt_device_pause_clock(bool paused){clock_paused=paused;if(!paused&&ticker_task)xTaskNotifyGive(ticker_task);}
static void ticker(void *arg){(void)arg;for(;;){
 if(clock_paused){ulTaskNotifyTake(pdTRUE,portMAX_DELAY);continue;}
 xSemaphoreTake(mutex,portMAX_DELAY);lt_engine_tick(engine,now_ms());xSemaphoreGive(mutex);vTaskDelay(pdMS_TO_TICKS(10));
}}
esp_err_t lt_device_init(void){
 workspace_store=calloc(1,sizeof(*workspace_store));if(!workspace_store)return ESP_ERR_NO_MEM;
 lt_gain_init();
 mutex=xSemaphoreCreateMutex();if(!mutex)return ESP_ERR_NO_MEM;
 engine=calloc(1,sizeof(*engine));if(!engine)return ESP_ERR_NO_MEM;
 esp_efuse_mac_get_default(board_mac);
 workspace=esp_partition_find_first(ESP_PARTITION_TYPE_DATA,0x41,"ltevent");
 if(workspace){store=(lt_store_t){.ctx=(void *)workspace,.read=store_read,.write=store_write,.erase=store_erase,.bank_size=workspace->size/2};if(!lt_store_init(&store))store.failed=true;}
 boot=esp_random();if(!boot)boot=1;lt_engine_init(engine,emit,NULL);
 journal=esp_partition_find_first(ESP_PARTITION_TYPE_DATA,0x40,"ltjournal");
 if(!journal){storage_fault=true;}else{
  record_t *page=malloc(4096);if(!page)return ESP_ERR_NO_MEM;
  for(uint32_t off=0;off<journal->size;off+=4096){if(esp_partition_read(journal,off,page,4096)!=ESP_OK){free(page);return ESP_FAIL;}
   for(unsigned i=0;i<64;i++){const record_t *r=&page[i];bool erased=true;const uint8_t *b=(const uint8_t *)r;for(unsigned k=0;k<64;k++)if(b[k]!=255){erased=false;break;}
    if(!erased)slot=off/64+i+1;
    if(valid(r)){last_session=r->event.session;interrupted=r->event.kind!=LT_STOP;}
   }
  }free(page);
 }
 return xTaskCreate(ticker,"lt-clock",4096,NULL,3,&ticker_task)==pdPASS?ESP_OK:ESP_ERR_NO_MEM;
}
void lt_device_feed(unsigned seat,uint64_t capture_us,float rssi){
 if(!mutex||seat>=LT_SEATS||!isfinite(rssi))return;
 unsigned level=(unsigned)lroundf(fmaxf(0,fminf(100,(rssi+63.75f)*400.0f/255.0f)));
 struct __attribute__((packed)) {uint32_t at;uint8_t seat,level;uint16_t reserved;} sample={.at=(uint32_t)(capture_us/1000),.seat=seat,.level=level};
 link_frame(7,&sample,sizeof(sample),NULL,0,0);
 xSemaphoreTake(mutex,portMAX_DELAY);lt_engine_feed(engine,seat,capture_us/1000,level);xSemaphoreGive(mutex);
}
bool lt_device_command(const char *line){
 if(strncmp(line,"LT ",3))return false;
 xSemaphoreTake(mutex,portMAX_DELAY);unsigned a,b,c,d,e,f,g,h,i;char tail;bool ok=false;
 if(lt_gain_command(line,engine->running)){xSemaphoreGive(mutex);return true;}
 if(store_command(line)){xSemaphoreGive(mutex);return true;}
 if(!strcmp(line,"LT INFO")||!strcmp(line,"LT STATUS")){status();xSemaphoreGive(mutex);return true;}
 if(sscanf(line,"LT CFG %u %u %u %u %c",&a,&b,&c,&d,&tail)==4){
  ok=!engine->running&&a<LT_SEATS&&b>=5345&&b<=5945&&c<=100&&c>d;
  if(ok){engine->seats[a].frequency=b;engine->seats[a].enter=c;engine->seats[a].exit=d;}
 }else if(sscanf(line,"LT START %u %u %u %u %u %u %u %u %c",&a,&b,&c,&d,&e,&f,&g,&h,&tail)==8){
  ok=!wifi_names_busy()&&!store.uploading&&!storage_fault&&journal&&a!=last_session&&h<=10000&&b<=LT_SEATS&&slot+b+16<journal->size/64;
  if(ok)ok=lt_engine_start(engine,a,b,c,d,e,f,g,now_ms()+h);
 }else if(sscanf(line,"LT THR %u %u %u %c",&a,&b,&c,&tail)==3){ok=lt_engine_threshold(engine,a,b,c,now_ms());
 }else if(sscanf(line,"LT PASS %u %c",&a,&tail)==1){ok=lt_engine_manual(engine,a,now_ms());
 }else if(!strcmp(line,"LT STOP")){ok=engine->running;if(ok)lt_engine_stop(engine,now_ms());
 }else if(sscanf(line,"LT READ %u %u %c",&a,&b,&tail)==2&&a>=1&&b>=1&&b<=32&&journal){
  uint32_t cursor=a-1,end=slot;for(i=0;i<b&&cursor<end;i++,cursor++){record_t r;if(esp_partition_read(journal,cursor*64,&r,64)!=ESP_OK)break;if(valid(&r))print_record(&r,false);}
  link_printf("LT END {\"next\":%"PRIu32",\"more\":%s}\n",cursor+1,cursor<end?"true":"false");xSemaphoreGive(mutex);return true;
 }
 link_text(ok?"LT OK\n":"LT ERR invalid_or_busy\n");xSemaphoreGive(mutex);return true;
}

bool lt_device_running(void){if(!mutex||!engine)return false;xSemaphoreTake(mutex,portMAX_DELAY);bool running=engine->running;xSemaphoreGive(mutex);return running;}

/* SPDX-License-Identifier: GPL-3.0-or-later */
#include "lt_gain.h"
#include "link.h"
#include "nvs.h"
#include "scanner.h"
#include <stdio.h>
#include <string.h>
#include <inttypes.h>

typedef struct {uint32_t schema,value,revision;} saved_gain_t;
static saved_gain_t saved={1,35,0};
static bool stored,fault;
void lt_gain_init(void){
 saved=(saved_gain_t){1,35,0};stored=false;fault=false;
 nvs_handle_t handle;esp_err_t err=nvs_open("lt_receiver",NVS_READONLY,&handle);
 if(err==ESP_ERR_NVS_NOT_FOUND)return;
 if(err!=ESP_OK){fault=true;return;}
 saved_gain_t value;size_t size=sizeof(value);err=nvs_get_blob(handle,"gain",&value,&size);nvs_close(handle);
 if(err==ESP_ERR_NVS_NOT_FOUND)return;
 if(err!=ESP_OK||size!=sizeof(value)||value.schema!=1||value.value<30||value.value>45||!value.revision){fault=true;return;}
 saved=value;stored=true;
}
uint8_t lt_gain_value(void){return (uint8_t)saved.value;}
static void report(void){link_printf("LT GAIN {\"schema\":1,\"value\":%"PRIu32",\"revision\":%"PRIu32",\"saved\":%s,\"fault\":%s}\n",saved.value,saved.revision,stored?"true":"false",fault?"true":"false");}
bool lt_gain_command(const char *line,bool running){
 if(!strcmp(line,"LT GAIN?")){report();return true;}
 if(strncmp(line,"LT GAIN ",8))return false;
 unsigned value;char tail;
 if(sscanf(line,"LT GAIN %u %c",&value,&tail)!=1||value<30||value>45||value>radio_caps()->gain_max){link_text("LT ERR gain_range\n");return true;}
 if(running){link_text("LT ERR gain_race_running\n");return true;}
 if(fault){link_text("LT ERR gain_storage\n");return true;}
 if(!stored||saved.value!=value){
  saved_gain_t next={1,value,saved.revision+1};if(!next.revision){link_text("LT ERR gain_revision\n");return true;}
  nvs_handle_t handle;esp_err_t err=nvs_open("lt_receiver",NVS_READWRITE,&handle);
  if(err==ESP_OK){err=nvs_set_blob(handle,"gain",&next,sizeof(next));if(err==ESP_OK)err=nvs_commit(handle);nvs_close(handle);}
  if(err!=ESP_OK){link_text("LT ERR gain_storage\n");return true;}
  saved=next;stored=true;
 }
 scan_config_t config;scanner_get_config(&config);config.gain_mode=RADIO_GAIN_MANUAL;config.gain=(uint8_t)value;scanner_set_config(&config);
 report();return true;
}

/* Manual, receive-only network names. No association, probe or flash writes.
 * SPDX-License-Identifier: GPL-3.0-or-later */
#include "wifi_names.h"
#include "wifi_beacon.h"
#include "lt_device.h"
#include "radio.h"
#include "link.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include <stdatomic.h>
#include <stdlib.h>
#define MAX_NAMES 32
static atomic_bool busy,collecting;
static portMUX_TYPE guard=portMUX_INITIALIZER_UNLOCKED;
static wifi_name_t *names;
static unsigned count;
bool wifi_names_busy(void){return atomic_load(&busy);}
bool wifi_names_reserve(void){bool expected=false;return atomic_compare_exchange_strong(&busy,&expected,true);}
void wifi_names_cancel(void){atomic_store(&busy,false);}
static void receive(void *buf,wifi_promiscuous_pkt_type_t type){
 if(!atomic_load(&collecting)||type!=WIFI_PKT_MGMT)return;
 const wifi_promiscuous_pkt_t *packet=buf;wifi_name_t name;
 if(packet->rx_ctrl.rx_state||!wifi_beacon_parse(packet->payload,packet->rx_ctrl.sig_len,&name))return;
 name.channel=packet->rx_ctrl.channel;name.rssi=packet->rx_ctrl.rssi;
 portENTER_CRITICAL(&guard);
 if(atomic_load(&collecting)){
  unsigned i;for(i=0;i<count;i++)if(!memcmp(names[i].bssid,name.bssid,6))break;
  if(i<count){if(name.ssid_len||!names[i].ssid_len)names[i]=name;else{names[i].rssi=name.rssi;names[i].channel=name.channel;}}
  else if(count<MAX_NAMES)names[count++]=name;
 }
 portEXIT_CRITICAL(&guard);
}
void wifi_names_run(unsigned band){
 if(lt_device_running()){link_text("ERR race_running\n");wifi_names_cancel();return;}
 count=0;unsigned scanned=0,skipped=0;esp_err_t err=ESP_OK;
 names=calloc(MAX_NAMES,sizeof(*names));if(!names){link_text("ERR wifi_memory\n");wifi_names_cancel();return;}
 const uint8_t five[]={36,40,44,48,52,56,60,64,100,104,108,112,116,120,124,128,132,136,140,144,149,153,157,161,165,169,173,177};
 /* Restart the driver from the SDR test path to normal WiFi reception. The
  * scan task owns the radio for this entire operation; no IQ capture overlaps. */
 radio_sleep();radio_wake();
 esp_wifi_set_promiscuous(false);
 wifi_promiscuous_filter_t filter={.filter_mask=WIFI_PROMIS_FILTER_MASK_MGMT};
 if((err=esp_wifi_set_promiscuous_filter(&filter))!=ESP_OK)goto done;
 if((err=esp_wifi_set_promiscuous_rx_cb(receive))!=ESP_OK)goto done;
#if CONFIG_IDF_TARGET_ESP32C5
 if((err=esp_wifi_set_band_mode(WIFI_BAND_MODE_AUTO))!=ESP_OK)goto done;
#endif
 atomic_store(&collecting,true);
 if((err=esp_wifi_set_promiscuous(true))!=ESP_OK)goto done;
 for(unsigned i=0;i<(band==24?13:sizeof(five));i++){
  uint8_t channel=band==24?i+1:five[i];
  if(esp_wifi_set_channel(channel,WIFI_SECOND_CHAN_NONE)!=ESP_OK){skipped++;continue;}
  scanned++;vTaskDelay(pdMS_TO_TICKS(160));
 }
 done:
 atomic_store(&collecting,false);esp_wifi_set_promiscuous(false);esp_wifi_set_promiscuous_rx_cb(NULL);
 portENTER_CRITICAL(&guard);unsigned total=count;portEXIT_CRITICAL(&guard);
 for(unsigned i=0;i<total;i++){
  char hex[65];const wifi_name_t *n=&names[i];static const char digits[]="0123456789abcdef";
  for(unsigned j=0;j<n->ssid_len;j++){hex[j*2]=digits[n->ssid[j]>>4];hex[j*2+1]=digits[n->ssid[j]&15];}hex[n->ssid_len*2]=0;
  link_printf("WIFI AP {\"ssid_hex\":\"%s\",\"bssid\":\"%02x:%02x:%02x:%02x:%02x:%02x\",\"channel\":%u,\"rssi\":%d}\n",hex,n->bssid[0],n->bssid[1],n->bssid[2],n->bssid[3],n->bssid[4],n->bssid[5],n->channel,n->rssi);
 }
 /* Restore normal NULL-mode SDR initialization and invalidate its PHY caches.
  * Scanner config, saved gain, journal and event store are untouched. */
 wifi_promiscuous_filter_t all={.filter_mask=WIFI_PROMIS_FILTER_MASK_ALL};esp_wifi_set_promiscuous_filter(&all);
#if CONFIG_IDF_TARGET_ESP32C5
 esp_wifi_set_band_mode(WIFI_BAND_MODE_2G_ONLY);
#endif
 radio_sleep();radio_wake();
 free(names);names=NULL;wifi_names_cancel();
 link_printf("WIFI END {\"count\":%u,\"scanned\":%u,\"skipped\":%u,\"error\":\"%s\"}\n",total,scanned,skipped,esp_err_to_name(err));
}

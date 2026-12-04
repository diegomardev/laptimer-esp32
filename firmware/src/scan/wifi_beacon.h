/* Passive 802.11 beacon parsing. SPDX-License-Identifier: GPL-3.0-or-later */
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>
typedef struct { uint8_t bssid[6],ssid[32],ssid_len,channel; int8_t rssi; } wifi_name_t;
static inline bool wifi_beacon_parse(const uint8_t *p,size_t n,wifi_name_t *out){
 if(!p||!out||n<40||(p[0]&0xfc)!=0x80||(p[1]&3))return false;
 wifi_name_t value={0};memcpy(value.bssid,p+16,6);bool found=false;
 /* The last four bytes are the FCS. Never inspect a truncated information element. */
 for(size_t i=36;i+2<=n-4;){size_t len=p[i+1];if(len>n-4-i-2)return false;
  if(p[i]==0){if(found||len>32)return false;value.ssid_len=(uint8_t)len;memcpy(value.ssid,p+i+2,len);found=true;}
  i+=2+len;
 }
 if(!found)return false;*out=value;return true;
}

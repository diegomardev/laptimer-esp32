#include "wifi_beacon.h"
#include <assert.h>
#include <stdio.h>
int main(void){
 uint8_t p[100]={0x80};p[16]=0xaa;p[36]=0;p[37]=4;memcpy(p+38,"test",4);wifi_name_t out;
 assert(wifi_beacon_parse(p,46,&out));assert(out.ssid_len==4&&!memcmp(out.ssid,"test",4)&&out.bssid[0]==0xaa);
 for(unsigned n=0;n<46;n++)assert(!wifi_beacon_parse(p,n,&out));
 p[37]=0;assert(wifi_beacon_parse(p,42,&out));assert(out.ssid_len==0);
 p[37]=33;assert(!wifi_beacon_parse(p,79,&out));
 p[37]=4;p[42]=0;p[43]=1;p[44]='x';assert(!wifi_beacon_parse(p,49,&out));
 p[0]=0x08;assert(!wifi_beacon_parse(p,46,&out));puts("Passive WiFi beacon parser: SSID, hidden, frame type, duplicates and truncations passed.");
}

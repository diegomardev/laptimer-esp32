#include "lt_gain.h"
#include "nvs.h"
#include "scanner.h"
#include <assert.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>
static unsigned char flash[12],staged[12];static int exists,writes,commits,fail_read,fail_commit;
static scan_config_t config={0,40};static char reply[256];
esp_err_t nvs_open(const char *ns,int mode,nvs_handle_t *h){assert(!strcmp(ns,"lt_receiver"));*h=1;return !mode&&!exists?ESP_ERR_NVS_NOT_FOUND:ESP_OK;}
esp_err_t nvs_get_blob(nvs_handle_t h,const char *key,void *v,size_t *n){(void)h;assert(!strcmp(key,"gain"));assert(*n==12);if(fail_read)return 2;memcpy(v,flash,12);return ESP_OK;}
esp_err_t nvs_set_blob(nvs_handle_t h,const char *key,const void *v,size_t n){(void)h;assert(!strcmp(key,"gain"));assert(n==12);memcpy(staged,v,n);writes++;return ESP_OK;}
esp_err_t nvs_commit(nvs_handle_t h){(void)h;commits++;if(fail_commit)return 2;memcpy(flash,staged,12);exists=1;return ESP_OK;}
void nvs_close(nvs_handle_t h){(void)h;}
const radio_caps_t *radio_caps(void){static radio_caps_t c={83};return &c;}
void scanner_get_config(scan_config_t *c){*c=config;}
void scanner_set_config(const scan_config_t *c){config=*c;}
void link_printf(const char *fmt,...){va_list a;va_start(a,fmt);vsnprintf(reply,sizeof(reply),fmt,a);va_end(a);}
void link_text(const char *s){snprintf(reply,sizeof(reply),"%s",s);}
int main(void){
 lt_gain_init();assert(lt_gain_value()==35);assert(lt_gain_command("LT GAIN?",0));assert(strstr(reply,"\"saved\":false"));
 assert(!lt_gain_command("LT SOMETHING",0));
 for(const char **s=(const char *[]){"LT GAIN 29","LT GAIN 46","LT GAIN 35 extra","LT GAIN -1",NULL};*s;s++){assert(lt_gain_command(*s,0));assert(strstr(reply,"gain_range"));}assert(!writes);
 assert(lt_gain_command("LT GAIN 36",1));assert(strstr(reply,"gain_race_running"));assert(!writes&&config.gain==40);
 assert(lt_gain_command("LT GAIN 36",0));assert(writes==1&&commits==1&&config.gain==36&&lt_gain_value()==36);assert(strstr(reply,"\"revision\":1"));
 assert(lt_gain_command("LT GAIN 36",0));assert(writes==1);lt_gain_init();assert(lt_gain_value()==36);
 fail_commit=1;assert(lt_gain_command("LT GAIN 37",0));assert(strstr(reply,"gain_storage"));assert(lt_gain_value()==36&&config.gain==36);fail_commit=0;lt_gain_init();assert(lt_gain_value()==36);
 fail_read=1;lt_gain_init();assert(lt_gain_command("LT GAIN?",0));assert(strstr(reply,"\"fault\":true"));assert(lt_gain_command("LT GAIN 35",0));assert(strstr(reply,"gain_storage"));
 puts("Persistent gain: 12-byte record, restart, duplicate suppression, bounds, race and storage failures passed.");
}

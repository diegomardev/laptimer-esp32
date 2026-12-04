/* SPDX-License-Identifier: GPL-3.0-or-later
 * Driver-assisted C5 band setup from ESPsoup / Peter Holzhauser; checked
 * handover/readback/restore by Laptimer. See vrx_tuning.h and THIRD_PARTY.md.
 */
#include <string.h>
#include <sys/lock.h>
#include "esp_private/phy.h"
#include "vrx_tuning.h"
extern unsigned char phy_param[];
extern void phy_change_channel(int mhz,int a,int b,int mode);

esp_err_t vrx_tuning_apply(vrx_tuning_t *s,unsigned mhz) {
    s->requested_mhz=mhz;s->applied_mhz=s->band_5g=0;
    if(mhz<5342||mhz>5948)return s->error=ESP_ERR_INVALID_ARG;
    esp_err_t err;
    if(!s->saved){
        if((err=esp_wifi_get_band_mode(&s->band))!=ESP_OK)return s->error=err;
        if((err=esp_wifi_get_channel(&s->channel,&s->secondary))!=ESP_OK)return s->error=err;
        s->saved=true;
    }
    /* Wake/init leaves the driver on channel 1, sometimes 2G-only. The raw
     * phy_chip_set_chan call does not perform the full band/channel setup.
     * Match ESPsoup's measured 5 GHz path: legal WiFi anchor, then exact MHz.
     * Do not hold the PHY lock while calling public WiFi APIs (they lock it). */
    if((err=esp_wifi_set_band_mode(WIFI_BAND_MODE_AUTO))!=ESP_OK)return s->error=err;
    if((err=esp_wifi_set_channel(140,WIFI_SECOND_CHAN_NONE))!=ESP_OK)return s->error=err;
    _lock_t lock=phy_get_lock();
    _lock_acquire(&lock);
    phy_change_channel((int)mhz,1,0,0);
    /* Offsets are those of this project's pinned ESP-IDF 5.5.5 C5 PHY. */
    uint16_t applied;memcpy(&applied,phy_param+288,sizeof(applied));
    s->applied_mhz=applied;s->band_5g=phy_param[42]!=0;
    _lock_release(&lock);
    return s->error=(s->applied_mhz==mhz&&s->band_5g)?ESP_OK:ESP_ERR_INVALID_STATE;
}

esp_err_t vrx_tuning_restore(vrx_tuning_t *s) {
    if(!s->saved)return ESP_OK;
    esp_err_t err=esp_wifi_set_band_mode(s->band);
    if(err==ESP_OK)err=esp_wifi_set_channel(s->channel,s->secondary);
    if(err==ESP_OK)s->saved=false;
    return s->error=err;
}

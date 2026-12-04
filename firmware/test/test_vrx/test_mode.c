/* SPDX-License-Identifier: GPL-3.0-only */
#include <assert.h>
#include <stdio.h>
#include "vrx_mode.h"
static bool radio_ok=true,usb_ok=true,exit_ok=true;
static unsigned acquires,enters,exits,releases;
static bool acquire(void){acquires++;return radio_ok;}
static bool enter(void){enters++;return usb_ok;}
static bool leave(void){exits++;return exit_ok;}
static void release(void){releases++;}
int main(void){
 vrx_mode_t mode={0};vrx_mode_ops_t ops={acquire,enter,leave,release};
 assert(vrx_mode_enter(&mode,true,true,&ops)==VRX_MODE_TIMING);assert(!acquires&&!mode.active);
 assert(vrx_mode_enter(&mode,false,false,&ops)==VRX_MODE_PINS);assert(!acquires);
 radio_ok=false;assert(vrx_mode_enter(&mode,false,true,&ops)==VRX_MODE_RADIO);assert(!enters&&!releases);
 radio_ok=true;usb_ok=false;assert(vrx_mode_enter(&mode,false,true,&ops)==VRX_MODE_USB);assert(releases==1&&!mode.active);
 usb_ok=true;assert(vrx_mode_enter(&mode,false,true,&ops)==VRX_MODE_OK);assert(mode.active);
 unsigned before=acquires;assert(vrx_mode_enter(&mode,false,true,&ops)==VRX_MODE_OK);assert(acquires==before);
 exit_ok=false;assert(!vrx_mode_exit(&mode,&ops));assert(mode.active&&releases==1);
 exit_ok=true;assert(vrx_mode_exit(&mode,&ops));assert(!mode.active&&releases==2);
 assert(vrx_mode_exit(&mode,&ops));assert(exits==2&&releases==2);
 for(unsigned i=0;i<1000;i++){assert(vrx_mode_enter(&mode,false,true,&ops)==VRX_MODE_OK);assert(vrx_mode_exit(&mode,&ops));}
 puts("VRX mode guards and 1000 ownership cycles passed");
}

/* Native engine regression vectors. SPDX-License-Identifier: GPL-3.0-or-later */
#include "lt_engine.h"
#include <assert.h>
#include <stdio.h>
static lt_event_t events[256];static unsigned count;static bool disk_ok=true;
static bool emit(const lt_event_t *v,void *ctx){(void)ctx;if(!disk_ok)return false;assert(count<256);events[count++]=*v;return true;}
static lt_engine_t e;
static void init(unsigned n,unsigned mode,unsigned target,unsigned tone){count=0;disk_ok=true;lt_engine_init(&e,emit,NULL);assert(lt_engine_start(&e,123,n,mode,10000,1000,tone,target,500));}
static void peak(unsigned seat,unsigned at){lt_engine_feed(&e,seat,500+at-50,74);lt_engine_feed(&e,seat,500+at,90);lt_engine_feed(&e,seat,500+at+10,90);lt_engine_feed(&e,seat,500+at+80,40);}
int main(void){
 init(1,0,3,0);assert(count==2);peak(0,200);assert(e.seats[0].anchor==200&&e.seats[0].count==0);peak(0,600);assert(e.seats[0].anchor==200&&events[count-1].kind==LT_SHORT);peak(0,1500);assert(events[count-1].at==1500&&events[count-1].lap_ms==1300&&e.seats[0].count==1);
 assert(!lt_engine_threshold(&e,0,56,56,2200));assert(!lt_engine_threshold(&e,8,90,20,2200));assert(lt_engine_threshold(&e,0,60,30,2200));
 init(2,2,2,1);peak(0,1500);peak(1,1700);peak(0,3000);assert(e.running&&e.seats[0].finished);peak(0,4500);assert(e.seats[0].count==2);peak(1,3500);assert(!e.running&&e.seats[1].count==2&&events[count-1].kind==LT_STOP);
 init(1,1,3,0);peak(0,1000);lt_engine_feed(&e,0,10400,80);lt_engine_feed(&e,0,10450,95);lt_engine_tick(&e,10500);assert(!e.running&&e.seats[0].count==1&&e.seats[0].anchor==9950&&events[count-1].at==10000);
 init(1,0,3,1);assert(!lt_engine_manual(&e,0,499));assert(lt_engine_manual(&e,0,2000));assert(e.seats[0].count==1&&events[count-1].manual==1);lt_engine_feed(&e,0,3400,80);assert(lt_engine_manual(&e,0,3500));lt_engine_feed(&e,0,3600,95);lt_engine_feed(&e,0,3700,30);assert(e.seats[0].anchor==3000&&e.seats[0].count==2&&events[count-1].kind==LT_SHORT);
 init(1,0,3,1);lt_engine_feed(&e,0,2000,80);lt_engine_feed(&e,0,2100,95);assert(lt_engine_threshold(&e,0,98,50,2150));lt_engine_feed(&e,0,2200,40);assert(e.seats[0].anchor==1600);
 init(1,0,3,0);disk_ok=false;peak(0,200);assert(!e.running&&e.failed);
 lt_engine_init(&e,emit,NULL);assert(!lt_engine_start(&e,1,0,0,10000,0,0,1,0));assert(!lt_engine_start(&e,1,9,0,10000,0,0,1,0));assert(!lt_engine_start(&e,1,1,3,10000,0,0,1,0));assert(!lt_engine_start(&e,1,1,0,999,0,0,1,0));
 count=0;disk_ok=true;assert(lt_engine_start(&e,321,8,0,10000,0,1,1,UINT64_C(0x100000000)));assert(lt_engine_manual(&e,7,UINT64_C(0x1000004d2)));assert(e.seats[7].anchor==1234);lt_engine_stop(&e,UINT64_C(0x100000500));assert(!e.running);
 puts("Native engine: peak/plateau, short laps, timed flush, target race, 8 seats, manual ordering, live thresholds, clock and storage failures passed.");return 0;
}

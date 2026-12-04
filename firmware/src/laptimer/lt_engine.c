/* Native clock and first-highest-peak timing, independent of the web page.
 * GPL-3.0-or-later. No dynamic allocation, radio or platform dependencies. */
#include "lt_engine.h"
#include <string.h>
static bool send(lt_engine_t *e,lt_event_t v){v.session=e->session;if(e->emit&&!e->emit(&v,e->ctx)){e->failed=true;e->running=false;return false;}return true;}
void lt_engine_init(lt_engine_t *e,lt_emit_fn fn,void *ctx){memset(e,0,sizeof(*e));e->emit=fn;e->ctx=ctx;for(unsigned i=0;i<LT_SEATS;i++){e->seats[i].enter=72;e->seats[i].exit=56;}}
bool lt_engine_start(lt_engine_t *e,uint32_t session,unsigned n,unsigned mode,uint32_t duration,uint32_t min_lap,unsigned start_mode,unsigned target,uint64_t start_at){
 if(e->running||!session||n<1||n>LT_SEATS||mode>2||start_mode>1||duration<1000||duration>3600000||min_lap>120000||target<1||target>100)return false;
 for(unsigned i=0;i<n;i++)if(e->seats[i].enter>100||e->seats[i].enter<=e->seats[i].exit)return false;
 e->n=n;e->mode=mode;e->duration=duration;e->min_lap=min_lap;e->start_mode=start_mode;e->target=target;e->start_at=start_at;e->session=session;e->failed=false;e->flushing=false;e->running=true;
 for(unsigned i=0;i<n;i++){lt_seat_t *s=&e->seats[i];s->active=s->finished=false;s->anchored=start_mode==1;s->anchor=s->count=s->pending=0;s->finish_at=0;}
 if(!send(e,(lt_event_t){.kind=LT_START,.seat=(uint8_t)n,.value=duration,.extra=min_lap,.level=(uint8_t)mode,.manual=(uint8_t)start_mode,.count=target}))return false;
 for(unsigned i=0;i<n;i++)if(!send(e,(lt_event_t){.kind=LT_CONFIG,.seat=i,.value=e->seats[i].frequency,.level=e->seats[i].enter,.manual=e->seats[i].exit}))return false;
 return true;
}
static void count_pass(lt_engine_t *e,unsigned i,uint32_t at,uint8_t peak,bool manual){
 lt_seat_t *s=&e->seats[i];if(!e->running||s->finished||(e->mode==1&&at>=e->duration))return;
 lt_event_t v={.seat=i,.at=at,.level=peak,.manual=manual,.count=s->count};
 if(!s->anchored){s->anchored=true;s->anchor=at;v.kind=LT_ANCHOR;send(e,v);return;}
 if(at<s->anchor)return;
 v.lap_ms=at-s->anchor;
 if(v.lap_ms<e->min_lap){v.kind=LT_SHORT;send(e,v);return;}
 s->anchor=at;s->count++;v.count=s->count;v.kind=LT_LAP;
 if(e->mode==2&&s->count>=e->target){s->finished=true;s->finish_at=at;}
 send(e,v);
}
static void drain(lt_engine_t *e,unsigned i,bool with_peak){
 lt_seat_t *s=&e->seats[i];unsigned k=0;
 while(k<s->pending&&(!with_peak||s->manual[k]<s->peak_at)){count_pass(e,i,s->manual[k],0,true);k++;}
 if(with_peak)count_pass(e,i,s->peak_at,s->peak,false);
 while(k<s->pending){count_pass(e,i,s->manual[k],0,true);k++;}s->pending=0;
}
void lt_engine_stop(lt_engine_t *e,uint64_t now){
 if(!e->running)return;uint32_t at=now>e->start_at?(uint32_t)(now-e->start_at):0;if(e->mode==1&&at>e->duration)at=e->duration;
 e->flushing=true;for(unsigned i=0;i<e->n;i++){lt_seat_t *s=&e->seats[i];drain(e,i,s->active);s->active=false;}e->flushing=false;
 if(e->running)send(e,(lt_event_t){.kind=LT_STOP,.at=at});e->running=false;
}
void lt_engine_tick(lt_engine_t *e,uint64_t now){
 if(!e->running||e->flushing||now<e->start_at)return;
 if(e->mode==1&&now-e->start_at>=e->duration){lt_engine_stop(e,e->start_at+e->duration);return;}
 if(e->mode==2){for(unsigned i=0;i<e->n;i++)if(!e->seats[i].finished)return;lt_engine_stop(e,now);}
}
void lt_engine_feed(lt_engine_t *e,unsigned i,uint64_t now,unsigned level){
 if(!e->running||i>=e->n||now<e->start_at||level>100)return;lt_engine_tick(e,now);if(!e->running)return;
 lt_seat_t *s=&e->seats[i];if(s->finished)return;uint32_t at=(uint32_t)(now-e->start_at);
 if(!s->active){if(level>=s->enter){s->active=true;s->peak=level;s->peak_at=at;}return;}
 if(level>s->peak){s->peak=level;s->peak_at=at;}
 if(level<=s->exit){s->active=false;drain(e,i,true);lt_engine_tick(e,now);}
}
bool lt_engine_manual(lt_engine_t *e,unsigned i,uint64_t now){
 if(!e->running||i>=e->n||now<e->start_at)return false;lt_engine_tick(e,now);if(!e->running)return false;lt_seat_t *s=&e->seats[i];if(s->finished||s->pending>=LT_MANUAL_QUEUE)return false;
 s->manual[s->pending++]=(uint32_t)(now-e->start_at);if(!s->active)drain(e,i,false);lt_engine_tick(e,now);return true;
}
bool lt_engine_threshold(lt_engine_t *e,unsigned i,unsigned enter,unsigned exit,uint64_t now){
 if(i>=LT_SEATS||enter>100||enter<=exit)return false;e->seats[i].enter=enter;e->seats[i].exit=exit;
 if(e->running)return send(e,(lt_event_t){.kind=LT_THRESHOLD,.seat=i,.at=now>e->start_at?(uint32_t)(now-e->start_at):0,.level=enter,.manual=exit});return true;
}

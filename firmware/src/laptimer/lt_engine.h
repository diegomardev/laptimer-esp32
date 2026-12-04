/* Laptimer ESP32 native race engine. GPL-3.0-or-later. */
#pragma once
#include <stdbool.h>
#include <stdint.h>
#define LT_SEATS 8
#define LT_MANUAL_QUEUE 8
enum {LT_START=1,LT_CONFIG,LT_ANCHOR,LT_LAP,LT_SHORT,LT_STOP,LT_THRESHOLD};
typedef struct {uint8_t kind,seat,level,manual;uint32_t at,lap_ms,count,session,value,extra;} lt_event_t;
typedef bool (*lt_emit_fn)(const lt_event_t *,void *);
typedef struct {uint8_t enter,exit;bool active,anchored,finished;uint32_t frequency,count,anchor,peak_at,finish_at;uint8_t peak;uint32_t manual[LT_MANUAL_QUEUE];unsigned pending;} lt_seat_t;
typedef struct {uint8_t n,mode,target,start_mode;uint32_t duration,min_lap,session;uint64_t start_at;bool running,failed,flushing;lt_seat_t seats[LT_SEATS];lt_emit_fn emit;void *ctx;} lt_engine_t;
void lt_engine_init(lt_engine_t *,lt_emit_fn,void *);
bool lt_engine_start(lt_engine_t *,uint32_t session,unsigned n,unsigned mode,uint32_t duration,uint32_t min_lap,unsigned start_mode,unsigned target,uint64_t start_at);
bool lt_engine_threshold(lt_engine_t *,unsigned seat,unsigned enter,unsigned exit,uint64_t now);
void lt_engine_feed(lt_engine_t *,unsigned seat,uint64_t now,unsigned level);
bool lt_engine_manual(lt_engine_t *,unsigned seat,uint64_t now);
void lt_engine_tick(lt_engine_t *,uint64_t now);
void lt_engine_stop(lt_engine_t *,uint64_t now);

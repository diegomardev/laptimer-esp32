/* SPDX-License-Identifier: GPL-3.0-only
 * Bounded, volatile VRX diagnostics. No RF writes or retained image data.
 * Sample at most 64 blocks and 32 adjacent pairs per block, before DSP.
 */
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>
#include <string.h>
#include <stdio.h>
#include <inttypes.h>
#define VIDEO_TRACE_RUNS 4u
typedef struct {
    uint32_t id, elapsed_us, blocks, produced, nodes, eofs, late;
    uint64_t lost, codes;
    uint32_t lines, vsyncs, pictures, sampled, pairs[2], equal[2];
    uint32_t owner, dump_mode, stack_addr;
    uint32_t cpu_mhz,work_cpb_x100,disc_cpb_x100,sync_cpb_x100,slice_cpb_x100,color_cpb_x100,max_block_us;
    uint8_t min, max, raw[16];
    char reason[16], command[24];
} video_run_trace_t;
typedef struct { uint32_t count; video_run_trace_t run[VIDEO_TRACE_RUNS]; } video_run_history_t;
static video_run_trace_t *video_run_begin(video_run_history_t *history) {
    uint32_t id=++history->count;
    video_run_trace_t *run=&history->run[(id-1)%VIDEO_TRACE_RUNS];
    memset(run,0,sizeof(*run));run->id=id;run->min=63;
    return run;
}
static void video_run_observe(video_run_trace_t *run,const uint8_t *raw,size_t size) {
    if(run->sampled>=64||size<96)return;
    if(!run->sampled)memcpy(run->raw,raw+32,sizeof(run->raw));
    run->sampled++;
    for(unsigned j=32;j<96;j++) {
        unsigned code=raw[j]&63u;
        run->codes|=UINT64_C(1)<<code;
        if(code<run->min)run->min=code;
        if(code>run->max)run->max=code;
        if(j<95){unsigned phase=j&1;run->pairs[phase]++;run->equal[phase]+=code==(raw[j+1]&63u);}
    }
}
static bool video_run_command(video_run_trace_t *run,const char *line) {
    if(!line[0])return false;
    snprintf(run->command,sizeof(run->command),"%.23s",line);return true;
}
static const video_run_trace_t *video_run_get(const video_run_history_t *history,unsigned back) {
    if(back>=VIDEO_TRACE_RUNS||back>=history->count)return NULL;
    return &history->run[(history->count-1-back)%VIDEO_TRACE_RUNS];
}
static void video_run_report(const video_run_history_t *history,unsigned back,char *out,size_t size) {
    const video_run_trace_t *r=video_run_get(history,back);
    if(!r){snprintf(out,size,"VRUN %u none\n",back);return;}
    char raw[33],command[sizeof(r->command)*2+1];
    static const char hex[]="0123456789abcdef";
    for(unsigned j=0;j<16;j++){raw[2*j]=hex[r->raw[j]>>4];raw[2*j+1]=hex[r->raw[j]&15];}raw[32]=0;
    unsigned n=0;while(n<sizeof(r->command)&&r->command[n]){unsigned c=(uint8_t)r->command[n];command[2*n]=hex[c>>4];command[2*n+1]=hex[c&15];n++;}command[2*n]=0;
    unsigned codes=0;for(unsigned j=0;j<64;j++)codes+=(unsigned)((r->codes>>j)&1);
    snprintf(out,size,"VRUN %u id %"PRIu32" us %"PRIu32" blocks %"PRIu32" produced %"PRIu32" nodes %"PRIu32" eofs %"PRIu32
        " lost %"PRIu64" late %"PRIu32" lines %"PRIu32" vsyncs %"PRIu32" pictures %"PRIu32
        " sampled %"PRIu32" codes %u min %u max %u pairs %"PRIu32"/%"PRIu32",%"PRIu32"/%"PRIu32
        " raw %s owner %08"PRIx32" dump_mode %08"PRIx32" end %s command_hex %s"
        " stack_addr %08"PRIx32" cpu_mhz %"PRIu32" work_cpb_x100 %"PRIu32" disc %"PRIu32" sync %"PRIu32" slice %"PRIu32" color %"PRIu32" max_block_us %"PRIu32"\n",
        back,r->id,r->elapsed_us,r->blocks,r->produced,r->nodes,r->eofs,r->lost,r->late,r->lines,r->vsyncs,r->pictures,
        r->sampled,codes,r->sampled?r->min:0,r->max,r->equal[0],r->pairs[0],r->equal[1],r->pairs[1],raw,r->owner,r->dump_mode,r->reason,command,r->stack_addr,r->cpu_mhz,r->work_cpb_x100,r->disc_cpb_x100,r->sync_cpb_x100,r->slice_cpb_x100,r->color_cpb_x100,r->max_block_us);
}

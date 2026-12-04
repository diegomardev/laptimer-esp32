/* SPDX-License-Identifier: GPL-3.0-only
 * Unified Laptimer/VRX receive-only mode. ESPsoup VFM/PARLIO by Peter
 * Holzhauser and contributors; D32 by Twotoz/C5VRX contributors.
 * See THIRD_PARTY.md. No event or NVS writes in this subsystem.
 */
#include <stdbool.h>
#include <stdint.h>
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "esp_attr.h"
#include "esp_cpu.h"
#include "esp_private/esp_clk.h"
#include "esp_timer.h"
#include "esp_heap_caps.h"
#include "esp_rom_crc.h"
#include "esp_rom_sys.h"
#include "esp_wifi.h"
#include "soc/soc.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "burst_serial.h"
#include "scanner.h"
#include "radio.h"
#include "lt_device.h"
#include "gpio_out.h"
#include "link.h"
#include "vrx.h"
#include "vrx_mode.h"
#include "vrx_tuning.h"
#define SRAM_OWNER_REG 0x60095004u
#define send_bytes burst_serial_send
static void reply(const char *text) { (void)send_bytes(text,strlen(text)); }
extern void phy_stop_tx_tone(unsigned);
extern void phy_pbus_workmode(void);
extern void phy_pbus_xpd_tx_off(void);
extern void phy_pbus_xpd_rx_on(unsigned);
extern void phy_set_rxclk_en(unsigned);
extern unsigned phy_chip_i2c_readReg(unsigned,unsigned,unsigned);
extern void phy_i2c_writeReg(unsigned,unsigned,unsigned,unsigned);
extern void force_rx_gain(unsigned,unsigned,unsigned);
typedef enum {GAIN_MANUAL,GAIN_HARDWARE} video_gain_mode_t;
static video_gain_mode_t gain_mode=GAIN_MANUAL;
static unsigned gain_code=34,frequency_mhz=5843;
static vrx_mode_t mode;
static bool rx_ready;
static vrx_tuning_t tuning;
static unsigned video_usb_bytes;
static unsigned gain_max(void) { unsigned n=(REG_READ(0x600a702c)>>8)&127;return n<90?n:0; }
static void gain_apply(void) { if(gain_code>gain_max())gain_code=gain_max();force_rx_gain(gain_mode==GAIN_MANUAL,gain_code,0); }
static void prepare_rx(void) {
    if(rx_ready)return;
    if(vrx_tuning_apply(&tuning,frequency_mhz)!=ESP_OK)return;
    phy_stop_tx_tone(1);phy_pbus_workmode();phy_pbus_xpd_tx_off();phy_pbus_xpd_rx_on(1);phy_set_rxclk_en(1);
    gain_apply();rx_ready=true;
}
static void rx_analog_apply(unsigned saved[2]) { for(unsigned j=0;j<2;j++)saved[j]=phy_chip_i2c_readReg(0x67,1,6+j); }
static void rx_analog_restore(const unsigned saved[2]) { (void)saved; }
#include "dump.h"
/* Same lower-bank snapshot aperture as the standalone receiver. The LT
 * scanner is held; its transient RF caches are rebuilt on release. */
static const char *fast_capture(unsigned n,unsigned div,uint32_t *elapsed) {
    if(n>16380)return "ERR capture_size\n";
    uint32_t owner;dump_arm(div,n,false,&owner);
    int64_t start=esp_timer_get_time();dump_go();
    while(!(REG_READ(DUMP_CTRL)&(1u<<18))&&esp_timer_get_time()-start<20000){}
    bool done=(REG_READ(DUMP_CTRL)&(1u<<18))!=0;
    *elapsed=(uint32_t)(esp_timer_get_time()-start);dump_halt(owner);
    return done?NULL:"ERR capture_timeout\n";
}
#include "dc_cal.h"
#include "usb_ring.h"
#define VFP_ATTR IRAM_ATTR
#define DM_CYC() esp_cpu_get_cycle_count()
#include "demod_dsp.h"
#include "video_run_trace.h"
#include "video_stream_stats.h"
typedef struct {
    size_t dma_bytes,rf_bytes;
    uintptr_t tab,out,cout,bins,runs;
} dm_layout_t;
typedef struct { vf_t last; vc_t config,color_last; video_run_history_t runs; dm_layout_t memory; } vrx_stats_t;
static vrx_stats_t *vrx_stats;
#define vf_last (vrx_stats->last)
#define vc_cfg (vrx_stats->config)
#define vc_last (vrx_stats->color_last)
#define video_runs (vrx_stats->runs)
#define dm_layout (vrx_stats->memory)
static bool vf_have,vc_have;
#include "video_memory.h"
/* Keep the frequently accessed DSP buffers in normal DMA-capable SRAM as
 * the independent receiver does. The reserved RF scratch is a bounded
 * fallback; image storage remains separate from the incoming DMA ring. */
static size_t dm_used;
static bool dm_is_rf_pointer(const void *p) {
    uintptr_t address=(uintptr_t)p;
    return address>=VIDEO_RF_BASE && address<VIDEO_RF_BASE+0x20000u;
}
static void *dm_fast_alloc(size_t n) {
    void *result=heap_caps_malloc(n,MALLOC_CAP_DMA|MALLOC_CAP_8BIT);
    if(result){dm_layout.dma_bytes+=n;return result;}
    result=video_scratch_take((uint8_t *)(VIDEO_RF_BASE+VIDEO_SCRATCH_OFFSET),&dm_used,n);
    if(result)dm_layout.rf_bytes=dm_used;
    return result;
}
static void dm_fast_free(void *p) {
    if(p&&!dm_is_rf_pointer(p))free(p);
}
static void dm_release(void) {
    dm_used=0;memset(&dm_layout,0,sizeof(dm_layout));
}
static void dm_memory_report(char *out,size_t size) {
    snprintf(out,size,"hot_dma %zu hot_rf %zu hot_tab %08"PRIxPTR" hot_out %08"PRIxPTR
        " hot_cout %08"PRIxPTR" hot_bins %08"PRIxPTR" hot_runs %08"PRIxPTR,
        dm_layout.dma_bytes,dm_layout.rf_bytes,dm_layout.tab,dm_layout.out,
        dm_layout.cout,dm_layout.bins,dm_layout.runs);
}
static uint8_t *video_frame_buffer(unsigned pixels,unsigned segments) {
    return video_picture_bytes(pixels,segments)?(uint8_t *)(VIDEO_RF_BASE+VIDEO_PICTURE_OFFSET):NULL;
}
static int32_t vf_khz(const vf_t *s,int32_t z16) {
    if(s->src==2)return (int32_t)(-((int64_t)s->pol*z16*32+17*16)*s->fin/(16ll*21*1024*1000));
    return (int32_t)(-(int64_t)s->pol*z16*s->fin/(16ll*1024*1000));
}
static unsigned vf_state(const vf_t *s) { return(s->locked?1u:0)|(s->vlocked?2u:0)|(s->std==2?4u:0)|(s->pol>0?8u:0); }
#include "capture.h"
#include "run.h"

bool vrx_active(void) { return mode.active; }
static bool acquire_radio(void) {
    if(!scanner_radio_acquire(2000))return false;
    lt_device_pause_clock(true);
    /* Restore the same fresh NULL-mode WiFi baseline used at standalone boot. */
    radio_sleep();radio_wake();
    return true;
}
static void release_radio(void) {
    scanner_radio_release();
    lt_device_pause_clock(false);
}
static const vrx_mode_ops_t mode_ops={acquire_radio,link_video_enter,link_video_exit,release_radio};
static esp_err_t leave(void) {
    if(!mode.active)return ESP_OK;
    esp_err_t restored=vrx_tuning_restore(&tuning);
    if(restored!=ESP_OK)return restored;
    phy_pbus_workmode();rx_ready=false;dc_forced=false;
    if(!vrx_mode_exit(&mode,&mode_ops))return ESP_ERR_NO_MEM;
    free(vrx_stats);vrx_stats=NULL;vf_have=vc_have=false;return ESP_OK;
}
static void stats(void) {
    char h[768],memory[192];dm_memory_report(memory,sizeof(memory));
    snprintf(h,sizeof(h),"DSTAT vfm blocks %u lines %u out %u relocks %u std %d frames %u dropped %u heap_free %u largest %u picture_reserved %u scratch %u usb_ring %u state_addr %08"PRIxPTR" vc_addr %08"PRIxPTR" %s\n",
             (unsigned)(vf_have?vf_last.blocks:0),(unsigned)(vf_have?vf_last.lines:0),(unsigned)(vf_have?vf_last.l_out:0),(unsigned)(vf_have?vf_last.relocks:0),vf_have?vf_last.std:0,video_picture.complete,video_picture.dropped,(unsigned)heap_caps_get_free_size(MALLOC_CAP_8BIT),(unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT),VIDEO_PICTURE_BYTES,VIDEO_SCRATCH_BYTES,video_usb_bytes,(uintptr_t)vrx_stats,(uintptr_t)&vc_cfg,memory);reply(h);
}
bool vrx_command(const char *line) {
    if(!strcmp(line,"VRX ENTER")) {
        bool pins_free=true;
        for(unsigned k=0;k<8;k++)if(gpio_out_get(pc_pins[k],false)!=GPIO_OUT_NONE)pins_free=false;
        bool was_active=mode.active;
        vrx_mode_result_t result=vrx_mode_enter(&mode,lt_device_running(),pins_free,&mode_ops);
        if(result!=VRX_MODE_OK){
            const char *why=result==VRX_MODE_TIMING?"ERR vrx_timing_running\n":result==VRX_MODE_PINS?"ERR vrx_gpio_in_use\n":result==VRX_MODE_RADIO?"ERR vrx_radio_busy\n":"ERR vrx_usb_busy\n";
            link_text(why);return true;
        }
        /* The normal USB queue has now been released. Allocate active DSP
         * state only in main DMA-capable SRAM: generic calloc could place VC
         * configuration in slow LP SRAM before the queue was released. */
        bool fresh_stats=vrx_stats==NULL;
        if(fresh_stats){
            vrx_stats=heap_caps_calloc(1,sizeof(*vrx_stats),MALLOC_CAP_DMA|MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT);
            if(!vrx_stats){
                esp_err_t rollback=leave();
                if(rollback==ESP_OK)link_text("ERR vrx_memory\n");
                else link_printf("ERR vrx_memory rollback %s\n",esp_err_to_name(rollback));
                return true;
            }
        }
        if(!was_active||fresh_stats){rx_ready=false;video_frame_mode=true;video_bs_selected=1;}
        reply("OK VRX ENTER\n");return true;
    }
    if(!strcmp(line,"VRX EXIT")) {
        esp_err_t err=leave();
        if(err==ESP_OK)link_text("OK VRX EXIT\n");
        else {char h[96];snprintf(h,sizeof(h),"ERR vrx_exit %s\n",esp_err_to_name(err));reply(h);}
        return true;
    }
    if(!mode.active)return false;
    /* A fresh Laptimer browser can recover ownership after another tab closed.
     * Switching during VFM first requires STOP (the run loop owns input). */
    if(!strcmp(line,"LT INFO")){if(leave()!=ESP_OK){reply("ERR vrx_exit\n");return true;}return false;}
    /* If allocation failed and USB rollback could not finish, keep EXIT /
     * ENTER / LT INFO recoverable without dereferencing absent DSP state. */
    if(!vrx_stats){reply("ERR vrx_memory\n");return true;}
    if(!strncmp(line,"LT ",3)){reply("LT ERR vrx_active\n");return true;}
    if(!strcmp(line,"INFO")){reply("C5SDR laptimer-0.3.11 VRX\n");return true;}
    if(!strcmp(line,"CAPS")){reply("CAPS DEMODFM PARLIO VFMCOLOR VBSD32 VFRAMES LAPTIMER UNIFIED VRXTRACE LIVEVFS\n");return true;}
    unsigned n;char x;
    if(sscanf(line,"FREQ %u %c",&n,&x)==1&&n>=5342&&n<=5948){frequency_mhz=n;rx_ready=false;dc_forced=false;prepare_rx();if(rx_ready)reply("OK\n");else {char h[96];snprintf(h,sizeof(h),"ERR vrx_tune %s\n",esp_err_to_name(tuning.error));reply(h);}}
    else if(sscanf(line,"GAIN MANUAL %u %c",&n,&x)==1&&n>=30&&n<=45){phy_pbus_workmode();dc_forced=false;gain_code=n;gain_apply();reply("OK\n");}
    else if(!strcmp(line,"GAIN?")){char h[80];snprintf(h,sizeof(h),"GAIN MANUAL %u max %u\n",gain_code,gain_max());reply(h);}
    else if(!strcmp(line,"VFMSRC 1")||!strcmp(line,"PLSB AUTO")){pc_lsb=-1;reply("OK\n");}
    else if(sscanf(line,"PVBS %u %c",&n,&x)==1&&n<=1){video_bs_selected=n;reply("OK\n");}
    else if(sscanf(line,"PVFRAME %u %c",&n,&x)==1&&n<=1){video_frame_mode=n;reply("OK\n");}
    else if(!strcmp(line,"PVBS?"))reply(video_bs_selected?"PVBS 1 D32-RX-CVBS6\n":"PVBS 0 IQ-CPU\n");
    else if(!strcmp(line,"PVFRAME?")){char h[128];snprintf(h,sizeof(h),"PVFRAME %u complete %u dropped %u ny %u nc %u bytes %u\n",video_frame_mode,video_picture.complete,video_picture.dropped,video_picture.ny,video_picture.nc,video_picture.bytes);reply(h);}
    else if(!strncmp(line,"VRUN? ",6)){unsigned back;char extra;char h[896];if(sscanf(line+6,"%u %c",&back,&extra)!=1||back>=VIDEO_TRACE_RUNS)reply("ERR vrun_args\n");else {video_run_report(&video_runs,back,h,sizeof(h));reply(h);}}
    else if(!strcmp(line,"DSTAT?"))stats();
    else if(!strcmp(line,"DCCAL?"))dc_report();
    else if(!strcmp(line,"PCFG?")){char h[512],memory[192];dm_memory_report(memory,sizeof(memory));snprintf(h,sizeof(h),"PCFG UNIFIED rx_addr 40820000 ring 57344 picture_addr 40830000 scratch 24576 freq_mhz %u phy_mhz %u band_5g %u tune driver error %s state_addr %08"PRIxPTR" vc_addr %08"PRIxPTR" %s\n",frequency_mhz,tuning.applied_mhz,tuning.band_5g,esp_err_to_name(tuning.error),(uintptr_t)vrx_stats,(uintptr_t)&vc_cfg,memory);reply(h);}
    else if(!strcmp(line,"PSTAT?")){char h[160];snprintf(h,sizeof(h),"PSTAT blocks %u lost %llu overruns %u late %u lsb %u peak %u\n",(unsigned)(pe_have?pe_last.blocks:0),(unsigned long long)(pe_have?pe_last.lost:0),(unsigned)(pe_have?pe_last.overruns:0),(unsigned)(pe_have?pe_last.late:0),pc_last_lsb,pc_last_peak);reply(h);}
    else if(!strncmp(line,"VFM ",4)){
        unsigned div;int nn=0;vf_t s;
        if(sscanf(line+4,"%u%n",&div,&nn)!=1||(div!=2&&div!=3)||!vf_parse(line+4+nn,&s)||s.D!=2||!(s.px==64||s.px==128||s.px==256))reply("ERR vfm_args\n");
        else vfm_run_p8(&s);
    }
    else if(!strcmp(line,"STOP"))reply("OK STOP\n");
    else reply("ERR vrx_command\n");
    return true;
}

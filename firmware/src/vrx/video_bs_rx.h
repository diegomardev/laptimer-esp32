/* SPDX-License-Identifier: GPL-3.0-only
 * Single RX BitScrambler experiment extending C5VRX's investigated RX route.
 * Reuses its unmodified D32 program. No TX engine, DAC or persistent writes.
 */
#pragma once
#include "driver/bitscrambler.h"
BITSCRAMBLER_PROGRAM(video_d32, "video_d32");
static bitscrambler_handle_t video_bs_rx;
static bool video_bs_enabled;
static unsigned video_bs_selected;  // 0: baseline IQ; 1: D32 CVBS experiment
static void video_bs_close(void) {
    if (!video_bs_rx) return;
    if (video_bs_enabled) (void)bitscrambler_disable(video_bs_rx);
    bitscrambler_free(video_bs_rx);
    video_bs_rx = NULL;
    video_bs_enabled = false;
}
static esp_err_t video_bs_open(void) {
    const bitscrambler_config_t cfg = {.dir = BITSCRAMBLER_DIR_RX,
                                      .attach_to = SOC_BITSCRAMBLER_ATTACH_PARL_IO};
    esp_err_t err = bitscrambler_new(&cfg, &video_bs_rx);
    if (err == ESP_OK) {
        err = bitscrambler_enable(video_bs_rx);
        video_bs_enabled = err == ESP_OK;
    }
    if (err == ESP_OK) err = bitscrambler_load_program(video_bs_rx, video_d32);
    if (err == ESP_OK) err = bitscrambler_reset(video_bs_rx);
    if (err == ESP_OK) err = bitscrambler_start(video_bs_rx);
    if (err != ESP_OK) video_bs_close();
    return err;
}

/* SPDX-License-Identifier: GPL-3.0-or-later
 * ESP32-C5 driver-assisted tuning adapted from ESPsoup / Peter Holzhauser,
 * main/targets/esp32c5/tuning.h, revision 0a7a405b370b349c056184950aa54db4e6e92c04.
 * Exclusive VRX ownership; no persistent settings are written.
 */
#pragma once
#include <stdbool.h>
#include "esp_wifi.h"
typedef struct {
    bool saved;
    wifi_band_mode_t band;
    uint8_t channel;
    wifi_second_chan_t secondary;
    unsigned requested_mhz,applied_mhz,band_5g;
    esp_err_t error;
} vrx_tuning_t;
esp_err_t vrx_tuning_apply(vrx_tuning_t *state,unsigned mhz);
esp_err_t vrx_tuning_restore(vrx_tuning_t *state);

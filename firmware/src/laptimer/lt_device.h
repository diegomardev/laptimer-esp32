/* SPDX-License-Identifier: GPL-3.0-or-later */
#pragma once
#include "esp_err.h"
#include <stdbool.h>
#include <stdint.h>
esp_err_t lt_device_init(void);
bool lt_device_command(const char *line);
void lt_device_feed(unsigned seat,uint64_t capture_us,float rssi_dbfs);

bool lt_device_running(void);

/* No timing session may be active when the exclusive VRX lease starts. */
void lt_device_pause_clock(bool paused);

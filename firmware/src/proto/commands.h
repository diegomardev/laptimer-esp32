#pragma once
#include "esp_err.h"
/* Reserve the C5 command/VRX task stack in main SRAM before WiFi and the
 * scanner fragment the heap. Other targets need no early reservation. */
esp_err_t commands_task_prepare(void);
esp_err_t commands_task_start(void);

#pragma once
#include <stdint.h>
#define RADIO_GAIN_MANUAL 0
#define RADIO_GAIN_HARDWARE 1
typedef struct {int gain_mode;uint8_t gain;} scan_config_t;
typedef struct {uint8_t gain_max;} radio_caps_t;
const radio_caps_t *radio_caps(void);
void scanner_get_config(scan_config_t *);
void scanner_set_config(const scan_config_t *);

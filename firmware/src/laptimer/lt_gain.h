/* Small persistent receiver setting, separate from the event snapshot. */
#pragma once
#include <stdbool.h>
#include <stdint.h>
void lt_gain_init(void);
uint8_t lt_gain_value(void);
bool lt_gain_command(const char *line,bool running);

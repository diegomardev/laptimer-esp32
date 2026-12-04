/* SPDX-License-Identifier: GPL-3.0-or-later */
#pragma once
#include <stdbool.h>
#include <stdint.h>
bool wifi_names_reserve(void);
void wifi_names_cancel(void);
bool wifi_names_busy(void);
void wifi_names_run(unsigned band);

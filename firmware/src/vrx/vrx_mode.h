/* SPDX-License-Identifier: GPL-3.0-only */
#pragma once
#include <stdbool.h>
typedef struct { bool active; } vrx_mode_t;
typedef struct {
    bool (*acquire_radio)(void);
    bool (*enter_usb)(void);
    bool (*exit_usb)(void);
    void (*release_radio)(void);
} vrx_mode_ops_t;
typedef enum { VRX_MODE_OK, VRX_MODE_TIMING, VRX_MODE_PINS, VRX_MODE_RADIO, VRX_MODE_USB } vrx_mode_result_t;
/* Called by the sole command task; no timing command runs concurrently. */
vrx_mode_result_t vrx_mode_enter(vrx_mode_t *, bool timing, bool pins_free, const vrx_mode_ops_t *);
bool vrx_mode_exit(vrx_mode_t *, const vrx_mode_ops_t *);

/* SPDX-License-Identifier: GPL-3.0-only */
#include "vrx_mode.h"
vrx_mode_result_t vrx_mode_enter(vrx_mode_t *m,bool timing,bool pins_free,const vrx_mode_ops_t *o) {
    if(m->active)return VRX_MODE_OK;
    if(timing)return VRX_MODE_TIMING;
    if(!pins_free)return VRX_MODE_PINS;
    if(!o->acquire_radio())return VRX_MODE_RADIO;
    if(!o->enter_usb()){o->release_radio();return VRX_MODE_USB;}
    m->active=true;return VRX_MODE_OK;
}
bool vrx_mode_exit(vrx_mode_t *m,const vrx_mode_ops_t *o) {
    if(!m->active)return true;
    /* Keep exclusive RF ownership if USB reinstall fails, permitting a retry. */
    if(!o->exit_usb())return false;
    m->active=false;o->release_radio();return true;
}

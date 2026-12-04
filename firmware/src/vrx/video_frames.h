/* SPDX-License-Identifier: GPL-3.0-only
 * Complete progressive pictures assembled on the C5 from ONE analogue field.
 * Video decoding/line numbering: ESPsoup / Peter Holzhauser; D32 front end:
 * Twotoz and the C5VRX contributors. No rows from another field are reused.
 * A 2:1 vertical reduction bounds RAM/USB. Missing fields are discarded.
 */
#pragma once
#include <stdbool.h>
static bool video_frame_mode;
typedef struct {
    uint8_t *data;
    unsigned width, height, segments, standard, field;
    unsigned ny, nc, bytes, sent, complete, dropped;
    int last_row;
    uint32_t stamp, crc;
    unsigned crc_at;
    bool active, pending, header_sent;
    uint8_t y_seen[144], c_seen[72];
} video_picture_t;
static video_picture_t video_picture;
static void video_picture_abort(void) {
    if (video_picture.active) video_picture.dropped++;
    video_picture.active = false;
}
static int video_picture_row(const vf_t *s, unsigned flags) {
    if (!(flags & VF_F_VLOCK) || (flags & VF_F_VBI)) return -1;
    int first = s->std == 2 ? ((flags & VF_F_FIELD2) ? 285 : 22)
                            : ((flags & VF_F_FIELD2) ? 336 : 23);
    int r = (int)s->lineno - first, rows = s->std == 2 ? 240 : 288;
    return r >= 0 && r < rows ? r : -1;
}
static void video_picture_line(const vf_t *s, unsigned flags, uint32_t stamp) {
    video_picture_t *f = &video_picture;
    if (!video_frame_mode || !f->data) return;
    int row = video_picture_row(s, flags);
    // Missing V-sync must never let a later scan fill holes in an older one,
    // even if the decoder's 8-bit field counter has not advanced.
    unsigned max_age16=(s->std==2?18000u:21000u)*16u;
    if (f->active && (!(flags & VF_F_VLOCK) || f->field != s->fieldcnt ||
            f->standard != (unsigned)s->std || (uint32_t)(stamp-f->stamp)>max_age16 ||
            (row>=0 && row<=f->last_row))) video_picture_abort();
    if(f->active && row>=0)f->last_row=row;
    if (row != 0 || f->pending || f->active) return;
    f->width = s->px; f->height = s->std == 2 ? 120 : 144;
    f->standard = (unsigned)s->std; f->field = s->fieldcnt; f->stamp = stamp;
    f->ny = f->nc = 0; f->last_row=0;
    memset(f->y_seen,0,sizeof(f->y_seen)); memset(f->c_seen,0,sizeof(f->c_seen));
    f->active = true;
}
static bool video_picture_y(const vf_t *s, unsigned flags) {
    int row = video_picture_row(s,flags);
    return video_picture.active && video_picture.field == s->fieldcnt && row >= 0 && !(row & 1);
}
static void video_picture_color_select(const vf_t *s, unsigned flags, int *col, int *pre) {
    int row = video_picture_row(s,flags);
    bool active = video_picture.active && video_picture.field == s->fieldcnt && row >= 0;
    *col = active && (row & 7) == 2;
    *pre = active && (row & 7) == 1;
}
static void video_picture_finish(void) {
    video_picture_t *f = &video_picture;
    if (!f->active || f->ny != f->height || (f->segments && f->nc != f->height/4)) return;
    // Fill the intervening UV rows from this same field only. One measured
    // chroma row per eight physical lines bounds peak CPU load; interpolate
    // after completion, never from an earlier picture.
    if (f->segments) {
        unsigned stride=f->segments*2,rows=f->height/2;
        int8_t *uv=(int8_t *)(f->data+f->width*f->height);
        for(unsigned r=1;r<rows;r+=2)for(unsigned k=0;k<stride;k++){
            unsigned next=r+1<rows?r+1:r-1;
            uv[r*stride+k]=(int8_t)(((int)uv[(r-1)*stride+k]+uv[next*stride+k])/2);
        }
    }
    f->bytes = f->height * (f->width + f->segments);
    f->sent = 0; f->crc_at=0; f->crc=0; f->header_sent = false; f->pending = true; f->active = false; f->complete++;
}
static void video_picture_luma(const vf_t *s, unsigned flags, const uint8_t *pixels) {
    video_picture_t *f = &video_picture;
    if (!video_frame_mode || !video_picture_y(s,flags)) return;
    unsigned r = (unsigned)video_picture_row(s,flags)/2;
    if (!f->y_seen[r]) { f->y_seen[r]=1; f->ny++; }
    memcpy(f->data + r*f->width,pixels,f->width);
    video_picture_finish();
}
static void video_picture_chroma(const vf_t *s, unsigned flags, const uint8_t *record) {
    video_picture_t *f = &video_picture;
    int col,pre; video_picture_color_select(s,flags,&col,&pre);
    if (!video_frame_mode || !col || !f->segments) return;
    unsigned r = (unsigned)video_picture_row(s,flags)/4;
    if (!f->c_seen[r]) { f->c_seen[r]=1; f->nc++; }
    uint8_t *dst = f->data + f->width*f->height + r*f->segments*2;
    // A weak burst contributes neutral chroma from this field, never old UV.
    if (record[3] < 4) memset(dst,0,f->segments*2);
    else memcpy(dst,record+10,f->segments*2);
    video_picture_finish();
}

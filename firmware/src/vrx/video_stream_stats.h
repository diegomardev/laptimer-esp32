/* SPDX-License-Identifier: GPL-3.0-only
 * Bounded text telemetry; transport must serialize this outside picture payloads.
 * Formatting only: no timers, radio calls, allocation or persistent writes.
 */
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <inttypes.h>
#include <stdio.h>

typedef struct {
    uint32_t elapsed_ms, blocks, lines, vsyncs, frames, dropped;
    uint32_t ny, height, nc;
    uint64_t lost;
    uint32_t late, status;
} video_stream_stats_t;

/* Returns false and clears a writable output on invalid input/truncation.
 * A 512-byte buffer holds all fields even at their unsigned type maxima.
 */
static inline bool video_stream_stats_format(char *out, size_t capacity,
                                              const video_stream_stats_t *stats) {
    if (!out || !capacity) return false;
    out[0] = '\0';
    if (!stats || stats->status > 15u) return false;
    int n = snprintf(out, capacity,
        "VFS {\"elapsed_ms\":%" PRIu32 ",\"blocks\":%" PRIu32 ",\"lines\":%" PRIu32
        ",\"vsyncs\":%" PRIu32 ",\"frames\":%" PRIu32 ",\"dropped\":%" PRIu32
        ",\"ny\":%" PRIu32 ",\"height\":%" PRIu32 ",\"nc\":%" PRIu32
        ",\"lost\":%" PRIu64 ",\"late\":%" PRIu32 ",\"status\":%" PRIu32 "}\n",
        stats->elapsed_ms, stats->blocks, stats->lines, stats->vsyncs,
        stats->frames, stats->dropped, stats->ny, stats->height, stats->nc,
        stats->lost, stats->late, stats->status);
    if (n < 0 || (size_t)n >= capacity) {
        out[0] = '\0';
        return false;
    }
    return true;
}

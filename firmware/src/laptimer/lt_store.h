/* Transactional event snapshots, separate from the timing journal. GPL-3.0-or-later. */
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>
typedef bool (*lt_store_read_fn)(void *,uint32_t,void *,size_t);
typedef bool (*lt_store_write_fn)(void *,uint32_t,const void *,size_t);
typedef bool (*lt_store_erase_fn)(void *,uint32_t,size_t);
typedef struct {
 void *ctx;lt_store_read_fn read;lt_store_write_fn write;lt_store_erase_fn erase;
 uint32_t bank_size,next[2],bank,revision,length,crc,data_at;
 uint32_t snapshot_revision,patches,full_end;
 bool uploading,failed,upload_patch;uint32_t upload_at,upload_len,upload_crc,received;
} lt_store_t;
uint32_t lt_store_crc(uint32_t,const void *,size_t);
bool lt_store_init(lt_store_t *);
bool lt_store_begin(lt_store_t *,uint32_t base,uint32_t length,uint32_t crc,bool allow_erase);
bool lt_store_patch(lt_store_t *,uint32_t base,uint32_t length,uint32_t crc);
uint32_t lt_store_patch_capacity(const lt_store_t *);
bool lt_store_delta_info(lt_store_t *,uint32_t revision,uint32_t *length,uint32_t *crc);
bool lt_store_read_delta(lt_store_t *,uint32_t revision,uint32_t offset,void *,size_t);
bool lt_store_chunk(lt_store_t *,uint32_t offset,const void *,size_t);
bool lt_store_commit(lt_store_t *);
bool lt_store_read(lt_store_t *,uint32_t revision,uint32_t offset,void *,size_t);

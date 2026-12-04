/* Two append-only banks. The previous committed snapshot survives interrupted
 * uploads, bank rotation and power loss. No full snapshot is held in SRAM. */
#include "lt_store.h"
#include <string.h>
#define MAGIC 0x31535645u
#define COMMIT 0x54494d43u
#define PAGE 4096u
#define SMALL 256u
typedef struct {uint32_t magic,revision,length,crc,allocation,reserved[2],check;} header_t;
typedef struct {uint32_t magic,revision,crc,check;} footer_t;
_Static_assert(sizeof(header_t)==32,"snapshot header");
uint32_t lt_store_crc(uint32_t prior,const void *data,size_t length){
 uint32_t c=~prior;const uint8_t *p=data;while(length--){c^=*p++;for(unsigned i=0;i<8;i++)c=(c>>1)^((0u-(c&1u))&0xedb88320u);}return ~c;
}
static bool payload_crc(lt_store_t *s,uint32_t at,uint32_t length,uint32_t expected){
 uint8_t block[128];uint32_t crc=0;while(length){uint32_t n=length>sizeof(block)?sizeof(block):length;if(!s->read(s->ctx,at,block,n))return false;crc=lt_store_crc(crc,block,n);at+=n;length-=n;}return crc==expected;
}
bool lt_store_init(lt_store_t *s){
 if(!s->read||!s->write||!s->erase||s->bank_size<PAGE||s->bank_size%PAGE)return false;
 s->revision=s->length=s->crc=s->data_at=s->bank=s->snapshot_revision=s->patches=s->full_end=0;s->uploading=s->failed=s->upload_patch=false;
 for(unsigned bank=0;bank<2;bank++){
  uint32_t off=0;while(off+sizeof(header_t)+sizeof(footer_t)<=s->bank_size){header_t h;if(!s->read(s->ctx,bank*s->bank_size+off,&h,sizeof(h)))return false;
   bool empty=true;for(unsigned i=0;i<sizeof(h);i++)if(((uint8_t *)&h)[i]!=255)empty=false;
   if(empty)break;
   uint32_t align=h.reserved[0]==1?SMALL:PAGE;
   if(h.magic!=MAGIC||!h.revision||h.length<1||h.length>s->bank_size-64||h.reserved[0]>1||h.allocation%align||h.allocation<align||h.allocation>s->bank_size-off||h.allocation<sizeof(h)+h.length+sizeof(footer_t)||lt_store_crc(0,&h,28)!=h.check){off=s->bank_size;break;}
   footer_t f;uint32_t at=bank*s->bank_size+off+sizeof(h);
   if(!s->read(s->ctx,at+h.length,&f,sizeof(f)))return false;
   if(f.magic==COMMIT&&f.revision==h.revision&&f.crc==h.crc&&lt_store_crc(0,&f,12)==f.check&&payload_crc(s,at,h.length,h.crc)){
    if(!h.reserved[0]&&h.revision>s->snapshot_revision){s->revision=s->snapshot_revision=h.revision;s->length=h.length;s->crc=h.crc;s->data_at=at;s->bank=bank;s->patches=0;s->full_end=bank*s->bank_size+off+h.allocation;}
    else if(h.reserved[0]==1&&bank==s->bank&&h.reserved[1]==s->snapshot_revision&&h.revision==s->revision+1){s->revision++;s->patches++;}
   }off+=h.allocation;
  }s->next[bank]=off;
 }return true;
}
bool lt_store_begin(lt_store_t *s,uint32_t base,uint32_t length,uint32_t crc,bool allow_erase){
 s->uploading=false;s->upload_patch=false;
 if(s->failed||base!=s->revision||s->revision==UINT32_MAX||!length||length>s->bank_size-64)return false;
 uint32_t allocation=(sizeof(header_t)+length+sizeof(footer_t)+PAGE-1)/PAGE*PAGE,bank=s->bank;
 if(allocation>s->bank_size)return false;
 if(s->next[bank]+allocation>s->bank_size){
  if(!allow_erase)return false;bank=1-bank;
  if(!s->erase(s->ctx,bank*s->bank_size,s->bank_size)){s->failed=true;return false;}s->next[bank]=0;
 }
 uint32_t at=bank*s->bank_size+s->next[bank];s->next[bank]+=allocation;
 header_t h={.magic=MAGIC,.revision=s->revision+1,.length=length,.crc=crc,.allocation=allocation};h.check=lt_store_crc(0,&h,28);
 if(!s->write(s->ctx,at,&h,sizeof(h))){s->failed=true;return false;}
 s->upload_at=at;s->upload_len=length;s->upload_crc=crc;s->received=0;s->uploading=true;return true;
}
uint32_t lt_store_patch_capacity(const lt_store_t *s){
 uint32_t free=s->bank_size-s->next[s->bank];return free>=SMALL?(free/SMALL)*SMALL-64:0;
}
bool lt_store_patch(lt_store_t *s,uint32_t base,uint32_t length,uint32_t crc){
 s->uploading=false;s->upload_patch=false;
 if(s->failed||!s->snapshot_revision||base!=s->revision||s->revision==UINT32_MAX||!length||length>lt_store_patch_capacity(s))return false;
 uint32_t allocation=(sizeof(header_t)+length+sizeof(footer_t)+SMALL-1)/SMALL*SMALL;
 uint32_t at=s->bank*s->bank_size+s->next[s->bank];s->next[s->bank]+=allocation;
 header_t h={.magic=MAGIC,.revision=s->revision+1,.length=length,.crc=crc,.allocation=allocation,.reserved={1,s->snapshot_revision}};h.check=lt_store_crc(0,&h,28);
 if(!s->write(s->ctx,at,&h,sizeof(h))){s->failed=true;return false;}
 s->upload_at=at;s->upload_len=length;s->upload_crc=crc;s->received=0;s->uploading=s->upload_patch=true;return true;
}
bool lt_store_chunk(lt_store_t *s,uint32_t offset,const void *data,size_t n){
 if(!s->uploading||offset!=s->received||!n||n>s->upload_len-s->received)return false;
 if(!s->write(s->ctx,s->upload_at+sizeof(header_t)+offset,data,n)){s->uploading=false;s->failed=true;return false;}s->received+=n;return true;
}
bool lt_store_commit(lt_store_t *s){
 if(!s->uploading||s->received!=s->upload_len)return false;
 s->uploading=false;uint32_t at=s->upload_at+sizeof(header_t);
 if(!payload_crc(s,at,s->upload_len,s->upload_crc))return false;
 footer_t f={.magic=COMMIT,.revision=s->revision+1,.crc=s->upload_crc};f.check=lt_store_crc(0,&f,12);
 if(!s->write(s->ctx,at+s->upload_len,&f,sizeof(f))){s->failed=true;return false;}
 footer_t check;if(!s->read(s->ctx,at+s->upload_len,&check,sizeof(check))||memcmp(&f,&check,sizeof(f))){s->failed=true;return false;}
 s->revision++;
 if(s->upload_patch){s->patches++;}
 else{s->snapshot_revision=s->revision;s->length=s->upload_len;s->crc=s->upload_crc;s->data_at=at;s->bank=s->upload_at/s->bank_size;s->patches=0;header_t h;if(!s->read(s->ctx,s->upload_at,&h,sizeof(h))){s->failed=true;return false;}s->full_end=s->upload_at+h.allocation;}
 return true;
}
bool lt_store_read(lt_store_t *s,uint32_t revision,uint32_t offset,void *data,size_t n){
 return (revision==s->snapshot_revision||revision==s->revision)&&revision&&offset<=s->length&&n<=s->length-offset&&s->read(s->ctx,s->data_at+offset,data,n);
}
static bool find_delta(lt_store_t *s,uint32_t revision,header_t *out,uint32_t *data_at){
 if(revision<=s->snapshot_revision||revision>s->revision)return false;
 for(uint32_t at=s->full_end;at+sizeof(header_t)+sizeof(footer_t)<=s->bank*s->bank_size+s->next[s->bank];){
  header_t h;if(!s->read(s->ctx,at,&h,sizeof(h))||h.magic!=MAGIC||h.allocation<SMALL||h.allocation%SMALL||h.allocation>s->bank*s->bank_size+s->next[s->bank]-at||lt_store_crc(0,&h,28)!=h.check)return false;
  if(h.revision==revision&&h.reserved[0]==1&&h.reserved[1]==s->snapshot_revision){footer_t f;if(!s->read(s->ctx,at+sizeof(h)+h.length,&f,sizeof(f)))return false;if(f.magic==COMMIT&&f.revision==revision&&f.crc==h.crc&&lt_store_crc(0,&f,12)==f.check){*out=h;*data_at=at+sizeof(h);return true;}}
  at+=h.allocation;
 }return false;
}
bool lt_store_delta_info(lt_store_t *s,uint32_t revision,uint32_t *length,uint32_t *crc){header_t h;uint32_t at;if(!find_delta(s,revision,&h,&at))return false;*length=h.length;*crc=h.crc;return true;}
bool lt_store_read_delta(lt_store_t *s,uint32_t revision,uint32_t offset,void *data,size_t n){header_t h;uint32_t at;return find_delta(s,revision,&h,&at)&&offset<=h.length&&n<=h.length-offset&&s->read(s->ctx,at+offset,data,n);}

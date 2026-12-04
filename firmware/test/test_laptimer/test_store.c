#include "lt_store.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define BANK 16384
static unsigned char flash[BANK*2];
static int budget=-1;
static bool read_at(void *ctx,uint32_t at,void *data,size_t n){(void)ctx;assert(at+n<=sizeof(flash));memcpy(data,flash+at,n);return true;}
static bool write_at(void *ctx,uint32_t at,const void *data,size_t n){(void)ctx;assert(at+n<=sizeof(flash));const unsigned char *p=data;for(size_t i=0;i<n;i++){if(budget==0)return false;if(budget>0)budget--;assert((flash[at+i]&p[i])==p[i]);flash[at+i]&=p[i];}return true;}
static bool erase_at(void *ctx,uint32_t at,size_t n){(void)ctx;assert(at+n<=sizeof(flash));for(size_t i=0;i<n;i++){if(budget==0)return false;if(budget>0)budget--;flash[at+i]=255;}return true;}
static lt_store_t open_store(void){lt_store_t s={.read=read_at,.write=write_at,.erase=erase_at,.bank_size=BANK};assert(lt_store_init(&s));return s;}
static bool put(lt_store_t *s,const char *p){unsigned n=strlen(p);return lt_store_begin(s,s->revision,n,lt_store_crc(0,p,n),true)&&lt_store_chunk(s,0,p,n)&&lt_store_commit(s);}
int main(void){
 assert(lt_store_crc(0,"123456789",9)==0xcbf43926);memset(flash,255,sizeof(flash));lt_store_t s=open_store();assert(!s.revision);assert(put(&s,"evento original"));assert(s.revision==1);
 unsigned char base[sizeof(flash)];memcpy(base,flash,sizeof(base));
 /* Every byte boundary in a new header, payload or final commit. */
 for(int cut=0;cut<80;cut++){memcpy(flash,base,sizeof(base));budget=-1;s=open_store();budget=cut;bool ok=put(&s,"nuevo evento");budget=-1;s=open_store();assert(s.revision==(ok?2:1));char out[64]={0};assert(lt_store_read(&s,s.revision,0,out,s.length));assert(!strcmp(out,ok?"nuevo evento":"evento original"));assert(put(&s,"recuperado"));}
 memcpy(flash,base,sizeof(base));s=open_store();assert(!lt_store_begin(&s,0,3,0,true));assert(!lt_store_begin(&s,1,BANK,0,true));
 assert(lt_store_begin(&s,1,3,123,true));assert(!lt_store_chunk(&s,1,"abc",3));assert(lt_store_chunk(&s,0,"abc",3));assert(!lt_store_commit(&s));assert(s.revision==1);s=open_store();assert(s.revision==1);
 assert(put(&s,"dos"));assert(put(&s,"tres"));assert(!lt_store_begin(&s,s.revision,3,0,false));
 assert(put(&s,"cuatro"));assert(s.bank==1);assert(put(&s,"cinco"));assert(put(&s,"seis"));assert(put(&s,"siete"));
 memcpy(base,flash,sizeof(base));
 /* Interrupted erasure during bank rotation must retain the active bank. */
 for(int cut=0;cut<BANK+100;cut+=37){memcpy(flash,base,sizeof(base));budget=-1;s=open_store();uint32_t rev=s.revision;budget=cut;bool ok=put(&s,"rotado");budget=-1;s=open_store();assert(s.revision==(ok?rev+1:rev));char out[64]={0};assert(lt_store_read(&s,s.revision,0,out,s.length));assert(!strcmp(out,ok?"rotado":"siete"));}
 /* A full checkpoint and append-only patches form one recoverable copy. */
 memset(flash,255,sizeof(flash));budget=-1;s=open_store();assert(put(&s,"complete"));memcpy(base,flash,sizeof(base));
 for(int cut=0;cut<90;cut++){
  memcpy(flash,base,sizeof(base));budget=-1;s=open_store();budget=cut;
  bool ok=lt_store_patch(&s,1,7,lt_store_crc(0,"patch-1",7))&&lt_store_chunk(&s,0,"patch-1",7)&&lt_store_commit(&s);
  budget=-1;s=open_store();assert(s.snapshot_revision==1&&s.revision==(ok?2:1)&&s.patches==(ok?1:0));
  char value[8]={0};uint32_t len,crc;assert(lt_store_read(&s,1,0,value,8));assert(!memcmp(value,"complete",8));
  if(ok){assert(lt_store_delta_info(&s,2,&len,&crc)&&len==7);assert(lt_store_read_delta(&s,2,0,value,7));assert(!memcmp(value,"patch-1",7));}
 }
 memcpy(flash,base,sizeof(base));s=open_store();
 for(unsigned n=0;n<3;n++){assert(lt_store_patch(&s,s.revision,1,lt_store_crc(0,"x",1)));assert(lt_store_chunk(&s,0,"x",1));assert(lt_store_commit(&s));}
 assert(s.next[s.bank]==4096+3*256);s=open_store();assert(s.revision==4&&s.patches==3&&s.snapshot_revision==1);
 unsigned char chain[sizeof(flash)];memcpy(chain,flash,sizeof(chain));
 assert(put(&s,"same-bank checkpoint"));s=open_store();assert(s.bank==0&&s.snapshot_revision==5&&s.revision==5&&!s.patches);
 assert(lt_store_patch(&s,5,1,lt_store_crc(0,"y",1)));assert(lt_store_chunk(&s,0,"y",1));assert(lt_store_commit(&s));s=open_store();assert(s.revision==6&&s.patches==1&&s.snapshot_revision==5);
 memcpy(flash,chain,sizeof(chain));s=open_store();

 uint32_t previous=s.revision;assert(!lt_store_patch(&s,previous-1,1,0));assert(!lt_store_patch(&s,previous,BANK,0));
 while(lt_store_patch_capacity(&s)){assert(lt_store_patch(&s,s.revision,1,lt_store_crc(0,"x",1)));assert(lt_store_chunk(&s,0,"x",1));assert(lt_store_commit(&s));}
 memcpy(base,flash,sizeof(base));uint32_t committed=s.revision;
 for(int cut=0;cut<BANK+120;cut+=37){
  memcpy(flash,base,sizeof(base));budget=-1;s=open_store();assert(s.revision==committed);budget=cut;bool ok=put(&s,"checkpoint");budget=-1;s=open_store();assert(s.revision==(ok?committed+1:committed));assert(s.patches==(ok?0:committed-1));
 }
 memcpy(flash,base,sizeof(base));budget=-1;s=open_store();assert(put(&s,"checkpoint"));assert(s.snapshot_revision==s.revision&&!s.patches);assert(!lt_store_delta_info(&s,2,&previous,&committed));
 puts("Incremental store: 256-byte allocations, ordered recovery, byte-by-byte interruption, capacity and checkpoint rotation passed.");
 puts("Snapshot store: interrupted writes, rotation, CRC, revision conflicts and bounds passed.");
}

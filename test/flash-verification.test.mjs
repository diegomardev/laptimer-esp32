import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ESPLoader} from '../dist/esptool-v0.7.1.mjs';
import {md5} from '../dist/md5.mjs';
import {guardFlashReads} from '../dist/flash-verification.mjs';
import {FlasherView} from '../dist/flasher-view.mjs';
const digest=data=>createHash('md5').update(data).digest();
function fixture({corruptData=false,corruptDigest=false,missingDigest=false}={}){
 const memory=Uint8Array.from({length:135173},(_,i)=>(i*31+17)&255),packets=[],acks=[];
 const transport={getInfo:()=>'',async read(){if(!packets.length)throw Error('stream stopped');return packets.shift();},async write(bytes){acks.push(new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true));}};
 const loader=new ESPLoader({transport,baudrate:115200,terminal:{clean(){},write(){},writeLine(){}}});loader.IS_STUB=true;
 loader.checkCommand=async function(description,op,pkt){
  assert.equal(packets.length,0,'a previous READ_FLASH digest was left in flight');assert.equal(op,0xd2);
  const view=new DataView(pkt.buffer,pkt.byteOffset),at=view.getUint32(0,true),size=view.getUint32(4,true),data=memory.slice(at,at+size);
  const hash=new Uint8Array(digest(data));if(corruptDigest)hash[0]^=1;
  if(corruptData)data[0]^=1;
  for(let offset=0;offset<data.length;offset+=4096)packets.push(data.slice(offset,offset+4096));
  if(!missingDigest)packets.push(hash);return 0;
 };
 return {loader,memory,packets,acks};
}
test('pinned esptool-js reader reproduces the unconsumed digest between reads',async()=>{
 const f=fixture();assert.deepEqual(await f.loader.readFlash(0,4096),f.memory.slice(0,4096));
 assert.equal(f.packets.length,1);assert.equal(f.packets[0].length,16);
 await assert.rejects(f.loader.readFlash(4096,4096),/digest was left/);
});
test('guard consumes and validates every final digest, including short last chunks',async()=>{
 const f=fixture();guardFlashReads(f.loader);const guarded=f.loader.readFlash;guardFlashReads(f.loader);assert.equal(f.loader.readFlash,guarded);
 for(const [at,size]of [[0,65536],[65536,65536],[131072,4101]]){
  assert.deepEqual(await f.loader.readFlash(at,size),f.memory.slice(at,at+size));assert.equal(f.packets.length,0);
 }
 assert.equal(f.acks.at(-1),4101);
});
test('corrupt data, changed trailer or missing trailer fail a flash read',async()=>{
 for(const option of ['corruptData','corruptDigest','missingDigest']){
  const f=fixture({[option]:true});guardFlashReads(f.loader);await assert.rejects(f.loader.readFlash(0,4096));
 }
});
test('browser MD5 matches independent Node vectors and binary boundaries',()=>{
 for(const text of ['', 'a','abc','message digest','abcdefghijklmnopqrstuvwxyz','The quick brown fox jumps over the lazy dog'])assert.equal(md5(text),digest(Buffer.from(text)).toString('hex'));
 for(const size of [0,1,55,56,63,64,65,4096,65536,758048,1048576]){
  const data=Uint8Array.from({length:size},(_,i)=>(i*79+23)&255);assert.equal(md5(data),digest(data).toString('hex'));
 }
});
test('failed install releases USB without booting or claiming verification success',async()=>{
 const view=Object.create(FlasherView.prototype),calls=[],progress={value:0},error={hidden:true};
 Object.assign(view,{busy:false,installed:true,loader:{},firmware:{manifest:{schema:0}},transport:{async disconnect(){calls.push('closed');},async setDTR(){assert.fail('must not reset an unverified application');}},
 root:{querySelector:s=>s.includes('error')?error:progress},setBusy(value){this.busy=value;},showError(e){calls.push(e.message);},log(){},label(){assert.fail('must not report installed');}});
 await view.install();assert.equal(view.installed,false);assert.equal(view.loader,null);assert.equal(view.transport,null);assert.equal(view.busy,false);assert.ok(calls.includes('closed'));
});

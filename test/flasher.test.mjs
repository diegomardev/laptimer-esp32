import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {prepareFirmware,prepareBoard,installFirmware,readRegion,validateManifest,hasLaptimerJournal,hasEventStore,sha256,FLASH_BYTES,legacyDataRiskAllowed} from '../dist/flasher-core.mjs';
const base=new URL('../dist/',import.meta.url),fetcher=async url=>new Response(await readFile(url));
const firmware=await prepareFirmware(fetcher,base);
const table=firmware.files.find(f=>f.offset===0x8000).data;
function board({name='ESP32-C5',size='4MB',secure=false,existingTable=table}={}){
 const writes=[],reads=[];const memory=new Uint8Array(FLASH_BYTES).fill(255);memory.set(existingTable,0x8000);memory.fill(0x6a,0x9000,0x10000);
 if(hasLaptimerJournal(existingTable))memory.fill(0x7b,0x200000);if(hasEventStore(existingTable))memory.fill(0x4c,0x110000,0x200000);
 const loader={chip:{CHIP_NAME:name,async getChipDescription(){return name+' rev.1.2';}},async detectChip(){},async getSecurityInfo(){return {parsedFlags:{SECURE_BOOT_EN:secure},flashCryptCnt:0};},async runStub(){},async detectFlashSize(){return size;},async readFlash(at,len){reads.push([at,len]);return memory.slice(at,at+len);},async flashMd5sum(at,len){return createHash('md5').update(memory.subarray(at,at+len)).digest('hex');},async writeFlash(options){writes.push(options);for(const file of options.fileArray)memory.set(file.data,file.address);options.reportProgress(2,1,1);}};
 return {loader,memory,writes,reads};
}
test('included firmware loads locally and its hashes and partition boundaries match the tested images',()=>{
 assert.equal(firmware.files.length,3);assert.ok(hasLaptimerJournal(table));assert.ok(hasEventStore(table));assert.equal(firmware.manifest.version,'0.3.9');
 for(const part of firmware.manifest.parts){assert.ok(part.offset+part.size<=0x200000);assert.equal(part.sha256.length,64);}
 assert.throws(()=>validateManifest({...firmware.manifest,chip:'ESP32-C3'}));
 assert.throws(()=>validateManifest({...firmware.manifest,parts:firmware.manifest.parts.map((p,i)=>i===1?{...p,offset:0x9000}:p)}));
 assert.throws(()=>validateManifest({...firmware.manifest,parts:firmware.manifest.parts.map((p,i)=>i===0?{...p,path:'https://example.com/image.bin'}:p)}));
});
test('corrupt downloads fail before any board operation',async()=>{
 await assert.rejects(prepareFirmware(async url=>url.pathname.endsWith('.json')?fetcher(url):new Response(new Uint8Array([0])),base),/verificación/);
});
test('installation verifies on-chip hashes without reading back the application, preserving NVS and the lap journal',async()=>{
 const b=board();await prepareBoard(b.loader);await installFirmware(b.loader,firmware);
 assert.ok(b.reads.every(([at])=>at<0x10000));
 assert.equal(b.writes.length,1);assert.equal(b.writes[0].eraseAll,false);assert.equal(b.writes[0].flashMode,'keep');assert.deepEqual(b.writes[0].fileArray.map(f=>f.address),[0x2000,0x8000,0x10000]);
 assert.ok(b.memory.subarray(0x9000,0x10000).every(v=>v===0x6a));assert.ok(b.memory.subarray(0x200000).every(v=>v===0x7b));
 assert.ok(b.memory.subarray(0x110000,0x200000).every(v=>v===0x4c));
 for(const file of firmware.files)assert.equal(await sha256(b.memory.subarray(file.offset,file.offset+file.size)),file.sha256);
});
test('other chips, flash sizes and protected devices are rejected before writes',async()=>{
 for(const options of [{name:'ESP32-C3'},{size:'8MB'},{secure:true}]){const b=board(options);await assert.rejects(prepareBoard(b.loader));assert.equal(b.writes.length,0);}
});
test('foreign journal data allows board preparation but requires a full backup and explicit acknowledgement',async()=>{
 const b=board({existingTable:new Uint8Array(3072).fill(255)});const empty=await prepareBoard(b.loader);assert.equal(empty.foreignJournalData,false);
 b.memory[0x200000]=1;const prepared=await prepareBoard(b.loader);assert.equal(prepared.foreignJournalData,true);assert.equal(legacyDataRiskAllowed(true,false,true),false);assert.equal(legacyDataRiskAllowed(true,true,false),false);assert.equal(legacyDataRiskAllowed(true,true,true),true);assert.equal(legacyDataRiskAllowed(false,false,false),true);assert.equal(b.writes.length,0);assert.equal(b.memory[0x200000],1);
 const backup=await readRegion(b.loader,0,FLASH_BYTES);assert.equal(backup[0x200000],1);
});
test('failed verification is reported instead of declaring installation successful',async()=>{
 const b=board();b.loader.writeFlash=async()=>{};await assert.rejects(installFirmware(b.loader,firmware),/verificación de la placa/);
});
test('backup reads the whole device in bounded chunks and rejects truncated reads',async()=>{
 const b=board(),copy=await readRegion(b.loader,0,FLASH_BYTES);assert.deepEqual(copy,b.memory);assert.ok(b.reads.every(([,len])=>len<=65536));await assert.rejects(readRegion({readFlash:async()=>new Uint8Array(0)},0,1),/incompleta/);
});

test('older event data is reported, can be backed up, and only installs after explicit acknowledgement',async()=>{const b=board({existingTable:new Uint8Array(3072).fill(255)});b.memory[0x110000]=7;const prepared=await prepareBoard(b.loader);assert.equal(prepared.eventMigrationRequired,true);assert.equal(legacyDataRiskAllowed(true,false,true),false);assert.equal(legacyDataRiskAllowed(true,true,true),true);assert.equal(legacyDataRiskAllowed(false,false,false),true);assert.equal(b.writes.length,0);assert.equal(b.memory[0x110000],7);const backup=await readRegion(b.loader,0,FLASH_BYTES);assert.equal(backup[0x110000],7);});

test('the installed application is the unified build and exposes both mode handlers',()=>{
 const app=Buffer.from(firmware.files.find(file=>file.offset===0x10000).data);
 assert.equal(app.indexOf(Buffer.from('ERR vframe_memory')),-1,'picture must not require a contiguous heap allocation');
 for(const marker of ['laptimer-0.3.9','OK VRX ENTER','OK VRX EXIT','LT STATUS','VFRAMES LAPTIMER UNIFIED','ERR vrx_tune','phy_mhz %u band_5g %u'])assert.notEqual(app.indexOf(Buffer.from(marker)),-1,marker);
});

test('lost verification responses remain failures and never produce success progress',async()=>{
 const b=board(),phases=[];b.loader.flashMd5sum=async()=>{throw Error('Serial data stream stopped: Possible serial noise or corruption.');};
 await assert.rejects(installFirmware(b.loader,firmware,(phase)=>phases.push(phase)),e=>e.code==='FLASH_VERIFY_IO'&&e.file==='firmware-c5-bootloader.bin');
 assert.ok(!phases.includes('done'));assert.equal(b.writes.length,1);
});
test('mismatched and malformed on-chip hashes are never accepted',async()=>{
 for(const digest of ['0'.repeat(32),'not a hash',null]){
  const b=board();b.loader.flashMd5sum=async()=>digest;
  await assert.rejects(installFirmware(b.loader,firmware),e=>e.code==='FLASH_VERIFY_MISMATCH');
 }
});

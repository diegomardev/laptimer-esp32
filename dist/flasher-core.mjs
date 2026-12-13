import {guardFlashReads,verifyFlashedFiles} from './flash-verification.mjs?v=20261204-flashverify1';
// Laptimer installer, using the official Espressif loader. GPL-3.0-or-later.
export const FLASH_BYTES=0x400000,JOURNAL_START=0x200000;
export const legacyDataRiskAllowed=(required,backupDownloaded,acknowledged)=>!required||(backupDownloaded===true&&acknowledged===true);
const regions=new Map([[0x2000,0x8000],[0x8000,0x9000],[0x10000,0x110000]]);
export const sha256=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export function validateManifest(manifest){
 if(manifest?.schema!==1||manifest.chip!=='ESP32-C5'||manifest.flashSize!==FLASH_BYTES||manifest.version!=='0.3.9'||!Array.isArray(manifest.parts)||manifest.parts.length!==3)throw Error('Paquete de firmware incompatible.');
 const offsets=new Set();for(const part of manifest.parts){
  if(!regions.has(part.offset)||offsets.has(part.offset)||!Number.isInteger(part.size)||part.size<1||Math.ceil(part.size/4096)*4096+part.offset>regions.get(part.offset)||!/^firmware-c5-[a-z.]+\.bin$/.test(part.path)||!/^\w{64}$/.test(part.sha256)||!/^[a-f0-9]+$/.test(part.sha256))throw Error('Particiones o archivos de firmware no válidos.');
  offsets.add(part.offset);
 }
 return manifest;
}
export async function prepareFirmware(fetcher=fetch,base=new URL('./',import.meta.url)){
 const response=await fetcher(new URL('firmware-manifest.json',base),{cache:'no-cache'});if(!response.ok)throw Error('No se pudo cargar el firmware incluido.');
 const manifest=validateManifest(await response.json()),files=await Promise.all(manifest.parts.map(async part=>{
  const response=await fetcher(new URL(part.path+'?sha256='+part.sha256,base),{cache:'no-cache'});if(!response.ok)throw Error('No se pudo descargar '+part.path);
  const data=new Uint8Array(await response.arrayBuffer());if(data.length!==part.size||await sha256(data)!==part.sha256)throw Error('La verificación del firmware ha fallado: '+part.path);
  return {...part,data};
 }));return {manifest,files};
}
export async function readRegion(loader,start,length,progress=()=>{}){
 guardFlashReads(loader);
 const bytes=new Uint8Array(length);for(let offset=0;offset<length;offset+=65536){const size=Math.min(65536,length-offset),chunk=await loader.readFlash(start+offset,size);if(chunk.length!==size)throw Error('Lectura incompleta de la flash.');bytes.set(chunk,offset);progress(offset+size,length);}return bytes;
}
export function hasPartition(table,label,type,start,size){
 const view=new DataView(table.buffer,table.byteOffset,table.byteLength),decoder=new TextDecoder();
 for(let offset=0;offset+32<=table.length;offset+=32){if(view.getUint16(offset,true)!==0x50aa)continue;const name=decoder.decode(table.subarray(offset+12,offset+28)).replace(/\0.*$/,'');if(name===label&&table[offset+2]===1&&table[offset+3]===type&&view.getUint32(offset+4,true)===start&&view.getUint32(offset+8,true)===size)return true;}return false;
}
export const hasLaptimerJournal=table=>hasPartition(table,'ltjournal',0x40,JOURNAL_START,FLASH_BYTES-JOURNAL_START);
export const hasEventStore=table=>hasPartition(table,'ltevent',0x41,0x110000,0xF0000);
export async function prepareBoard(loader){
 await loader.detectChip('usb_reset');
 if(loader.chip?.CHIP_NAME!=='ESP32-C5')throw Error('Este firmware solo admite ESP32-C5.');
 const security=await loader.getSecurityInfo();
 if(loader.secureDownloadMode||security.parsedFlags.SECURE_BOOT_EN||security.parsedFlags.SECURE_DOWNLOAD_ENABLE||security.flashCryptCnt)throw Error('Esta placa tiene seguridad de flash activada y necesita un instalador específico.');
 const description=await loader.chip.getChipDescription(loader);if(loader.chip.postConnect)await loader.chip.postConnect(loader);
 await loader.runStub();const size=await loader.detectFlashSize();if(size!=='4MB')throw Error('Este firmware necesita una placa ESP32-C5 de 4 MB.');
 const table=await readRegion(loader,0x8000,4096);
 let eventMigrationRequired=false,foreignJournalData=false;
 if(!hasEventStore(table)){
  // Keep the full flash backup available when a previous firmware used this
  // region. We never erase it here, but the new app may not read its old format.
  for(let offset=0x110000;offset<JOURNAL_START;offset+=65536){const block=await readRegion(loader,offset,65536);if(block.some(b=>b!==255))eventMigrationRequired=true;}
 }
 if(!hasLaptimerJournal(table)){
  // The new lap journal will reuse this region. Preserve the bytes during the
  // install, but require a complete backup and explicit acknowledgement first.
  for(let offset=JOURNAL_START;offset<FLASH_BYTES;offset+=65536){const block=await readRegion(loader,offset,65536);if(block.some(b=>b!==255))foreignJournalData=true;}
 }
 return {description,eventMigrationRequired,foreignJournalData};
}
export async function installFirmware(loader,firmware,progress=()=>{}){
 validateManifest(firmware.manifest);
 for(const file of firmware.files){const part=firmware.manifest.parts.find(p=>p.offset===file.offset);if(!part||file.data.length!==part.size||await sha256(file.data)!==part.sha256)throw Error('El paquete de firmware ha cambiado.');}
 if(firmware.files.length!==3||new Set(firmware.files.map(f=>f.offset)).size!==3)throw Error('Faltan archivos de firmware.');
 await loader.writeFlash({fileArray:firmware.files.map(f=>({address:f.offset,data:f.data})),flashSize:'keep',flashMode:'keep',flashFreq:'keep',eraseAll:false,compress:true,
  reportProgress:(file,written,total)=>progress('write',(file+written/Math.max(1,total))/3)});
 await verifyFlashedFiles(loader,firmware.files,progress);
 progress('done',1);
}

// Leave the RAM flasher with a real reset pulse. A released RTS alone does not
// restart a C5 whose RTS was already released after entering the bootloader.
export async function releaseFlasherTransport(transport,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 try{
  await transport.setDTR(false);
  try{await transport.setRTS(true);await pause(120);}
  finally{await transport.setRTS(false);}
  await pause(250);
 }finally{await transport.disconnect();}
}

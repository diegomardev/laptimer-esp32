// GPL-3.0-or-later. Protocol adapter for pinned esptool-js 0.7.1.
// The stub's READ_FLASH response ends with a separate 16-byte MD5 frame.
// Consume and verify it before any later command, as esptool.py does.
import {md5} from './md5.mjs';
const guarded=new WeakSet();
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export function guardFlashReads(loader){
 if(!loader.IS_STUB||guarded.has(loader))return;
 if(typeof loader.transport?.read!=='function')throw Error('Transporte de lectura de flash incompatible.');
 const nativeRead=loader.readFlash.bind(loader);
 loader.readFlash=async function(address,size,onPacketReceived=null){
  const data=await nativeRead(address,size,onPacketReceived);
  const digest=await loader.transport.read(loader.FLASH_READ_TIMEOUT);
  if(!(data instanceof Uint8Array)||data.length!==size||!(digest instanceof Uint8Array)||digest.length!==16)throw Error('Lectura incompleta de la flash o de su comprobación final.');
  if(md5(data)!==hex(digest))throw Error('La comprobación de la lectura de flash ha fallado.');
  return data;
 };
 guarded.add(loader);
}
export async function verifyFlashedFiles(loader,files,progress=()=>{}){
 for(const [index,file]of files.entries()){
  progress('verify',index/files.length);
  let actual;
  try{actual=await loader.flashMd5sum(file.offset,file.data.length);}
  catch(cause){
   const error=new Error(`La escritura terminó, pero no se pudo completar la verificación de ${file.path}: ${cause.message}. Vuelve a seleccionar y preparar la placa.`,{cause});
   error.code='FLASH_VERIFY_IO';error.file=file.path;throw error;
  }
  if(typeof actual!=='string'||!/^[a-f0-9]{32}$/i.test(actual)||actual.toLowerCase()!==md5(file.data)){
   const error=new Error(`La verificación de la placa ha fallado: ${file.path}. La huella de la flash no coincide.`);
   error.code='FLASH_VERIFY_MISMATCH';error.file=file.path;throw error;
  }
  progress('verify',(index+1)/files.length);
 }
}

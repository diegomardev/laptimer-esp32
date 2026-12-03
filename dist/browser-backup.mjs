import {readDurable,writeDurable} from './durable-store.mjs?v=20261203-perf1';
// Back up before replacing browser data. Large waveforms belong in IndexedDB.
export async function saveBrowserBackup(key,value,{write=writeDurable,storage}={}){
 try{await write(key,value);return;}catch{}
 try{(storage??globalThis.localStorage).setItem(key,JSON.stringify(value));}
 catch{throw Error('No se pudo conservar el respaldo del navegador. Exporta el evento antes de recuperarlo.');}
}
export async function readBrowserBackup(key,{read=readDurable,storage}={}){
 let durable=null,legacy=null;try{durable=await read(key);}catch{}
 try{legacy=JSON.parse((storage??globalThis.localStorage).getItem(key));}catch{}
 if(!durable)return legacy;if(!legacy)return durable;
 return (Date.parse(legacy.savedAt)||0)>(Date.parse(durable.savedAt)||0)?legacy:durable;
}

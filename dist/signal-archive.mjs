// Bounded, compressed waveforms uploaded after a session. GPL-3.0-or-later.
import {crc32} from './usb-parser.mjs?v=20261202-usb';
import {signalHistoryAvailable} from './signal-review.mjs?v=20261203-fixed1';
export const SIGNAL_LIMITS=[0,64*1024,128*1024,256*1024,384*1024];
export const MAX_SIGNAL_SESSIONS=100,MAX_SIGNAL_JSON=8*1024*1024,MAX_ARCHIVE_JSON=32*1024*1024;
export const emptySignalArchive=(limitBytes=256*1024)=>({schema:1,limitBytes,maxSessions:10,entries:[]});
export const signalArchiveBytes=archive=>archive.entries.reduce((n,e)=>n+e.bytes,0);
export const signalArchiveKey=archive=>JSON.stringify([archive.limitBytes,archive.maxSessions,archive.entries.map(e=>[e.id,e.crc,e.bytes])]);
export function readSignalArchive(value){
 if(value==null)return emptySignalArchive();
 if(value.schema!==1||!SIGNAL_LIMITS.includes(value.limitBytes)||![10,30,100].includes(value.maxSessions)||!Array.isArray(value.entries)||value.entries.length>MAX_SIGNAL_SESSIONS)throw Error('Archivo de señal no válido.');
 const ids=new Set();for(const e of value.entries){
  if(typeof e.id!=='string'||!e.id||e.id.length>200||ids.has(e.id)||!Number.isInteger(e.bytes)||e.bytes<=0||e.bytes>value.limitBytes||!Number.isInteger(e.rawBytes)||e.rawBytes<=0||e.rawBytes>MAX_SIGNAL_JSON||!Number.isInteger(e.crc)||e.crc<0||e.crc>0xffffffff||typeof e.data!=='string'||e.data.length!==4*Math.ceil(e.bytes/3)||!/^[A-Za-z0-9+/]*={0,2}$/.test(e.data))throw Error('Histórico de señal dañado.');ids.add(e.id);
 }
 if(value.entries.reduce((n,e)=>n+e.rawBytes,0)>MAX_ARCHIVE_JSON)throw Error('El archivo de señal descomprimido supera su límite.');
 if(signalArchiveBytes(value)>value.limitBytes)throw Error('El archivo de señal supera su límite.');
 return structuredClone(value);
}
export function trimSignalArchive(archive,limitBytes=archive.limitBytes){
 if(!SIGNAL_LIMITS.includes(limitBytes))throw Error('Límite de señal no válido.');
 const next={...archive,limitBytes,entries:[...archive.entries]};let used=signalArchiveBytes(next),raw=next.entries.reduce((n,e)=>n+e.rawBytes,0);
 while(next.entries.length>next.maxSessions||used>limitBytes||raw>MAX_ARCHIVE_JSON){const removed=next.entries.pop();used-=removed.bytes;raw-=removed.rawBytes;}
 return next;
}
const toBase64=bytes=>{let text='';for(let at=0;at<bytes.length;at+=8192)text+=String.fromCharCode(...bytes.subarray(at,at+8192));return btoa(text);};
const fromBase64=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
async function unzip(bytes,maxBytes){
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),chunks=[];let total=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>maxBytes)throw Error('La señal descomprimida supera el límite.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const raw=new Uint8Array(total);let at=0;for(const chunk of chunks){raw.set(chunk,at);at+=chunk.length;}return raw;
}
function validSignal(data){
 if(data?.schema!==1||!['simulation','device'].includes(data.source)||!Number.isFinite(data.elapsedMs)||data.elapsedMs<=0||!Array.isArray(data.pilots)||data.pilots.length<1||data.pilots.length>8||new Set(data.pilots.map(p=>p.id)).size!==data.pilots.length||data.signal?.schema!==1||!Array.isArray(data.signal.series)||data.signal.series.length!==data.pilots.length)return false;
 return data.pilots.every(p=>{
  const series=data.signal.series.find(s=>s.pilotId===p.id&&s.frequency===p.frequency);if(!series||!Array.isArray(series.samples))return false;
  return series.samples.every((sample,i)=>Array.isArray(sample)&&sample.length===2&&Number.isFinite(sample[0])&&sample[0]>=0&&sample[0]<=data.elapsedMs&&Number.isFinite(sample[1])&&sample[1]>=0&&sample[1]<=100&&(!i||sample[0]>series.samples[i-1][0]));
 });
}
export async function archiveSignal(archive,snapshot,{savedAt=snapshot.savedAt??new Date().toISOString()}={}){
 const id=snapshot.sessionId??snapshot.id;
 if(!archive.limitBytes)return {archive,stored:false,reason:'disabled'};
 if(!id||!snapshot.signalHistory?.series?.some(s=>s.samples?.length)||snapshot.status!=='finished')return {archive,stored:false,reason:'no-signal'};
 const data={schema:1,source:snapshot.source,elapsedMs:snapshot.elapsedMs,pilots:snapshot.pilots.map(({id,frequency})=>({id,frequency})),signal:snapshot.signalHistory};
 if(!validSignal(data))return {archive,stored:false,reason:'invalid'};
 const raw=new TextEncoder().encode(JSON.stringify(data));if(raw.length>MAX_SIGNAL_JSON)return {archive,stored:false,reason:'too-large'};
 const bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 if(bytes.length>archive.limitBytes)return {archive,stored:false,reason:'too-large',bytes:bytes.length};
 const entry={id,savedAt,source:data.source,elapsedMs:data.elapsedMs,complete:signalHistoryAvailable(snapshot),bytes:bytes.length,rawBytes:raw.length,crc:crc32(bytes),data:toBase64(bytes)};
 const entries=[entry,...archive.entries.filter(e=>e.id!==id)].sort((a,b)=>String(b.savedAt??'').localeCompare(String(a.savedAt??'')));
 const next=trimSignalArchive({...archive,entries});
 return {archive:next,stored:true,bytes:bytes.length,complete:entry.complete,evicted:archive.entries.filter(e=>!next.entries.some(n=>n.id===e.id)).map(e=>e.id)};
}
export async function unpackSignal(entry){
 const bytes=fromBase64(entry.data);if(bytes.length!==entry.bytes||crc32(bytes)!==entry.crc)throw Error('La comprobación de la señal ha fallado.');
 const raw=await unzip(bytes,Math.min(entry.rawBytes,MAX_SIGNAL_JSON));if(raw.length!==entry.rawBytes)throw Error('Señal incompleta.');
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));if(!validSignal(data))throw Error('Histórico de señal no válido.');return data;
}
export async function hydrateSignalArchive(state){
 const archive=readSignalArchive(state.signalArchive),targets=new Map(),warnings=[],seen=new WeakSet();
 const visit=value=>{
  if(!value||typeof value!=='object'||seen.has(value))return;seen.add(value);
  const id=value.sessionId??value.id;
  if(id&&value.schema===1&&Array.isArray(value.pilots)&&!signalHistoryAvailable(value)){
   if(!targets.has(id))targets.set(id,[]);targets.get(id).push(value);
  }
  for(const [key,item]of Object.entries(value))if(key!=='signalHistory'&&key!=='signalArchive'){if(Array.isArray(item))item.forEach(visit);else visit(item);}
 };
 visit(state);let restored=0;
 for(const entry of archive.entries){
  const snapshots=targets.get(entry.id)?.filter(v=>v.source===entry.source&&v.elapsedMs===entry.elapsedMs);
  if(!snapshots?.length)continue;
  try{
   const data=await unpackSignal(entry);
   for(const value of snapshots)if(value.source===data.source&&value.elapsedMs===data.elapsedMs&&value.pilots.length===data.pilots.length&&value.pilots.every(p=>data.pilots.some(d=>d.id===p.id&&d.frequency===p.frequency))){value.signalHistory=structuredClone(data.signal);restored++;}
  }catch{warnings.push(entry.id);}
 }
 return {restored,warnings};
}

// Older heats have no finish date. Their event/program order is a stable fallback;
// the history's actual savedAt wins for sessions still present there.
export function collectSignalSnapshots(state){
 const snapshots=new Map();let order=0;
 const add=(snapshot,fallback)=>{
  const id=snapshot?.sessionId??snapshot?.id;
  if(id&&snapshot.status==='finished'&&snapshot.signalHistory?.series?.some(s=>s.samples?.length))snapshots.set(id,{...snapshot,savedAt:snapshot.savedAt??fallback??new Date(order++).toISOString()});
 };
 for(const event of state.eventStore?.events??[]){
  const epoch=Number.isFinite(Date.parse(event.createdAt))?Date.parse(event.createdAt):0;
  const heats=[...(event.practice??[]),...(event.qualifying??[]),...(event.finals??[]).flatMap(s=>s.heats??[]),...(event.deletedHeats??[]).map(d=>d.heat)];
  for(const heat of heats){for(const attempt of heat.attempts??[])add(attempt.result,attempt.savedAt??new Date(epoch+order++).toISOString());add(heat.result,new Date(epoch+order++).toISOString());}
 }
 for(const snapshot of state.history??[])add(snapshot,snapshot.startedAt);
 return [...snapshots.values()].sort((a,b)=>String(b.savedAt).localeCompare(String(a.savedAt)));
}

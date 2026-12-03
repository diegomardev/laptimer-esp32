// Portable event snapshots and revision-based synchronization. GPL-3.0-or-later.
import {crc32} from './usb-parser.mjs?v=20261202-usb';
import {validatePilots} from './race.mjs?v=20261203-perf1';
import {readSignalArchive} from './signal-archive.mjs?v=20261203-audit1';
import {readProfiles} from './calibration.mjs?v=20261202-usb';
import {validReceiverGain} from './receiver-gain.mjs?v=20261203-gain2';
const fields=['pilots','settings','eventStore','calibrationProfiles','deviceBinding','timerContext','history','signalArchive'];
export const MAX_JSON_BYTES=8*1024*1024;
function compact(value){
 if(Array.isArray(value))return value.map(compact);
 if(value&&typeof value==='object'){
  const out={};for(const key of Object.keys(value).sort()){
   if(key==='signalHistory')continue;
   // Native timing events are durable already; avoid writing a full event copy
   // for every sample or lap while a heat is running. Binding + journal rebuild it.
   if(value.status==='running'&&key==='result'){out[key]=null;continue;}
   if(value[key]!==undefined)out[key]=compact(value[key]);
  }return out;
 }return value;
}
export function workspaceSnapshot(state){
 const snapshot=compact({schema:1,...Object.fromEntries(fields.map(k=>[k,k==='signalArchive'?readSignalArchive(state[k]):state[k]??null]))});
 // Receiver preferences have their own tiny durable record on the board.
 // Exclude them from event equality so one slider step never uploads waveforms.
 if(snapshot.settings)delete snapshot.settings.receiverGain;
 return snapshot;
}
export const workspaceText=state=>JSON.stringify(workspaceSnapshot(state));
export const workspaceHash=state=>crc32(new TextEncoder().encode(workspaceText(state)));
export function validateWorkspace(state){
 if(state?.schema!==1)throw Error('Formato de evento incompatible.');validatePilots(state.pilots);
 if(state.settings?.receiverGain!==undefined&&!validReceiverGain(state.settings.receiverGain))throw Error('La ganancia debe estar entre 30 y 45.');
 if(state.eventStore?.schema!==1||!Array.isArray(state.eventStore.events)||state.eventStore.events.length>100||!Array.isArray(state.history)||state.history.length>30||!state.settings||!['training','race','laps'].includes(state.settings.mode))throw Error('Los datos del evento no son válidos.');
 const free=state.eventStore.freePilotIds;
 if(free!==undefined&&(!Array.isArray(free)||!free.length||new Set(free).size!==free.length||free.some(id=>!state.pilots.some(p=>p.id===id))||!state.pilots.some(p=>p.enabled&&free.includes(p.id))))throw Error('La lista de sesión libre no es válida.');
 const ids=new Set();for(const event of state.eventStore.events){
  if(typeof event.id!=='string'||ids.has(event.id)||event.schema!==1||!Array.isArray(event.roster)||!Array.isArray(event.practice)||!Array.isArray(event.qualifying)||!Array.isArray(event.finals)||!event.rules?.name||![3,4].includes(event.rules.capacity))throw Error('Evento dañado.');ids.add(event.id);
  const roster=new Set(event.roster.map(p=>p.id));if(roster.size!==event.roster.length||[...roster].some(id=>!state.pilots.some(p=>p.id===id)))throw Error('Inscritos del evento no válidos.');
  const heatIds=new Set();for(const heat of [...event.practice,...event.qualifying,...event.finals.flatMap(s=>s.heats??[])]){
   if(typeof heat?.id!=='string'||heatIds.has(heat.id)||!Array.isArray(heat.pilotIds)||heat.pilotIds.length>4||new Set(heat.pilotIds).size!==heat.pilotIds.length||heat.pilotIds.some(id=>!roster.has(id))||!['pending','running','complete','interrupted'].includes(heat.status))throw Error('Programa de mangas dañado.');heatIds.add(heat.id);
  }
 }
 state.calibrationProfiles=readProfiles(state.calibrationProfiles);state.signalArchive=readSignalArchive(state.signalArchive);return state;
}
export async function encodeWorkspace(state){
 const text=workspaceText(state),raw=new TextEncoder().encode(text);if(raw.length>MAX_JSON_BYTES)throw Error('El evento supera el tamaño admitido. Exporta los eventos antiguos.');
 const bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());return {bytes,rawBytes:raw.length,crc:crc32(bytes),hash:crc32(raw)};
}
export async function decodeWorkspace(bytes){
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),chunks=[];let total=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>MAX_JSON_BYTES)throw Error('El evento descomprimido es demasiado grande.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const raw=new Uint8Array(total);let at=0;for(const chunk of chunks){raw.set(chunk,at);at+=chunk.length;}return validateWorkspace(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));
}
// Drop only the oldest board waveform copies when the complete workspace needs
// room. Event metadata and results are never evicted to make room for a signal.
export async function fitWorkspace(state,capacity){
 const fitted=workspaceSnapshot(state),evicted=[];
 for(;;){
  let encoded;try{encoded=await encodeWorkspace(fitted);}catch(error){if(!fitted.signalArchive.entries.length)throw error;}
  if(encoded&&encoded.bytes.length<=capacity)return {state:fitted,encoded,evicted};
  const oldest=fitted.signalArchive.entries.pop();if(!oldest)throw Error('No cabe el evento en la placa. Exporta los eventos antiguos.');evicted.push(oldest.id);
 }
}
export function syncDecision(info,baseline,state){
 if(!info.revision)return 'push';
 const hash=workspaceHash(state);
 if(baseline?.board===info.board){
  if(baseline.revision===info.revision&&baseline.crc===info.crc)return baseline.hash===hash?'same':'push';
  if(baseline.hash===hash)return 'pull';
 }
 if(!state.eventStore.events.length&&!state.history.length&&!Object.keys(state.calibrationProfiles?.entries??{}).length&&!state.signalArchive?.entries?.length)return 'pull';
 return 'conflict';
}
export const transferChunkSize=info=>Number.isInteger(info?.chunk)&&info.chunk>0&&info.chunk<=192?info.chunk:96;
export class BoardStore{
 constructor(device){this.device=device;this.info=null;}
 async refresh(){const line=await this.device.command('LT STORE INFO',l=>l.startsWith('LT STORE '));const info=JSON.parse(line.slice(9));if(info.schema!==1||!info.capacity||info.fault)throw Error('El almacenamiento de eventos de la placa no está disponible.');this.info=info;return info;}
 async read(){
  const info=await this.refresh();if(!info.revision)return null;
  const bytes=new Uint8Array(info.length),chunk=transferChunkSize(info);
  for(let at=0;at<bytes.length;at+=chunk){const n=Math.min(chunk,bytes.length-at),prefix=`LT DATA ${info.revision} ${at} `,line=await this.device.command(`LT STORE GET ${info.revision} ${at} ${n}`,l=>l.startsWith(prefix)),hex=line.slice(prefix.length);if(!new RegExp(`^[a-f0-9]{${n*2}}$`).test(hex))throw Error('Lectura del evento incompleta.');bytes.set(Uint8Array.from(hex.match(/../g),h=>parseInt(h,16)),at);}
  if(crc32(bytes)!==info.crc)throw Error('La comprobación del evento ha fallado.');
  return {state:await decodeWorkspace(bytes),info};
 }
 async write(state,base=this.info?.revision){
  if(this.device.status?.running)throw Error('El evento se guarda al terminar la manga.');
  if(!this.info)throw Error('Consulta primero el almacenamiento de la placa.');
  const fitted=await fitWorkspace(state,this.info.capacity),encoded=fitted.encoded;
  try{
   await this.device.command(`LT STORE BEGIN ${base} ${encoded.bytes.length} ${encoded.crc}`);
   const chunk=transferChunkSize(this.info);
   for(let at=0;at<encoded.bytes.length;at+=chunk){const hex=Array.from(encoded.bytes.subarray(at,at+chunk),b=>b.toString(16).padStart(2,'0')).join('');await this.device.command(`LT STORE PUT ${at} ${hex}`);}
   const line=await this.device.command('LT STORE COMMIT',l=>l.startsWith('LT STORE '));this.info=JSON.parse(line.slice(9));
   if(this.info.revision!==base+1||this.info.length!==encoded.bytes.length||this.info.crc!==encoded.crc)throw Error('La placa no confirmó el guardado.');
   return {board:this.info.board,revision:this.info.revision,crc:this.info.crc,hash:encoded.hash,rawBytes:encoded.rawBytes,signalArchive:fitted.state.signalArchive,evicted:fitted.evicted};
  }catch(error){if(this.device.connected)await this.device.command('LT STORE ABORT').catch(()=>{});throw error;}
 }
}

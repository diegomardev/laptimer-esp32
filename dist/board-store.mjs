// Portable event snapshots and revision-based synchronization. GPL-3.0-or-later.
import {crc32} from './usb-parser.mjs?v=20261202-usb';
import {validatePilots} from './race.mjs?v=20261203-perf1';
import {readSignalArchive} from './signal-archive.mjs?v=20261203-audit1';
import {readProfiles} from './calibration.mjs?v=20261202-usb';
import {validReceiverGain} from './receiver-gain.mjs?v=20261204-wifinames1';
import {encodeDelta,decodeDelta,applyWorkspaceChanges} from './workspace-delta.mjs?v=20261204-wifinames1';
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
 return snapshot;
}
export const workspaceText=state=>JSON.stringify(workspaceSnapshot(state));
export const workspaceHash=state=>{const snapshot=workspaceSnapshot(state);if(snapshot.settings)delete snapshot.settings.receiverGain;return crc32(new TextEncoder().encode(JSON.stringify(snapshot)));};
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
 const bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());return {bytes,rawBytes:raw.length,crc:crc32(bytes),hash:workspaceHash(state)};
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
  if(info.revision<baseline.revision)return 'conflict';
  if(baseline.revision===info.revision&&baseline.crc===info.crc)return baseline.hash===hash?'same':'push';
  if(baseline.hash===hash)return 'pull';
 }
 if(!state.eventStore.events.length&&!state.history.length&&!Object.keys(state.calibrationProfiles?.entries??{}).length&&!state.signalArchive?.entries?.length)return 'pull';
 return 'conflict';
}
export const transferChunkSize=info=>Number.isInteger(info?.chunk)&&info.chunk>0&&info.chunk<=192?info.chunk:96;
export class BoardStore{
 constructor(device){this.device=device;this.info=null;}
 async refresh(){const line=await this.device.command('LT STORE INFO',l=>l.startsWith('LT STORE '));const info=JSON.parse(line.slice(9));if(![1,2].includes(info.schema)||!info.capacity||info.fault||info.schema===2&&(!Number.isInteger(info.snapshot_revision)||!Number.isInteger(info.delta_count)||info.delta_count<0||info.snapshot_revision+info.delta_count!==info.revision))throw Error('El almacenamiento de eventos de la placa no está disponible.');this.info=info;return info;}
 async read({cached=null}={}){
  const info=await this.refresh();if(!info.revision)return null;
  const chunk=transferChunkSize(info),snapshotRevision=info.snapshot_revision??info.revision;
  let state=null,fromRevision=snapshotRevision,reused=false,readBytes=0;
  // Reuse only a validated copy from this board and the same base checkpoint.
  // Cached data is a convenience; invalid or rotated caches fall back to flash.
  try{
   if(info.schema===2&&cached?.board===info.board&&cached.crc===info.crc&&Number.isInteger(cached.revision)&&cached.revision>=snapshotRevision&&cached.revision<=info.revision&&Number.isInteger(cached.hash)&&workspaceHash(cached.state)===cached.hash){
    state=validateWorkspace(workspaceSnapshot(cached.state));fromRevision=cached.revision;reused=true;
   }
  }catch{state=null;fromRevision=snapshotRevision;reused=false;}
  if(!state){
   const bytes=new Uint8Array(info.length);
   for(let at=0;at<bytes.length;at+=chunk){const n=Math.min(chunk,bytes.length-at),prefix=`LT DATA ${snapshotRevision} ${at} `,line=await this.device.command(`LT STORE GET ${snapshotRevision} ${at} ${n}`,l=>l.startsWith(prefix)),hex=line.slice(prefix.length);if(!new RegExp(`^[a-f0-9]{${n*2}}$`).test(hex))throw Error('Lectura del evento incompleta.');bytes.set(Uint8Array.from(hex.match(/../g),h=>parseInt(h,16)),at);}
   if(crc32(bytes)!==info.crc)throw Error('La comprobación del evento ha fallado.');
   state=await decodeWorkspace(bytes);readBytes+=bytes.length;
  }
  for(let revision=fromRevision+1;revision<=info.revision;revision++){
   const line=await this.device.command(`LT STORE DELTA INFO ${info.revision} ${revision}`,l=>l.startsWith('LT DELTA ')),meta=JSON.parse(line.slice(9));
   if(meta.revision!==revision||!Number.isInteger(meta.length)||meta.length<1||meta.length>info.capacity)throw Error('Lectura del evento incompleta.');
   const delta=new Uint8Array(meta.length);
   for(let at=0;at<delta.length;at+=chunk){const n=Math.min(chunk,delta.length-at),prefix=`LT DELTA DATA ${revision} ${at} `,part=await this.device.command(`LT STORE DELTA GET ${info.revision} ${revision} ${at} ${n}`,l=>l.startsWith(prefix)),hex=part.slice(prefix.length);if(!new RegExp(`^[a-f0-9]{${n*2}}$`).test(hex))throw Error('Lectura del evento incompleta.');delta.set(Uint8Array.from(hex.match(/../g),h=>parseInt(h,16)),at);}
   if(crc32(delta)!==meta.crc)throw Error('La comprobación del evento ha fallado.');
   readBytes+=delta.length;const packet=await decodeDelta(delta,revision-1);state=validateWorkspace(applyWorkspaceChanges(state,packet.ops));if(workspaceHash(state)!==packet.hash)throw Error('La comprobación del evento ha fallado.');
  }
  const latest=await this.refresh();if(latest.revision!==info.revision||latest.crc!==info.crc)throw Error('La copia de la placa ha cambiado. Revisa la sincronización.');
  return {state,info,reused,readBytes};
 }
 async write(state,base=this.info?.revision,previous=null){
  const started=performance.now();
  if(this.device.status?.running)throw Error('El evento se guarda al terminar la manga.');
  if(!this.info)throw Error('Consulta primero el almacenamiento de la placa.');
  const current=workspaceSnapshot(state);let patch=null;
  if(this.info.schema===2&&previous&&base&&this.info.delta_count<256){
   let candidate;try{candidate=await encodeDelta(previous,current,base,workspaceHash(current));}catch(error){if(error.code!=='DELTA_LIMIT')throw error;}
   if(candidate?.packet.ops.length&&candidate.bytes.length<=this.info.patch_capacity)patch=candidate;
  }
  const fitted=patch?{state:current,evicted:[],encoded:{...patch,hash:workspaceHash(current)}}:await fitWorkspace(current,this.info.capacity),encoded=fitted.encoded,prior={...this.info};
  try{
   await this.device.command(`LT STORE ${patch?'PATCH':'BEGIN'} ${base} ${encoded.bytes.length} ${encoded.crc}`);
   const chunk=transferChunkSize(this.info);
   for(let at=0;at<encoded.bytes.length;at+=chunk){const hex=Array.from(encoded.bytes.subarray(at,at+chunk),b=>b.toString(16).padStart(2,'0')).join('');await this.device.command(`LT STORE PUT ${at} ${hex}`);}
   const line=await this.device.command('LT STORE COMMIT',l=>l.startsWith('LT STORE '));this.info=JSON.parse(line.slice(9));
   if(this.info.revision!==base+1||(patch?(this.info.snapshot_revision!==prior.snapshot_revision||this.info.delta_count!==prior.delta_count+1||this.info.length!==prior.length||this.info.crc!==prior.crc):(this.info.length!==encoded.bytes.length||this.info.crc!==encoded.crc)))throw Error('La placa no confirmó el guardado.');
   return {board:this.info.board,revision:this.info.revision,crc:this.info.crc,hash:encoded.hash,rawBytes:encoded.rawBytes,signalArchive:fitted.state.signalArchive,evicted:fitted.evicted,snapshot:fitted.state,incremental:Boolean(patch),sentBytes:encoded.bytes.length,durationMs:performance.now()-started};
  }catch(error){if(this.device.connected)await this.device.command('LT STORE ABORT').catch(()=>{});throw error;}
 }
}

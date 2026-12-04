// Complete browser-to-browser backup. Never writes to the ESP32.
// SPDX-License-Identifier: GPL-3.0-or-later
import {validateWorkspace} from './board-store.mjs?v=20261204-wifinames1';
import {videoOptions} from './vrx/receiver.8394ae91726f230b.mjs';
export const BACKUP_KIND='laptimer-browser-backup',MAX_BACKUP_BYTES=64*1024*1024;
const workspaceFields=['pilots','settings','eventStore','calibrationProfiles','deviceBinding','timerContext','history','signalArchive'];
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
function preferences(value={}){
 if(!['es','en'].includes(value.language)||!['light','dark'].includes(value.theme))throw Error('Preferencias del respaldo no válidas.');
 return {language:value.language,theme:value.theme,...(value.vrx?{vrx:videoOptions(value.vrx)}:{})};
}
function validateData(value){
 if(!value||typeof value!=='object')throw Error('Respaldo incompleto.');
 const state=structuredClone(value),prefs=preferences(state.preferences);delete state.preferences;
 validateWorkspace(state);
 return {...state,preferences:prefs};
}
export function backupSummary(packet){const s=packet.data;return {createdAt:packet.createdAt,events:s.eventStore.events.length,pilots:s.pilots.length,sessions:s.history.length,profiles:Object.keys(s.calibrationProfiles.entries).length,names:s.eventStore.events.map(e=>e.rules.name)};}
export async function createPortableBackup(state,{createdAt=new Date().toISOString()}={}){
 const data=validateData({schema:1,...Object.fromEntries(workspaceFields.map(key=>[key,state[key]??null])),preferences:{language:state.language,theme:state.theme,...(state.vrxOptions?{vrx:state.vrxOptions}:{})}});
 // Retain original waveform histories, every event and attempts. Board upload
 // compaction/retention limits must not trim a browser backup.
 const raw=JSON.stringify(data);if(new TextEncoder().encode(raw).length>MAX_BACKUP_BYTES-1024)throw Error('El respaldo supera 64 MiB.');
 return {schema:1,kind:BACKUP_KIND,appVersion:'0.5.1',createdAt,sha256:await digest(raw),data};
}
export async function readPortableBackup(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BACKUP_BYTES)throw Error('El respaldo supera 64 MiB.');
 let packet;try{packet=JSON.parse(text);}catch{throw Error('El archivo no contiene un JSON válido.');}
 if(packet?.schema!==1||packet.kind!==BACKUP_KIND||typeof packet.sha256!=='string'||!/^[a-f0-9]{64}$/.test(packet.sha256)||!Number.isFinite(Date.parse(packet.createdAt)))throw Error('Selecciona un respaldo completo de Laptimer. El archivo de un solo evento no contiene toda la configuración.');
 if(await digest(JSON.stringify(packet.data))!==packet.sha256)throw Error('La comprobación del respaldo ha fallado. El archivo está incompleto o modificado.');
 return {...packet,data:validateData(packet.data)};
}

import {validatePilots,CHANNELS} from './race.mjs?v=20261203-perf1';
const clean=p=>({id:p.id,name:p.name,frequency:p.frequency,enabled:Boolean(p.enabled),enter:p.enter,exit:p.exit,...(p.band?{band:p.band,channel:p.channel}: {})});
export function scopedPilots(catalog,store,scope='free'){
 const event=store.events.find(e=>e.id===scope);
 if(!event){const ids=new Set(store.freePilotIds??catalog.map(p=>p.id));return catalog.filter(p=>ids.has(p.id)).map(p=>({...p}));}
 return event.roster.map((p,i)=>({...{frequency:CHANNELS[(i%4)*2],enter:72,exit:56},...catalog.find(c=>c.id===p.id),...p,enabled:false}));
}
function validateRoster(list,event){
 if(!list.length)throw Error('La lista necesita al menos un piloto.');
 if(list.some(p=>typeof p.id!=='string'||!p.id||p.id.length>128))throw Error('Identificador de piloto no válido.');
 validatePilots(event?list.map((p,i)=>({...p,enabled:i===0})):list);
}
// Keep a shared identity registry for board recovery, and independent event names
// and profiles. Free-session membership is explicit so heats never change it.
export function setScopedPilots(catalog,store,scope,list){
 const event=store.events.find(e=>e.id===scope),next=list.map(clean);validateRoster(next,event);
 if(event){
  const removed=event.roster.filter(p=>!next.some(n=>n.id===p.id));
  const heats=[...event.practice,...event.qualifying,...event.finals.flatMap(s=>s.heats),...(event.deletedHeats??[]).map(r=>r.heat)];
  if(removed.some(p=>heats.some(h=>h.pilotIds.includes(p.id)||h.attempts?.some(a=>a.pilots?.some(r=>r.id===p.id)))))throw Error('Este piloto tiene mangas asignadas. Cambia primero su puesto en las mangas pendientes; los resultados disputados se conservan.');
 }
 const ids=new Set(next.map(p=>p.id)),registry=catalog.map(p=>event?p:ids.has(p.id)?next.find(n=>n.id===p.id):{...p,enabled:false});
 for(const p of next)if(!registry.some(c=>c.id===p.id))registry.push({...p,enabled:event?false:p.enabled});
 if(registry.length>128)throw Error('El registro compartido admite hasta 128 pilotos.');
 validatePilots(registry);
 // Migrate old workspaces before adding event-only identities to the registry.
 store.freePilotIds??=catalog.map(p=>p.id);
 if(event)event.roster=next.map(p=>({...p,enabled:false}));else store.freePilotIds=next.map(p=>p.id);
 return registry;
}
export function pilotListFile(list,label){return JSON.stringify({schema:1,kind:'laptimer-pilots',name:label,pilots:list.map(clean)},null,2);}
export function readPilotList(text,makeId=()=>crypto.randomUUID()){
 if(typeof text!=='string'||text.length>256*1024)throw Error('El archivo de pilotos supera 256 KB.');
 let value;try{value=JSON.parse(text);}catch{throw Error('El archivo de pilotos no es JSON válido.');}
 if(value?.schema!==1||value.kind!=='laptimer-pilots'||!Array.isArray(value.pilots))throw Error('Selecciona un archivo exportado con Exportar pilotos.');
 const list=value.pilots.map(p=>{if(!p||typeof p!=='object')throw Error('Piloto no válido.');return clean({...p,id:p.id??makeId(),name:typeof p.name==='string'?p.name.trim():p.name,enabled:false});});
 validateRoster(list,true);return list;
}
export function appendPilots(current,incoming){
 const ids=new Set(current.map(p=>p.id));return [...current,...incoming.filter(p=>!ids.has(p.id)).map(p=>({...p,enabled:false}))];
}

// Event-specific ordered schedules. Imported names are resolved to roster IDs;
// the application never embeds a competition's entrants in its source code.
const phases=['practice','qualifying'];
const fail=message=>{throw Error(message);};
const nameKey=name=>typeof name==='string'?name.trim().normalize('NFC'):'';
export function readFixedProgram(text){
 if(typeof text!=='string'||text.length>512*1024)fail('El programa supera 512 KB.');
 let value;try{value=JSON.parse(text);}catch{fail('El programa no es JSON válido.');}
 if(value?.schema!==1||value.kind!=='laptimer-fixed-program'||typeof value.name!=='string'||!value.name.trim()||value.name.length>80||phases.some(p=>!Array.isArray(value[p])))fail('Selecciona un archivo de programa fijo válido.');
 return value;
}
function editable(event){
 const heats=[...event.practice,...event.qualifying,...event.finals.flatMap(s=>s.heats),...(event.deletedHeats??[]).map(r=>r.heat)];
 return !event.finals.length&&heats.every(h=>h.status==='pending'&&!h.result&&!h.attempts?.length);
}
export const canApplyFixedProgram=editable;
function assertEditable(event){if(!editable(event))fail('El programa fijo se aplica antes de la primera salida del evento.');}
function resolveProgram(event,input){
 const raw=readFixedProgram(JSON.stringify(input)),names=new Map(),ids=event.roster.map(p=>p.id);
 for(const p of event.roster){const key=nameKey(p.name);if(names.has(key))fail('Hay nombres repetidos en los inscritos.');names.set(key,p.id);}
 const out={schema:1,id:crypto.randomUUID(),name:raw.name.trim(),rosterIds:ids};
 for(const phase of phases){
  const limit=phase==='practice'?200:400,heats=[];if(raw[phase].length>limit)fail('El programa contiene demasiadas mangas.');
  raw[phase].forEach((round,r)=>{
   if(!Array.isArray(round)||!round.length||round.length>128)fail('Cada ronda necesita grupos de pilotos.');const seen=new Set();
   round.forEach((group,g)=>{
    if(!Array.isArray(group)||!group.length||group.length>event.rules.capacity)fail('Un grupo supera los puestos configurados.');
    const pilotIds=group.map(name=>{const id=names.get(nameKey(name));if(!id)fail('El programa incluye un piloto que no está inscrito.');if(seen.has(id))fail('Un piloto se repite en la misma ronda.');seen.add(id);return id;});
    heats.push({pilotIds,gwlRound:r+1,gwlGroup:g+1});
   });
   if(seen.size!==ids.length)fail('Cada ronda debe incluir a todos los inscritos una sola vez.');
  });
  if(heats.length>limit||phase==='qualifying'&&!heats.length)fail('Revisa la cantidad de mangas del programa.');
  if(event[phase].length>heats.length)fail('El programa no cubre todas las mangas ya creadas.');
  out[phase]=heats;
 }
 return out;
}
function snapshot(event){return structuredClone({practice:event.practice,qualifying:event.qualifying,deletedHeats:event.deletedHeats??[],fixedProgram:event.fixedProgram??null});}
export function applyFixedProgram(event,raw){
 assertEditable(event);const plan=resolveProgram(event,raw),backup=snapshot(event),next={};
 for(const phase of phases)next[phase]=event[phase].map((h,i)=>({...h,...structuredClone(plan[phase][i]),number:i+1,fixedIndex:i,fixedProgramId:plan.id}));
 event.programBackup=backup;event.fixedProgram=plan;event.practice=next.practice;event.qualifying=next.qualifying;return plan;
}
function cursor(event,phase){
 const heats=[...event[phase],...(event.deletedHeats??[]).filter(r=>r.phase===phase).map(r=>r.heat)];
 return Math.max(-1,...heats.map(h=>h.fixedProgramId===event.fixedProgram.id&&Number.isInteger(h.fixedIndex)?h.fixedIndex:-1))+1;
}
export function canAddFixedHeat(event,phase){return !event.fixedProgram||cursor(event,phase)<event.fixedProgram[phase].length;}
export function fixedHeatProposal(event,phase){
 const plan=event.fixedProgram;if(!plan)return null;
 if(!phases.includes(phase)||!Array.isArray(plan[phase]))fail('Fase de mangas no válida.');
 const roster=new Set(event.roster.map(p=>p.id));
 if(roster.size!==plan.rosterIds.length||plan.rosterIds.some(id=>!roster.has(id)))fail('Han cambiado los inscritos. Importa un programa actualizado.');
 const index=cursor(event,phase),heat=plan[phase][index];if(!heat)fail('Se ha completado el programa fijo de esta fase.');
 if(heat.pilotIds.length>event.rules.capacity)fail('Un grupo supera los puestos configurados.');
 return {...structuredClone(heat),fixedIndex:index,fixedProgramId:plan.id};
}
export function restoreProgram(event){
 assertEditable(event);const previous=event.programBackup;if(!previous)fail('No hay un programa anterior para restaurar.');
 const roster=new Set(event.roster.map(p=>p.id));if(phases.some(phase=>previous[phase].some(h=>h.pilotIds.some(id=>!roster.has(id))||h.pilotIds.length>event.rules.capacity)))fail('El programa anterior no coincide con los inscritos o puestos actuales.');
 if(previous.fixedProgram&&(previous.fixedProgram.rosterIds.length!==roster.size||previous.fixedProgram.rosterIds.some(id=>!roster.has(id))))fail('El programa anterior no coincide con los inscritos o puestos actuales.');
 const current=snapshot(event),restored=structuredClone(previous);event.practice=restored.practice;event.qualifying=restored.qualifying;event.deletedHeats=restored.deletedHeats;
 if(restored.fixedProgram)event.fixedProgram=restored.fixedProgram;else delete event.fixedProgram;
 event.rules.practiceHeats=event.practice.length;event.rules.qualifyingHeats=event.qualifying.length;event.programBackup=current;
}

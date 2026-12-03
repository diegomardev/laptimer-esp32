import {fixedHeatProposal} from './fixed-program.mjs?v=20261203-fixed1';
import {suggestGwlHeat,gwlPhaseProgram} from './gwl-schedule.mjs?v=20261203-rounds1';
import {isGwl,normalizeFinalRules,gwlPreview,syncGwl,gwlResultOrder,gwlCanReopen,gwlLineupOrigins} from './gwl.mjs?v=20261203-ui1';
// Event organization is independent of the receiver's simultaneous seat count.
export const DEFAULT_EVENT_RULES = { name:'Mi carrera FPV',capacity:4,practiceHeats:4,qualifyingHeats:20,lapCount:1,consecutive:false,advance:2,finalLaps:3,finalists:0,seeding:'columns',finalFormat:'single' };

export function balancedGroups(ids,capacity) {
  if(![3,4].includes(capacity)||!ids.length)throw new Error('Configura pilotos y grupos de 3 o 4.');
  const count=Math.ceil(ids.length/capacity),base=Math.floor(ids.length/count),extra=ids.length%count;
  let at=0;
  return Array.from({length:count},(_,i)=>{const size=base+(i<extra?1:0);const group=ids.slice(at,at+size);at+=size;return group;});
}
export function seededGroups(ids,capacity,mode='columns') {
  const sizes=balancedGroups(ids,capacity).map(g=>g.length),groups=sizes.map(()=>[]);
  let at=0,row=0;
  while(at<ids.length){
    const order=groups.map((_,i)=>i);if(mode==='snake'&&row%2)order.reverse();
    for(const i of order)if(groups[i].length<sizes[i]&&at<ids.length)groups[i].push(ids[at++]);
    row++;
  }
  return groups;
}
export function createEvent(rules,roster,slots,id,{program=true}={}) {
  const config=normalizeFinalRules({...DEFAULT_EVENT_RULES,...rules});
  if(isGwl({rules:config})&&roster.length<16)throw new Error('El formato GWL necesita al menos 16 pilotos inscritos.');
  if(!config.name?.trim()||!roster.length||roster.length>128||new Set(roster.map(p=>p.id)).size!==roster.length)throw new Error('Revisa el nombre y la lista de inscritos.');
  if(![3,4].includes(config.capacity)||!Number.isInteger(config.practiceHeats)||config.practiceHeats<0||config.practiceHeats>200||!Number.isInteger(config.qualifyingHeats)||config.qualifyingHeats<1||config.qualifyingHeats>400||!Number.isInteger(config.lapCount)||config.lapCount<1||config.lapCount>20||!Number.isInteger(config.advance)||config.advance<1||config.advance>=config.capacity||!Number.isInteger(config.finalLaps)||config.finalLaps<1||config.finalLaps>100||!Number.isInteger(config.finalists)||config.finalists!==0&&(config.finalists<2||config.finalists>roster.length)||!['columns','snake'].includes(config.seeding))throw new Error('Revisa las reglas del evento.');
  if(slots.length<config.capacity||new Set(slots.slice(0,config.capacity).map(s=>s.frequency)).size!==config.capacity)throw new Error('Configura suficientes canales diferentes para los puestos.');
  const groups=balancedGroups(roster.map(p=>p.id),config.capacity);
  const make=(phase,count)=>Array.from({length:count},(_,i)=>({id:`${id}-${phase}-${i+1}`,phase,number:i+1,pilotIds:[...groups[i%groups.length]],status:'pending',result:null,attempts:[]}));
  const event={schema:1,id,createdAt:new Date().toISOString(),rules:config,roster:roster.map(p=>({...p,enabled:false})),slots:slots.slice(0,config.capacity).map(s=>({...s})),practice:[],qualifying:[],finals:[],seedOrder:null};
  if(program)for(const [phase,count]of [['practice',config.practiceHeats],['qualifying',config.qualifyingHeats]])event[phase]=isGwl(event)?gwlPhaseProgram(event,phase,count):make(phase,count);
  return event;
}
export function allHeats(event) {return [...event.practice,...event.qualifying,...event.finals.flatMap(s=>s.heats)];}
export function findHeat(event,id){return allHeats(event).find(h=>h.id===id);}
export function finalRoundName(stage){if(stage.gwl)return stage.name;return stage.heats.length===1?'Final':stage.heats.length===2?'Semifinales':stage.heats.length===4?'Cuartos de final':`Eliminatoria ${stage.index+1}`;}

// Choose the next action without starting clocks or silently skipping interrupted heats.
export function eventRaceStep(event,afterId=null) {
  const describe=heat=>({kind:heat.status==='pending'&&!heat.result?'heat':'review',heat});
  const remaining=heats=>heats.find(h=>h.status!=='complete');
  const previous=afterId?findHeat(event,afterId):null;
  if(previous&&previous.status!=='complete')return describe(previous);
  if(event.champion)return {kind:'complete'};
  const phase=previous?.phase??(event.finals.length?'finals':event.qualifying.some(h=>h.status!=='pending'||h.attempts?.length)?'qualifying':'practice');
  if(phase==='practice'){
    const heat=remaining(event.practice);if(heat)return describe(heat);
  }
  if(phase!=='finals'){
    const heat=remaining(event.qualifying);if(heat)return describe(heat);
  }
  const stage=event.finals.at(-1),heat=stage&&remaining(stage.heats);
  if(heat)return describe(heat);
  if(stage&&isGwl(event)){
    syncGwl(event);if(event.champion)return {kind:'complete'};
    const unresolved=stage.heats.find(h=>!h.officialOrder);if(unresolved)return {kind:'review',heat:unresolved};
    const next=bracketPreview(event).find(s=>s.index===event.finals.length);
    return next?.ready?{kind:'next-round',stageIndex:next.index,roundName:finalRoundName(next)}:{kind:'finals'};
  }
  if(stage){
    const unresolved=stage.heats.find(h=>h.advancers?.length!==advanceCount(event,h));
    if(unresolved)return {kind:'review',heat:unresolved};
    const next=bracketPreview(event).find(s=>s.index===event.finals.length);
    if(next?.ready)return {kind:'next-round',stageIndex:next.index,roundName:finalRoundName(next)};
  }
  return {kind:'finals'};
}

export function programHeats(event,phase,stageIndex=event.finals.length-1) {
  if(phase==='practice')return event.practice;
  if(phase==='qualifying')return event.qualifying;
  if(phase==='finals')return event.finals[stageIndex]?.heats??[];
  return [];
}
export function canEditProgram(event,phase,stageIndex=event.finals.length-1) {
  const heats=programHeats(event,phase,stageIndex);
  const removedStarted=event.deletedHeats?.some(r=>r.phase===phase&&(phase!=='finals'||r.stageIndex===stageIndex)&&(r.heat.result||r.heat.attempts?.length));
  return !removedStarted&&heats.length>0&&!(phase==='qualifying'&&event.finals.length)&&!(phase==='finals'&&stageIndex!==event.finals.length-1)&&heats.every(h=>h.status==='pending'&&!h.result&&!h.attempts?.length);
}
export function updateHeatProgram(event,phase,draft,stageIndex=event.finals.length-1) {
  if(!canEditProgram(event,phase,stageIndex))throw new Error('Solo se puede editar el programa antes de la primera salida de esa fase.');
  const current=programHeats(event,phase,stageIndex);
  if(!Array.isArray(draft)||draft.length!==current.length||new Set(draft.map(h=>h.id)).size!==current.length||draft.some(h=>!current.some(c=>c.id===h.id)))throw new Error('Conserva todas las mangas del programa.');
  const next=draft.map((h,i)=>{
    const ids=h.pilotIds.filter(Boolean);
    if(!ids.length||ids.length>event.rules.capacity||new Set(ids).size!==ids.length||ids.some(id=>!event.roster.some(p=>p.id===id)))throw new Error('Cada manga necesita pilotos inscritos distintos y al menos un puesto ocupado.');
    return {...current.find(c=>c.id===h.id),number:i+1,pilotIds:[...ids]};
  });
  if(phase==='finals'){
    const before=current.flatMap(h=>h.pilotIds).sort(),after=next.flatMap(h=>h.pilotIds).sort();
    if(JSON.stringify(before)!==JSON.stringify(after)||next.some(h=>h.pilotIds.length<2))throw new Error('Conserva todos los clasificados una sola vez en esta fase, con al menos dos por manga.');
    event.finals[stageIndex].heats=next;
  }else event[phase==='practice'?'practice':'qualifying']=next;
  return next;
}

// Balance proposed extra heats against the entire phase program, including
// pending heats. Ties rotate toward the pilots whose last assignment is oldest.
export function suggestHeatPilots(event,phase){
 if(!['practice','qualifying'].includes(phase))throw Error('Solo se pueden añadir mangas de entrenamiento o clasificación.');
 if(event.fixedProgram)return fixedHeatProposal(event,phase).pilotIds;
 if(isGwl(event))return suggestGwlHeat(event,phase).pilotIds;
 const assigned=new Map(event.roster.map((p,order)=>[p.id,{id:p.id,count:0,last:-1,order}]));
 event[phase].forEach((heat,index)=>{for(const id of heat.pilotIds){const p=assigned.get(id);if(p){p.count++;p.last=index;}}});
 return [...assigned.values()].sort((a,b)=>a.count-b.count||a.last-b.last||a.order-b.order).slice(0,event.rules.capacity).map(p=>p.id);
}

export function addHeat(event,phase,ids,id){
 if(!['practice','qualifying'].includes(phase))throw Error('Solo se pueden añadir mangas de entrenamiento o clasificación.');
 if(allHeats(event).some(h=>h.status==='running'))throw Error('Termina la sesión antes de editar el programa.');
 if(phase==='qualifying'&&event.finals.length)throw Error('La clasificación está cerrada para las finales.');
 const heats=event[phase],limit=phase==='practice'?200:400;
 if(heats.length>=limit)throw Error('Se ha alcanzado el límite de mangas de esta fase.');
 const pilotIds=ids.filter(Boolean);
 if(!pilotIds.length||pilotIds.length>event.rules.capacity||new Set(pilotIds).size!==pilotIds.length||pilotIds.some(id=>!event.roster.some(p=>p.id===id)))throw Error('Cada manga necesita pilotos inscritos distintos y al menos un puesto ocupado.');
 if(typeof id!=='string'||!id||allHeats(event).some(h=>h.id===id)||event.deletedHeats?.some(r=>r.heat.id===id))throw Error('Identificador de manga no válido.');
 const schedule=event.fixedProgram?fixedHeatProposal(event,phase):isGwl(event)?suggestGwlHeat(event,phase):{};
 const heat={...schedule,id,phase,number:heats.length+1,pilotIds:[...pilotIds],status:'pending',result:null,attempts:[]};
 heats.push(heat);event.rules[phase==='practice'?'practiceHeats':'qualifyingHeats']=heats.length;return heat;
}

export function deleteHeat(event,id) {
  const heat=findHeat(event,id);if(!heat)throw new Error('Manga no encontrada.');
  if(heat.status==='running')throw new Error('Termina la manga antes de eliminarla.');
  if(heat.phase==='qualifying'&&event.finals.length)throw new Error('La clasificación está cerrada para las finales.');
  const stageIndex=heat.phase==='finals'?event.finals.findIndex(s=>s.heats.some(h=>h.id===id)):null;
  if(heat.phase==='finals'&&isGwl(event))throw new Error('Las mangas del cuadro GWL son necesarias para la repesca. Puedes repetirlas o editar sus pilotos.');
  if(heat.phase==='finals'&&!canEditProgram(event,'finals',stageIndex))throw new Error('Solo se puede editar el programa antes de la primera salida de esa fase.');
  const heats=programHeats(event,heat.phase,stageIndex),index=heats.findIndex(h=>h.id===id);
  if(heat.phase!=='practice'&&heats.length<=1)throw new Error('Debe quedar al menos una manga en esta fase.');
  event.deletedHeats??=[];event.deletedHeats.push({heat:structuredClone(heat),phase:heat.phase,stageIndex,index,deletedAt:new Date().toISOString()});
  heats.splice(index,1);heats.forEach((h,i)=>h.number=i+1);
  if(heat.phase!=='finals')event.rules[heat.phase==='practice'?'practiceHeats':'qualifyingHeats']=heats.length;
}
export function restoreHeat(event,id) {
  const record=event.deletedHeats?.find(r=>r.heat.id===id);if(!record)throw new Error('Manga no encontrada.');
  if(record.heat.pilotIds.length>event.rules.capacity)throw new Error('La manga archivada supera los pilotos por manga actuales.');
  if(record.phase==='qualifying'&&event.finals.length)throw new Error('La clasificación está cerrada para las finales.');
  if(record.phase==='finals'&&!canEditProgram(event,'finals',record.stageIndex))throw new Error('Solo se puede editar el programa antes de la primera salida de esa fase.');
  const heats=programHeats(event,record.phase,record.stageIndex);
  heats.splice(Math.min(record.index,heats.length),0,record.heat);heats.forEach((h,i)=>h.number=i+1);
  if(record.phase!=='finals')event.rules[record.phase==='practice'?'practiceHeats':'qualifyingHeats']=heats.length;
  event.deletedHeats=event.deletedHeats.filter(r=>r!==record);
}

export function lapScore(laps,count,consecutive=false) {
  if(laps.length<count)return null;
  if(!consecutive)return [...laps].sort((a,b)=>a-b).slice(0,count).reduce((a,b)=>a+b,0);
  let best=Infinity;
  for(let i=0;i<=laps.length-count;i++)best=Math.min(best,laps.slice(i,i+count).reduce((a,b)=>a+b,0));
  return best;
}
export function qualifyingRanking(event) {
  const rows=event.roster.map((p,index)=>{
    const scores=[];let completed=0,bestLap=null,totalLaps=0;
    for(const heat of event.qualifying){
      if(heat.status!=='complete')continue;
      const result=heat.result?.pilots.find(r=>r.id===p.id);if(!result)continue;
      completed++;totalLaps+=result.laps.length;
      for(const lap of result.laps)bestLap=bestLap===null?lap:Math.min(bestLap,lap);
      const score=lapScore(result.laps,event.rules.lapCount,event.rules.consecutive);if(score!==null)scores.push(score);
    }
    scores.sort((a,b)=>a-b);
    return {...p,index,score:scores[0]??null,scores,bestLap,completed,totalLaps};
  });
  rows.sort((a,b)=>{
    if(a.score===null||b.score===null)return a.score===b.score?a.index-b.index:a.score===null?1:-1;
    for(let i=0;i<Math.max(a.scores.length,b.scores.length);i++){
      const diff=(a.scores[i]??Infinity)-(b.scores[i]??Infinity);if(diff&&!Number.isNaN(diff))return diff;
    }
    const manual=event.tieOrder;
    return manual?(manual.indexOf(a.id)-manual.indexOf(b.id)):a.index-b.index;
  });
  return rows.map((r,i)=>({...r,position:i+1,tied:r.score!==null&&rows.some(other=>other.id!==r.id&&other.scores.length===r.scores.length&&other.scores.every((s,j)=>s===r.scores[j]))}));
}
export function moveTiedPilot(event,id,direction) {
  if(event.finals.length)throw new Error('La clasificación está cerrada para las finales.');
  const rows=qualifyingRanking(event),index=rows.findIndex(r=>r.id===id),other=index+direction;
  if(![-1,1].includes(direction)||!rows[index]||!rows[other]||rows[index].score===null||JSON.stringify(rows[index].scores)!==JSON.stringify(rows[other].scores))throw new Error('Solo se puede ordenar manualmente un empate exacto.');
  const key=qualifyingTieKey(rows[index],rows);
  [rows[index],rows[other]]=[rows[other],rows[index]];event.tieOrder=rows.map(r=>r.id);event.resolvedTies=[...new Set([...(event.resolvedTies??[]),key])];
}
export function saveHeatResult(event,id,snapshot,status='complete') {
  const heat=findHeat(event,id);if(!heat)throw new Error('Manga no encontrada.');
  if(heat.status==='complete')throw new Error('Esta manga ya está cerrada. Reábrela para repetirla.');
  if(heat.phase==='qualifying'&&event.finals.length)throw new Error('La clasificación está cerrada para las finales.');
  const ids=snapshot.pilots.map(p=>p.id).sort();
  if(JSON.stringify(ids)!==JSON.stringify([...heat.pilotIds].sort())||snapshot.pilots.some(p=>!Array.isArray(p.laps)||p.laps.some(t=>!Number.isFinite(t)||t<0)))throw new Error('Los resultados no corresponden a esta manga.');
  heat.result=structuredClone(snapshot);heat.status=status;
  if(heat.phase==='finals'&&status==='complete')syncAutomaticAdvancers(event);
  return heat;
}
export function reopenHeat(event,id) {
  const heat=findHeat(event,id);if(!heat)throw new Error('Manga no encontrada.');
  if(heat.phase==='qualifying'&&event.finals.length)throw new Error('La clasificación está cerrada para las finales.');
  if(heat.phase==='finals'){
    const stage=event.finals.find(s=>s.heats.some(h=>h.id===heat.id));
    if(isGwl(event)&&!gwlCanReopen(event,heat))throw new Error('La siguiente fase ya se ha creado.');
    if(stage!==event.finals.at(-1))throw new Error('La siguiente fase ya se ha creado.');
    delete heat.advancers;delete heat.advancementMode;delete heat.advancementReason;delete heat.officialOrder;delete heat.orderMode;delete event.champion;
  }
  if(heat.result)heat.attempts.push({savedAt:new Date().toISOString(),result:heat.result,status:heat.status});
  heat.result=null;heat.status='pending';prunePendingFinalEdits(event);
}
function finalStage(event,groups) {
  const index=event.finals.length;
  const heats=groups.map((pilotIds,i)=>({id:`${event.id}-final-${index}-${i}`,phase:'finals',number:i+1,pilotIds,status:pilotIds.length===1?'complete':'pending',result:null,attempts:[],...(pilotIds.length===1?{advancers:[pilotIds[0]]}:{})}));
  return {index,heats,finalLaps:event.rules.finalLaps??3,advance:event.rules.advance};
}
export function createFinals(event,orderedIds) {
  if(event.finals.length)throw new Error('Las finales ya están creadas.');
  if(event.qualifying.some(h=>h.status!=='complete'))throw new Error('Completa o valida todas las mangas de clasificación.');
  const selection=finalistSelection(event),ranked=selection.selected;
  if(selection.unresolvedTie)throw new Error('Hay empate en el corte de acceso a finales. Ordena ese empate en Clasificación.');
  const ids=orderedIds??ranked.map(p=>p.id);
  if(ids.length<2||new Set(ids).size!==ids.length||ids.length!==ranked.length||ids.some(id=>!ranked.some(p=>p.id===id)))throw new Error('Se necesitan al menos dos pilotos con tiempo válido.');
  if(isGwl(event)&&ids.length!==16)throw new Error('El formato GWL necesita 16 pilotos con tiempo válido.');
  event.seedOrder=[...ids];
  if(isGwl(event)){event.finals.push(gwlPreview(event)[0]);}
  else event.finals.push(finalStage(event,seededGroups(ids,event.rules.capacity,event.rules.seeding)));
}
export function advanceCount(event,heat) {
  if(isGwl(event))return heat.lane==='final'?1:heat.gwlAdvance??event.rules.advance;
  const stage=event.finals.find(s=>s.heats.some(h=>h.id===heat.id));
  return stage?.heats.length===1?1:Math.min(stage?.advance??event.rules.advance,Math.max(1,heat.pilotIds.length-1));
}
// Race order is lap count, then total elapsed lap time. Never use pilot IDs
// or qualifying seeds to decide an exact tie at the advancement boundary.
export function automaticAdvancers(event,heat){
  const count=advanceCount(event,heat),target=heat.result?.rules?.mode==='laps'?heat.result.rules.targetLaps:0,rows=heat.pilotIds.map(id=>{
    const laps=heat.result?.pilots.find(p=>p.id===id)?.laps??[];
    const pilot=heat.result?.pilots.find(p=>p.id===id);
    return {id,laps:laps.length,total:target?(pilot?.finishedAt??laps.slice(0,target).reduce((sum,t)=>sum+t,0)):laps.reduce((sum,t)=>sum+t,0)};
  }).filter(p=>p.laps>0&&(!target||p.laps>=target)).sort((a,b)=>b.laps-a.laps||a.total-b.total);
  if(rows.length<count)return {ids:[],reason:'insufficient'};
  if(rows[count]&&rows[count].laps===rows[count-1].laps&&rows[count].total===rows[count-1].total)return {ids:[],reason:'tie'};
  return {ids:rows.slice(0,count).map(p=>p.id),reason:null};
}
export function syncAutomaticAdvancers(event){
  if(isGwl(event))return syncGwl(event);
  const stage=event.finals.at(-1);if(!stage)return false;
  const state=()=>JSON.stringify([event.champion,event.pendingFinalEdits,stage.heats.map(h=>[h.id,h.advancers,h.advancementMode,h.advancementReason])]),before=state();
  for(const heat of stage.heats){
    if(heat.status!=='complete')continue;
    // Preserve previously confirmed manual choices when opening an older event.
    if(!heat.advancementMode&&heat.advancers?.length===advanceCount(event,heat))heat.advancementMode='manual';
    if(heat.advancementMode==='manual')continue;
    const result=heat.pilotIds.length===1?{ids:[heat.pilotIds[0]],reason:null}:automaticAdvancers(event,heat);
    heat.advancementMode=result.reason?'pending':'automatic';
    if(result.reason){delete heat.advancers;heat.advancementReason=result.reason;}
    else{heat.advancers=result.ids;delete heat.advancementReason;}
  }
  if(stage.heats.length===1&&stage.heats[0].status==='complete'&&stage.heats[0].advancers?.length===1)event.champion=stage.heats[0].advancers[0];
  else delete event.champion;
  prunePendingFinalEdits(event);
  return before!==state();
}
export function useAutomaticAdvancers(event,id){
  const heat=event.finals.at(-1)?.heats.find(h=>h.id===id);if(!heat||heat.status!=='complete')throw new Error('Termina la manga antes de confirmar quién avanza.');
  delete heat.advancers;delete heat.advancementMode;delete heat.advancementReason;delete heat.officialOrder;delete heat.orderMode;syncAutomaticAdvancers(event);
}
export function confirmAdvancers(event,id,ids) {
  if(isGwl(event))throw new Error('Confirma el orden completo de llegada en el editor de la manga GWL.');
  const heat=findHeat(event,id);
  if(!heat||heat.phase!=='finals'||heat.status!=='complete')throw new Error('Termina la manga antes de confirmar quién avanza.');
  if(event.finals.at(-1).heats.every(h=>h.id!==id))throw new Error('La siguiente fase ya se ha creado.');
  if(ids.length!==advanceCount(event,heat)||new Set(ids).size!==ids.length||ids.some(id=>!heat.pilotIds.includes(id)))throw new Error('Selecciona el número de clasificados indicado.');
  heat.advancers=[...ids];heat.advancementMode='manual';delete heat.advancementReason;
  if(event.finals.at(-1).heats.length===1)event.champion=ids[0];prunePendingFinalEdits(event);
}
export function nextFinalStage(event) {
  syncAutomaticAdvancers(event);
  if(isGwl(event)){
    const next=bracketPreview(event).find(s=>s.index===event.finals.length);
    if(event.champion||!next?.ready)throw new Error('Completa y revisa los resultados de esta fase antes de avanzar.');
    event.finals.push({...next,actual:true});delete event.pendingFinalEdits;return;
  }
  const current=event.finals.at(-1);
  if(!current||current.heats.length===1)throw new Error('No hay otra fase pendiente.');
  if(current.heats.some(h=>h.status!=='complete'||h.advancers?.length!==advanceCount(event,h)))throw new Error('Revisa las mangas con empate o sin tiempos suficientes para avanzar.');
  const ids=current.heats.flatMap(h=>h.advancers);
  // Consecutive source heats feed the next heat; with 4 seats / 2 advancing,
  // two quarter-finals feed each semi-final, as in a conventional bracket.
  const next=bracketPreview(event).find(s=>s.index===event.finals.length);
  event.finals.push(finalStage(event,next.heats.map(h=>h.pilotIds)));delete event.pendingFinalEdits;
  syncAutomaticAdvancers(event);
}
export function bracketPreview(event,applyEdits=true) {
  if(isGwl(event)){const stages=gwlPreview(event);if(applyEdits&&pendingFinalEditsValid(event,stages))applyProjectedLineups(stages.find(s=>s.index===event.pendingFinalEdits.stageIndex),event.pendingFinalEdits.lineups);return stages;}
  const stages=event.finals.map(s=>({...s,actual:true}));
  let sizes=stages.at(-1)?.heats.map(h=>h.pilotIds.length);
  if(!sizes){
    const valid=qualifyingRanking(event).filter(r=>r.score!==null).length,potential=event.qualifying.every(h=>h.status==='complete')?valid:event.roster.length,count=Math.max(2,Math.min(event.rules.finalists||event.roster.length,potential||event.roster.length));
    const seeds=seededGroups(Array.from({length:count},(_,i)=>i+1),event.rules.capacity,event.rules.seeding);
    sizes=seeds.map(g=>g.length);
    stages.push({index:0,actual:false,heats:sizes.map((size,i)=>({id:`preview-0-${i}`,pilotIds:Array(size).fill(null),placeholders:seeds[i].map(n=>`Clasificado ${n}`),status:'pending'}))});
  }
  while(sizes.length>1&&stages.length<12){
    const previous=stages.at(-1),slots=previous.heats.flatMap(h=>{
      const count=Math.min(previous.advance??event.rules.advance,Math.max(1,h.pilotIds.length-1)),known=previous.actual&&h.status==='complete'&&h.advancers?.length===count;
      return Array.from({length:count},(_,i)=>({pilotId:known?h.advancers[i]:null,sourceHeatId:h.id}));
    }),groups=balancedGroups(slots,event.rules.capacity),ready=previous.actual&&previous.heats.every(h=>h.status==='complete'&&h.advancers?.length===Math.min(previous.advance??event.rules.advance,Math.max(1,h.pilotIds.length-1)));
    sizes=groups.map(g=>g.length);
    stages.push({index:stages.length,actual:false,ready,heats:groups.map((group,i)=>({id:`preview-${stages.length}-${i}`,phase:'finals',pilotIds:group.map(s=>s.pilotId),sourceHeatIds:[...new Set(group.map(s=>s.sourceHeatId))],status:'pending'}))});
  }
  if(applyEdits&&pendingFinalEditsValid(event,stages))applyProjectedLineups(stages.find(s=>s.index===event.pendingFinalEdits.stageIndex),event.pendingFinalEdits.lineups);
  return stages;
}

export function setFinalLapTarget(event,count){
  if(!Number.isInteger(count)||count<1||count>100)throw new Error('Configura entre 1 y 100 vueltas para las finales.');
  if(event.finals.length&&!canEditProgram(event,'finals'))throw new Error('Las vueltas solo se pueden cambiar antes de iniciar la fase de finales.');
  event.rules.finalLaps=count;if(event.finals.length)event.finals.at(-1).finalLaps=count;
}

export function canEditHeat(event,id){
  const heat=findHeat(event,id);if(!heat||heat.status!=='pending'||heat.result)return false;
  if(heat.phase==='qualifying'&&event.finals.length)return false;
  return heat.phase!=='finals'||event.finals.at(-1)?.heats.some(h=>h.id===id);
}
export function updateSingleHeat(event,id,pilotIds){
  if(!canEditHeat(event,id))throw new Error('Solo se pueden editar mangas pendientes. Repite la manga para conservar sus tiempos y cambiar los pilotos.');
  const heat=findHeat(event,id),ids=pilotIds.filter(Boolean);
  if(!ids.length||ids.length>event.rules.capacity||new Set(ids).size!==ids.length||ids.some(id=>!event.roster.some(p=>p.id===id)))throw new Error('Cada manga necesita pilotos inscritos distintos y al menos un puesto ocupado.');
  if(heat.phase!=='finals'){heat.pilotIds=[...ids];return heat;}
  const stage=event.finals.at(-1);
  if(isGwl(event)&&heat.lane==='final'&&heat.gwlCode!=='F1'&&ids.some(id=>!heat.pilotIds.includes(id)))throw new Error('En las siguientes mangas de la gran final se conservan los mismos cuatro finalistas.');
  if(ids.length!==heat.pilotIds.length)throw new Error('Conserva el número de pilotos de esta manga de finales.');
  const replacements=heat.pilotIds.filter(id=>!ids.includes(id)),incoming=ids.filter(id=>!heat.pilotIds.includes(id)),changes=[];
  for(const [i,pilotId]of incoming.entries()){
    const source=stage.heats.find(h=>h.pilotIds.includes(pilotId));
    if(source&&canEditHeat(event,source.id))changes.push({source,slot:source.pilotIds.indexOf(pilotId),replacement:replacements[i]});
  }
  for(const c of changes)c.source.pilotIds[c.slot]=c.replacement;
  if(heat.gwlCode==='F1')heat.gwlOrigins=gwlLineupOrigins(heat,ids);
  heat.pilotIds=[...ids];return heat;
}

const sameQualifyingScore=(a,b)=>Boolean(a&&b&&a.score!==null&&b.score!==null&&a?.scores?.length===b?.scores?.length&&a.scores.every((s,i)=>s===b.scores[i]));
function qualifyingTieKey(row,rows){return JSON.stringify([row.scores,rows.filter(r=>sameQualifyingScore(r,row)).map(r=>r.id).sort()]);}
export function finalistSelection(event){
  const rows=qualifyingRanking(event).filter(r=>r.score!==null),limit=event.rules.finalists||rows.length,selected=rows.slice(0,limit),last=selected.at(-1),next=rows[selected.length];
  const tied=last&&next&&sameQualifyingScore(last,next),resolved=tied&&(event.resolvedTies?.includes(qualifyingTieKey(last,rows))||(!event.resolvedTies&&event.tieOrder?.length===event.roster.length));
  return {rows,selected,unresolvedTie:Boolean(tied&&!resolved)};
}
export function eventConfigLocks(event){
  const started=h=>h.status!=='pending'||h.result||h.attempts?.length;
  return {program:Boolean(event.finals.length||allHeats(event).some(started)||event.deletedHeats?.some(r=>started(r.heat))),qualifying:Boolean(event.finals.length),finals:Boolean(event.finals.length&&!canEditProgram(event,'finals')),running:allHeats(event).some(h=>h.status==='running')};
}
export function updateEventRules(event,patch,slots=event.slots){
  const current={...DEFAULT_EVENT_RULES,...event.rules},rules=normalizeFinalRules({...current,...patch,name:(patch.name??current.name).trim()}),locks=eventConfigLocks(event);
  if(locks.running)throw new Error('Termina la manga antes de editar la configuración del evento.');
  const different=keys=>keys.some(k=>rules[k]!==current[k]);
  if(locks.program&&different(['capacity','practiceHeats','qualifyingHeats']))throw new Error('El reparto y el número de mangas quedan fijos después de la primera salida.');
  if(locks.qualifying&&different(['lapCount','consecutive','finalists','seeding','finalFormat',...(isGwl(event)?['advance']:[])]))throw new Error('La puntuación y el acceso a finales quedan fijos al crear las finales.');
  if(locks.finals&&different(['finalLaps','advance']))throw new Error('Los ajustes de esta fase de finales quedan fijos después de su primera salida.');
  if(event.fixedProgram&&['practice','qualifying'].some(p=>event.fixedProgram[p].some(h=>h.pilotIds.length>rules.capacity)))throw Error('Un grupo supera los puestos configurados.');
  const generated=createEvent(rules,event.roster,slots,event.id,{program:false}),capacityChanged=rules.capacity!==current.capacity,resetProgram=capacityChanged||!locks.program&&different(['finalFormat']);
  let deleted=[...(event.deletedHeats??[])];const used=new Set([...allHeats(event),...deleted.map(r=>r.heat)].map(h=>h.id));
  const resize=(phase,count)=>{
    const old=event[phase==='practice'?'practice':'qualifying'],keep=resetProgram?[]:old.slice(0,count),removed=old.slice(keep.length);
    for(const [i,heat]of removed.entries())deleted.push({heat,phase,stageIndex:null,index:keep.length+i,deletedAt:new Date().toISOString()});
    const groups=balancedGroups(event.roster.map(p=>p.id),rules.capacity);
    for(let i=keep.length;i<count;i++){const proposed=event.fixedProgram?fixedHeatProposal({...generated,fixedProgram:event.fixedProgram,deletedHeats:event.deletedHeats,[phase]:keep},phase):isGwl(generated)?suggestGwlHeat({...generated,[phase]:keep},phase):{pilotIds:[...groups[i%groups.length]]},heat={id:`${event.id}-${phase}-${i+1}`,phase,number:i+1,...proposed,status:'pending',result:null,attempts:[]};let id=heat.id,n=1;while(used.has(id))id=heat.id+'-config-'+n++;heat.id=id;used.add(id);keep.push(heat);}
    return keep;
  };
  const practice=resetProgram||different(['practiceHeats'])?resize('practice',rules.practiceHeats):event.practice,qualifying=resetProgram||different(['qualifyingHeats'])?resize('qualifying',rules.qualifyingHeats):event.qualifying;
  for(const stage of event.finals){stage.advance??=current.advance;stage.finalLaps??=current.finalLaps;}
  event.rules=rules;event.practice=practice;event.qualifying=qualifying;event.deletedHeats=deleted;if(capacityChanged)event.slots=generated.slots;
  if(event.finals.length){const latest=event.finals.at(-1);if(!locks.finals){latest.advance=rules.advance;latest.finalLaps=rules.finalLaps;}}
  if(different(['lapCount','consecutive'])){delete event.tieOrder;delete event.resolvedTies;}
  return event;
}
export function heatResultOrder(event,heat){
  if(isGwl(event)&&heat.phase==='finals')return gwlResultOrder(heat);
  const rows=heat.pilotIds.map((id,seat)=>{const p=heat.result?.pilots.find(p=>p.id===id),laps=p?.laps??[],total=laps.reduce((s,t)=>s+t,0),target=heat.result?.rules?.mode==='laps'?heat.result.rules.targetLaps:0;return {id,seat,count:laps.length,total,finish:target&&laps.length>=target?(p.finishedAt??laps.slice(0,target).reduce((s,t)=>s+t,0)):Infinity,score:lapScore(laps,event.rules.lapCount,event.rules.consecutive)};});
  if(heat.status!=='complete')return rows;
  return rows.sort((a,b)=>heat.phase==='qualifying'?((a.score??Infinity)-(b.score??Infinity)||b.count-a.count||a.total-b.total||a.seat-b.seat):(a.finish-b.finish||b.count-a.count||a.total-b.total||a.seat-b.seat));
}

function pendingFinalEditsValid(event,stages){
  const saved=event.pendingFinalEdits;if(!saved||saved.stageIndex!==event.finals.length)return false;
  const target=stages.find(s=>s.index===saved.stageIndex);if(!target)return false;
  return Object.entries(saved.baselines).every(([i,baseline])=>{const ids=target.heats[Number(i)]?.pilotIds;return ids?.every(Boolean)&&JSON.stringify([...ids].sort())===JSON.stringify(baseline);});
}
function prunePendingFinalEdits(event){if(event.pendingFinalEdits&&!pendingFinalEditsValid(event,bracketPreview(event,false)))delete event.pendingFinalEdits;}
function applyProjectedLineups(stage,lineups){
  const edited=new Set(Object.keys(lineups).map(Number)),before=[...edited].flatMap(i=>stage.heats[i].pilotIds),after=Object.values(lineups).flat();
  const outgoing=before.filter(id=>!after.includes(id)),incoming=after.filter(id=>!before.includes(id));
  for(const [i,ids]of Object.entries(lineups)){const heat=stage.heats[Number(i)];if(heat.gwlCode==='F1')heat.gwlOrigins=gwlLineupOrigins(heat,ids);heat.pilotIds=[...ids];}
  // A manually added entrant may qualify later in another source heat. Swap
  // their new automatic seat with the displaced entrant, retaining the edit.
  for(const [i,heat]of stage.heats.entries())if(!edited.has(i))heat.pilotIds=heat.pilotIds.map(id=>incoming.includes(id)?outgoing[incoming.indexOf(id)]:id);
}
export function updateProjectedHeat(event,stageIndex,heatIndex,pilotIds){
  const raw=bracketPreview(event,false),shown=bracketPreview(event),stage=shown.find(s=>s.index===stageIndex),heat=stage?.heats[heatIndex];
  if(stageIndex!==event.finals.length||!heat||!heat.pilotIds.every(Boolean))throw new Error('Esta manga todavía no tiene todos sus pilotos.');
  const ids=pilotIds.filter(Boolean);if(isGwl(event)&&heat.lane==='final'&&heat.gwlCode!=='F1'&&ids.some(id=>!heat.pilotIds.includes(id)))throw new Error('En las siguientes mangas de la gran final se conservan los mismos cuatro finalistas.');if(ids.length!==heat.pilotIds.length||new Set(ids).size!==ids.length)throw new Error('Conserva el número de pilotos de esta manga de finales.');
  if(ids.some(id=>!event.roster.some(p=>p.id===id)))throw new Error('Cada manga necesita pilotos inscritos distintos y al menos un puesto ocupado.');
  const groups=stage.heats.map(h=>[...h.pilotIds]),outgoing=heat.pilotIds.filter(id=>!ids.includes(id)),incoming=ids.filter(id=>!heat.pilotIds.includes(id)),affected=new Set([heatIndex]);
  for(const [i,id]of incoming.entries()){const source=groups.findIndex(g=>g.every(Boolean)&&g.includes(id));if(source>=0){groups[source][groups[source].indexOf(id)]=outgoing[i];affected.add(source);}}
  groups[heatIndex]=[...ids];const record=pendingFinalEditsValid(event,raw)?structuredClone(event.pendingFinalEdits):{stageIndex,baselines:{},lineups:{}};
  for(const i of affected){record.baselines[i]=[...raw.find(s=>s.index===stageIndex).heats[i].pilotIds].sort();record.lineups[i]=groups[i];}
  event.pendingFinalEdits=record;
}

import {isCustomGwl,customGwlDefinitions} from './gwl-custom.mjs?v=20261203-ui1';
// Galicia Whoop League Top 16: chart seat order, regulation advancement and scoring.
// This module stores only compact bracket metadata; timing and waveforms stay shared.
export const GWL_DEFAULTS=Object.freeze({capacity:4,lapCount:1,advance:2,consecutive:false,finalists:16,seeding:'snake'});
export const isGwl=event=>event?.rules?.finalFormat==='gwl16';
export function normalizeFinalRules(rules){
 if(!['single','gwl16'].includes(rules.finalFormat??'single'))throw Error('Formato de finales no válido.');
 return rules.finalFormat==='gwl16'?{...rules,finalists:16,seeding:'snake'}:rules;
}
const ref=(code,place)=>({code,place});
const definitions=[
 {name:'Bloques A–D',heats:[['A','groups',[1,16,8,9]],['B','groups',[2,7,10,15]],['C','groups',[3,6,11,14]],['D','groups',[4,5,12,13]]]},
 {name:'Cuartos / Repesca 1',heats:[['W1','winners',[ref('A',1),ref('C',1),ref('B',2),ref('D',2)]],['W2','winners',[ref('D',1),ref('B',1),ref('C',2),ref('A',2)]],['L1','losers',[ref('A',3),ref('C',3),ref('B',4),ref('D',4)]],['L2','losers',[ref('A',4),ref('B',3),ref('C',4),ref('D',3)]]]},
 {name:'Semifinal / Repesca 2',heats:[['W3','winners',[ref('W1',1),ref('W1',2),ref('W2',1),ref('W2',2)]],['L3','losers',[ref('L1',1),ref('L2',2),ref('W1',3),ref('W2',4)]],['L4','losers',[ref('L2',1),ref('L1',2),ref('W2',3),ref('W1',4)]]]},
 {name:'Repesca 3',heats:[['L5','losers',[ref('L3',1),ref('L3',2),ref('L4',1),ref('L4',2)]]]},
 {name:'Semifinal de repesca',heats:[['L6','losers',[ref('W3',3),ref('W3',4),ref('L5',1),ref('L5',2)]]]},
 {name:'Gran final · F1',heats:[['F1','final',[ref('W3',1),ref('W3',2),ref('L6',1),ref('L6',2)]]]},
 {name:'Gran final · F2',heats:[['F2','final',[]]]},
 {name:'Gran final · F3',heats:[['F3','final',[]]]},
];
// Per-place origins are derived even for heats created by older releases.
export function gwlSources(event,code){
 const plan=isCustomGwl(event)?customGwlDefinitions(event):definitions;
 const definition=plan.flatMap(s=>s.heats).find(h=>h[0]===code);
 if(!definition)return [];
 if(definition[1]==='final'&&code!=='F1'){
  const size=plan.flatMap(s=>s.heats).find(h=>h[0]==='F1')[2].length;
  return Array.from({length:size},(_,seat)=>({code:`F${Number(code.slice(1))-1}`,seat}));
 }
 return definition[2];
}
const all=event=>event.finals.flatMap(s=>s.heats);
const byCode=(event,code)=>all(event).find(h=>h.gwlCode===code);
function rows(heat){
 const target=heat.result?.rules?.mode==='laps'?heat.result.rules.targetLaps:0;
 return heat.pilotIds.map((id,seat)=>{
  const pilot=heat.result?.pilots.find(p=>p.id===id),laps=pilot?.laps??[],total=laps.reduce((a,b)=>a+b,0);
  return {id,seat,count:laps.length,total,finish:target&&laps.length>=target?(pilot.finishedAt??laps.slice(0,target).reduce((a,b)=>a+b,0)):Infinity};
 }).sort((a,b)=>a.finish-b.finish||b.count-a.count||a.total-b.total||a.seat-b.seat);
}
export function gwlResultOrder(heat){
 const ordered=rows(heat);
 if(heat.status==='complete'&&heat.officialOrder?.length===heat.pilotIds.length)return heat.officialOrder.map(id=>ordered.find(r=>r.id===id));
 return heat.status==='complete'?ordered:[...ordered].sort((a,b)=>a.seat-b.seat);
}
function automaticOrder(event,heat){
 if(!heat.result||heat.pilotIds.length<2||heat.result.pilots.length!==heat.pilotIds.length||heat.pilotIds.some(id=>!heat.result.pilots.some(p=>p.id===id)))return {reason:'insufficient'};
 const ordered=rows(heat);
 // No pilot ID or seed decides a tied finish, even in the bottom two positions:
 // those places feed different repechage heats and league points.
 if(ordered.some((r,i)=>i&&r.finish===ordered[i-1].finish&&r.count===ordered[i-1].count&&r.total===ordered[i-1].total))return {reason:'tie'};
 const target=heat.result.rules?.mode==='laps'?heat.result.rules.targetLaps:0;
 if(ordered[0].count===0||target&&ordered[heat.lane==='final'?0:(heat.gwlAdvance??2)-1].count<target)return {reason:'insufficient'};
 return {ids:ordered.map(r=>r.id)};
}
export function gwlPreview(event){
 const plan=isCustomGwl(event)?customGwlDefinitions(event):definitions;
 const stages=event.finals.map(s=>({...s,actual:true})),known=new Map(all(event).map(h=>[h.gwlCode,h]));
 for(let index=stages.length;index<plan.length;index++){
  if(event.champion)break;
  const def=plan[index],prior=stages.at(-1),firstFinal=known.get('F1');
  const heats=def.heats.map(([code,lane,sources,advance],i)=>{
   const finalCopy=lane==='final'&&code!=='F1',ids=finalCopy?[...(firstFinal?.pilotIds??Array(plan.find(s=>s.heats[0][0]==='F1').heats[0][2].length).fill(null))]:sources.map(s=>typeof s==='number'?event.seedOrder?.[s-1]??null:known.get(s.code)?.officialOrder?.[s.place-1]??null);
   const placeholders=finalCopy?Array(ids.length).fill('Finalista de F1'):sources.map(s=>typeof s==='number'?`Clasificado ${s}`:`${s.place}.º ${s.code}`);
   return {id:`${event.id}-gwl-${code}`,phase:'finals',number:i+1,gwlCode:code,lane,gwlAdvance:advance??(lane==='final'?1:2),pilotIds:ids,...(code==='F1'?{gwlOrigins:Object.fromEntries(ids.filter(Boolean).map(id=>[id,sources[ids.indexOf(id)]?.code?.startsWith('W')?'winners':'losers']))}:{}),placeholders,sourceHeatIds:finalCopy?[known.get(`F${Number(code.slice(1))-1}`)?.id].filter(Boolean):[...new Set(sources.filter(s=>typeof s!=='number').map(s=>`${event.id}-gwl-${s.code}`))],status:'pending',result:null,attempts:[]};
  });
  const ready=index===0?Boolean(event.seedOrder?.length===16):Boolean(prior.actual&&prior.heats.every(h=>h.status==='complete'&&h.officialOrder?.length===h.pilotIds.length)&&heats.every(h=>h.pilotIds.every(Boolean)));
  const stage={index,gwl:true,name:def.name,actual:false,ready,heats,finalLaps:event.rules.finalLaps??3,advance:event.rules.advance};stages.push(stage);
  // Projected results remain unknown; later sources are shown as position labels.
  for(const h of heats)known.set(h.gwlCode,h);
 }
 return stages;
}
export function gwlCanReopen(event,heat){return event.finals.at(-1)?.heats.includes(heat);}
export function gwlLineupOrigins(heat,ids){
 const origins=heat.gwlOrigins??Object.fromEntries(heat.pilotIds.map((id,i)=>[id,i<2?'winners':'losers'])),next={...origins};
 const outgoing=heat.pilotIds.filter(id=>!ids.includes(id)),incoming=ids.filter(id=>!heat.pilotIds.includes(id));
 incoming.forEach((id,i)=>next[id]=origins[outgoing[i]]);
 return Object.fromEntries(ids.map(id=>[id,next[id]]));
}
export function gwlConfirmOrder(event,id,ids){
 const heat=all(event).find(h=>h.id===id);
 if(!heat||heat.status!=='complete'||!gwlCanReopen(event,heat))throw Error('Solo se puede corregir el orden de la fase actual terminada.');
 if(ids.length!==heat.pilotIds.length||new Set(ids).size!==ids.length||ids.some(id=>!heat.pilotIds.includes(id)))throw Error('Selecciona todos los pilotos una sola vez en orden de llegada.');
 heat.officialOrder=[...ids];heat.orderMode='manual';syncGwl(event);
}
export function syncGwl(event){
 const before=JSON.stringify([event.champion,event.finals.map(s=>s.heats.map(h=>[h.officialOrder,h.orderMode,h.advancementReason]))]);
 for(const heat of event.finals.at(-1)?.heats??[]){
  if(heat.status!=='complete')continue;
  if(heat.orderMode!=='manual'){
   const result=automaticOrder(event,heat);heat.orderMode=result.reason?'pending':'automatic';
   if(result.reason){delete heat.officialOrder;heat.advancementReason=result.reason;}
   else{heat.officialOrder=result.ids;delete heat.advancementReason;}
  }
  if(heat.officialOrder){heat.advancers=heat.officialOrder.slice(0,heat.lane==='final'?1:heat.gwlAdvance??2);heat.advancementMode=heat.orderMode;}
  else{delete heat.advancers;heat.advancementMode='pending';}
 }
 const summary=gwlFinalSummary(event);if(summary.champion)event.champion=summary.champion;else delete event.champion;
 return before!==JSON.stringify([event.champion,event.finals.map(s=>s.heats.map(h=>[h.officialOrder,h.orderMode,h.advancementReason]))]);
}
export function gwlFinalSummary(event){
 const heats=all(event).filter(h=>h.lane==='final'),first=heats[0],wins={},points={};let champion=null,completed=0;
 const winners=byCode(event,'W3')?.officialOrder?.slice(0,2)??[],losers=byCode(event,'L6')?.officialOrder?.slice(0,2)??[];
 // Changing seat/channel order must not change the finalist's required wins.
 // An exceptional substitute inherits the origin of the seat they replace.
 const origins=Object.fromEntries((first?.pilotIds??[]).map((id,i)=>[id,first.gwlOrigins?.[id]??(winners.includes(id)?'winners':losers.includes(id)?'losers':i<2?'winners':'losers')]));
 for(const heat of heats){
  if(heat.status!=='complete'||heat.officialOrder?.length!==heat.pilotIds.length||champion)break;
  const ids=heat.officialOrder;completed++;ids.forEach((id,i)=>points[id]=(points[id]??0)+4-i);
  wins[ids[0]]=(wins[ids[0]]??0)+1;
  if(origins[ids[0]]==='winners'||wins[ids[0]]>=2)champion=ids[0];
 }
 return {champion,wins,points,origins,completed};
}
export function gwlStandings(event,qualifying){
 const seed=id=>{const index=event.seedOrder?.indexOf(id)??-1;return index>=0?index:qualifying.findIndex(r=>r.id===id)},fast=id=>qualifying.find(r=>r.id===id)?.bestLap??Infinity;
 const summary=gwlFinalSummary(event),placed=[];
 const put=(id,position,points,round)=>{if(id)placed.push({id,position,points,round,finalPoints:summary.points[id]??null});};
 if(summary.champion){
  const ids=Object.keys(summary.origins).filter(id=>id!==summary.champion).sort((a,b)=>(summary.points[b]??0)-(summary.points[a]??0)||fast(a)-fast(b)||seed(a)-seed(b));
  [summary.champion,...ids].forEach((id,i)=>put(id,i+1,[25,22,20,18][i],'F'));
 }
 if(isCustomGwl(event))return customStandings(event,qualifying,summary,placed);
 for(const [code,start,points]of [['L6',5,[16,14]],['L5',7,[12,10]]]){
  const h=byCode(event,code);if(h?.status==='complete'&&h.officialOrder)h.officialOrder.slice(2).forEach((id,i)=>put(id,start+i,points[i],code));
 }
 for(const [codes,start]of [[['L3','L4'],9],[['L1','L2'],13]]){
  const heats=codes.map(code=>byCode(event,code));if(heats.some(h=>h?.status!=='complete'||!h.officialOrder))continue;
  for(let place=2;place<4;place++){
   const candidates=heats.map(h=>({...rows(h).find(r=>r.id===h.officialOrder[place]),round:h.gwlCode})).sort((a,b)=>b.count-a.count||a.total-b.total||seed(a.id)-seed(b.id));
   candidates.forEach((r,i)=>put(r.id,start+(place-2)*2+i,18-(start+(place-2)*2+i),r.round));
  }
 }
 return placed.sort((a,b)=>a.position-b.position);
}

function customStandings(event,qualifying,summary,placed){
 const points=[25,22,20,18,16,14,12,10,9,8,7,6,5,4,3,2],seed=id=>{const at=event.seedOrder?.indexOf(id)??-1;return at<0?qualifying.findIndex(r=>r.id===id):at;},eliminated=[];
 for(const stage of event.finals){
  if(!stage.heats.every(h=>h.status==='complete'&&h.officialOrder?.length===h.pilotIds.length))continue;
  for(const heat of stage.heats.filter(h=>h.lane==='losers')){
   const ranked=rows(heat);
   heat.officialOrder.slice(heat.gwlAdvance).forEach((id,i)=>eliminated.push({...ranked.find(r=>r.id===id),round:heat.gwlCode,stage:stage.index,place:heat.gwlAdvance+i}));
  }
 }
 eliminated.sort((a,b)=>b.stage-a.stage||a.place-b.place||b.count-a.count||a.total-b.total||seed(a.id)-seed(b.id));
 eliminated.forEach((r,i)=>{const position=17-eliminated.length+i;placed.push({id:r.id,position,points:points[position-1],round:r.round,finalPoints:null});});
 // The final may contain two, three or four pilots. Their league points still
 // come from the sixteen-place table, independently of the number of heats.
 for(const row of placed)row.points=points[row.position-1];
 return placed.sort((a,b)=>a.position-b.position);
}

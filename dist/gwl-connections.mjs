import {gwlSources} from './gwl.mjs?v=20261203-ui1';
export function gwlPilotColor(event,key){
 const seed=event.seedOrder?.indexOf(key)??-1;
 const index=seed>=0?seed:[...String(key)].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,0)%16;
 return `var(--route-${index%16})`;
}
// Routes describe identities, not card order. Rebuild from the plan so saved
// events from earlier versions acquire row connections without a migration.
export function gwlConnections(event,stages){
 const all=stages.flatMap((s,stage)=>s.heats.map(heat=>({heat,stage}))),routes=[];
 for(const target of all){
  const sources=gwlSources(event,target.heat.gwlCode);
  target.heat.pilotIds.forEach((id,seat)=>{
   const planned=sources[seat];if(!planned||typeof planned==='number')return;
   const prior=all.filter(s=>s.stage<target.stage),nominal=prior.find(s=>s.heat.gwlCode===planned.code);
   // Manual substitutions/reordering must follow the actual pilot's latest heat.
   const candidates=id?prior.filter(s=>s.heat.pilotIds.includes(id)):[],latest=candidates.at(-1);
   const source=id?(nominal?.stage===latest?.stage&&nominal?.heat.pilotIds.includes(id)?nominal:latest):nominal;
   if(!source)return;
   const confirmed=Boolean(id&&source.heat.status==='complete'&&source.heat.officialOrder?.includes(id));
   routes.push({from:source.heat.id,to:target.heat.id,fromCode:source.heat.gwlCode,toCode:target.heat.gwlCode,fromStage:source.stage,toStage:target.stage,pilotId:id??null,fromPlace:planned.place??seat+1,fromSeat:planned.seat,toSeat:seat,confirmed,color:gwlPilotColor(event,id??`${planned.code}:${planned.place??seat}`)});
  });
 }
 return routes;
}
export function gwlRoutePath({x1,y1,x2,y2,track=0,long=false,rail=12,gap=170}){
 const offset=22+track*7;
 if(long){const exit=x1+Math.min(gap-18,offset),entry=x2-Math.min(gap-18,offset);return `M${x1} ${y1} H${exit} V${rail} H${entry} V${y2} H${x2}`;}
 const middle=x1+Math.min(x2-x1-18,offset);return `M${x1} ${y1} H${middle} V${y2} H${x2}`;
}

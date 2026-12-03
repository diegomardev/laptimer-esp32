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
// Round the actual route geometry, keeping every pilot row endpoint in place.
// Clamp each corner to half its adjoining segments so short turns stay clean.
export function roundedRoutePath(points,radius=8){
 const clean=points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]);
 if(!clean.length)return '';
 let path=`M${clean[0][0]} ${clean[0][1]}`;
 for(let i=1;i<clean.length-1;i++){
  const a=clean[i-1],b=clean[i],c=clean[i+1],incoming=Math.hypot(a[0]-b[0],a[1]-b[1]),outgoing=Math.hypot(c[0]-b[0],c[1]-b[1]);
  if((b[0]-a[0])*(c[1]-b[1])===(b[1]-a[1])*(c[0]-b[0]))continue;
  const r=Math.min(Math.max(0,radius),incoming/2,outgoing/2);
  const before=[b[0]+(a[0]-b[0])*r/incoming,b[1]+(a[1]-b[1])*r/incoming],after=[b[0]+(c[0]-b[0])*r/outgoing,b[1]+(c[1]-b[1])*r/outgoing];
  path+=` L${before[0]} ${before[1]} Q${b[0]} ${b[1]} ${after[0]} ${after[1]}`;
 }
 const end=clean.at(-1);return path+` L${end[0]} ${end[1]}`;
}
export function gwlRoutePath({x1,y1,x2,y2,track=0,long=false,rail=y1,gap=170,obstacles=[]}){
 const offset=22+track*7;
 if(long){
  const exit=x1+Math.min(gap-18,offset),entry=x2-Math.min(gap-18,offset);
  const blockers=obstacles.filter(r=>r.right>exit&&r.left<entry),clear=y=>!blockers.some(r=>y>r.top-12&&y<r.bottom+12);
  // Continue straight through empty rounds. Only detour when a card or heading
  // blocks that level, choosing the closest free space rather than a top rail.
  if(!clear(rail))rail=[y2,...blockers.flatMap(r=>[r.top-12,r.bottom+12])].filter(y=>y>=8&&clear(y)).sort((a,b)=>(Math.abs(y1-a)+Math.abs(y2-a))-(Math.abs(y1-b)+Math.abs(y2-b))||Math.abs(y1-a)-Math.abs(y1-b))[0]??rail;
  return roundedRoutePath([[x1,y1],[exit,y1],[exit,rail],[entry,rail],[entry,y2],[x2,y2]]);
 }
 const middle=x1+Math.min(x2-x1-18,offset);return roundedRoutePath([[x1,y1],[middle,y1],[middle,y2],[x2,y2]]);
}

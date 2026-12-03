// Training/qualifying rounds inspired by the supplied Marín schedules. No names
// or fixed entrants are embedded: the active event roster determines the groups.
function random(seed){let n=2166136261;for(const c of seed)n=Math.imul(n^c.charCodeAt(0),16777619);return ()=>{n+=0x6D2B79F5;let v=n;v=Math.imul(v^v>>>15,v|1);v^=v+Math.imul(v^v>>>7,v|61);return ((v^v>>>14)>>>0)/4294967296;};}
const pair=(a,b)=>JSON.stringify(a<b?[a,b]:[b,a]);
function* permutations(ids){if(ids.length<2){yield ids;return;}for(let i=0;i<ids.length;i++)for(const tail of permutations(ids.filter((_,j)=>i!==j)))yield [ids[i],...tail];}
const seatOrders=new Map();
function orders(size){if(!seatOrders.has(size))seatOrders.set(size,[...permutations(Array.from({length:size},(_,i)=>i))]);return seatOrders.get(size);}
export function gwlHeatPosition(event,phase,index){
 const heat=event[phase][index],count=Math.max(1,Math.ceil(event.roster.length/event.rules.capacity));
 return {round:heat?.gwlRound??Math.floor(index/count)+1,group:heat?.gwlGroup??index%count+1};
}
export function suggestGwlHeat(event,phase){
 if(!['practice','qualifying'].includes(phase))throw Error('Fase de mangas no válida.');
 const roster=event.roster.map(p=>p.id),history=event[phase];
 const positions=history.map((h,i)=>gwlHeatPosition(event,phase,i));
 let round=Math.max(1,...positions.map(p=>p.round)),group=Math.max(0,...positions.filter(p=>p.round===round).map(p=>p.group));
 const seen=new Set(history.flatMap((h,i)=>positions[i].round===round?h.pilotIds:[]));
 let eligible=roster.filter(id=>!seen.has(id));
 if(!eligible.length){round++;group=0;eligible=[...roster];}
 // Balanced groups: 22 at capacity four => 4,4,4,4,3,3, never 4x5+2.
 const groups=Math.ceil(eligible.length/event.rules.capacity),size=Math.ceil(eligible.length/groups);
 const counts=new Map(roster.map(id=>[id,0])),seats=new Map(roster.map(id=>[id,[0,0,0,0]])),pairs=new Map();
 for(const h of history){
  h.pilotIds.forEach((id,seat)=>{if(counts.has(id)){counts.set(id,counts.get(id)+1);seats.get(id)[seat]++;}});
  for(let i=0;i<h.pilotIds.length;i++)for(let j=i+1;j<h.pilotIds.length;j++){const key=pair(h.pilotIds[i],h.pilotIds[j]);pairs.set(key,(pairs.get(key)??0)+1);}
 }
 const previous=new Set(history.at(-1)?.pilotIds??[]),rng=random(`${event.id}:${phase}:${round}:${group}:${JSON.stringify(history.map(h=>h.pilotIds))}:${JSON.stringify(roster)}`);
 const ranked=[...eligible].sort((a,b)=>counts.get(a)-counts.get(b)),cutoff=counts.get(ranked[size-1]);
 const required=eligible.filter(id=>counts.get(id)<cutoff),optional=eligible.filter(id=>counts.get(id)===cutoff),orderings=orders(size),tried=new Set();
 let best=null,bestScore=Infinity;
 for(let attempt=0;attempt<(eligible.length===size?1:96);attempt++){
  const shuffled=[...optional];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
  const members=[...required,...shuffled.slice(0,size-required.length)],key=JSON.stringify([...members].sort());if(tried.has(key))continue;tried.add(key);
  let base=members.reduce((n,id)=>n+counts.get(id)*1000+(previous.has(id)?20:0),0);
  for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++)base+=(pairs.get(pair(members[i],members[j]))??0)*30;
  for(const order of orderings){
   const score=base+order.reduce((n,index,seat)=>n+seats.get(members[index])[seat]*12,0);
   if(score<bestScore){bestScore=score;best=order.map(index=>members[index]);}
  }
 }
 return {pilotIds:best??[],gwlRound:round,gwlGroup:group+1};
}
export function gwlPhaseProgram(event,phase,count){
 const draft={...event,[phase]:[]};
 for(let i=0;i<count;i++)draft[phase].push({id:`${event.id}-${phase}-${i+1}`,phase,number:i+1,...suggestGwlHeat(draft,phase),status:'pending',result:null,attempts:[]});
 return draft[phase];
}

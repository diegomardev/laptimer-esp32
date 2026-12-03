// Configurable multi-pilot repechage. The official 4-seat / 2-advance chart stays
// in gwl.mjs; other distributions generate a complete Winners/Losers route.
export const isCustomGwl=event=>event.rules.capacity!==4||event.rules.advance!==2;
function groups(values,capacity){
 const count=Math.ceil(values.length/capacity),base=Math.floor(values.length/count),extra=values.length%count;let at=0;
 return Array.from({length:count},(_,i)=>{const n=base+(i<extra?1:0),out=values.slice(at,at+n);at+=n;return out;});
}
function seeded(capacity){
 const out=groups(Array.from({length:16},(_,i)=>i+1),capacity).map(g=>({size:g.length,ids:[]}));let seed=1,row=0;
 while(seed<=16){const order=out.map((_,i)=>i);if(row++%2)order.reverse();for(const i of order)if(out[i].ids.length<out[i].size&&seed<=16)out[i].ids.push(seed++);}
 return out.map(g=>g.ids);
}
export function customGwlDefinitions(event){
 const {capacity,advance}=event.rules,plan=[];let winners=seeded(capacity).flat(),losers=[],finalWinners=[],wn=0,ln=0,wr=0,lr=0;
 const round=(inputs,lane,initial=false)=>{
  const blocks=initial?seeded(capacity):groups(inputs,capacity),number=lane==='winners'?++wr:++lr;
  const heats=blocks.map(sources=>[lane==='winners'?`W${++wn}`:`L${++ln}`,lane,sources,Math.min(advance,sources.length-1)]);
  const refs=(heat,from,to)=>Array.from({length:to-from},(_,i)=>({code:heat[0],place:from+i+1}));
  plan.push({name:lane==='winners'?`Winners · Ronda ${number}`:`Repesca · Ronda ${number}`,heats});
  return {heats,passed:heats.flatMap(h=>refs(h,0,h[3])),dropped:heats.flatMap(h=>refs(h,h[3],h[2].length))};
 };
 let initial=true;
 while(winners.length){
  const result=round(winners,'winners',initial);initial=false;
  const done=result.heats.length===1;winners=done?[]:result.passed;if(done)finalWinners=result.passed;
  losers.push(...result.dropped);
  // Survivors of earlier repechage meet the new arrivals from Winners.
  const target=done?capacity-finalWinners.length:0;
  if(losers.length>Math.max(1,target))losers=round(losers,'losers').passed;
 }
 while(losers.length>capacity-finalWinners.length)losers=round(losers,'losers').passed;
 const final=[...finalWinners,...losers];
 for(let i=1;i<=3;i++)plan.push({name:`Gran final · F${i}`,heats:[[`F${i}`,'final',i===1?final:[],1]]});
 return plan;
}

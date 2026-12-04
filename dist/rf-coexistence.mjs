// Independent coexistence estimates, GPL-3.0-or-later. Predicted IM3 products
// are not emissions measured by the receiver.
export const VIDEO_WIDTH={analog:20,hdzero:27,hdzeroNarrow:17,digital:40};
export function interferenceWarnings(slots,signals=[]){
 const out=[];
 for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
  const a=slots[i],b=slots[j],gap=Math.abs(a.frequency-b.frequency)-((VIDEO_WIDTH[a.system]??20)+(VIDEO_WIDTH[b.system]??20))/2;
  if(gap<3)out.push({kind:'overlap',seats:[i,j],frequency:(a.frequency+b.frequency)/2,gap});
 }
 for(let i=0;i<slots.length;i++)for(let j=0;j<slots.length;j++)if(i!==j&&slots[i].system==='analog'&&slots[j].system==='analog'){
  const frequency=2*slots[i].frequency-slots[j].frequency;
  for(let k=0;k<slots.length;k++)if(k!==i&&k!==j&&Math.abs(frequency-slots[k].frequency)<(VIDEO_WIDTH[slots[k].system]??20)/2+2)out.push({kind:'im3',seats:[i,j,k],frequency});
 }
 for(let i=0;i<signals.length;i++)for(let j=i+1;j<signals.length;j++)if(signals[i].present&&signals[j].present&&Math.min(signals[i].endMhz,signals[j].endMhz)>Math.max(signals[i].startMhz,signals[j].startMhz))out.push({kind:'signals',signals:[signals[i].number,signals[j].number]});
 return out;
}
export function mixedRecommendations(rows,slots,spacing,wifi=[]){
 if(!slots.length||slots.length>8)return [];
 const unique=[...new Map(rows.map(r=>[r.frequency,r])).values()];let states=[{cost:0,picks:[]}];
 const addedIm3=(previous,pick)=>{let n=0;const picks=[...previous,pick],last=previous.length;for(let i=0;i<picks.length;i++)for(let j=0;j<picks.length;j++)if(i!==j&&picks[i].system==='analog'&&picks[j].system==='analog'){const f=2*picks[i].frequency-picks[j].frequency;for(let k=0;k<picks.length;k++)if(k!==i&&k!==j&&(i===last||j===last||k===last)&&Math.abs(f-picks[k].frequency)<(VIDEO_WIDTH[picks[k].system]??20)/2+2)n++;}return n;};
 const score=(r,slot)=>r.excessDb+8*(r.activity??r.occupied/100)+wifi.reduce((n,w)=>n+(Math.abs(w.frequency-r.frequency)<8.3+(VIDEO_WIDTH[slot.system]??20)/2?12:0),0);
 for(const slot of slots){
  const candidates=unique.map(r=>{const s=r.widths?.[slot.system];return s?{...r,coverage:s.coverage,excessDb:s.meanDb,activity:s.activity}:r;}).filter(r=>(r.coverage??1)>=.9).filter(r=>slot.pinned?r.frequency===slot.frequency:r.excessDb<12).sort((a,b)=>score(a,slot)-score(b,slot)).slice(0,24),next=[];
  for(const state of states)for(const r of candidates){const pick={...r,system:slot.system},bad=state.picks.some(p=>Math.abs(p.frequency-r.frequency)<Math.max(spacing,((VIDEO_WIDTH[p.system]??20)+(VIDEO_WIDTH[slot.system]??20))/2+3));if(bad)continue;
   const picks=[...state.picks,pick],im3=addedIm3(state.picks,pick);
   next.push({picks,cost:state.cost+score(r,slot)+im3*15});}
  if(!next.length)return [];states=next.sort((a,b)=>a.cost-b.cost).slice(0,24);
 }
 return states[0]?.picks??[];
}

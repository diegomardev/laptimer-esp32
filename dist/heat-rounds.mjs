import {gwlHeatPosition} from './gwl-schedule.mjs?v=20261203-rounds1';
// Display complete rounds without changing the saved flight order or results.
export function phaseRounds(event,phase){
 const rounds=new Map();
 event[phase].forEach((heat,index)=>{
  const {round}=gwlHeatPosition(event,phase,index);
  if(!rounds.has(round))rounds.set(round,{round,heats:[]});
  rounds.get(round).heats.push(heat);
 });
 return [...rounds.values()];
}
// Keep up to four complete rounds together without splitting any round.
export function phaseRoundPages(event,phase){
 const rounds=phaseRounds(event,phase),pages=[];
 for(let start=0;start<rounds.length;start+=4)pages.push(rounds.slice(start,start+4));
 return pages;
}
export function heatRoundPage(event,phase,id){return Math.max(0,phaseRoundPages(event,phase).findIndex(page=>page.some(r=>r.heats.some(h=>h.id===id))));}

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
export function heatRoundPage(event,phase,id){return Math.max(0,phaseRounds(event,phase).findIndex(r=>r.heats.some(h=>h.id===id)));}

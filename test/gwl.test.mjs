import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvent,saveHeatResult,createFinals,nextFinalStage,bracketPreview,eventRaceStep,reopenHeat,deleteHeat,updateEventRules,updateSingleHeat,heatResultOrder} from '../dist/event.mjs';
import {gwlStandings,gwlFinalSummary,gwlConfirmOrder,syncGwl} from '../dist/gwl.mjs';
import {defaultPilots} from '../dist/race.mjs';
import {encodeWorkspace,decodeWorkspace} from '../dist/board-store.mjs';
const roster=Array.from({length:20},(_,i)=>({id:`p${i+1}`,name:`Pilot ${i+1}`}));
function fixture(){
 const e=createEvent({finalFormat:'gwl16',practiceHeats:0,qualifyingHeats:5},roster,defaultPilots(),'gwl-test');
 for(const h of e.qualifying)saveHeatResult(e,h.id,{schema:1,source:'simulation',pilots:h.pilotIds.map(id=>({id,name:id,laps:[6000+Number(id.slice(1))*100]})),events:[]});
 createFinals(e);return e;
}
const heat=(e,code)=>e.finals.flatMap(s=>s.heats).find(h=>h.gwlCode===code);
function finish(e,code,order=null){
 const h=heat(e,code),ids=order??h.pilotIds;
 const result={schema:1,source:'simulation',status:'finished',elapsedMs:24000,rules:{mode:'laps',targetLaps:3},pilots:h.pilotIds.map(id=>{const place=ids.indexOf(id);return {id,name:id,laps:[6000+place*100,6000,6000],finishedAt:18000+place*100}}),events:[]};
 saveHeatResult(e,h.id,result);return h;
}
function stage(e){for(const h of e.finals.at(-1).heats)finish(e,h.gwlCode);}
function toFinal(){const e=fixture();for(let i=0;i<5;i++){stage(e);nextFinalStage(e);}return e;}

test('GWL uses exactly the top sixteen, forces format rules, and follows chart seat order',()=>{
 const e=fixture();assert.equal(e.rules.capacity,4);assert.equal(e.rules.lapCount,1);assert.equal(e.rules.advance,2);assert.equal(e.rules.finalists,16);
 assert.deepEqual(e.seedOrder,roster.slice(0,16).map(p=>p.id));
 assert.deepEqual(e.finals[0].heats.map(h=>h.pilotIds),[[1,16,8,9],[2,7,10,15],[3,6,11,14],[4,5,12,13]].map(g=>g.map(n=>`p${n}`)));
 assert.equal(eventRaceStep(e).heat.gwlCode,'A');assert.equal(bracketPreview(e).length,8);
 assert.throws(()=>deleteHeat(e,heat(e,'A').id));assert.throws(()=>updateEventRules(e,{finalFormat:'single'}));
});
test('no final is created with fewer than sixteen valid times, atomically',()=>{
 assert.throws(()=>createEvent({finalFormat:'gwl16'},roster.slice(0,15),defaultPilots(),'short'),/16 pilotos/);
 const e=createEvent({finalFormat:'gwl16',practiceHeats:0,qualifyingHeats:5},roster,defaultPilots(),'short');
 for(const h of e.qualifying)saveHeatResult(e,h.id,{schema:1,source:'simulation',pilots:h.pilotIds.map((id,i)=>({id,name:id,laps:Number(id.slice(1))<=15?[6000+i*100]:[]})),events:[]});
 const before=JSON.stringify(e);assert.throws(()=>createFinals(e));assert.equal(JSON.stringify(e),before);
});
test('all winners and losers routes match the supplied chart without duplicate or missing entrants',()=>{
 const e=fixture();stage(e);let next=bracketPreview(e)[1];assert.equal(next.ready,true);
 assert.deepEqual(next.heats.map(h=>h.pilotIds),[['p1','p3','p7','p5'],['p4','p2','p6','p16'],['p8','p11','p15','p13'],['p9','p10','p14','p12']]);
 assert.equal(new Set(next.heats.flatMap(h=>h.pilotIds)).size,16);
 assert.equal(eventRaceStep(e,heat(e,'D').id).kind,'next-round');nextFinalStage(e);stage(e);
 next=bracketPreview(e)[2];assert.deepEqual(next.heats.map(h=>h.pilotIds),[['p1','p3','p4','p2'],['p8','p10','p7','p16'],['p9','p11','p6','p5']]);
 nextFinalStage(e);stage(e);next=bracketPreview(e)[3];assert.deepEqual(next.heats[0].pilotIds,['p8','p10','p9','p11']);
 nextFinalStage(e);stage(e);nextFinalStage(e);assert.deepEqual(heat(e,'L6').pilotIds,['p4','p2','p8','p10']);
 stage(e);nextFinalStage(e);assert.deepEqual(heat(e,'F1').pilotIds,['p1','p3','p4','p2']);
});
test('a Winners victory ends immediately and lower podium positions use final points',()=>{
 const e=toFinal(),f=heat(e,'F1');finish(e,'F1',[...f.pilotIds]);assert.equal(e.champion,f.pilotIds[0]);
 assert.equal(eventRaceStep(e,f.id).kind,'complete');assert.equal(bracketPreview(e).length,6);assert.throws(()=>nextFinalStage(e));
 const standings=gwlStandings(e,[]);assert.equal(standings.length,16);assert.equal(new Set(standings.map(r=>r.id)).size,16);
 assert.deepEqual(standings.map(r=>r.points),[25,22,20,18,16,14,12,10,9,8,7,6,5,4,3,2]);
});
test('a Losers finalist needs two personal victories, potentially separated by the other Losers winner',()=>{
 const e=toFinal(),[w1,w2,l1,l2]=heat(e,'F1').pilotIds;
 finish(e,'F1',[l1,w2,l2,w1]);assert.equal(e.champion,undefined);nextFinalStage(e);
 finish(e,'F2',[l2,w2,l1,w1]);assert.equal(e.champion,undefined);nextFinalStage(e);
 assert.deepEqual(heat(e,'F3').pilotIds,[w1,w2,l1,l2]);
 finish(e,'F3',[l1,l2,w1,w2]);assert.equal(e.champion,l1);assert.equal(gwlFinalSummary(e).wins[l1],2);assert.throws(()=>nextFinalStage(e));
 const standings=gwlStandings(e,[]).slice(0,4);assert.deepEqual(standings.map(r=>r.id),[l1,l2,w2,w1]);
});
test('a Winners pilot may win the second final, even after losing the first',()=>{
 const e=toFinal(),[w1,w2,l1,l2]=heat(e,'F1').pilotIds;finish(e,'F1',[l1,w2,w1,l2]);nextFinalStage(e);finish(e,'F2',[w1,l2,w2,l1]);assert.equal(e.champion,w1);assert.equal(gwlFinalSummary(e).completed,2);
});
test('changing grand final seat order retains each pilot Winners or Losers origin',()=>{
 const e=toFinal(),f=heat(e,'F1'),[w1,w2,l1,l2]=f.pilotIds;
 updateSingleHeat(e,f.id,[l1,w1,l2,w2]);finish(e,'F1',[l1,w1,l2,w2]);
 assert.equal(e.champion,undefined);assert.equal(gwlFinalSummary(e).origins[l1],'losers');assert.equal(gwlFinalSummary(e).origins[w2],'winners');
 nextFinalStage(e);finish(e,'F2',[w2,l1,l2,w1]);assert.equal(e.champion,w2);
});
test('podium points ties use qualifying fastest lap; simultaneous losers use laps then elapsed time then seed',()=>{
 const e=toFinal(),[w1,w2,l1,l2]=heat(e,'F1').pilotIds;finish(e,'F1',[l1,l2,w1,w2]);nextFinalStage(e);finish(e,'F2',[w1,w2,l1,l2]);
 const ranking=[{id:l1,bestLap:6000},{id:l2,bestLap:7000},{id:w2,bestLap:5000}];
 const top=gwlStandings(e,ranking).slice(0,4);assert.deepEqual(top.map(r=>r.id),[w1,l1,w2,l2]);
 const l3=heat(e,'L3'),l4=heat(e,'L4'),a=l3.officialOrder[2],b=l4.officialOrder[2];
 l3.result.pilots.find(p=>p.id===a).laps=[8000,8000];l4.result.pilots.find(p=>p.id===b).laps=[9000,9000,9000];
 let table=gwlStandings(e,ranking);assert.equal(table.find(r=>r.position===9).id,b);
 l4.result.pilots.find(p=>p.id===b).laps=[9000,9000];table=gwlStandings(e,ranking);assert.equal(table.find(r=>r.position===9).id,a);
 l4.result.pilots.find(p=>p.id===b).laps=[8000,8000];table=gwlStandings(e,ranking);assert.equal(table.find(r=>r.position===9).id,e.seedOrder.indexOf(a)<e.seedOrder.indexOf(b)?a:b);
});
test('ties, incomplete finishes, manual official order and repeating never invent progression',()=>{
 const e=fixture(),h=finish(e,'A');h.result.pilots.forEach(p=>{p.finishedAt=18000;p.laps=[6000,6000,6000]});syncGwl(e);
 assert.equal(h.officialOrder,undefined);assert.equal(h.advancementReason,'tie');assert.equal(bracketPreview(e)[1].ready,false);assert.throws(()=>nextFinalStage(e));
 assert.throws(()=>gwlConfirmOrder(e,h.id,[h.pilotIds[0],h.pilotIds[0],...h.pilotIds.slice(2)]));
 gwlConfirmOrder(e,h.id,[...h.pilotIds].reverse());assert.deepEqual(heatResultOrder(e,h).map(r=>r.id),[...h.pilotIds].reverse());syncGwl(e);assert.equal(h.orderMode,'manual');
 const before=structuredClone(h.result);reopenHeat(e,h.id);assert.equal(h.officialOrder,undefined);assert.deepEqual(h.attempts[0].result,before);assert.equal(bracketPreview(e)[1].heats[0].pilotIds[0],null);
 finish(e,'A');for(const code of ['B','C','D'])finish(e,code);nextFinalStage(e);assert.throws(()=>reopenHeat(e,h.id));
 const incomplete=finish(e,'W1');incomplete.result.pilots.forEach(p=>{p.laps=[6000];p.finishedAt=null});syncGwl(e);assert.equal(incomplete.advancementReason,'tie');
 incomplete.result.pilots.forEach((p,i)=>p.laps=[6000+i]);syncGwl(e);assert.equal(incomplete.advancementReason,'insufficient');
});
test('pending lineups can correct any entrant; later finals retain the same finalists',()=>{
 const e=fixture(),h=heat(e,'A');updateSingleHeat(e,h.id,['p20',...h.pilotIds.slice(1)]);assert.equal(h.pilotIds[0],'p20');
 const f=toFinal(),ids=heat(f,'F1').pilotIds;finish(f,'F1',[ids[2],ids[0],ids[1],ids[3]]);nextFinalStage(f);
 assert.throws(()=>updateSingleHeat(f,heat(f,'F2').id,['p20',...ids.slice(1)]));
 updateSingleHeat(f,heat(f,'F2').id,[...ids].reverse());assert.deepEqual(heat(f,'F2').pilotIds,[...ids].reverse());
});
test('the full repechage and grand final survive JSON and ESP32 workspace compression',async()=>{
 const e=toFinal(),ids=heat(e,'F1').pilotIds;finish(e,'F1',[ids[2],ids[0],ids[1],ids[3]]);
 const state={pilots:[...defaultPilots(),...roster.map(p=>({...p,id:'extra-'+p.id,frequency:5658,enabled:false,enter:72,exit:56}))],settings:{mode:'training'},eventStore:{schema:1,activeId:e.id,events:[e]},history:[]};
 // Event roster references must correspond to the registered pilots in the workspace.
 state.pilots=roster.map((p,i)=>({...p,frequency:defaultPilots()[i%4].frequency,enabled:i<4,enter:72,exit:56}));
 const restored=(await decodeWorkspace((await encodeWorkspace(state)).bytes)).eventStore.events[0];assert.deepEqual(gwlFinalSummary(restored),gwlFinalSummary(e));
 assert.equal(eventRaceStep(restored,heat(restored,'F1').id).kind,'next-round');nextFinalStage(restored);assert.deepEqual(heat(restored,'F2').pilotIds,ids);
});

test('many complete race orders retain sixteen unique places and stop within three finals',()=>{
 let seed=12345;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 for(let trial=0;trial<80;trial++){
  let e=fixture();
  for(let phase=0;phase<8&&!e.champion;phase++){
   for(const h of e.finals.at(-1).heats){const ids=[...h.pilotIds];for(let i=ids.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}finish(e,h.gwlCode,ids);}
   for(const stage of bracketPreview(e))for(const h of stage.heats)if(h.pilotIds.every(Boolean))assert.equal(new Set(h.pilotIds).size,4);
   e=JSON.parse(JSON.stringify(e));if(!e.champion)nextFinalStage(e);
  }
  assert.ok(e.champion);assert.ok(gwlFinalSummary(e).completed<=3);
  const table=gwlStandings(e,[]);assert.deepEqual(table.map(r=>r.position),Array.from({length:16},(_,i)=>i+1));assert.equal(new Set(table.map(r=>r.id)).size,16);
 }
});


test('an exceptional substitute keeps the replaced final seat origin after being reordered',()=>{
 const e=toFinal(),f=heat(e,'F1'),[w1,w2,l1,l2]=f.pilotIds;
 updateSingleHeat(e,f.id,[w1,w2,'p20',l2]);updateSingleHeat(e,f.id,['p20',l2,w1,w2]);
 assert.equal(gwlFinalSummary(e).origins.p20,'losers');
 finish(e,'F1',['p20',l2,w1,w2]);assert.equal(e.champion,undefined);
 nextFinalStage(e);finish(e,'F2',['p20',w1,l2,w2]);assert.equal(e.champion,'p20');
});

test('GWL retains edited heat size, qualifying lap score and advancement on creation and update',()=>{
 const e=createEvent({finalFormat:'gwl16',capacity:3,advance:1,lapCount:2,practiceHeats:0,qualifyingHeats:7},roster,defaultPilots(),'custom');
 assert.equal(e.rules.capacity,3);assert.equal(e.rules.advance,1);assert.equal(e.rules.lapCount,2);assert.ok(e.qualifying.every(h=>h.pilotIds.length<=3));assert.equal(e.slots.length,3);
 updateEventRules(e,{capacity:4,advance:3,lapCount:3},defaultPilots());assert.equal(e.rules.advance,3);assert.equal(e.rules.capacity,4);assert.equal(e.rules.lapCount,3);
});
test('custom repechage completes all supported seat/advance combinations, keeps all sixteen positions and survives recovery',()=>{
 for(const [capacity,advance]of [[3,1],[3,2],[4,1],[4,3]])for(let run=0;run<12;run++){
  let e=createEvent({finalFormat:'gwl16',capacity,advance,lapCount:2,practiceHeats:0,qualifyingHeats:Math.ceil(20/capacity)},roster,defaultPilots(),'variant');
  for(const h of e.qualifying)saveHeatResult(e,h.id,{schema:1,source:'simulation',pilots:h.pilotIds.map(id=>({id,name:id,laps:[6000+Number(id.slice(1))*100,7000]})),events:[]});
  createFinals(e);
  for(let turn=0;turn<60&&!e.champion;turn++){
   const current=e.finals.at(-1);
   for(const h of current.heats){
    assert.ok(h.pilotIds.length<=capacity&&h.pilotIds.length>=2);assert.equal(new Set(h.pilotIds).size,h.pilotIds.length);assert.equal(h.gwlAdvance,h.lane==='final'?1:Math.min(advance,h.pilotIds.length-1));
    const offset=(run+turn)%h.pilotIds.length,ids=[...h.pilotIds.slice(offset),...h.pilotIds.slice(0,offset)];finish(e,h.gwlCode,ids);
    assert.equal(h.officialOrder.length,h.pilotIds.length);
   }
   e=JSON.parse(JSON.stringify(e));if(!e.champion){assert.equal(eventRaceStep(e,current.heats.at(-1).id).kind,'next-round');nextFinalStage(e);}
  }
  assert.ok(e.champion,`${capacity}/${advance}`);assert.ok(gwlFinalSummary(e).completed<=3);
  const table=gwlStandings(e,[]);assert.deepEqual(table.map(r=>r.position),Array.from({length:16},(_,i)=>i+1));assert.equal(new Set(table.map(r=>r.id)).size,16);assert.equal(table[0].id,e.champion);assert.deepEqual(table.map(r=>r.points),[25,22,20,18,16,14,12,10,9,8,7,6,5,4,3,2]);
  assert.throws(()=>updateEventRules(e,{advance:advance===1?2:1}));
 }
});

test('qualifying multiple laps uses the configured score and leaves the official 4/2 chart unchanged',()=>{
 const e=createEvent({finalFormat:'gwl16',lapCount:2,practiceHeats:0,qualifyingHeats:5},roster,defaultPilots(),'multiple');
 for(const h of e.qualifying)saveHeatResult(e,h.id,{schema:1,source:'simulation',pilots:h.pilotIds.map(id=>({id,name:id,laps:[6000+Number(id.slice(1))*100,7000]})),events:[]});
 createFinals(e);assert.equal(e.rules.lapCount,2);assert.deepEqual(e.finals[0].heats[0].pilotIds,['p1','p16','p8','p9']);assert.equal(e.finals[0].heats[0].gwlCode,'A');
});

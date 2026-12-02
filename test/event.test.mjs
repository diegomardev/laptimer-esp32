import test from 'node:test';
import assert from 'node:assert/strict';
import { balancedGroups,seededGroups,createEvent,saveHeatResult,reopenHeat,lapScore,qualifyingRanking,createFinals,confirmAdvancers,nextFinalStage,advanceCount,bracketPreview,moveTiedPilot,programHeats,canEditProgram,updateHeatProgram,deleteHeat,restoreHeat,eventRaceStep } from '../dist/event.mjs';
import { Race,defaultPilots,demoPilots,validatePilots } from '../dist/race.mjs';
const roster=n=>Array.from({length:n},(_,i)=>({id:`p${i+1}`,name:`Pilot ${i+1}`}));
const event=(n=16,rules={})=>createEvent({practiceHeats:1,qualifyingHeats:Math.ceil(n/4),...rules},roster(n),defaultPilots(),'e');
const snapshot=(heat,laps=[6000,10000,7000])=>({schema:1,source:'simulation',pilots:heat.pilotIds.map((id,i)=>({id,name:id,laps:laps.map(t=>t+i*100)})),events:[]});
const qualify=e=>e.qualifying.forEach(h=>saveHeatResult(e,h.id,snapshot(h)));
test('all entrants are separate from active timer seats',()=>{
 const p=[...defaultPilots(),...roster(20).map((p,i)=>({...p,id:`extra${i}`,frequency:5658,enabled:false,enter:72,exit:56}))];
 assert.equal(validatePilots(p).length,4);assert.equal(p.length,24);
});
test('balanced groups allow incomplete heats and total heat count is exact',()=>{
 assert.deepEqual(balancedGroups(roster(13),4).map(g=>g.length),[4,3,3,3]);
 assert.deepEqual(balancedGroups(roster(10),3).map(g=>g.length),[3,3,2,2]);
 const e=event(13,{qualifyingHeats:20});assert.equal(e.qualifying.length,20);assert.equal(new Set(e.qualifying.slice(0,4).flatMap(h=>h.pilotIds)).size,13);
});
test('seed distributions match requested column and balanced examples',()=>{
 const ids=Array.from({length:16},(_,i)=>i+1);
 assert.deepEqual(seededGroups(ids,4)[0],[1,5,9,13]);assert.deepEqual(seededGroups(ids,4,'snake')[0],[1,8,9,16]);
 const preview=bracketPreview(event());assert.deepEqual(preview.map(s=>s.heats.length),[4,2,1]);assert.deepEqual(preview[0].heats[0].placeholders,['Clasificado 1','Clasificado 5','Clasificado 9','Clasificado 13']);
});
test('best N and consecutive N are scored within one completed qualifying heat',()=>{
 assert.equal(lapScore([6000,20000,7000],2),13000);assert.equal(lapScore([6000,20000,7000],2,true),26000);assert.equal(lapScore([6000],2),null);
 const e=event(4,{lapCount:2});saveHeatResult(e,e.practice[0].id,snapshot(e.practice[0],[1,2]));assert.equal(qualifyingRanking(e)[0].score,null);
 saveHeatResult(e,e.qualifying[0].id,snapshot(e.qualifying[0]),'interrupted');assert.equal(qualifyingRanking(e)[0].score,null);
 e.qualifying[0].status='complete';assert.equal(qualifyingRanking(e)[0].score,13000);
});
test('saved results are cloned and repeating a heat preserves every prior attempt',()=>{
 const e=event(4),h=e.qualifying[0],s=snapshot(h);saveHeatResult(e,h.id,s);s.pilots[0].laps.push(1);assert.equal(h.result.pilots[0].laps.length,3);
 assert.throws(()=>saveHeatResult(e,h.id,s));reopenHeat(e,h.id);assert.equal(h.attempts.length,1);assert.equal(h.attempts[0].result.pilots[0].laps.length,3);assert.equal(h.status,'pending');
 saveHeatResult(e,h.id,snapshot(h,[9000]));assert.equal(h.attempts.length,1);assert.throws(()=>saveHeatResult(e,e.practice[0].id,{pilots:[]}));
});
test('16 pilots advance through quarters and semis to a four-pilot final with one winner',()=>{
 const e=event();assert.throws(()=>createFinals(e));qualify(e);createFinals(e);assert.equal(e.finals[0].heats.length,4);assert.throws(()=>nextFinalStage(e));
 for(let round=0;round<2;round++){
  const stage=e.finals.at(-1);for(const h of stage.heats){saveHeatResult(e,h.id,snapshot(h));assert.throws(()=>confirmAdvancers(e,h.id,[h.pilotIds[0]]));confirmAdvancers(e,h.id,h.pilotIds.slice(0,2));}
  nextFinalStage(e);
 }
 assert.deepEqual(e.finals.map(s=>s.heats.length),[4,2,1]);const final=e.finals.at(-1).heats[0];assert.equal(final.pilotIds.length,4);
 assert.equal(advanceCount(e,{...final}),1);saveHeatResult(e,final.id,snapshot(final));confirmAdvancers(e,final.id,[final.pilotIds[0]]);assert.equal(e.champion,final.pilotIds[0]);
 assert.throws(()=>reopenHeat(e,e.qualifying[0].id));assert.throws(()=>reopenHeat(e,e.finals[0].heats[0].id));
});
test('configurable three-pilot brackets and incomplete heats always eliminate someone',()=>{
 const e=event(10,{capacity:3,qualifyingHeats:4,advance:2});qualify(e);createFinals(e);
 for(let step=0;e.finals.at(-1).heats.length>1&&step<10;step++){
  for(const h of e.finals.at(-1).heats){assert.ok(advanceCount(e,h)<h.pilotIds.length);saveHeatResult(e,h.id,snapshot(h));confirmAdvancers(e,h.id,h.pilotIds.slice(0,advanceCount(e,h)));}nextFinalStage(e);
 }
 assert.equal(e.finals.at(-1).heats.length,1);assert.ok(e.finals.length<10);
});
test('exact ties can be resolved manually before finals',()=>{
 const e=event(4);const h=e.qualifying[0],s=snapshot(h);s.pilots.forEach(p=>p.laps=[6000]);saveHeatResult(e,h.id,s);
 assert.equal(qualifyingRanking(e)[0].tied,true);moveTiedPilot(e,'p2',-1);assert.equal(qualifyingRanking(e)[0].id,'p2');createFinals(e);assert.throws(()=>moveTiedPilot(e,'p2',1));
});
test('running checkpoint recovers accepted and rejected passes without counting downtime',()=>{
 const r=new Race(defaultPilots());r.start(10000);r.pass('p1',11000);r.pass('p1',13000,'manual');r.pass('p1',22000);const s=r.snapshot(24000);
 const recovered=Race.fromCheckpoint(JSON.parse(JSON.stringify(s)));assert.equal(recovered.reason,'interrupted');assert.equal(recovered.elapsed(999999),14000);assert.deepEqual(recovered.pilots[0].laps,[11000]);assert.equal(recovered.events.length,3);assert.equal(recovered.events[1].accepted,false);assert.equal(recovered.pass('p1',999999).accepted,false);
});

test('heat editor changes entrants, slot order and flight order atomically',()=>{
 const e=event(8),original=e.qualifying.map(h=>h.id),draft=e.qualifying.map(h=>({id:h.id,pilotIds:[...h.pilotIds]})).reverse();
 draft[0].pilotIds=['p8','p6','p5',''];draft[1].pilotIds=['p4','p3','p2','p1'];
 updateHeatProgram(e,'qualifying',draft);assert.deepEqual(e.qualifying.map(h=>h.id),original.reverse());assert.deepEqual(e.qualifying.map(h=>h.number),[1,2]);assert.deepEqual(e.qualifying[0].pilotIds,['p8','p6','p5']);
 const before=JSON.stringify(e);const bad=structuredClone(draft);bad[0].pilotIds=['p1','p1'];assert.throws(()=>updateHeatProgram(e,'qualifying',bad));assert.equal(JSON.stringify(e),before);
 bad[0].pilotIds=['unknown'];assert.throws(()=>updateHeatProgram(e,'qualifying',bad));assert.equal(JSON.stringify(e),before);
 assert.throws(()=>updateHeatProgram(e,'qualifying',[draft[0],draft[0]]));assert.throws(()=>updateHeatProgram(e,'qualifying',draft.slice(1)));
});
test('a phase with started or archived attempts keeps its original program',()=>{
 const e=event(8);const draft=structuredClone(e.qualifying);saveHeatResult(e,e.qualifying[0].id,snapshot(e.qualifying[0]),'running');
 assert.equal(canEditProgram(e,'qualifying'),false);assert.throws(()=>updateHeatProgram(e,'qualifying',draft));assert.equal(canEditProgram(e,'practice'),true);
 reopenHeat(e,e.qualifying[0].id);assert.equal(canEditProgram(e,'qualifying'),false);assert.equal(e.qualifying[0].attempts.length,1);
});
test('finals editor allows swaps but preserves every advancing pilot exactly once',()=>{
 const e=event();qualify(e);createFinals(e);const heats=programHeats(e,'finals');const draft=structuredClone(heats);
 [draft[0].pilotIds[0],draft[1].pilotIds[0]]=[draft[1].pilotIds[0],draft[0].pilotIds[0]];draft.reverse();updateHeatProgram(e,'finals',draft);
 assert.deepEqual(e.finals[0].heats[0].pilotIds,draft[0].pilotIds);const before=JSON.stringify(e);draft[0].pilotIds[0]=draft[1].pilotIds[0];assert.throws(()=>updateHeatProgram(e,'finals',draft));assert.equal(JSON.stringify(e),before);
 assert.equal(canEditProgram(e,'qualifying'),false);
});
test('20 demo entrants have stable identities, valid seats and balanced simulated flights',()=>{
 const p=demoPilots();assert.equal(p.length,20);assert.equal(new Set(p.map(x=>x.id)).size,20);assert.deepEqual(p.map(x=>x.id),demoPilots().map(x=>x.id));
 assert.doesNotThrow(()=>validatePilots([...defaultPilots(),...p]));
 const e=createEvent({practiceHeats:5,qualifyingHeats:20},p,defaultPilots(),'demo');assert.equal(e.roster.length,20);assert.equal(e.qualifying.length,20);
 for(const pilot of p)assert.equal(e.qualifying.filter(h=>h.pilotIds.includes(pilot.id)).length,4);
 const heat=e.qualifying[0];const active=heat.pilotIds.map((id,i)=>({...p.find(x=>x.id===id),...e.slots[i],id,enabled:true})).reverse();const r=new Race(active);assert.deepEqual(r.pilots.map(x=>x.id),[...heat.pilotIds].reverse());
});

test('trash retains completed qualifying times and restore returns them to ranking',()=>{
 const e=event(8),heat=e.qualifying[0];saveHeatResult(e,heat.id,snapshot(heat));const result=structuredClone(heat.result);
 deleteHeat(e,heat.id);assert.equal(e.qualifying.length,1);assert.equal(e.rules.qualifyingHeats,1);assert.equal(qualifyingRanking(e).find(p=>p.id==='p1').score,null);assert.deepEqual(e.deletedHeats[0].heat.result,result);assert.equal(canEditProgram(e,'qualifying'),false);
 const restored=JSON.parse(JSON.stringify(e));restoreHeat(restored,heat.id);assert.equal(restored.qualifying[0].id,heat.id);assert.equal(restored.rules.qualifyingHeats,2);assert.deepEqual(restored.qualifying[0].result,result);assert.equal(qualifyingRanking(restored).find(p=>p.id==='p1').score,6000);assert.equal(restored.deletedHeats.length,0);
});
test('trash protects running heats and keeps one qualifying heat',()=>{
 const e=event(8),heat=e.qualifying[0];saveHeatResult(e,heat.id,snapshot(heat),'running');assert.throws(()=>deleteHeat(e,heat.id));
 deleteHeat(e,e.qualifying[1].id);assert.throws(()=>deleteHeat(e,heat.id));
 const practice=e.practice[0];deleteHeat(e,practice.id);assert.equal(e.practice.length,0);restoreHeat(e,practice.id);assert.equal(e.practice.length,1);
});
test('finals trash is reversible before first start and locks once a heat starts',()=>{
 const e=event();qualify(e);createFinals(e);const heat=e.finals[0].heats[0];deleteHeat(e,heat.id);assert.equal(e.finals[0].heats.length,3);restoreHeat(e,heat.id);assert.equal(e.finals[0].heats[0].id,heat.id);
 saveHeatResult(e,heat.id,snapshot(heat));assert.throws(()=>deleteHeat(e,e.finals[0].heats[1].id));assert.throws(()=>deleteHeat(e,e.qualifying[0].id));
});

test('race screen progresses from practice to qualifying without skipping an unfinished heat',()=>{
 const e=event(8,{practiceHeats:2});assert.equal(eventRaceStep(e).heat.id,e.practice[0].id);
 saveHeatResult(e,e.practice[0].id,snapshot(e.practice[0]));assert.equal(eventRaceStep(e,e.practice[0].id).heat.id,e.practice[1].id);
 saveHeatResult(e,e.practice[1].id,snapshot(e.practice[1]));assert.equal(eventRaceStep(e,e.practice[1].id).heat.id,e.qualifying[0].id);
 saveHeatResult(e,e.qualifying[0].id,snapshot(e.qualifying[0]),'interrupted');const step=eventRaceStep(e,e.qualifying[0].id);assert.equal(step.kind,'review');assert.equal(step.heat.id,e.qualifying[0].id);
});
test('next heat follows edited order and excludes trashed heats',()=>{
 const e=event(12,{practiceHeats:0});updateHeatProgram(e,'qualifying',structuredClone(e.qualifying).reverse());deleteHeat(e,e.qualifying[1].id);
 assert.equal(eventRaceStep(e).heat.id,e.qualifying[0].id);saveHeatResult(e,e.qualifying[0].id,snapshot(e.qualifying[0]));assert.equal(eventRaceStep(e,e.qualifying[0].id).heat.id,e.qualifying[1].id);
});
test('race screen offers the prepared next round and stops at the winner',()=>{
 const e=event(8,{practiceHeats:0});qualify(e);assert.equal(eventRaceStep(e,e.qualifying.at(-1).id).kind,'finals');createFinals(e);
 assert.equal(eventRaceStep(e,e.qualifying.at(-1).id).heat.id,e.finals[0].heats[0].id);
 for(const h of e.finals[0].heats){saveHeatResult(e,h.id,snapshot(h));confirmAdvancers(e,h.id,h.pilotIds.slice(0,2));}
 assert.equal(eventRaceStep(e,e.finals[0].heats.at(-1).id).kind,'next-round');assert.equal(eventRaceStep(e,e.finals[0].heats.at(-1).id).roundName,'Final');nextFinalStage(e);const final=e.finals[1].heats[0];assert.equal(eventRaceStep(e,e.finals[0].heats.at(-1).id).heat.id,final.id);
 saveHeatResult(e,final.id,snapshot(final));assert.equal(eventRaceStep(e,final.id).kind,'complete');confirmAdvancers(e,final.id,[final.pilotIds[0]]);assert.equal(eventRaceStep(e,final.id).kind,'complete');
});
test('resuming event mode honors the phase already in progress',()=>{
 const e=event(8);saveHeatResult(e,e.qualifying[0].id,snapshot(e.qualifying[0]));assert.equal(eventRaceStep(e).heat.id,e.qualifying[1].id);
 const practice=e.practice[0];saveHeatResult(e,practice.id,snapshot(practice),'interrupted');assert.equal(eventRaceStep(e,practice.id).kind,'review');
});

test('finals advance through the bracket automatically and elect a winner',()=>{
 const e=event();qualify(e);createFinals(e);
 for(let i=0;i<2;i++){for(const h of e.finals.at(-1).heats){saveHeatResult(e,h.id,snapshot(h));assert.deepEqual(h.advancers,h.pilotIds.slice(0,2));assert.equal(h.advancementMode,'automatic');}nextFinalStage(e);}
 const h=e.finals.at(-1).heats[0];saveHeatResult(e,h.id,snapshot(h));assert.equal(e.champion,h.pilotIds[0]);
});
test('lap finals advance only finishers, ordered by when they complete the target',async()=>{
 const {syncAutomaticAdvancers,useAutomaticAdvancers}=await import('../dist/event.mjs'),e=event(8);qualify(e);createFinals(e);const h=e.finals[0].heats[0],s=snapshot(h);s.rules={mode:'laps',targetLaps:3};
 s.pilots.forEach((p,i)=>{p.laps=i===2?[1000,1000]:[5000,5000,5000];p.finishedAt=[15000,17000,null,12000][i];});saveHeatResult(e,h.id,s);assert.deepEqual(h.advancers,[h.pilotIds[3],h.pilotIds[0]]);
 h.result.pilots[1].finishedAt=15000;syncAutomaticAdvancers(e);assert.equal(h.advancers,undefined);assert.equal(h.advancementReason,'tie');assert.throws(()=>nextFinalStage(e));
 confirmAdvancers(e,h.id,[h.pilotIds[3],h.pilotIds[1]]);syncAutomaticAdvancers(e);assert.equal(h.advancementMode,'manual');useAutomaticAdvancers(e,h.id);assert.equal(h.advancementReason,'tie');
 h.result.pilots[0].laps=[];h.result.pilots[1].laps=[];syncAutomaticAdvancers(e);assert.equal(h.advancementReason,'insufficient');assert.equal(h.advancers,undefined);
});
test('configurable advancement count works without manual choices for incomplete heats',()=>{
 const e=event(10,{advance:3});qualify(e);createFinals(e);for(const h of e.finals[0].heats){saveHeatResult(e,h.id,snapshot(h));assert.equal(h.advancers.length,Math.min(3,h.pilotIds.length-1));}assert.doesNotThrow(()=>nextFinalStage(e));
});
test('existing completed heats are filled automatically while manual and older rounds are preserved',async()=>{
 const {syncAutomaticAdvancers}=await import('../dist/event.mjs'),e=event(8);qualify(e);createFinals(e);const [a,b]=e.finals[0].heats;
 a.result=snapshot(a);a.status='complete';b.result=snapshot(b);b.status='interrupted';syncAutomaticAdvancers(e);assert.equal(a.advancementMode,'automatic');assert.equal(b.advancers,undefined);
 b.status='complete';b.advancers=b.pilotIds.slice(-2);syncAutomaticAdvancers(e);assert.equal(b.advancementMode,'manual');const old=JSON.stringify(e.finals[0]);nextFinalStage(e);syncAutomaticAdvancers(e);assert.equal(JSON.stringify(e.finals[0]),old);
});
test('final lap target is editable in the saved event before a round starts and frozen per round',async()=>{
 const {setFinalLapTarget}=await import('../dist/event.mjs'),e=event(8);assert.equal(e.rules.finalLaps,3);setFinalLapTarget(e,2);qualify(e);createFinals(e);assert.equal(e.finals[0].finalLaps,2);
 const a=e.finals[0].heats[0];saveHeatResult(e,a.id,snapshot(a),'running');assert.throws(()=>setFinalLapTarget(e,4));saveHeatResult(e,a.id,snapshot(a));saveHeatResult(e,e.finals[0].heats[1].id,snapshot(e.finals[0].heats[1]));nextFinalStage(e);setFinalLapTarget(e,4);assert.equal(e.finals[0].finalLaps,2);assert.equal(e.finals[1].finalLaps,4);assert.equal(e.rules.finalLaps,4);
 for(const n of [0,101,1.2,NaN])assert.throws(()=>setFinalLapTarget(e,n));
});

test('the next round immediately shows known advancers in their eventual seats',()=>{
 const e=event(20);qualify(e);createFinals(e);const [a,b]=e.finals[0].heats;
 saveHeatResult(e,a.id,snapshot(a));saveHeatResult(e,b.id,snapshot(b));const before=JSON.stringify(e),preview=bracketPreview(e);
 assert.deepEqual(preview[1].heats[0].pilotIds,[...a.advancers,...b.advancers]);assert.ok(preview[1].heats.slice(1).flatMap(h=>h.pilotIds).every(id=>id===null));assert.equal(preview[1].ready,false);assert.equal(JSON.stringify(e),before);
 for(const h of e.finals[0].heats.slice(2))saveHeatResult(e,h.id,snapshot(h));const ready=bracketPreview(e)[1];assert.equal(ready.ready,true);assert.ok(ready.heats[1].sourceHeatIds.length>=2);nextFinalStage(e);assert.deepEqual(e.finals[1].heats.map(h=>h.pilotIds),ready.heats.map(h=>h.pilotIds));
});
test('correcting or repeating a source heat updates the displayed next-round pilots',()=>{
 const e=event(8);qualify(e);createFinals(e);const h=e.finals[0].heats[0];saveHeatResult(e,h.id,snapshot(h));confirmAdvancers(e,h.id,h.pilotIds.slice(-2));assert.deepEqual(bracketPreview(e)[1].heats[0].pilotIds.slice(0,2),h.pilotIds.slice(-2));reopenHeat(e,h.id);assert.ok(bracketPreview(e)[1].heats[0].pilotIds.every(id=>id===null));
});
test('a pending heat is individually editable after another heat has flown',async()=>{
 const {updateSingleHeat,canEditHeat}=await import('../dist/event.mjs'),e=event(8),a=e.qualifying[0],b=e.qualifying[1];saveHeatResult(e,a.id,snapshot(a));const original=JSON.stringify(a);assert.equal(canEditProgram(e,'qualifying'),false);assert.equal(canEditHeat(e,b.id),true);updateSingleHeat(e,b.id,['p8','p6','']);assert.deepEqual(b.pilotIds,['p8','p6']);assert.equal(JSON.stringify(a),original);
 const before=JSON.stringify(e);for(const ids of [['p1','p1'],['unknown'],[]])assert.throws(()=>updateSingleHeat(e,b.id,ids));assert.equal(JSON.stringify(e),before);assert.throws(()=>updateSingleHeat(e,a.id,['p1']));
});
test('individual final edits atomically swap pending pilots without changing completed heats',async()=>{
 const {updateSingleHeat}=await import('../dist/event.mjs'),e=event();qualify(e);createFinals(e);const [done,a,b]=e.finals[0].heats;saveHeatResult(e,done.id,snapshot(done));const finished=JSON.stringify(done),originalIds=e.finals[0].heats.flatMap(h=>h.pilotIds).sort(),displaced=a.pilotIds[0],incoming=b.pilotIds[0],next=[incoming,...a.pilotIds.slice(1)];
 updateSingleHeat(e,a.id,next);assert.equal(b.pilotIds[0],displaced);assert.deepEqual(e.finals[0].heats.flatMap(h=>h.pilotIds).sort(),originalIds);assert.equal(JSON.stringify(done),finished);
 updateSingleHeat(e,a.id,[done.pilotIds[0],...a.pilotIds.slice(1)]);assert.equal(JSON.stringify(done),finished);assert.equal(a.pilotIds[0],done.pilotIds[0]);const before=JSON.stringify(e);assert.throws(()=>updateSingleHeat(e,a.id,a.pilotIds.slice(1)));assert.equal(JSON.stringify(e),before);
 reopenHeat(e,done.id);const archived=JSON.stringify(done.attempts[0]);updateSingleHeat(e,done.id,[...done.pilotIds].reverse());assert.equal(JSON.stringify(done.attempts[0]),archived);
});

function qualifyUnique(e){for(const h of e.qualifying){const s=snapshot(h);s.pilots.forEach(p=>p.laps=[1000+Number(p.id.slice(1))*10]);saveHeatResult(e,h.id,s);}}
test('the event can be renamed and rescored in place while qualifying, retaining recorded times',async()=>{
 const {updateEventRules,eventConfigLocks}=await import('../dist/event.mjs'),e=event(8),h=e.qualifying[0];saveHeatResult(e,h.id,snapshot(h));const result=JSON.stringify(h.result),ids=e.qualifying.map(h=>h.id);updateEventRules(e,{name:'Edited event',lapCount:2,finalists:4});assert.equal(e.id,'e');assert.equal(e.rules.name,'Edited event');assert.deepEqual(e.qualifying.map(h=>h.id),ids);assert.equal(JSON.stringify(h.result),result);assert.equal(eventConfigLocks(e).program,true);assert.equal(qualifyingRanking(e)[0].score,13000);
 const before=JSON.stringify(e);assert.throws(()=>updateEventRules(e,{capacity:3}));assert.throws(()=>updateEventRules(e,{qualifyingHeats:3}));assert.equal(JSON.stringify(e),before);
});
test('pre-start settings resize pending heats and archive grids when capacity changes',async()=>{
 const {updateEventRules}=await import('../dist/event.mjs'),e=event(8);e.qualifying[0].pilotIds.reverse();const original=[...e.qualifying[0].pilotIds];updateEventRules(e,{qualifyingHeats:3,practiceHeats:0});assert.deepEqual(e.qualifying[0].pilotIds,original);assert.equal(e.qualifying.length,3);assert.equal(e.deletedHeats.length,1);
 updateEventRules(e,{capacity:3,advance:2},defaultPilots());assert.ok(e.qualifying.every(h=>h.pilotIds.length<=3));assert.equal(new Set([...e.qualifying,...e.deletedHeats.map(r=>r.heat)].map(h=>h.id)).size,e.qualifying.length+e.deletedHeats.length);
});
test('the finals field selects the top N and keeps all valid pilots as the default',async()=>{
 const {updateEventRules,finalistSelection}=await import('../dist/event.mjs'),e=event(20);qualifyUnique(e);assert.equal(finalistSelection(e).selected.length,20);updateEventRules(e,{finalists:16});assert.equal(bracketPreview(e)[0].heats.length,4);createFinals(e);assert.deepEqual(e.seedOrder,roster(16).map(p=>p.id));assert.deepEqual(e.finals[0].heats[0].pilotIds,['p1','p5','p9','p13']);assert.throws(()=>updateEventRules(e,{finalists:8}));assert.doesNotThrow(()=>updateEventRules(e,{name:'Same results'}));
});
test('an exact tie at the qualifying cutoff requires explicit ordering',async()=>{
 const {updateEventRules,finalistSelection}=await import('../dist/event.mjs'),e=event(4);const h=e.qualifying[0],s=snapshot(h);s.pilots.forEach(p=>p.laps=[6000]);saveHeatResult(e,h.id,s);updateEventRules(e,{finalists:2});assert.equal(finalistSelection(e).unresolvedTie,true);assert.throws(()=>createFinals(e));moveTiedPilot(e,'p3',-1);assert.equal(finalistSelection(e).unresolvedTie,false);createFinals(e);assert.deepEqual(e.seedOrder,['p1','p3']);
});
test('completed heat order follows scoring or finish order and retains the original seats',async()=>{
 const {heatResultOrder}=await import('../dist/event.mjs'),e=event(4),h=e.qualifying[0],s=snapshot(h);s.pilots.forEach((p,i)=>p.laps=i===0?[5000,90000]:[6000+i*100,6000+i*100]);saveHeatResult(e,h.id,s);assert.equal(heatResultOrder(e,h)[0].id,'p1');e.rules.lapCount=2;assert.equal(heatResultOrder(e,h)[0].id,'p2');
 const final={...h,phase:'finals',result:{rules:{mode:'laps',targetLaps:2},pilots:h.pilotIds.map((id,i)=>({id,laps:i===2?[2000]:[5000,5000],finishedAt:[13000,10000,null,12000][i]}))}};assert.deepEqual(heatResultOrder(e,final).map(r=>r.id),['p2','p4','p1','p3']);assert.deepEqual(heatResultOrder(e,final).map(r=>r.seat),[1,3,0,2]);
});
test('a fully populated next-round heat can be edited before all source heats finish',async()=>{
 const {updateProjectedHeat}=await import('../dist/event.mjs'),e=event(20);qualifyUnique(e);createFinals(e);for(const h of e.finals[0].heats.slice(0,2))saveHeatResult(e,h.id,snapshot(h));let preview=bracketPreview(e)[1];assert.equal(preview.ready,false);const chosen=[...preview.heats[0].pilotIds].reverse();updateProjectedHeat(e,1,0,chosen);assert.equal(e.finals.length,1);assert.deepEqual(bracketPreview(JSON.parse(JSON.stringify(e)))[1].heats[0].pilotIds,chosen);assert.throws(()=>updateProjectedHeat(e,1,1,['p1']));for(const h of e.finals[0].heats.slice(2))saveHeatResult(e,h.id,snapshot(h));assert.deepEqual(bracketPreview(e)[1].heats[0].pilotIds,chosen);nextFinalStage(e);assert.deepEqual(e.finals[1].heats[0].pilotIds,chosen);
});
test('source result changes invalidate only the saved next-round draft when its entrants change',async()=>{
 const {updateProjectedHeat}=await import('../dist/event.mjs'),e=event(16);qualifyUnique(e);createFinals(e);for(const h of e.finals[0].heats.slice(0,2))saveHeatResult(e,h.id,snapshot(h));const h=e.finals[0].heats[0],chosen=[...bracketPreview(e)[1].heats[0].pilotIds].reverse();updateProjectedHeat(e,1,0,chosen);confirmAdvancers(e,h.id,h.pilotIds.slice(-2));assert.equal(e.pendingFinalEdits,undefined);assert.deepEqual(bracketPreview(e)[1].heats[0].pilotIds.slice(0,2),h.pilotIds.slice(-2));
});


test('a projected heat accepts any entrant, retaining previous results and persisting the correction',async()=>{
 const {updateProjectedHeat,updateEventRules}=await import('../dist/event.mjs'),e=event(20);qualifyUnique(e);updateEventRules(e,{finalists:16});createFinals(e);
 for(const h of e.finals[0].heats.slice(0,2))saveHeatResult(e,h.id,snapshot(h));const previous=JSON.stringify(e.finals[0]),original=bracketPreview(e)[1].heats[0].pilotIds,chosen=['p20',...original.slice(1)];
 updateProjectedHeat(e,1,0,chosen);assert.equal(JSON.stringify(e.finals[0]),previous);assert.deepEqual(bracketPreview(JSON.parse(JSON.stringify(e)))[1].heats[0].pilotIds,chosen);
 const before=JSON.stringify(e);assert.throws(()=>updateProjectedHeat(e,1,0,['unknown',...chosen.slice(1)]));assert.throws(()=>updateProjectedHeat(e,1,0,[chosen[1],...chosen.slice(1)]));assert.equal(JSON.stringify(e),before);
 for(const h of e.finals[0].heats.slice(2))saveHeatResult(e,h.id,snapshot(h));nextFinalStage(e);assert.deepEqual(e.finals[1].heats[0].pilotIds,chosen);
});
test('an entrant added manually cannot gain a duplicate automatic seat as remaining heats finish',async()=>{
 const {updateProjectedHeat}=await import('../dist/event.mjs'),e=event(20);qualifyUnique(e);createFinals(e);
 for(const h of e.finals[0].heats.slice(0,2))saveHeatResult(e,h.id,snapshot(h));const first=bracketPreview(e)[1].heats[0],displaced=first.pilotIds[0],later=e.finals[0].heats[2].pilotIds[0],chosen=[later,...first.pilotIds.slice(1)];updateProjectedHeat(e,1,0,chosen);
 for(const h of e.finals[0].heats.slice(2))saveHeatResult(e,h.id,snapshot(h));const groups=bracketPreview(e)[1].heats.map(h=>h.pilotIds),ids=groups.flat();assert.equal(ids.filter(id=>id===later).length,1);assert.ok(ids.includes(displaced));assert.equal(new Set(ids).size,ids.length);assert.deepEqual(groups[0],chosen);nextFinalStage(e);assert.deepEqual(e.finals[1].heats.map(h=>h.pilotIds),groups);
});
test('an actual pending final accepts an eliminated entrant without rewriting completed history',async()=>{
 const {updateSingleHeat,updateEventRules}=await import('../dist/event.mjs'),e=event(20);qualifyUnique(e);updateEventRules(e,{finalists:16});createFinals(e);const [done,h]=e.finals[0].heats;saveHeatResult(e,done.id,snapshot(done));const finished=JSON.stringify(done),chosen=['p20',...h.pilotIds.slice(1)];updateSingleHeat(e,h.id,chosen);assert.deepEqual(h.pilotIds,chosen);assert.equal(JSON.stringify(done),finished);
 const before=JSON.stringify(e);assert.throws(()=>updateSingleHeat(e,h.id,['unknown',...chosen.slice(1)]));assert.equal(JSON.stringify(e),before);
});


test('five completed knockout heats lead directly to round two without recreating finals',async()=>{
 const {updateProjectedHeat}=await import('../dist/event.mjs'),e=event(20);qualifyUnique(e);createFinals(e);for(const h of e.finals[0].heats)saveHeatResult(e,h.id,snapshot(h));const last=e.finals[0].heats.at(-1),original=JSON.stringify(e.finals[0]);
 const chosen=[...bracketPreview(e)[1].heats[0].pilotIds].reverse();updateProjectedHeat(e,1,0,chosen);const step=eventRaceStep(e,last.id);assert.equal(step.kind,'next-round');assert.equal(step.stageIndex,1);assert.equal(step.roundName,'Eliminatoria 2');assert.equal(e.finals.length,1);
 nextFinalStage(e);const next=eventRaceStep(e,last.id);assert.equal(next.kind,'heat');assert.equal(next.heat,e.finals[1].heats[0]);assert.deepEqual(next.heat.pilotIds,chosen);assert.equal(next.heat.status,'pending');assert.equal(next.heat.result,null);assert.equal(JSON.stringify(e.finals[0]),original);
});
test('a completed round with unresolved advancers opens the affected heat instead of advancing',()=>{
 const e=event(20);qualifyUnique(e);createFinals(e);for(const h of e.finals[0].heats)saveHeatResult(e,h.id,snapshot(h));const h=e.finals[0].heats[1];delete h.advancers;h.advancementReason='tie';const step=eventRaceStep(e,e.finals[0].heats.at(-1).id);assert.equal(step.kind,'review');assert.equal(step.heat,h);assert.equal(e.finals.length,1);
});

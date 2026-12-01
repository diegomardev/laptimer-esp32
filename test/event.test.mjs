import test from 'node:test';
import assert from 'node:assert/strict';
import { balancedGroups,seededGroups,createEvent,saveHeatResult,reopenHeat,lapScore,qualifyingRanking,createFinals,confirmAdvancers,nextFinalStage,advanceCount,bracketPreview,moveTiedPilot } from '../dist/event.mjs';
import { Race,defaultPilots,validatePilots } from '../dist/race.mjs';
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

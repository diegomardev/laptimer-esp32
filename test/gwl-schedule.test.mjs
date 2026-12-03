import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvent,addHeat,suggestHeatPilots,updateEventRules} from '../dist/event.mjs';
import {suggestGwlHeat,gwlHeatPosition} from '../dist/gwl-schedule.mjs';
const slots=[5800,5658,5917,5732].map((frequency,i)=>({id:`s${i}`,name:`Seat ${i}`,frequency,enabled:true,enter:72,exit:56}));
function fixture(n=22,capacity=4,rounds=3){
 const count=Math.ceil(n/capacity)*rounds,roster=Array.from({length:n},(_,i)=>({id:`pilot-${i}`,name:`Pilot ${i}`}));
 return createEvent({finalFormat:'gwl16',capacity,practiceHeats:count,qualifyingHeats:count},roster,slots,'schedule-test');
}
for(const n of [16,17,20,22,23,32])for(const capacity of [3,4])test(`GWL ${n} pilots / ${capacity} seats: every pilot once per round, balanced groups, varied peers`,()=>{
 const e=fixture(n,capacity),groups=Math.ceil(n/capacity),expected=e.roster.map(p=>p.id).sort();
 for(const phase of ['practice','qualifying'])for(let round=1;round<=3;round++){
  const heats=e[phase].filter(h=>h.gwlRound===round);assert.equal(heats.length,groups);
  assert.deepEqual(heats.flatMap(h=>h.pilotIds).sort(),expected);
  const sizes=heats.map(h=>h.pilotIds.length);assert.ok(Math.max(...sizes)-Math.min(...sizes)<=1);assert.ok(Math.max(...sizes)<=capacity);
  assert.deepEqual(heats.map(h=>h.gwlGroup),Array.from({length:groups},(_,i)=>i+1));
 }
 assert.deepEqual(e.slots,slots.slice(0,capacity));
 const roundGroups=r=>e.practice.filter(h=>h.gwlRound===r).map(h=>[...h.pilotIds].sort().join(',')).sort();assert.notDeepEqual(roundGroups(1),roundGroups(2));
});
test('22 entrants reproduce the reference group sizes and round counts without embedding its names',()=>{
 const e=fixture(22,4,4);assert.deepEqual(e.practice.slice(0,6).map(h=>h.pilotIds.length),[4,4,4,4,3,3]);assert.equal(e.practice.length,24);
 const q=fixture(22,4,10);assert.equal(q.qualifying.length,60);
 const usage=e.roster.map(p=>new Set(e.practice.flatMap(h=>h.pilotIds.map((id,i)=>id===p.id?i:null).filter(v=>v!==null))).size);assert.ok(usage.every(n=>n>=2));
});
test('adding continues the partial round, preserves custom channels and does not change existing heats',()=>{
 const e=fixture(),prior=structuredClone(e);e.practice=e.practice.slice(0,4);e.rules.practiceHeats=4;
 const before=JSON.stringify(e.practice),proposed=suggestGwlHeat(e,'practice');assert.equal(proposed.gwlRound,1);assert.equal(proposed.gwlGroup,5);assert.equal(proposed.pilotIds.length,3);
 const seen=new Set(e.practice.flatMap(h=>h.pilotIds));assert.ok(proposed.pilotIds.every(id=>!seen.has(id)));
 assert.equal(JSON.stringify(e.practice),before);addHeat(e,'practice',proposed.pilotIds,'added5');addHeat(e,'practice',suggestHeatPilots(e,'practice'),'added6');
 assert.equal(new Set(e.practice.flatMap(h=>h.pilotIds)).size,22);assert.equal(suggestGwlHeat(e,'practice').gwlRound,2);
 assert.deepEqual(e.slots,prior.slots);assert.deepEqual(e.practice.slice(0,4),prior.practice.slice(0,4));
});
test('old events gain round-aware suggestions without rewriting their programs; new entrants get priority',()=>{
 const e=fixture();e.practice=e.practice.slice(0,6);for(const h of e.practice){delete h.gwlRound;delete h.gwlGroup;}
 assert.deepEqual(gwlHeatPosition(e,'practice',5),{round:1,group:6});const before=JSON.stringify(e.practice);
 const next=suggestGwlHeat(e,'practice');assert.equal(next.gwlRound,2);assert.equal(next.gwlGroup,1);
 e.roster.push({id:'new-pilot',name:'New'});const withNew=suggestGwlHeat(e,'practice');assert.ok(withNew.pilotIds.includes('new-pilot'));assert.equal(JSON.stringify(e.practice),before);
});
test('full rounds remain independent between practice and qualifying, and manual choices remain editable',()=>{
 const e=fixture();e.practice=[];e.qualifying=[];
 const manual=e.roster.slice(8,12).map(p=>p.id);addHeat(e,'practice',manual,'manual');
 const proposed=suggestGwlHeat(e,'practice');assert.ok(proposed.pilotIds.every(id=>!manual.includes(id)));
 assert.equal(suggestGwlHeat(e,'qualifying').gwlGroup,1);assert.equal(suggestGwlHeat(e,'qualifying').gwlRound,1);
});

test('extending settings continues edited groups, and changing only the event name preserves every heat',()=>{
 const e=fixture();e.practice=e.practice.slice(0,4);e.rules.practiceHeats=4;
 const before=JSON.stringify(e.practice),expected=suggestHeatPilots(e,'practice');
 updateEventRules(e,{practiceHeats:5});assert.equal(JSON.stringify(e.practice.slice(0,4)),before);assert.deepEqual(e.practice[4].pilotIds,expected);
 const heats=JSON.stringify([e.practice,e.qualifying]);updateEventRules(e,{name:'Renamed event'});assert.equal(JSON.stringify([e.practice,e.qualifying]),heats);
});

test('manual reordering of the schedule does not restart an earlier round',()=>{
 const e=fixture();const first=e.practice.shift();e.practice.push(first);
 assert.equal(suggestGwlHeat(e,'practice').gwlRound,4);assert.equal(suggestGwlHeat(e,'practice').gwlGroup,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvent,addHeat,deleteHeat,restoreHeat,updateEventRules,suggestHeatPilots} from '../dist/event.mjs';
import {readFixedProgram,applyFixedProgram,fixedHeatProposal,canAddFixedHeat,restoreProgram} from '../dist/fixed-program.mjs';
import {defaultPilots,CHANNELS} from '../dist/race.mjs';
import {encodeWorkspace,decodeWorkspace} from '../dist/board-store.mjs';
const catalog=Array.from({length:22},(_,i)=>({id:`fixed-${i}`,name:`Pilot ${i+1}`,frequency:CHANNELS[i%8],enabled:i<4,enter:72,exit:56}));
function fixture(){const e=createEvent({finalFormat:'gwl16',practiceHeats:7,qualifyingHeats:5},catalog,defaultPilots(),'fixed-case');return e;}
function source(){
 const phase=rounds=>Array.from({length:rounds},(_,r)=>{const ids=Array.from({length:22},(_,i)=>catalog[(i+r*3)%22].name),groups=[];let offset=0;for(const size of [4,4,4,4,3,3]){groups.push(ids.slice(offset,offset+size));offset+=size;}return groups;});
 return {schema:1,kind:'laptimer-fixed-program',name:'Reference fixture',practice:phase(4),qualifying:phase(10)};
}
const names=(e,ids)=>ids.map(id=>e.roster.find(p=>p.id===id).name);
test('fixed program preserves exact pilots, seats and round order without changing channels or heat count',()=>{
 const e=fixture(),old=structuredClone(e),raw=source();applyFixedProgram(e,readFixedProgram(JSON.stringify(raw)));
 assert.equal(e.practice.length,7);assert.equal(e.qualifying.length,5);assert.deepEqual(e.slots,old.slots);assert.deepEqual(e.roster,old.roster);
 assert.deepEqual(e.practice.map(h=>h.id),old.practice.map(h=>h.id));
 assert.deepEqual(names(e,e.practice[6].pilotIds),raw.practice[1][0]);assert.equal(e.practice[6].gwlRound,2);assert.equal(e.practice[6].gwlGroup,1);
 assert.deepEqual(names(e,e.qualifying[4].pilotIds),raw.qualifying[0][4]);assert.equal(e.qualifying[4].pilotIds.length,3);
});
test('new heats continue the imported sequence, honor deletions, and stop at its end',()=>{
 const e=fixture(),raw=source();applyFixedProgram(e,raw);deleteHeat(e,e.practice[6].id);
 assert.equal(fixedHeatProposal(e,'practice').fixedIndex,7);restoreHeat(e,e.deletedHeats[0].heat.id);
 const h=addHeat(e,'practice',suggestHeatPilots(e,'practice'),'fixed-next');assert.deepEqual(names(e,h.pilotIds),raw.practice[1][1]);assert.equal(h.fixedIndex,7);
 while(canAddFixedHeat(e,'practice'))addHeat(e,'practice',suggestHeatPilots(e,'practice'),`extra-${e.practice.length}`);
 assert.equal(e.practice.length,24);assert.equal(canAddFixedHeat(e,'practice'),false);assert.throws(()=>fixedHeatProposal(e,'practice'),/completado/);
});
test('invalid schedules, unknown pilots, duplicate seats and partial rounds fail atomically',()=>{
 const e=fixture(),before=JSON.stringify(e);assert.throws(()=>readFixedProgram('{'));
 for(const mutate of [s=>s.practice[0][0][0]='Unknown',s=>s.practice[0][0][0]=s.practice[0][0][1],s=>s.practice[0].pop(),s=>s.qualifying=[],s=>s.practice[0][0].push('Pilot 9')]){
  const raw=source();mutate(raw);assert.throws(()=>applyFixedProgram(e,raw));assert.equal(JSON.stringify(e),before);
 }
});
test('disputed and interrupted events retain every result and cannot be overwritten',()=>{
 for(const state of ['running','complete','interrupted']){const e=fixture();e.practice[0].status=state;e.practice[0].result={events:[],pilots:[]};const before=JSON.stringify(e);assert.throws(()=>applyFixedProgram(e,source()));assert.equal(JSON.stringify(e),before);}
});
test('previous program can be restored and the fixed program recovered again',()=>{
 const e=fixture(),original=structuredClone(e);applyFixedProgram(e,source());const fixed=structuredClone(e.fixedProgram),fixedHeats=structuredClone(e.practice);
 restoreProgram(e);assert.equal(e.fixedProgram,undefined);assert.deepEqual(e.practice,original.practice);assert.deepEqual(e.qualifying,original.qualifying);
 restoreProgram(e);assert.deepEqual(e.fixedProgram,fixed);assert.deepEqual(e.practice,fixedHeats);
});
test('fixed ordering and recovery copy survive a portable board workspace round-trip',async()=>{
 const e=fixture();applyFixedProgram(e,source());const state={pilots:catalog,settings:{mode:'training'},eventStore:{schema:1,activeId:e.id,events:[e]},history:[]};
 const loaded=await decodeWorkspace((await encodeWorkspace(state)).bytes),copy=loaded.eventStore.events[0];assert.deepEqual(copy.fixedProgram,e.fixedProgram);assert.deepEqual(copy.programBackup,e.programBackup);assert.equal(fixedHeatProposal(copy,'practice').fixedIndex,7);
});
test('settings extension follows the fixed plan and rejects incompatible capacity or exhausted count',()=>{
 const e=fixture();applyFixedProgram(e,source());updateEventRules(e,{practiceHeats:9});assert.deepEqual(names(e,e.practice[8].pilotIds),source().practice[1][2]);
 const before=JSON.stringify(e);assert.throws(()=>updateEventRules(e,{capacity:3}));assert.throws(()=>updateEventRules(e,{practiceHeats:25}));assert.equal(JSON.stringify(e),before);
});
test('a replacement import has its own cursor and does not inherit archived positions from the previous plan',()=>{
 const e=fixture();applyFixedProgram(e,source());deleteHeat(e,e.practice[6].id);const old=e.fixedProgram.id;
 applyFixedProgram(e,source());assert.notEqual(e.fixedProgram.id,old);assert.equal(fixedHeatProposal(e,'practice').fixedIndex,6);
 e.roster.push({id:'extra',name:'New'});assert.throws(()=>fixedHeatProposal(e,'practice'),/inscritos/);
});

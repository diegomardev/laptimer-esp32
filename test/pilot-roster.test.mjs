import test from 'node:test';
import assert from 'node:assert/strict';
import {scopedPilots,setScopedPilots,pilotListFile,readPilotList,appendPilots} from '../dist/pilot-roster.mjs';
import {createEvent,addHeat,suggestHeatPilots,saveHeatResult,createFinals} from '../dist/event.mjs';
import {defaultPilots} from '../dist/race.mjs';
import {encodeWorkspace,decodeWorkspace,validateWorkspace} from '../dist/board-store.mjs';
const setup=()=>{const catalog=defaultPilots(),event=createEvent({practiceHeats:0,qualifyingHeats:1},catalog,catalog,'e');return {catalog,event,store:{schema:1,activeId:'e',events:[event]}};};
test('event and free-session membership, names and channels remain independent and portable',async()=>{
 let {catalog,event,store}=setup();const free=structuredClone(catalog),entrant={id:'extra',name:'Invitada',frequency:5658,enabled:false,enter:74,exit:53};
 catalog=setScopedPilots(catalog,store,'e',[...scopedPilots(catalog,store,'e').map(p=>({...p,name:`Evento ${p.name}`})),entrant]);
 assert.deepEqual(scopedPilots(catalog,store),free);assert.equal(event.roster.length,5);
 const other=createEvent({},free,free,'other');store.events.push(other);
 const next=scopedPilots(catalog,store,'e');next[0].frequency=5800;catalog=setScopedPilots(catalog,store,'e',next);
 assert.equal(scopedPilots(catalog,store,'other')[0].frequency,5658);assert.equal(catalog[0].name,free[0].name);
 const state={pilots:catalog,eventStore:store,settings:{mode:'training'},history:[]};
 const loaded=await decodeWorkspace((await encodeWorkspace(state)).bytes);
 assert.throws(()=>validateWorkspace({...loaded,eventStore:{...loaded.eventStore,freePilotIds:['unknown']}}));
 assert.deepEqual(scopedPilots(loaded.pilots,loaded.eventStore),free);assert.equal(scopedPilots(loaded.pilots,loaded.eventStore,'e')[0].frequency,5800);
});
test('pilot import round-trips profiles, appends without duplicate identities or overwriting results',()=>{
 let {catalog,event,store}=setup();const original=JSON.stringify(event.qualifying),incoming=readPilotList(pilotListFile(catalog,'Test'));
 assert.equal(incoming.length,4);assert.ok(incoming.every(p=>!p.enabled));
 assert.equal(appendPilots(catalog,incoming).length,4);
 const extra={...incoming[0],id:'new',name:'New'};
 catalog=setScopedPilots(catalog,store,'e',appendPilots(scopedPilots(catalog,store,'e'),[extra]));
 assert.equal(JSON.stringify(event.qualifying),original);assert.equal(scopedPilots(catalog,store).length,4);
 assert.throws(()=>readPilotList('{'));assert.throws(()=>readPilotList('{"schema":1,"event":{}}'));
 assert.throws(()=>readPilotList(pilotListFile([{...extra,frequency:1}],'bad')));
 assert.throws(()=>readPilotList(pilotListFile([extra,extra],'duplicates')));
});
test('invalid changes and removal of assigned pilots leave all data intact',()=>{
 const {catalog,event,store}=setup(),before=JSON.stringify({catalog,event,store});
 assert.throws(()=>setScopedPilots(catalog,store,'e',scopedPilots(catalog,store,'e').slice(1)),/mangas asignadas/);
 assert.throws(()=>setScopedPilots(catalog,store,'free',catalog.map(p=>({...p,enabled:false}))));
 assert.equal(JSON.stringify({catalog,event,store}),before);
});
test('additional practice/qualifying heats work after racing starts; protect finals and existing results',()=>{
 const {event}=setup(),first=event.qualifying[0];saveHeatResult(event,first.id,{schema:1,source:'simulation',pilots:first.pilotIds.map((id,i)=>({id,name:id,laps:[6000+i*100]})),events:[]});
 const before=JSON.stringify(first);const h=addHeat(event,'qualifying',['p4','p1'],'new-heat');
 assert.equal(h.number,2);assert.equal(event.rules.qualifyingHeats,2);assert.equal(JSON.stringify(first),before);
 assert.equal(addHeat(event,'practice',['p2'],'practice-new').number,1);
 assert.throws(()=>addHeat(event,'practice',['p1','p1'],'dupe'));assert.throws(()=>addHeat(event,'practice',['unknown'],'unknown'));
 const count=event.practice.length;assert.throws(()=>addHeat(event,'practice',['p1'],'practice-new'));assert.equal(event.practice.length,count);
 h.status='running';assert.throws(()=>addHeat(event,'practice',['p1'],'during'));h.status='pending';
 saveHeatResult(event,h.id,{schema:1,source:'simulation',pilots:h.pilotIds.map((id,i)=>({id,name:id,laps:[6500+i*100]})),events:[]});
 createFinals(event);assert.throws(()=>addHeat(event,'qualifying',['p1'],'too-late'),/cerrada/);
});

test('new heat suggestions rotate across the phase program instead of always selecting its first pilots',()=>{
 const roster=Array.from({length:12},(_,i)=>({id:`fair-${i}`,name:`Pilot ${i}`})),e=createEvent({practiceHeats:0,qualifyingHeats:1},roster,defaultPilots(),'fair');
 assert.deepEqual(suggestHeatPilots(e,'qualifying'),roster.slice(4,8).map(p=>p.id));
 addHeat(e,'qualifying',suggestHeatPilots(e,'qualifying'),'fair-q2');
 assert.deepEqual(suggestHeatPilots(e,'qualifying'),roster.slice(8,12).map(p=>p.id));
 addHeat(e,'qualifying',suggestHeatPilots(e,'qualifying'),'fair-q3');
 assert.deepEqual(suggestHeatPilots(e,'qualifying'),roster.slice(0,4).map(p=>p.id));
 assert.deepEqual(suggestHeatPilots(e,'practice'),roster.slice(0,4).map(p=>p.id));
 // A new entrant has no assignments and comes before pilots already scheduled.
 e.roster.push({id:'new-entrant',name:'New'});
 assert.equal(suggestHeatPilots(e,'qualifying')[0],'new-entrant');
 const before=JSON.stringify(e);suggestHeatPilots(e,'qualifying');assert.equal(JSON.stringify(e),before);
});
test('suggestions remain balanced across many extra heats and support small rosters',()=>{
 const roster=Array.from({length:7},(_,i)=>({id:`rotation-${i}`,name:`Pilot ${i}`})),e=createEvent({practiceHeats:0,qualifyingHeats:1},roster,defaultPilots(),'rotation');
 for(let i=0;i<30;i++)addHeat(e,'practice',suggestHeatPilots(e,'practice'),`extra-${i}`);
 const counts=roster.map(p=>e.practice.filter(h=>h.pilotIds.includes(p.id)).length);assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
 e.roster=roster.slice(0,2);assert.equal(suggestHeatPilots(e,'practice').length,2);
});

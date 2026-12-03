import test from 'node:test';
import assert from 'node:assert/strict';
import {createEvent,saveHeatResult,createFinals,nextFinalStage,bracketPreview,updateProjectedHeat,updateSingleHeat} from '../dist/event.mjs';
import {gwlConnections,gwlPilotColor,gwlRoutePath} from '../dist/gwl-connections.mjs';
import {defaultPilots} from '../dist/race.mjs';
function fixture(capacity=4,advance=2){
 const roster=Array.from({length:20},(_,i)=>({id:`p${i+1}`,name:`Pilot ${i+1}`}));
 const e=createEvent({finalFormat:'gwl16',practiceHeats:0,qualifyingHeats:7,capacity,advance},roster,defaultPilots(),'routes');
 for(const h of e.qualifying)saveHeatResult(e,h.id,{schema:1,source:'simulation',pilots:h.pilotIds.map(id=>({id,name:id,laps:[6000+Number(id.slice(1))*100]})),events:[]});
 createFinals(e);return e;
}
function finish(e,h){const ids=[...h.pilotIds].reverse();saveHeatResult(e,h.id,{schema:1,source:'simulation',rules:{mode:'laps',targetLaps:3},pilots:ids.map((id,i)=>({id,name:id,laps:[6000+i*100,6000,6000],finishedAt:18000+i*100})),events:[]});}
test('pending plan has one route per position, including all Winners/Losers and skipped stages',()=>{
 const e=fixture(),stages=bracketPreview(e),routes=gwlConnections(e,stages);
 assert.equal(routes.filter(r=>r.toStage===1).length,16);assert.ok(routes.every(r=>!r.confirmed));
 assert.equal(routes.find(r=>r.toCode==='L2'&&r.toSeat===0).fromCode,'A');assert.equal(routes.find(r=>r.toCode==='L2'&&r.toSeat===0).fromPlace,4);
 assert.equal(routes.filter(r=>r.toCode==='F1'&&r.fromCode==='W3').length,2);
});
test('confirmed row connections follow actual finish identities, including legacy saved events',()=>{
 const e=fixture();finish(e,e.finals[0].heats[0]);
 let routes=gwlConnections(e,bracketPreview(e));const a=e.finals[0].heats[0];
 const link=routes.find(r=>r.toCode==='W1'&&r.toSeat===0);assert.equal(link.pilotId,a.officialOrder[0]);assert.equal(link.confirmed,true);
 assert.equal(routes.filter(r=>r.confirmed).length,4);
 for(const h of e.finals[0].heats.slice(1))finish(e,h);nextFinalStage(e);
 const loaded=JSON.parse(JSON.stringify(e));routes=gwlConnections(loaded,bracketPreview(loaded));
 for(const route of routes.filter(r=>r.confirmed)){const source=loaded.finals.flatMap(s=>s.heats).find(h=>h.id===route.from);assert.ok(source.officialOrder.includes(route.pilotId));}
 assert.equal(new Set(routes.filter(r=>r.confirmed).map(r=>r.pilotId)).size,16);
});
test('manual destination substitutions connect to that pilot and keep their color',()=>{
 const e=fixture();for(const h of e.finals[0].heats)finish(e,h);
 const next=bracketPreview(e)[1],ids=[...next.heats[0].pilotIds];ids[0]='p20';updateProjectedHeat(e,1,0,ids);
 const routes=gwlConnections(e,bracketPreview(e));assert.ok(!routes.some(r=>r.toCode==='W1'&&r.toSeat===0));
 const route=routes.find(r=>r.toCode==='W1'&&r.toSeat===1);assert.equal(route.color,gwlPilotColor(e,route.pilotId));
});
test('custom three-seat/one-advance brackets resolve actual row destinations as phases complete',()=>{
 const e=fixture(3,1);
 for(let i=0;i<4;i++){
  for(const h of e.finals.at(-1).heats)finish(e,h);
  const stages=bracketPreview(e),routes=gwlConnections(e,stages),byId=new Map(stages.flatMap(s=>s.heats).map(h=>[h.id,h]));
  for(const r of routes.filter(r=>r.confirmed)){assert.ok(byId.get(r.from).officialOrder.includes(r.pilotId));assert.equal(byId.get(r.to).pilotIds[r.toSeat],r.pilotId);}
  nextFinalStage(e);
 }
 assert.match(gwlRoutePath({x1:0,y1:30,x2:500,y2:60,long:true,rail:10}),/Q[^Q]* 10/);
});

test('grand final repeat routes keep pilot identity after rank sorting and disappear at championship',()=>{
 const e=fixture();
 for(let i=0;i<5;i++){for(const h of e.finals.at(-1).heats)finish(e,h);nextFinalStage(e);}
 const f=e.finals.at(-1).heats[0];finish(e,f); // reversed order: a Losers pilot wins F1
 assert.equal(e.champion,undefined);
 const routes=gwlConnections(e,bracketPreview(e)).filter(r=>r.toCode==='F2');
 assert.equal(routes.length,4);assert.ok(routes.every(r=>r.confirmed&&r.fromCode==='F1'));
 assert.deepEqual(routes.map(r=>r.pilotId),f.pilotIds);
 nextFinalStage(e);finish(e,e.finals.at(-1).heats[0]);
 assert.ok(e.champion);assert.ok(!gwlConnections(e,bracketPreview(e)).some(r=>r.toCode==='F3'));
});

test('moving a Losers finalist into a Winners seat still routes from their most recent heat',()=>{
 const e=fixture();
 for(let i=0;i<5;i++){for(const h of e.finals.at(-1).heats)finish(e,h);nextFinalStage(e);}
 const f=e.finals.at(-1).heats[0],[w1,w2,l1,l2]=f.pilotIds;
 updateSingleHeat(e,f.id,[l1,w1,l2,w2]);
 const routes=gwlConnections(e,bracketPreview(e)).filter(r=>r.toCode==='F1');
 assert.equal(routes.find(r=>r.pilotId===l1).fromCode,'L6');
 assert.equal(routes.find(r=>r.pilotId===l2).fromCode,'L6');
 assert.equal(routes.find(r=>r.pilotId===w1).fromCode,'W3');
 assert.equal(routes.find(r=>r.pilotId===w2).fromCode,'W3');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {phaseRounds,heatRoundPage} from '../dist/heat-rounds.mjs';
const event=(count,explicit=true)=>({rules:{capacity:4},roster:Array.from({length:22},(_,i)=>({id:`p${i}`})),practice:Array.from({length:count},(_,i)=>({id:`h${i+1}`,number:i+1,...(explicit?{gwlRound:Math.floor(i/6)+1,gwlGroup:i%6+1}:{}),status:'pending'})),qualifying:[]});
test('complete six-heat rounds remain together at former ten-heat page boundaries',()=>{
 const e=event(24),before=JSON.stringify(e),rounds=phaseRounds(e,'practice');
 assert.deepEqual(rounds.map(r=>r.heats.length),[6,6,6,6]);assert.deepEqual(rounds.map(r=>r.round),[1,2,3,4]);
 assert.deepEqual(rounds[1].heats.map(h=>h.id),['h7','h8','h9','h10','h11','h12']);
 assert.equal(heatRoundPage(e,'practice','h7'),1);assert.equal(heatRoundPage(e,'practice','h12'),1);assert.equal(heatRoundPage(e,'practice','h24'),3);
 assert.equal(JSON.stringify(e),before);
});
test('qualifying supports ten full rounds and partial rounds retain their original groups',()=>{
 const e=event(60);e.qualifying=e.practice;e.practice=[];assert.equal(phaseRounds(e,'qualifying').length,10);assert.equal(heatRoundPage(e,'qualifying','h60'),9);
 e.qualifying=e.qualifying.slice(0,8);assert.deepEqual(phaseRounds(e,'qualifying').map(r=>r.heats.length),[6,2]);
});
test('old schedules infer rounds from roster size and empty schedules have a safe first page',()=>{
 const e=event(13,false);assert.deepEqual(phaseRounds(e,'practice').map(r=>r.heats.length),[6,6,1]);assert.equal(heatRoundPage(e,'practice','missing'),0);
 assert.deepEqual(phaseRounds(e,'qualifying'),[]);assert.equal(heatRoundPage(e,'qualifying','missing'),0);
});
test('deletions and manual seat order do not renumber stored rounds or mutate the saved flight order',()=>{
 const e=event(12);e.practice=e.practice.filter(h=>h.id!=='h3');[e.practice[0],e.practice[1]]=[e.practice[1],e.practice[0]];
 const before=JSON.stringify(e),rounds=phaseRounds(e,'practice');assert.deepEqual(rounds.map(r=>r.heats.length),[5,6]);assert.equal(rounds[0].heats[0].id,'h2');assert.equal(heatRoundPage(e,'practice','h12'),1);assert.equal(JSON.stringify(e),before);
});

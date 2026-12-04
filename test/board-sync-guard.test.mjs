import test from 'node:test';
import assert from 'node:assert/strict';
import {BoardSyncView} from '../dist/board-sync-view.mjs';
test('manual conflict resolution cannot replace either workspace during a heat',async()=>{
 let warned=0;const view=Object.create(BoardSyncView.prototype);
 Object.assign(view,{timingActive:()=>true,notify:()=>warned++,language:()=> 'es',store:{refresh(){throw Error('must not access flash');}},applyState(){throw Error('must not replace race');},busy:false});
 for(const choice of ['pull','push'])assert.equal(await view.resolve(choice),false);
 assert.equal(warned,2);assert.equal(view.busy,false);
});

test('pull in a fresh browser without a baseline or cache reads the ESP32 and never writes it',async()=>{
 const {defaultPilots}=await import('../dist/race.mjs');
 const state={schema:1,pilots:defaultPilots(),settings:{mode:'training'},eventStore:{schema:1,activeId:null,events:[]},history:[],calibrationProfiles:{schema:1,entries:{}},signalArchive:{schema:1,limitBytes:0,maxSessions:10,entries:[]}};
 const old={board:'esp32',revision:7,crc:12,hash:5,state};
 for(const [cached,base] of [[null,null],[null,old],[old,null]]){
  let applied=0,read=0;const view=Object.create(BoardSyncView.prototype);
  Object.assign(view,{confirmed:cached,getBaseline:()=>base,renderBadge(){},store:{async read(options){read++;assert.equal(options.cached,null);return {state:structuredClone(state)};},write(){assert.fail('recovery must not write flash');}},async applyState(recovered){assert.deepEqual(recovered,state);applied++;},remember(){},baseline(){},getState:()=>state,language:()=> 'es'});
  await view.pull();assert.equal(applied,1);assert.equal(read,1);assert.equal(view.operation,null);assert.equal(view.pending,false);
 }
});

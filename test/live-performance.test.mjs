import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,defaultPilots} from '../dist/race.mjs';
import {BoardStore} from '../dist/board-store.mjs';
import {BoardSyncView} from '../dist/board-sync-view.mjs';
import {signalDelta,mergeLive,recoverLive,PersistenceClient} from '../dist/live-persistence.mjs';
import {RfView} from '../dist/rf-view.mjs';

test('bulk synchronization does not hash, serialize, prepare or send anything during timing',async()=>{
 let reads=0,preparations=0;const sync=Object.create(BoardSyncView.prototype);
 Object.assign(sync,{timingActive:()=>true,renderBadge:()=>{},pending:false,timer:null,connected:true,device:{connected:true},text:s=>s,getState:()=>{reads++;throw Error('must not capture state');},beforeWrite:()=>preparations++});
 for(let lap=0;lap<1000;lap++)sync.changed();assert.equal(await sync.flush(),false);assert.equal(await sync.flushReady(),false);await assert.rejects(sync.push(),/terminar la manga/);
 assert.equal(sync.pending,true);assert.equal(reads,0);assert.equal(preparations,0);
 sync.timingActive=()=>false;sync.flushReady=()=>true;assert.equal(await sync.flush(),true);assert.equal(preparations,1);
});
test('storage transport also refuses an active native heat before inspecting workspace data',async()=>{
 let sent=0;const store=new BoardStore({status:{running:true},command:()=>sent++});
 await assert.rejects(store.write({}),/terminar la manga/);assert.equal(sent,0);
});
test('compact checkpoint has no cost proportional to waveform length and preserves all timing',()=>{
 const race=new Race(defaultPilots());race.start(1000);race.pass('p1',2000);race.pass('p1',12000);
 race.signalHistory={schema:1,series:[{samples:Array.from({length:200000},(_,i)=>[i,20])}]};
 const compact=race.snapshot(13000,{includeSignal:false});assert.equal(compact.signalHistory,undefined);assert.equal(compact.events.length,2);assert.equal(compact.elapsedMs,12000);assert.deepEqual(compact.pilots[0].laps,[10000]);assert.ok(JSON.stringify(compact).length<5000);
});
test('incremental simulation backup is lossless, handles overlapping retries and keeps threshold changes',()=>{
 const cursors=new Map(),history={schema:1,series:[{pilotId:'p1',frequency:5658,samples:[[0,20],[100,80]],thresholdChanges:[]}]},checkpoint={savedSeq:1,activeSession:{id:'s',snapshot:{elapsedMs:100}}};
 let saved=mergeLive(null,checkpoint,signalDelta(history,cursors));history.series[0].samples.push([200,40]);history.series[0].thresholdChanges.push({at:150,enter:70,exit:50});
 const delta=signalDelta(history,cursors);assert.equal(delta.series[0].samples.length,1);saved=mergeLive(saved,{...checkpoint,savedSeq:2},delta);saved=mergeLive(saved,{...checkpoint,savedSeq:2},delta);
 assert.deepEqual(saved.activeSession.snapshot.signalHistory.series,history.series);
 const recovered=recoverLive({savedSeq:0,eventStore:{schema:1}},{...checkpoint,savedSeq:3},saved);assert.equal(recovered.savedSeq,3);assert.deepEqual(recovered.activeSession.snapshot.signalHistory,saved.activeSession.snapshot.signalHistory);
 const newer={savedSeq:4};assert.equal(recoverLive(newer,checkpoint,saved),newer);
});
test('RF pause cancels queued rendering and ignores spectrum frames without losing the previous scan',()=>{
 const view=Object.create(RfView.prototype),old={retained:true};let rendered=0;
 Object.assign(view,{running:true,deviceMode:true,store:old,root:{querySelector:()=>({})},render:()=>rendered++});view.pauseForRace();view.ingestDevice({});assert.equal(view.running,false);assert.equal(view.racePaused,true);assert.equal(view.store,old);assert.equal(rendered,1);
});
test('persistence acknowledges the worker transaction and surfaces errors without false saves',async()=>{
 const worker={postMessage(message){queueMicrotask(()=>worker.onmessage({data:{id:message.id,...(message.key==='bad'?{error:'quota'}:{})}}));}},client=new PersistenceClient({worker});
 await client.full('ok',{savedSeq:1});await client.flush();await assert.rejects(client.full('bad',{}),/quota/);assert.equal(client.pending.size,0);
});


test('a crashed persistence worker rejects pending and future requests rather than hanging the start',async()=>{
 const worker={postMessage(){}},client=new PersistenceClient({worker}),pending=client.full('ok',{});
 worker.onerror({message:'worker failed'});await assert.rejects(pending,/worker failed/);await assert.rejects(client.flush(),/worker failed/);
});

test('connecting resets RF to stopped and only an explicit scan enables its feed',()=>{
 const view=Object.create(RfView.prototype);let rendered=0;
 Object.assign(view,{running:true,frame:{old:true},sweeps:17,panoramaApp:{},render:()=>rendered++});
 view.resetForDevice();assert.equal(view.running,false);assert.equal(view.frame,null);assert.equal(view.sweeps,0);assert.equal(view.store.deviceMode,true);assert.equal(rendered,1);
 view.deviceMode=true;view.ingestDevice({});assert.equal(view.sweeps,0);
 view.resetForDevice({running:true});assert.equal(view.running,true);assert.equal(rendered,2);
});

test('hidden simulated RF view does no spectrum work until it becomes visible',()=>{
 let ingested=0,rendered=0;const view=Object.create(RfView.prototype);Object.assign(view,{root:{hidden:true},running:true,deviceMode:false,lastSample:-Infinity,store:{ingest:()=>ingested++},render:()=>rendered++});
 view.tick(1000);assert.equal(ingested,0);assert.equal(rendered,0);view.root.hidden=false;view.tick(1100);assert.equal(ingested,1);assert.equal(rendered,1);
});

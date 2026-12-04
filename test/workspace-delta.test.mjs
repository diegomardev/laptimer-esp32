import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceChanges,applyWorkspaceChanges,encodeDelta,decodeDelta} from '../dist/workspace-delta.mjs';
import {BoardStore,workspaceSnapshot,workspaceHash} from '../dist/board-store.mjs';
import {crc32} from '../dist/usb-parser.mjs';
import {demoPilots,Race} from '../dist/race.mjs';
import {createEvent,saveHeatResult} from '../dist/event.mjs';
import {archiveSignal,emptySignalArchive,hydrateSignalArchive} from '../dist/signal-archive.mjs';
function value(){
 const pilots=demoPilots().map((p,i)=>({...p,enabled:i<4})),event=createEvent({name:'Incremental',practiceHeats:5,qualifyingHeats:20},pilots,[5658,5732,5806,5880].map(frequency=>({frequency})),'event');
 let seed=71;const data=()=>Array.from({length:4000},()=>{seed=(seed*1664525+1013904223)>>>0;return seed.toString(16).padStart(8,'0');}).join('');
 return {pilots,settings:{mode:'training',receiverGain:34},eventStore:{schema:1,activeId:event.id,events:[event]},calibrationProfiles:{schema:1,entries:{}},timerContext:{mode:'event',cursor:{eventId:event.id,heatId:event.practice[0].id}},deviceBinding:null,history:Array.from({length:5},(_,i)=>({id:'old-'+i,schema:1,source:'device',pilots:[],untouched:data()}))};
}
function board(){
 const commands=[],patches=new Map();let full,upload,mode;
 let info={schema:2,board:'test',revision:0,snapshot_revision:0,delta_count:0,patch_capacity:0,capacity:491456,partition:983040,used:0,length:0,crc:0,chunk:192,fault:false};
 return {commands,patches,space:n=>{info.patch_capacity=n;},async command(text,match){
  commands.push(text);const p=text.split(' ');let response='LT OK';
  if(text==='LT STORE INFO')response='LT STORE '+JSON.stringify(info);
  else if(['BEGIN','PATCH'].includes(p[2])){if(+p[3]!==info.revision)throw Error('LT ERR store_conflict');mode=p[2];upload=new Uint8Array(+p[4]);}
  else if(p[2]==='PUT')upload.set(Uint8Array.from(p[4].match(/../g),h=>parseInt(h,16)),+p[3]);
  else if(text==='LT STORE COMMIT'){
   info.revision++;if(mode==='BEGIN'){full=upload;patches.clear();info={...info,snapshot_revision:info.revision,delta_count:0,length:full.length,crc:crc32(full),patch_capacity:250000};}
   else{patches.set(info.revision,upload);info.delta_count++;info.patch_capacity-=Math.ceil((upload.length+48)/256)*256;}
   response='LT STORE '+JSON.stringify(info);
  }else if(p[2]==='GET'){assert.equal(+p[3],info.snapshot_revision);response=`LT DATA ${p[3]} ${p[4]} `+Buffer.from(full.subarray(+p[4],+p[4]+ +p[5])).toString('hex');}
  else if(p[2]==='DELTA'){
   assert.equal(+p[4],info.revision);const bytes=patches.get(+p[5]);assert.ok(bytes);
   response=p[3]==='INFO'?'LT DELTA '+JSON.stringify({revision:+p[5],length:bytes.length,crc:crc32(bytes)}):`LT DELTA DATA ${p[5]} ${p[6]} `+Buffer.from(bytes.subarray(+p[6],+p[6]+ +p[7])).toString('hex');
  }
  if(match)assert.ok(match(response),text);return response;
 }};
}
test('keyed arrays insert, move and edit only changed entries; malformed paths fail atomically',()=>{
 let before={rows:[{id:'a',n:1},{id:'b',n:2},{id:'c',n:3}]};const original=structuredClone(before);
 const after={rows:[{id:'c',n:4},{id:'x',n:5},{id:'a',n:1}]};assert.deepEqual(applyWorkspaceChanges(before,workspaceChanges(before,after)),after);assert.deepEqual(before,original);
 for(const ops of [[['set',['__proto__','bad'],true]],[['set',[],{}]],[['splice',['rows'],-1,1]],[['move',['rows'],0,9]],[['del',['rows',0]]]])assert.throws(()=>applyWorkspaceChanges(before,ops));
 let seed=11;
 for(let i=0;i<80;i++){seed=(seed*1664525+1013904223)>>>0;const next=structuredClone(before);if(seed%3===0)next.rows.unshift({id:'new-'+i,n:i});else if(seed%3===1&&next.rows.length)next.rows.splice(seed%next.rows.length,1);else next.rows.reverse();if(next.rows[0])next.rows[0].n=i;assert.deepEqual(applyWorkspaceChanges(before,workspaceChanges(before,next)),next);before=next;}
});
test('thresholds, channels, one finished heat and one history entry round trip through small durable updates',async()=>{
 const transport=board(),store=new BoardStore(transport);await store.refresh();let current=value(),token=await store.write(current);const fullBytes=token.sentBytes;assert.equal(token.incremental,false);
 let previous=token.snapshot;transport.commands.length=0;current=structuredClone(current);current.pilots[0].enter=75;current.pilots[0].exit=55;current.calibrationProfiles.entries[`${current.pilots[0].id}@5658`]={pilotId:current.pilots[0].id,frequency:5658,enter:75,exit:55};
 token=await store.write(current,store.info.revision,previous);assert.equal(token.incremental,true);assert.ok(token.sentBytes<1000);assert.ok(transport.commands.some(c=>c.startsWith('LT STORE PATCH ')));assert.ok(!transport.commands.some(c=>c.startsWith('LT STORE BEGIN ')));
 previous=token.snapshot;current.eventStore.events[0].slots[0].frequency=5665;token=await store.write(current,store.info.revision,previous);assert.equal(token.incremental,true);assert.ok(token.sentBytes<1000);
 previous=token.snapshot;const event=current.eventStore.events[0],race=new Race(current.pilots,{mode:'training',minLapMs:1000});race.start(0);race.pass(current.pilots[0].id,1000);race.pass(current.pilots[0].id,4000);race.stop(7000);
 const result={...race.snapshot(),id:'new-heat',sessionId:'new-heat',source:'device'};
 result.signalHistory={schema:1,source:'device',timing:'peak',intervalMs:20,series:result.pilots.map(p=>({pilotId:p.id,frequency:p.frequency,initialThresholds:{enter:p.enter,exit:p.exit},samples:Array.from({length:350},(_,i)=>[i*20,i===50||i===200?90:20+i%4])}))};
 saveHeatResult(event,event.practice[0].id,result);current.history.unshift(result);current.signalArchive=(await archiveSignal(emptySignalArchive(),result)).archive;assert.equal(current.signalArchive.entries.length,1);
 token=await store.write(current,store.info.revision,previous);assert.equal(token.incremental,true);assert.ok(Number.isFinite(token.durationMs)&&token.durationMs>=0);assert.ok(token.sentBytes<fullBytes/10);assert.ok(token.sentBytes<3000);
 const packet=await decodeDelta(transport.patches.get(store.info.revision),store.info.revision-1);assert.ok(!JSON.stringify(packet.ops).includes('untouched'));assert.equal(packet.ops.filter(op=>op[0]==='splice'&&op[1][0]==='history').length,1);
 const otherComputer=new BoardStore(transport),restored=(await otherComputer.read()).state;assert.deepEqual(restored,workspaceSnapshot(current));assert.equal(store.info.snapshot_revision,1);assert.equal(store.info.delta_count,3);
 await hydrateSignalArchive(restored);assert.deepEqual(restored.history.find(h=>h.id==='new-heat').signalHistory,result.signalHistory);
 // Space exhaustion consolidates the exact same complete copy in a new checkpoint.
 previous=token.snapshot;transport.space(0);await store.refresh();current.pilots[0].enter=76;token=await store.write(current,store.info.revision,previous);assert.equal(token.incremental,false);assert.equal(store.info.delta_count,0);assert.deepEqual((await otherComputer.read()).state,workspaceSnapshot(current));
});
test('delta identity, result hash and all original fields remain reconstructable',async()=>{
 const before=value(),after=structuredClone(before);after.settings.receiverGain=35;after.pilots[0].enter=80;
 const encoded=await encodeDelta(workspaceSnapshot(before),workspaceSnapshot(after),17,workspaceHash(after));const decoded=await decodeDelta(encoded.bytes,17);assert.equal(workspaceHash(applyWorkspaceChanges(workspaceSnapshot(before),decoded.ops)),workspaceHash(after));assert.equal(applyWorkspaceChanges(workspaceSnapshot(before),decoded.ops).settings.receiverGain,35);await assert.rejects(decodeDelta(encoded.bytes,18));
});

test('advancing to a new finals stage appends that stage without sending earlier results',()=>{
 const before={finals:[{index:0,heats:[{id:'one',status:'complete',result:{untouched:'previous results'}}]}]},after=structuredClone(before);
 after.finals.push({index:1,heats:[{id:'two',status:'pending',pilotIds:['a','b']}]});
 const ops=workspaceChanges(before,after);assert.deepEqual(applyWorkspaceChanges(before,ops),after);
 assert.equal(ops.length,1);assert.equal(ops[0][0],'splice');assert.ok(!JSON.stringify(ops).includes('untouched'));
});

test('validated cached copies fetch only newer deltas and never refetch their base',async()=>{
 const transport=board(),store=new BoardStore(transport);await store.refresh();let state=value(),token=await store.write(state);
 const cache={board:token.board,revision:token.revision,crc:token.crc,hash:token.hash,state:structuredClone(token.snapshot)};
 state.pilots[0].enter=77;const patch=await store.write(state,token.revision,token.snapshot);
 transport.commands.length=0;const loaded=await new BoardStore(transport).read({cached:cache});
 assert.equal(loaded.reused,true);assert.equal(loaded.readBytes,patch.sentBytes);assert.deepEqual(loaded.state,workspaceSnapshot(state));assert.deepEqual(cache.state,token.snapshot);
 assert.ok(!transport.commands.some(c=>c.startsWith('LT STORE GET ')));assert.ok(transport.commands.some(c=>c.startsWith('LT STORE DELTA GET ')));
 // Reconnecting at exactly the same revision is metadata-only.
 transport.commands.length=0;const current={...cache,revision:patch.revision,hash:patch.hash,state:loaded.state};
 const same=await new BoardStore(transport).read({cached:current});assert.equal(same.readBytes,0);assert.deepEqual(transport.commands,['LT STORE INFO','LT STORE INFO']);
 // Changed data in a cache, another board, and a rotated checkpoint all force full validation.
 const damaged=structuredClone(cache);damaged.state.pilots[0].name='wrong';
 for(const cached of [damaged,{...cache,board:'other'},{...cache,crc:cache.crc+1}]){transport.commands.length=0;const read=await new BoardStore(transport).read({cached});assert.equal(read.reused,false);assert.deepEqual(read.state,workspaceSnapshot(state));assert.ok(transport.commands.some(c=>c.startsWith('LT STORE GET ')));}
 transport.space(0);await store.refresh();state.pilots[0].enter=78;await store.write(state,patch.revision,patch.snapshot);
 const rotated=await new BoardStore(transport).read({cached:current});assert.equal(rotated.reused,false);assert.deepEqual(rotated.state,workspaceSnapshot(state));
});
test('corrupt deltas do not alter the confirmed cache or apply partial data',async()=>{
 const transport=board(),store=new BoardStore(transport);await store.refresh();const state=value(),token=await store.write(state),cached={...token,state:token.snapshot};
 state.pilots[0].enter=79;await store.write(state,token.revision,token.snapshot);const original=structuredClone(cached);const bytes=transport.patches.get(store.info.revision);bytes[bytes.length-8]^=1;
 await assert.rejects(new BoardStore(transport).read({cached}));assert.deepEqual(cached,original);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,defaultPilots} from '../dist/race.mjs';
import {signalHistoryAvailable,recalculateSignal} from '../dist/signal-review.mjs';
import {archiveSignal,emptySignalArchive,trimSignalArchive,signalArchiveBytes,hydrateSignalArchive,unpackSignal,readSignalArchive,collectSignalSnapshots} from '../dist/signal-archive.mjs';
import {workspaceSnapshot,encodeWorkspace,decodeWorkspace,fitWorkspace} from '../dist/board-store.mjs';
import {crc32} from '../dist/usb-parser.mjs';
function fixture(id='s',n=300,seats=1,noise=false){
 const pilots=Array.from({length:seats},(_,i)=>({...defaultPilots()[0],id:`p${i}`,name:`Test ${i}`,frequency:5658+i*37,enabled:true}));
 const race=new Race(pilots,{mode:'training',durationMs:120000,minLapMs:0,startMode:'tone'});race.source='device';race.start(0);
 for(const p of pilots){race.pass(p.id,1000,'device');race.pass(p.id,3000,'device');}race.stop(n*20);
 let seed=1234567;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 return {...race.snapshot(),id,sessionId:id,signalHistory:{schema:1,source:'device',timing:'peak',intervalMs:20,series:pilots.map(p=>({pilotId:p.id,frequency:p.frequency,initialThresholds:{enter:72,exit:56},thresholdChanges:[{at:4000,enter:74,exit:54}],samples:Array.from({length:n},(_,i)=>[i*20,noise?Math.round(random()*100000000)/1000000:i===50||i===150?90:20])}))}};
}
function state(snapshot,archive){return {pilots:snapshot.pilots,settings:snapshot.rules,eventStore:{schema:1,activeId:null,events:[]},history:[snapshot],calibrationProfiles:{schema:1,entries:{}},timerContext:{mode:'free',cursor:null},deviceBinding:null,signalArchive:archive};}
test('archived waveform survives a board workspace round trip with exact samples, live thresholds and peak replay',async()=>{
 const s=fixture(),result=await archiveSignal(emptySignalArchive(),s);assert.equal(result.stored,true);assert.equal(result.complete,true);
 const original=structuredClone(s),packet=await encodeWorkspace(state(s,result.archive)),fresh=await decodeWorkspace(packet.bytes);assert.equal(fresh.history[0].signalHistory,undefined);
 const restored=await hydrateSignalArchive(fresh);assert.equal(restored.restored,1);assert.deepEqual(restored.warnings,[]);assert.deepEqual(fresh.history[0].signalHistory,original.signalHistory);
 assert.deepEqual(recalculateSignal(fresh.history[0],fresh.history[0].pilots).pilots[0].laps,[1000,2000]);assert.deepEqual(s,original);
});
test('newest ten sessions are retained and repeated archival replaces the same session rather than duplicating it',async()=>{
 let archive=emptySignalArchive();for(let i=0;i<12;i++)archive=(await archiveSignal(archive,fixture(`s${i}`))).archive;
 assert.equal(archive.entries.length,10);assert.deepEqual(archive.entries.map(e=>e.id),Array.from({length:10},(_,i)=>`s${11-i}`));
 archive=(await archiveSignal(archive,fixture('s11'))).archive;assert.equal(archive.entries.length,10);assert.equal(archive.entries.filter(e=>e.id==='s11').length,1);assert.ok(signalArchiveBytes(archive)<=archive.limitBytes);
});
test('byte quota evicts only old board waveforms, preserves source graphs, and can disable or reduce retention',async()=>{
 const a=fixture('a',10000,1,true),b=fixture('b',10000,1,true),first=await archiveSignal(emptySignalArchive(),a),second=await archiveSignal(first.archive,b);
 const limited=trimSignalArchive(second.archive,65536);assert.ok(signalArchiveBytes(limited)<=65536);assert.equal(a.signalHistory.series[0].samples.length,10000);
 assert.deepEqual(trimSignalArchive(second.archive,0).entries,[]);const disabled=await archiveSignal(emptySignalArchive(0),b);assert.equal(disabled.reason,'disabled');
 const oversize=await archiveSignal(emptySignalArchive(65536),fixture('big',20000,2,true));assert.equal(oversize.reason,'too-large');assert.deepEqual(oversize.archive.entries,[]);
});
test('metadata always wins when full compressed workspace needs room',async()=>{
 const s=fixture(),archived=await archiveSignal(emptySignalArchive(),s),input=state(s,archived.archive),metadata=state(s,emptySignalArchive()),meta=await encodeWorkspace(metadata);
 const fitted=await fitWorkspace(input,meta.bytes.length);assert.deepEqual(fitted.evicted,['s']);assert.equal(fitted.state.signalArchive.entries.length,0);assert.deepEqual(fitted.state.history[0].pilots,s.pilots);assert.deepEqual(fitted.state.history[0].events,s.events);assert.ok(fitted.encoded.bytes.length<=meta.bytes.length);
 assert.equal(input.signalArchive.entries.length,1);await assert.rejects(fitWorkspace(input,1),/No cabe/);
});
test('partial waveform remains partial and cannot become an editable complete signal after recovery',async()=>{
 const s=fixture();s.signalHistory.series[0].samples.splice(100,30);const result=await archiveSignal(emptySignalArchive(),s);assert.equal(result.stored,true);assert.equal(result.complete,false);
 const fresh=workspaceSnapshot(state(s,result.archive));await hydrateSignalArchive(fresh);assert.equal(signalHistoryAvailable(fresh.history[0]),false);assert.throws(()=>recalculateSignal(fresh.history[0],fresh.history[0].pilots));
});
test('session identity, channel and duration prevent attaching a signal to another result or repeated heat',async()=>{
 const s=fixture(),result=await archiveSignal(emptySignalArchive(),s),fresh=workspaceSnapshot(state(s,result.archive));fresh.history.push({...structuredClone(fresh.history[0]),sessionId:'other'});fresh.history[0].elapsedMs++;
 assert.equal((await hydrateSignalArchive(fresh)).restored,0);assert.equal(fresh.history[0].signalHistory,undefined);fresh.history[0].elapsedMs--;fresh.history[0].pilots[0].frequency=5732;assert.equal((await hydrateSignalArchive(fresh)).restored,0);
});
test('corrupt waveform is skipped without preventing recovery of event times; archives reject invalid limits and oversized metadata',async()=>{
 const s=fixture(),result=await archiveSignal(emptySignalArchive(),s),fresh=workspaceSnapshot(state(s,result.archive));fresh.signalArchive.entries[0].crc^=1;fresh.signalArchive.entries[0].crc>>>=0;
 const response=await hydrateSignalArchive(fresh);assert.deepEqual(response.warnings,['s']);assert.equal(fresh.history[0].signalHistory,undefined);assert.deepEqual(fresh.history[0].pilots[0].laps,s.pilots[0].laps);
 assert.throws(()=>readSignalArchive({...result.archive,limitBytes:512000}));assert.throws(()=>readSignalArchive({...result.archive,entries:Array(101).fill(result.archive.entries[0])}));
});
test('decompression is bounded by the advertised raw size even for highly compressed data',async()=>{
 const compressed=new Uint8Array(await new Response(new Blob(['x'.repeat(100000)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 let text='';for(const b of compressed)text+=String.fromCharCode(b);const entry={bytes:compressed.length,rawBytes:1,crc:crc32(compressed),data:btoa(text)};await assert.rejects(unpackSignal(entry),/supera el límite/);
});
test('legacy workspace without archives still decodes and retains all native result data',async()=>{
 const s=fixture(),legacy=workspaceSnapshot(state(s,emptySignalArchive()));delete legacy.signalArchive;
 const bytes=new Uint8Array(await new Response(new Blob([JSON.stringify(legacy)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 const decoded=await decodeWorkspace(bytes);assert.deepEqual(decoded.signalArchive,emptySignalArchive());assert.deepEqual(decoded.history[0].pilots,s.pilots);
});

test('backfilling older browser traces cannot evict newer board traces just because they were uploaded later',async()=>{
 let archive=emptySignalArchive();for(let i=10;i<20;i++)archive=(await archiveSignal(archive,{...fixture(`s${i}`),savedAt:`2026-12-02T12:${i}:00Z`})).archive;
 for(let i=0;i<10;i++)archive=(await archiveSignal(archive,{...fixture(`s${i}`),savedAt:`2026-12-02T12:0${i}:00Z`})).archive;
 assert.deepEqual(archive.entries.map(e=>e.id),Array.from({length:10},(_,i)=>`s${19-i}`));
});

test('bulk archival collects older event heats, repeated attempts and recent history exactly once',()=>{
 const a=fixture('old'),b=fixture('attempt'),c=fixture('latest');
 const list=collectSignalSnapshots({eventStore:{events:[{createdAt:'2026-01-01T00:00:00Z',practice:[{result:a,attempts:[{result:b,savedAt:'2026-01-02T00:00:00Z'}]}],qualifying:[],finals:[]}]},history:[{...c,savedAt:'2026-01-04T00:00:00Z'},{...a,savedAt:'2026-01-03T00:00:00Z'}]});
 assert.deepEqual(list.map(s=>s.sessionId),['latest','old','attempt']);assert.equal(list.length,3);
});

test('native timing replay with an empty signal buffer can recover its full archived waveform',async()=>{
 const snapshot=fixture(),result=await archiveSignal(emptySignalArchive(),snapshot),replayed=workspaceSnapshot(state(snapshot,result.archive));
 replayed.history[0].signalHistory={schema:1,source:'device',timing:'peak',intervalMs:20,series:snapshot.pilots.map(p=>({pilotId:p.id,frequency:p.frequency,samples:[]}))};
 const restored=await hydrateSignalArchive(replayed);assert.equal(restored.restored,1);assert.equal(signalHistoryAvailable(replayed.history[0]),true);assert.deepEqual(replayed.history[0].signalHistory,snapshot.signalHistory);
});

test('complete local traces and orphan archives do not decompress during reload',async()=>{
 const s=fixture(),packed=await archiveSignal(emptySignalArchive(),s),other=await archiveSignal(packed.archive,fixture('orphan'));
 const local=state(s,other.archive),before=structuredClone(local),Original=globalThis.DecompressionStream;let decoded=0;
 globalThis.DecompressionStream=class extends Original{constructor(...args){decoded++;super(...args);}};
 try{assert.deepEqual(await hydrateSignalArchive(local),{restored:0,warnings:[]});assert.equal(decoded,0);assert.deepEqual(local,before);}finally{globalThis.DecompressionStream=Original;}
});
test('one compressed trace is decoded once for multiple matching saved results',async()=>{
 const s=fixture(),packed=await archiveSignal(emptySignalArchive(),s),fresh=workspaceSnapshot(state(s,packed.archive));fresh.eventStore.events=[{practice:[{result:structuredClone(fresh.history[0])}]}];
 const Original=globalThis.DecompressionStream;let decoded=0;globalThis.DecompressionStream=class extends Original{constructor(...args){decoded++;super(...args);}};
 try{assert.equal((await hydrateSignalArchive(fresh)).restored,2);assert.equal(decoded,1);assert.deepEqual(fresh.history[0].signalHistory,s.signalHistory);assert.deepEqual(fresh.eventStore.events[0].practice[0].result.signalHistory,s.signalHistory);}finally{globalThis.DecompressionStream=Original;}
});

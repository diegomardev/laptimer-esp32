import test from 'node:test';
import assert from 'node:assert/strict';
import {BoardStore,workspaceSnapshot,workspaceHash,encodeWorkspace,decodeWorkspace,validateWorkspace,syncDecision,transferChunkSize} from '../dist/board-store.mjs';
import {demoPilots} from '../dist/race.mjs';
import {createEvent} from '../dist/event.mjs';
import {crc32} from '../dist/usb-parser.mjs';
const roster=demoPilots(),slots=[5658,5732,5806,5880].map(frequency=>({frequency}));
function state(){const pilots=structuredClone(roster).map((p,i)=>({...p,enabled:i<4}));const event=createEvent({name:'Prueba · ñ 日本',practiceHeats:5,qualifyingHeats:20},pilots,slots,'test');event.createdAt='2026-12-02T00:00:00.000Z';return {pilots,settings:{mode:'training'},eventStore:{schema:1,activeId:event.id,events:[event]},calibrationProfiles:{schema:1,entries:{'demo-1@5658':{pilotId:'demo-1',frequency:5658,enter:74,exit:53}}},timerContext:{mode:'event',cursor:{eventId:'test',heatId:event.practice[0].id}},deviceBinding:null,history:[]};}
test('receiver gain is independent of event snapshots; legacy values remain readable',async()=>{
 const old=state(),before=workspaceHash(old);assert.equal((await decodeWorkspace((await encodeWorkspace(old)).bytes)).settings.receiverGain,undefined);
 old.settings.receiverGain=37;assert.equal(workspaceHash(old),before);assert.equal(workspaceSnapshot(old).settings.receiverGain,37);assert.equal((await decodeWorkspace((await encodeWorkspace(old)).bytes)).settings.receiverGain,37);old.settings.receiverGain=35;assert.equal(workspaceHash(old),before);
 const legacy={schema:1,...state()};legacy.settings.receiverGain=37;assert.equal(validateWorkspace(legacy).settings.receiverGain,37);
 for(const invalid of [29,46,35.5,'35']){legacy.settings.receiverGain=invalid;assert.throws(()=>validateWorkspace(legacy),/ganancia/);}
});
test('portable workspace retains event, attempts, profiles and brackets but excludes RF traces',async()=>{
 const s=state();s.eventStore.events[0].qualifying[0].attempts.push({signalHistory:{series:[{samples:[[1,2]]}]},pilots:[],schema:1});s.history.push({schema:1,source:'device',signalHistory:{series:[{samples:[[1,2]]}]},pilots:[]});
 const packet=await encodeWorkspace(s),restored=await decodeWorkspace(packet.bytes);assert.equal(restored.eventStore.events[0].rules.name,'Prueba · ñ 日本');assert.equal(restored.eventStore.events[0].practice.length,5);assert.equal(restored.eventStore.events[0].qualifying.length,20);assert.equal(restored.eventStore.events[0].qualifying[0].attempts.length,1);assert.deepEqual(restored.calibrationProfiles,s.calibrationProfiles);assert.ok(!JSON.stringify(restored).includes('signalHistory'));assert.ok(packet.bytes.length<packet.rawBytes);
});
test('running native heat telemetry does not trigger a new full snapshot per sample or lap',()=>{const s=state(),heat=s.eventStore.events[0].practice[0];heat.status='running';heat.result={elapsedMs:1000,pilots:[],signalHistory:{}};const hash=workspaceHash(s);heat.result.elapsedMs=9000;heat.result.pilots.push({laps:[3000]});assert.equal(workspaceHash(s),hash);heat.status='complete';assert.notEqual(workspaceHash(s),hash);});
test('revision decisions detect conflicts and recover into a fresh browser without overwriting dirty data',()=>{
 const s=state(),info={board:'abc',revision:4,crc:17},base={...info,hash:workspaceHash(s)};assert.equal(syncDecision(info,base,s),'same');assert.equal(syncDecision({...info,revision:3},base,s),'conflict');s.pilots[0].name='Editado';assert.equal(syncDecision(info,base,s),'push');assert.equal(syncDecision({...info,revision:5},base,s),'conflict');assert.equal(syncDecision({...info,revision:5},base,state()),'pull');assert.equal(syncDecision(info,null,s),'conflict');const empty=state();empty.eventStore.events=[];empty.history=[];empty.calibrationProfiles.entries={};assert.equal(syncDecision(info,null,empty),'pull');assert.equal(syncDecision({...info,revision:0},null,s),'push');
});
function device(chunk){const commands=[];let info={schema:1,board:'abc',revision:0,length:0,crc:0,capacity:524224,partition:1048576,used:0,fault:false,...(chunk?{chunk}:{})},stored,upload;return {commands,async command(text,match){commands.push(text);let response='LT OK';const p=text.split(' ');if(text==='LT STORE INFO')response='LT STORE '+JSON.stringify(info);else if(p[2]==='BEGIN'){if(+p[3]!==info.revision)throw Error('LT ERR store_conflict');upload=new Uint8Array(+p[4]);}else if(p[2]==='PUT')upload.set(Uint8Array.from(p[4].match(/../g),h=>parseInt(h,16)),+p[3]);else if(text==='LT STORE COMMIT'){stored=upload;info={...info,revision:info.revision+1,length:stored.length,crc:crc32(stored)};response='LT STORE '+JSON.stringify(info);}else if(p[2]==='GET'){const hex=Array.from(stored.subarray(+p[4],+p[4]+ +p[5]),b=>b.toString(16).padStart(2,'0')).join('');response=`LT DATA ${p[3]} ${p[4]} ${hex}`;}if(match)assert.ok(match(response));return response;}};}
test('USB snapshot protocol transfers bounded chunks, verifies commits and round trips all event data',async()=>{const store=new BoardStore(device());await store.refresh();const s=state(),token=await store.write(s);assert.equal(token.revision,1);assert.equal(token.hash,workspaceHash(s));const recovered=await store.read();assert.deepEqual(recovered.state,workspaceSnapshot(s));await assert.rejects(store.write(s,0),/store_conflict/);});
test('damaged or invalid archives are rejected before applying event data',async()=>{await assert.rejects(decodeWorkspace(new Uint8Array([0,1,2])));const s=state();s.eventStore.events[0].practice[0].pilotIds=['unknown'];const packet=await encodeWorkspace(s);await assert.rejects(decodeWorkspace(packet.bytes),/dañado/);});

test('new firmware halves transfer round trips while old firmware retains 96-byte compatibility',async()=>{
 const counts=[];
 for(const chunk of [96,192]){
  const transport=device(chunk),store=new BoardStore(transport);await store.refresh();const value=state();await store.write(value);const puts=transport.commands.filter(c=>c.startsWith('LT STORE PUT'));
  assert.ok(puts.every(c=>c.split(' ')[4].length<=chunk*2));assert.ok(puts.every(c=>c.length<512));counts.push(puts.length);
  assert.deepEqual((await store.read()).state,workspaceSnapshot(value));
 }
 assert.equal(counts[1],Math.ceil(counts[0]/2));assert.equal(transferChunkSize({}),96);assert.equal(transferChunkSize({chunk:999}),96);assert.equal(transferChunkSize({chunk:-1}),96);
});

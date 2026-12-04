import test from 'node:test';
import assert from 'node:assert/strict';
import {createPortableBackup,readPortableBackup,backupSummary} from '../dist/portable-backup.mjs';
import {defaultPilots} from '../dist/race.mjs';
import {createEvent} from '../dist/event.mjs';
import {recommendedVideoOptions} from '../dist/vrx/video-preferences.cc3f983266b3b5f9.mjs';
function state(){
 const pilots=defaultPilots(),event=createEvent({name:'Marín · recuperación',practiceHeats:24,qualifyingHeats:60},pilots,pilots,'marin');
 const trace={schema:1,timing:'peak',intervalMs:10,series:[{pilotId:pilots[0].id,frequency:pilots[0].frequency,samples:[[0,10],[100,80],[200,25]]}]};
 event.practice[0].result={schema:1,pilots:[{id:pilots[0].id,laps:[12000]}],signalHistory:structuredClone(trace)};
 return {pilots,settings:{mode:'training',receiverGain:35,durationMs:120000,minLapMs:5000,startMode:'first-pass',voice:false},eventStore:{schema:1,activeId:event.id,events:[event]},calibrationProfiles:{schema:1,entries:{}},timerContext:{mode:'event',cursor:{eventId:'marin',heatId:event.practice[0].id}},deviceBinding:{session:1,boot:5},history:[{schema:1,source:'device',pilots:[],signalHistory:structuredClone(trace)}],signalArchive:{schema:1,limitBytes:0,maxSessions:10,entries:[]},language:'en',theme:'light',vrxOptions:recommendedVideoOptions(),boardBaseline:{revision:999},hardwareMode:true};
}
test('full backup retains every event, heat, time, raw signal, calibration, receiver gain and preference',async()=>{
 const s=state(),before=structuredClone(s),packet=await createPortableBackup(s),read=await readPortableBackup(JSON.stringify(packet));
 assert.deepEqual(s,before);for(const field of ['pilots','settings','eventStore','calibrationProfiles','timerContext','history','signalArchive','deviceBinding'])assert.deepEqual(read.data[field],s[field],field);
 assert.deepEqual(read.data.preferences,{language:'en',theme:'light',vrx:s.vrxOptions});assert.equal(read.data.eventStore.events[0].practice.length,24);assert.equal(read.data.eventStore.events[0].qualifying.length,60);
 assert.equal(backupSummary(read).names[0],'Marín · recuperación');assert.equal(read.sha256.length,64);
});
test('files move configuration without transferring USB ownership, board revision baselines or browser identities',async()=>{
 const packet=await createPortableBackup(state());for(const key of ['boardBaseline','hardwareMode','usbReconnect','confirmedBoardState','savedSeq'])assert.equal(packet.data[key],undefined);
});
test('damage, single-event exports and unknown versions are rejected before restore',async()=>{
 const packet=await createPortableBackup(state());packet.data.pilots[0].name='Changed';await assert.rejects(readPortableBackup(JSON.stringify(packet)),/comprobación/);
 await assert.rejects(readPortableBackup('{broken'),/JSON/);await assert.rejects(readPortableBackup(JSON.stringify({schema:1,event:{}})),/completo/);
 const valid=await createPortableBackup(state());await assert.rejects(readPortableBackup(JSON.stringify({...valid,schema:2})),/completo/);
});
test('invalid pilot references and preferences cannot create a restorable backup',async()=>{
 const invalid=state();invalid.eventStore.events[0].practice[0].pilotIds=['missing'];await assert.rejects(createPortableBackup(invalid),/dañado/);
 const prefs=state();prefs.theme='invalid';await assert.rejects(createPortableBackup(prefs),/Preferencias/);
});

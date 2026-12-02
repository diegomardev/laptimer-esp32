import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPilots,Race } from '../dist/race.mjs';
import { DEFAULT_THRESHOLDS,readProfiles,withCalibration,saveCalibration,SignalGate,simulationLevels,simulatedPilotLevel } from '../dist/calibration.mjs';
test('threshold profiles are isolated by pilot and frequency and preserve prior values',()=>{
 const p=defaultPilots(),base=readProfiles(null),result=saveCalibration(base,p,p,[{...p[0],enter:60,exit:35}],'2026-12-02T10:00:00Z');
 assert.equal(Object.keys(base.entries).length,0);assert.equal(withCalibration(p[0],result.profiles).enter,60);assert.equal(withCalibration({...p[1],frequency:p[0].frequency},result.profiles).enter,72);
 assert.deepEqual(withCalibration({...result.pilots[0],frequency:5732},result.profiles).enter,DEFAULT_THRESHOLDS.enter);
 assert.equal(withCalibration({...result.pilots[0],frequency:5658},readProfiles(JSON.parse(JSON.stringify(result.profiles)))).exit,35);
});
test('invalid, duplicated or stale calibration edits cannot partially modify profiles',()=>{
 const p=defaultPilots(),profiles=readProfiles(null);
 for(const draft of [[{...p[0],enter:20,exit:30}],[{...p[0],enter:101}],[{...p[0],exit:NaN}],[p[0],p[0]],[{...p[0],frequency:5700}],[{...p[0],id:'unknown'}]])assert.throws(()=>saveCalibration(profiles,p,p,draft));
 assert.deepEqual(profiles,readProfiles(null));
 const loaded=readProfiles({schema:1,entries:{bad:{pilotId:'p1',frequency:5658,enter:10,exit:80}}});assert.deepEqual(loaded.entries,{});
});
test('saving current thresholds keeps finished lap snapshots unchanged',()=>{
 const p=defaultPilots(),r=new Race(p,{startMode:'tone'});r.start(0);r.pass('p1',6000);r.stop(7000);const snapshot=r.snapshot();
 const saved=saveCalibration(readProfiles(null),p,r.pilots,[{...r.pilots[0],enter:55,exit:30}]);assert.equal(snapshot.pilots[0].enter,72);assert.deepEqual(snapshot.pilots[0].laps,[6000]);assert.equal(new Race(saved.pilots).pilots[0].enter,55);
});
test('a gate counts once per entry and only rearms at or below exit',()=>{
 const gate=new SignalGate({enter:70,exit:40}),crossings=[20,70,90,75,60,41,70,40,69,70].filter(v=>gate.sample(v));assert.equal(crossings.length,2);
 assert.equal(gate.sample(NaN),false);assert.throws(()=>new SignalGate({enter:20,exit:20}));
});
test('a weak synthetic transmitter becomes detectable after calibration',()=>{
 const p=defaultPilots().find(p=>simulationLevels(p).peak<72),shape=simulationLevels(p);assert.ok(p);
 const original=new SignalGate(p);assert.equal([shape.floor,shape.peak,shape.floor].filter(v=>original.sample(v)).length,0);
 const calibrated=new SignalGate({enter:shape.peak-5,exit:shape.floor+5});assert.equal([shape.floor,shape.peak,shape.floor,shape.peak,shape.floor].filter(v=>calibrated.sample(v)).length,2);
});
test('too-low exit prevents repeated detections while the carrier remains above it',()=>{
 const gate=new SignalGate({enter:60,exit:5});assert.equal([20,80,20,80,20].filter(v=>gate.sample(v)).length,1);
});
test('synthetic per-pilot levels are repeatable and finite across time',()=>{
 for(const p of defaultPilots()){assert.deepEqual(simulationLevels(p),simulationLevels({...p,name:'Renamed'}));for(const distance of [-20000,-500,0,500,20000]){const v=simulatedPilotLevel(p,distance,2000);assert.ok(Number.isFinite(v)&&v>=0&&v<=100);}}
});

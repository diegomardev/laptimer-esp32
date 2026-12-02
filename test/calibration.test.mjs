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
test('successive simulated passes vary height and width while remaining repeatable',()=>{
 for(const p of defaultPilots()){
  const passes=Array.from({length:6},(_,cycle)=>Array.from({length:61},(_,i)=>simulatedPilotLevel(p,(i-30)*100,3000+(i-30)*100,cycle)));
  assert.ok(new Set(passes.map(a=>Math.round(Math.max(...a)))).size>=4);
  assert.ok(new Set(passes.map(a=>a.filter(v=>v>simulationLevels(p).floor+15).length)).size>=3);
  assert.deepEqual(passes[2],Array.from({length:61},(_,i)=>simulatedPilotLevel(p,(i-30)*100,3000+(i-30)*100,2)));
 }
});
test('peak timing confirms at exit, keeps the first highest sample and flushes open passages',async()=>{
 const {SignalPeakGate}=await import('../dist/calibration.mjs'),g=new SignalPeakGate({enter:70,exit:40});
 assert.equal(g.sample(20,0),null);assert.equal(g.sample(75,100),null);assert.equal(g.sample(90,200),null);assert.equal(g.sample(90,300),null);assert.equal(g.sample(65,400),null);assert.equal(g.sample(40,500),200);assert.equal(g.flush(),null);
 g.sample(80,600);assert.equal(g.flush(),600);assert.equal(g.flush(),null);
});
test('open peaks order each pilot’s passes without blocking other pilots',async()=>{
 const {PeakPassQueue}=await import('../dist/calibration.mjs'),p=defaultPilots().slice(0,2),q=new PeakPassQueue(p);
 q.sample(p[0].id,80,100);q.sample(p[1].id,90,110);q.manual(p[0].id,150);q.sample(p[1].id,20,180);assert.deepEqual(q.drain().map(p=>[p.at,p.source]),[[110,'simulation']]);
 q.sample(p[0].id,20,200);assert.deepEqual(q.drain().map(p=>[p.at,p.source]),[[100,'simulation'],[150,'manual']]);
 q.sample(p[0].id,90,300);q.manual(p[0].id,300);assert.deepEqual(q.drain(),[]);assert.deepEqual(q.drain(true).map(p=>[p.at,p.source]),[[300,'simulation'],[300,'manual']]);
});

test('live thresholds keep an open peak and queued manual passes without adding a crossing',async()=>{
 const {PeakPassQueue,applyLiveThresholds}=await import('../dist/calibration.mjs'),r=new Race(defaultPilots(),{startMode:'tone',minLapMs:0});r.start(0);
 r.signalHistory={schema:1,timing:'peak',intervalMs:100,series:r.pilots.map(p=>({pilotId:p.id,frequency:p.frequency,samples:[[0,20],[100,80]]}))};const q=new PeakPassQueue(r.pilots),p=r.pilots[0];q.sample(p.id,80,100);q.manual(p.id,150);
 const events=JSON.stringify(r.events);applyLiveThresholds(r,q,p.id,{enter:65,exit:35},200);assert.equal(JSON.stringify(r.events),events);assert.equal(q.gates.get(p.id).peak.at,100);assert.equal(q.pending.length,1);assert.deepEqual(q.drain(),[]);
 applyLiveThresholds(r,q,p.id,{enter:64,exit:34},200);assert.equal(r.signalHistory.series[0].thresholdChanges.length,1);assert.equal(r.signalHistory.series[0].initialThresholds.enter,72);
 q.sample(p.id,20,200);assert.deepEqual(q.drain().map(p=>[p.at,p.source]),[[100,'simulation'],[150,'manual']]);assert.equal(r.pilots[1].enter,72);
 const before=JSON.stringify(r.snapshot(200));assert.throws(()=>applyLiveThresholds(r,q,p.id,{enter:20,exit:30},300));assert.throws(()=>applyLiveThresholds(r,q,p.id,{enter:60,exit:30},100));assert.equal(JSON.stringify(r.snapshot(200)),before);
 r.stop(300);assert.throws(()=>applyLiveThresholds(r,q,p.id,{enter:60,exit:30},400));
});
test('recovering live threshold changes replays each interval with its original settings',async()=>{
 const {PeakPassQueue,applyLiveThresholds}=await import('../dist/calibration.mjs'),{recalculateSignal}=await import('../dist/signal-review.mjs');
 const r=new Race(defaultPilots().map(p=>({...p,enter:90,exit:50})),{startMode:'tone',minLapMs:0});r.start(0);r.signalHistory={schema:1,timing:'peak',intervalMs:100,series:r.pilots.map(p=>({pilotId:p.id,frequency:p.frequency,initialThresholds:{enter:p.enter,exit:p.exit},samples:[]}))};const q=new PeakPassQueue(r.pilots),id=r.pilots[0].id,levels=[20,80,20,95,100,60,20,80,20,20];
 for(let i=0;i<levels.length;i++){
  const at=i*100;if(i===5)applyLiveThresholds(r,q,id,{enter:60,exit:40},at);
  for(const [j,p]of r.pilots.entries()){const level=j===0?levels[i]:20;r.signalHistory.series[j].samples.push([at,level]);q.sample(p.id,level,at);}if(i===4)q.manual(id,450);
  for(const pass of q.drain())r.pass(pass.pilotId,pass.at,pass.source);
 }
 for(const pass of q.drain(true))r.pass(pass.pilotId,pass.at,pass.source);r.stop(900);const saved=JSON.parse(JSON.stringify(r.snapshot())),recovered=recalculateSignal(saved,saved.pilots,{useLiveThresholds:true});
 assert.deepEqual(recovered.events,saved.events);assert.deepEqual(recovered.pilots.map(p=>p.laps),saved.pilots.map(p=>p.laps));assert.deepEqual(saved.events.map(e=>e.at),[400,450,700]);assert.ok(recalculateSignal(saved,saved.pilots).events.some(e=>e.at===100));
});

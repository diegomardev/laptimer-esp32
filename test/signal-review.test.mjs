import test from 'node:test';
import assert from 'node:assert/strict';
import { Race,defaultPilots } from '../dist/race.mjs';
import { signalHistoryAvailable,recalculateSignal,correctedSnapshot,originalSnapshot,heatReviewWritable,applyHeatReview } from '../dist/signal-review.mjs';
const fixture=(rules={})=>{
 const p=defaultPilots()[0],race=new Race([p],{startMode:'tone',minLapMs:0,mode:'race',durationMs:5000,...rules});race.start(0);race.pass(p.id,3000,'simulation');race.stop(5000,'time');
 const result=race.snapshot();result.sessionId='session';result.signalHistory={schema:1,source:'simulation',intervalMs:100,series:[{pilotId:p.id,frequency:p.frequency,samples:Array.from({length:50},(_,i)=>[i*100,i>=10&&i<=12?60:i>=30&&i<=32?80:20])}]};return result;
};
test('full saved waveform replays identical laps with unchanged thresholds',()=>{const s=fixture();assert.equal(signalHistoryAvailable(s),true);const r=recalculateSignal(s,s.pilots);assert.deepEqual(r.pilots[0].laps,s.pilots[0].laps);assert.deepEqual(r.events,s.events);});
test('lower threshold recovers a weak missed crossing and recalculates the flown heat',()=>{const s=fixture(),r=recalculateSignal(s,[{...s.pilots[0],enter:50,exit:30}]);assert.deepEqual(r.pilots[0].laps,[1000,2000]);assert.deepEqual(s.pilots[0].laps,[3000]);assert.equal(r.elapsedMs,5000);});
test('replay keeps manual passes, first-pass start rules and minimum lap rejection',()=>{
 const s=fixture();s.events.push({pilotId:'p1',at:2000,source:'manual',accepted:true,seq:2});const r=recalculateSignal(s,[{...s.pilots[0],enter:50,exit:30}]);assert.deepEqual(r.pilots[0].laps,[1000,1000,1000]);assert.equal(r.events.filter(e=>e.source==='manual').length,1);
 const first=fixture({startMode:'first-pass'});assert.deepEqual(recalculateSignal(first,[{...first.pilots[0],enter:50,exit:30}]).pilots[0].laps,[2000]);
 const minimum=fixture({minLapMs:1500});assert.deepEqual(recalculateSignal(minimum,[{...minimum.pilots[0],enter:50,exit:30}]).pilots[0].laps,[3000]);
});
test('missing, gapped or truncated histories cannot fabricate an editable waveform',()=>{
 for(const transform of [s=>delete s.signalHistory,s=>s.signalHistory.series[0].samples.splice(5,5),s=>s.signalHistory.series[0].samples.splice(20),s=>s.signalHistory.series[0].samples[0][1]=NaN]){const s=fixture();transform(s);assert.equal(signalHistoryAvailable(s),false);assert.throws(()=>recalculateSignal(s,s.pilots));}
});
test('corrections retain original result, complete signal and flat audit history',()=>{
 const s=fixture(),r=correctedSnapshot(s,[{...s.pilots[0],enter:50,exit:30}]);assert.equal(r.reviewVersion,1);assert.deepEqual(r.corrections[0].previous.pilots[0].laps,[3000]);assert.equal(r.corrections[0].previous.signalHistory,undefined);assert.equal(r.signalHistory,s.signalHistory);
 const restored=originalSnapshot(r);assert.deepEqual(restored.pilots[0].laps,[3000]);assert.equal(restored.corrections.length,2);assert.equal(restored.reviewVersion,2);assert.throws(()=>correctedSnapshot(r,r.pilots,0));
});
test('closed qualifying and older final rounds cannot change bracket results',()=>{
 const heat={id:'h',phase:'qualifying',status:'complete',result:fixture()},event={finals:[]};assert.equal(heatReviewWritable(event,heat),true);applyHeatReview(event,heat,[{...heat.result.pilots[0],enter:50,exit:30}],0);assert.equal(heat.result.pilots[0].laps.length,2);
 event.finals=[{heats:[]}];assert.equal(heatReviewWritable(event,heat),false);assert.throws(()=>applyHeatReview(event,heat,heat.result.pilots,1));
 heat.phase='finals';heat.advancers=['p1'];event.finals=[{heats:[heat]}];event.champion='p1';applyHeatReview(event,heat,[{...heat.result.pilots[0],enter:72,exit:56}],1);assert.equal(heat.advancers,undefined);assert.equal(event.champion,undefined);
 event.finals.push({heats:[]});assert.equal(heatReviewWritable(event,heat),false);
});
test('recovery retains the waveform independently of later edits to a checkpoint',()=>{const s=fixture(),r=Race.fromCheckpoint(s);s.signalHistory.series[0].samples[0][1]=99;assert.equal(r.snapshot().signalHistory.series[0].samples[0][1],20);assert.equal(r.reason,'interrupted');});

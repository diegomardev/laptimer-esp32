import test from 'node:test';
import assert from 'node:assert/strict';
import { Race,defaultPilots } from '../dist/race.mjs';
import { signalHistoryAvailable,recalculateSignal,correctedSnapshot,originalSnapshot,heatReviewWritable,applyHeatReview } from '../dist/signal-review.mjs';
const fixture=(rules={})=>{
 const p=defaultPilots()[0],race=new Race([p],{startMode:'tone',minLapMs:0,mode:'race',durationMs:5000,...rules});race.start(0);race.pass(p.id,3000,'simulation');race.stop(5000,'time');
 const result=race.snapshot();result.sessionId='session';result.signalHistory={schema:1,source:'simulation',timing:'peak',intervalMs:100,series:[{pilotId:p.id,frequency:p.frequency,samples:Array.from({length:50},(_,i)=>[i*100,i>=10&&i<=12?60:i>=30&&i<=32?80:20])}]};return result;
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
 const s=fixture(),r=correctedSnapshot(s,[{...s.pilots[0],enter:50,exit:30}]);assert.equal(r.reviewVersion,1);assert.deepEqual(r.corrections[0].previous.pilots[0].laps,[3000]);assert.equal(r.corrections[0].previous.signalHistory,undefined);assert.deepEqual(r.signalHistory,s.signalHistory);
 const restored=originalSnapshot(r);assert.deepEqual(restored.pilots[0].laps,[3000]);assert.equal(restored.corrections.length,2);assert.equal(restored.reviewVersion,2);assert.throws(()=>correctedSnapshot(r,r.pilots,0));
});
test('closed qualifying and older final rounds cannot change bracket results',()=>{
 const heat={id:'h',phase:'qualifying',status:'complete',pilotIds:['p1'],result:fixture()},event={finals:[]};assert.equal(heatReviewWritable(event,heat),true);applyHeatReview(event,heat,[{...heat.result.pilots[0],enter:50,exit:30}],0);assert.equal(heat.result.pilots[0].laps.length,2);
 event.finals=[{heats:[]}];assert.equal(heatReviewWritable(event,heat),false);assert.throws(()=>applyHeatReview(event,heat,heat.result.pilots,1));
 heat.phase='finals';heat.advancers=['p1'];event.finals=[{heats:[heat]}];event.champion='p1';applyHeatReview(event,heat,[{...heat.result.pilots[0],enter:72,exit:56}],1);assert.deepEqual(heat.advancers,['p1']);assert.equal(event.champion,'p1');
 event.finals.push({heats:[]});assert.equal(heatReviewWritable(event,heat),false);
});
test('recovery retains the waveform independently of later edits to a checkpoint',()=>{const s=fixture(),r=Race.fromCheckpoint(s);s.signalHistory.series[0].samples[0][1]=99;assert.equal(r.snapshot().signalHistory.series[0].samples[0][1],20);assert.equal(r.reason,'interrupted');});
test('automatic thresholds recover distinct weak peaks without following one strong outlier',async()=>{
 const {suggestThresholds}=await import('../dist/signal-review.mjs'),s=fixture(),before=structuredClone(s);
 const proposal=suggestThresholds(s.signalHistory.series[0].samples);
 assert.ok(proposal.enter>20&&proposal.enter<60);assert.ok(proposal.exit>20&&proposal.exit<proposal.enter);
 assert.deepEqual(recalculateSignal(s,[{...s.pilots[0],...proposal}]).pilots[0].laps,[1000,2000]);assert.deepEqual(s,before);
});
test('automatic thresholds abstain on flat signal, background noise and isolated spikes',async()=>{
 const {suggestThresholds}=await import('../dist/signal-review.mjs');
 for(const value of [i=>20,i=>20+(i%5),i=>i===20?100:20,i=>80])assert.equal(suggestThresholds(Array.from({length:100},(_,i)=>[i*100,value(i)])),null);
 assert.equal(suggestThresholds([[0,20],[100,NaN]]),null);
});
test('automatic thresholds adapt to individual signal floors and bounded high peaks',async()=>{
 const {suggestThresholds}=await import('../dist/signal-review.mjs');
 for(const [floor,peak]of [[4,30],[20,65],[68,100]]){const samples=Array.from({length:100},(_,i)=>[i*100,(i>=20&&i<=24)||(i>=60&&i<=64)?peak:floor]),p=suggestThresholds(samples);assert.ok(p.exit>floor&&p.enter<peak&&p.enter>p.exit&&p.enter<=100&&p.exit>=0);}
});
test('changing thresholds around the same peaks preserves their timestamps',()=>{
 const s=fixture();s.signalHistory.series[0].samples.forEach(sample=>{if(sample[0]===1000)sample[1]=55;if(sample[0]===1100)sample[1]=95;if(sample[0]===1200)sample[1]=65;if(sample[0]===3000)sample[1]=60;if(sample[0]===3100)sample[1]=90;if(sample[0]===3200)sample[1]=70;});
 const low=recalculateSignal(s,[{...s.pilots[0],enter:50,exit:30}]),high=recalculateSignal(s,[{...s.pilots[0],enter:80,exit:45}]);
 assert.deepEqual(low.events.map(e=>e.at),[1100,3100]);assert.deepEqual(low.events,high.events);assert.deepEqual(low.pilots[0].laps,[1100,2000]);
});
test('live queued peak timing and retrospective replay agree including a manual pass during a crossing',async()=>{
 const {PeakPassQueue}=await import('../dist/calibration.mjs'),s=fixture(),p={...s.pilots[0],enter:50,exit:30},r=new Race([p],s.rules),q=new PeakPassQueue([p]);r.start(0);
 const samples=s.signalHistory.series[0].samples;samples.find(s=>s[0]===1100)[1]=90;
 for(const [at,value]of samples){q.sample(p.id,value,at);if(at===1100)q.manual(p.id,at);for(const pass of q.drain())r.pass(pass.pilotId,pass.at,pass.source);}
 for(const pass of q.drain(true))r.pass(pass.pilotId,pass.at,pass.source);r.stop(5000);
 s.events=[{pilotId:p.id,at:1100,source:'manual'}];const replay=recalculateSignal(s,[p]);assert.deepEqual(replay.events,r.events);assert.deepEqual(replay.pilots[0].laps,r.pilots[0].laps);
});
test('open crossing at heat end and checkpointed manual passes remain reviewable',()=>{
 const s=fixture();for(const sample of s.signalHistory.series[0].samples)if(sample[0]>=4700)sample[1]=sample[0]===4800?100:75;
 s.pendingManual=[{pilotId:s.pilots[0].id,at:4850,source:'manual'}];const replay=recalculateSignal(s,s.pilots);
 assert.deepEqual(replay.events.map(e=>e.at),[3000,4800,4850]);assert.deepEqual(replay.pendingManual,[]);assert.equal(replay.signalHistory.timing,'peak');
});
function twoPilots(){
 const s=fixture(),second={...defaultPilots()[1],laps:[2990],anchor:null,passes:1};s.pilots.push(second);s.events.push({seq:2,pilotId:second.id,at:2990,source:'simulation',lapMs:2990,accepted:true});
 s.signalHistory.timing='entry';s.signalHistory.series.push({...structuredClone(s.signalHistory.series[0]),pilotId:second.id,frequency:second.frequency});return s;
}
test('applying one pilot preserves every other pilot’s stored times and timing method',async()=>{
 const {correctedPilotSnapshot,pilotUsesPeakTiming}=await import('../dist/signal-review.mjs'),s=twoPilots(),second=structuredClone(s.pilots[1]),r=correctedPilotSnapshot(s,{...s.pilots[0],enter:50,exit:30},s.pilots[0].id,0);
 assert.deepEqual(r.pilots[0].laps,[1000,2000]);assert.deepEqual(r.pilots[1],second);assert.equal(r.events.find(e=>e.pilotId===second.id).at,2990);assert.equal(pilotUsesPeakTiming(r,s.pilots[0].id),true);assert.equal(pilotUsesPeakTiming(r,second.id),false);assert.equal(r.corrections[0].pilotId,s.pilots[0].id);assert.deepEqual(s.pilots[0].laps,[3000]);
 assert.throws(()=>correctedPilotSnapshot(r,{...r.pilots[0],enter:60},r.pilots[0].id,0));
});
test('restoring one pilot retains corrections to the other pilot and a flat original audit',async()=>{
 const {correctedPilotSnapshot,originalPilotSnapshot,pilotCanRestore,pilotUsesPeakTiming}=await import('../dist/signal-review.mjs'),s=twoPilots(),a=s.pilots[0].id,b=s.pilots[1].id;
 const first=correctedPilotSnapshot(s,{...s.pilots[0],enter:50,exit:30},a),second=correctedPilotSnapshot(first,{...first.pilots[1],enter:50,exit:30},b),restored=originalPilotSnapshot(second,a,2);
 assert.deepEqual(restored.pilots[0],s.pilots[0]);assert.deepEqual(restored.pilots[1],second.pilots[1]);assert.equal(pilotUsesPeakTiming(restored,a),false);assert.equal(pilotUsesPeakTiming(restored,b),true);assert.equal(pilotCanRestore(restored,a),false);assert.equal(pilotCanRestore(restored,b),true);assert.equal(restored.corrections.length,3);assert.equal(restored.corrections[2].previous.corrections,undefined);
 assert.throws(()=>originalPilotSnapshot(restored,a,2));
});
test('pilot-only heat corrections obey closed phases and invalidate current final advancement',()=>{
 const s=twoPilots(),heat={id:'h',status:'complete',phase:'finals',pilotIds:s.pilots.map(p=>p.id),result:s,advancers:['p1']},event={finals:[{heats:[heat]}],champion:'p1'};
 applyHeatReview(event,heat,{...s.pilots[0],enter:50,exit:30},0,s.pilots[0].id);assert.deepEqual(heat.result.pilots[1],s.pilots[1]);assert.deepEqual(heat.advancers,['p1']);assert.equal(event.champion,'p1');
 event.finals.push({heats:[]});assert.throws(()=>applyHeatReview(event,heat,heat.result.pilots[0],1,s.pilots[0].id));
});
test('replaying a lap final retains the lap cap, finish timestamps and manual passes',()=>{
 const s=fixture({mode:'laps',targetLaps:1,startMode:'tone'}),r=recalculateSignal(s,[{...s.pilots[0],enter:50,exit:30}]);assert.deepEqual(r.pilots[0].laps,[1000]);assert.equal(r.pilots[0].finishedAt,1000);assert.equal(r.elapsedMs,5000);
});

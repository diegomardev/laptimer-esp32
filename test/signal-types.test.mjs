import test from 'node:test';
import assert from 'node:assert/strict';
import {spectrumMosaic,detectSpectrumSignals,estimateSignalType,SignalClassifier} from '../dist/signal-types.mjs';
import {PanoramaFeed} from '../dist/panorama-feed.mjs';
import {simulatedSpectrum} from '../dist/analyzer.mjs';
const frame=(center=5806,width=27,{start=5766,end=5846,noise=-90,power=-50,seq=1}={})=>{
 const step=.125,db=Float32Array.from({length:Math.round((end-start)/step)+1},(_,i)=>Math.abs(start+i*step-center)<width/2?power+.7*Math.sin(i*.7):noise+.6*Math.cos(i*.73));
 return {seq,loKhz:(start+end)/2*1000,startOffHz:(start-(start+end)/2)*1e6,binHz:step*1e6,db};
};
function store(frames,floors=-90){return {segments:new Map(frames.map(f=>[f.loKhz,{latest:f}])),floorByLo:new Map(frames.map(f=>[f.loKhz,floors]))};}
test('measures a continuous OFDM-like block once and labels only compatibility with HDZero',()=>{
 const m=spectrumMosaic(store([frame()])),s=detectSpectrumSignals(m);assert.equal(s.length,1);assert.ok(Math.abs(s[0].centerMhz-5806)<.2);assert.ok(Math.abs(s[0].widthMhz-27)<.5);
 const type=estimateSignalType({...s[0],observations:Array(10).fill(true)});assert.equal(type.kind,'hdzero');assert.equal(type.mode,'wide');assert.equal(type.confidence,'medium');assert.ok(!('protocolConfirmed' in type));
 const narrow=detectSpectrumSignals(spectrumMosaic(store([frame(5806,17)])))[0];assert.equal(estimateSignalType(narrow).mode,'narrow');
});
test('bursty flat signals remain DJI/WiFi ambiguous, even on an HDZero frequency',()=>{
 const s=detectSpectrumSignals(spectrumMosaic(store([frame(5806,18)])))[0];const type=estimateSignalType({...s,observations:[true,true,false,true,false,true]});assert.equal(type.kind,'burst');assert.equal(type.confidence,'low');assert.notEqual(type.kind,'dji');
 const off=detectSpectrumSignals(spectrumMosaic(store([frame(5790,20)])))[0];assert.equal(estimateSignalType(off).kind,'digital');
});
test('clipped bands, missing coverage, and overlapping LO windows cannot invent a complete signal',()=>{
 const left=frame(5806,27,{start:5770,end:5810}),right=frame(5806,27,{start:5800,end:5840});
 const joined=detectSpectrumSignals(spectrumMosaic(store([left,right])));assert.equal(joined.length,1);assert.ok(!joined[0].clipped);assert.equal(estimateSignalType(joined[0]).kind,'hdzero');
 const cut=detectSpectrumSignals(spectrumMosaic(store([left])));assert.equal(cut.length,1);assert.ok(cut[0].clipped);assert.equal(estimateSignalType(cut[0]).kind,'unknown');
 const gap=detectSpectrumSignals(spectrumMosaic(store([left,frame(5806,27,{start:5815,end:5840})])));assert.equal(gap.length,2);assert.ok(gap.every(s=>s.clipped));
});
test('noise does not become an emitter and a narrow spur is not labelled as video',()=>{
 const noise=frame(5806,0);assert.deepEqual(detectSpectrumSignals(spectrumMosaic(store([noise]))),[]);
 const spur=detectSpectrumSignals(spectrumMosaic(store([frame(5806,1)])));assert.equal(spur.length,1);assert.equal(estimateSignalType(spur[0]).kind,'narrow');
 assert.equal(spectrumMosaic(store([{...noise,binHz:0}])),null);
});
test('tracks distinct fresh observations, preserves bursts briefly, then expires and clears them',()=>{
 const classifier=new SignalClassifier();let f=frame(),s=store([f]);
 let signals=classifier.update(s,0);assert.equal(signals.length,1);const id=signals[0].id;
 classifier.update(s,500);assert.equal(classifier.tracks[0].observations.length,1);
 for(let i=1;i<8;i++){f=frame(5806,27,{seq:i+1});if(i===2||i===4)f=frame(5806,0,{seq:i+1});s=store([f]);signals=classifier.update(s,i*500);}
 assert.equal(signals[0].id,id);assert.equal(signals[0].kind,'burst');
 const silent=store([frame(5806,0,{seq:20})]);assert.deepEqual(classifier.update(silent,10000),[]);classifier.reset();assert.equal(classifier.tracks.length,0);
});
test('demo analysis independently finds FM-like, HDZero-compatible and bursty digital spectra',()=>{
 const feed=new PanoramaFeed(),classifier=new SignalClassifier();let signals;
 for(let t=0;t<=10000;t+=250){feed.ingest(simulatedSpectrum(t));signals=classifier.update(feed,t);}
 assert.ok(signals.some(s=>s.kind==='analog'));assert.ok(signals.some(s=>s.kind==='hdzero'));assert.ok(signals.some(s=>s.kind==='burst'));assert.equal(signals.length,3);
});

test('ADC saturation cannot turn a clipped FM spectrum into an HDZero identification',()=>{
 const s=detectSpectrumSignals(spectrumMosaic(store([{...frame(),saturated:10}])))[0];assert.equal(s.saturated,true);assert.equal(estimateSignalType(s).kind,'unknown');
});

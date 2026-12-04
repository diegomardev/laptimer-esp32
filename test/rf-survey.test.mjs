import test from 'node:test';
import assert from 'node:assert/strict';
import {RfSurvey,capturePages,ELRS_CENTERS,sampledChannels,windowStats} from '../dist/rf-survey.mjs';
import {mixedRecommendations,interferenceWarnings} from '../dist/rf-coexistence.mjs';
import {PanoramaFeed} from '../dist/panorama-feed.mjs';
import {simulatedSpectrum24} from '../dist/analyzer.mjs';
import {spectrumMosaic} from '../dist/signal-types.mjs';
import {BANDS} from '../dist/bands.mjs';
import {UsbDevice} from '../dist/usb-device.mjs';
import {RfView} from '../dist/rf-view.mjs';
test('capture pages cover every selected FPV window within the C5 flat passband',()=>{
 for(const band of ['all',...BANDS.map(b=>b.code)]){
  const pages=capturePages(band,BANDS);assert.ok(pages.every(p=>p.length>0&&p.length<=8));const los=pages.flat().map(c=>c.frequency-8);assert.ok(pages.flat().every(c=>c.frequency>=5345&&c.frequency<=5945));
  const freqs=(band==='all'?BANDS:BANDS.filter(b=>b.code===band)).flatMap(b=>b.frequencies);
  for(const f of freqs)for(let mhz=f-10;mhz<=f+10;mhz+=.5)assert.ok(los.some(lo=>Math.abs(lo-mhz)<=24),`${band}: missing ${mhz}`);
 }
 assert.deepEqual(capturePages('24',BANDS),[[{name:'ISM',frequency:2400}]]);assert.ok(capturePages('all',BANDS).length>1);
});
test('native rolloff is excluded; unmeasured channels never become clean recommendations',()=>{
 const store=new PanoramaFeed();store.deviceMode=true;const db=Float32Array.from({length:256},()=>-90);db[1]=-30;
 store.ingestDevice({loKhz:5806000,startOffHz:-40000000,binHz:312500,seq:1,db});const mosaic=spectrumMosaic(store);
 assert.ok(mosaic.start>=5782);assert.ok(mosaic.start+(mosaic.db.length-1)*mosaic.step<=5830.1);assert.equal(windowStats(mosaic,5750,20).coverage,0);
 const rows=sampledChannels(mosaic,BANDS,'R');assert.deepEqual(rows.map(r=>r.name),['R5']);assert.ok(rows[0].excessDb<1);
});
test('2.4 GHz survey measures all 80 FHSS locations, retains broad WiFi evidence and expires it',()=>{
 assert.equal(ELRS_CENTERS.length,80);assert.equal(ELRS_CENTERS[0],2400.4);assert.equal(ELRS_CENTERS.at(-1),2479.4);
 const feed=new PanoramaFeed(),survey=new RfSurvey();feed.configure([2400,2483.5],[{name:'ISM',frequency:2440}]);let result;
 for(let t=0;t<5000;t+=100){feed.ingest(simulatedSpectrum24(t));survey.ingest(feed,t);result=survey.update(feed,'24',[],t);}
 assert.equal(result.measured,80);assert.ok(result.wifi.some(w=>w.channel===6));assert.ok(result.busy>0);assert.ok(result.quiet>0);assert.ok(result.hops.every(h=>h.activity>=0&&h.activity<=1));
 const prior=survey.history.values().next().value.frames.length;survey.ingest(feed,5000);assert.equal(survey.history.values().next().value.frames.length,prior);assert.equal(prior,32);
 for(let t=5000;t<=6500;t+=100){const f=simulatedSpectrum24(t);f.values.fill(-92);feed.ingest(f);survey.ingest(feed,t);result=survey.update(feed,'24',[],t);}
 assert.ok(result.wifi.some(w=>w.channel===6));
 const f=simulatedSpectrum24(307000);f.values.fill(-92);feed.ingest(f);survey.ingest(feed,307000);result=survey.update(feed,'24',[],307000);assert.equal(result.wifi.length,0);
 survey.reset();assert.equal(survey.history.size,0);assert.equal(survey.wifi.size,0);
});
test('continuous known video does not become a WiFi channel and gaps are not included in activity',()=>{
 const feed=new PanoramaFeed(),survey=new RfSurvey();feed.configure([5700,5900],[]);
 const f={seq:1,minMhz:5700,stepMhz:.125,noiseDbfs:-90,values:Array.from({length:1601},(_,i)=>Math.abs(5700+i*.125-5806)<13.5?-50:-90)};feed.ingest(f);survey.ingest(feed,0);
 const result=survey.update(feed,'R',[{kind:'hdzero',present:true,centerMhz:5806}],0);assert.ok(!result.wifi.some(w=>Math.abs(w.frequency-5806)<18));
 const m={start:2400,step:1,db:Float32Array.from([-90,NaN,-50]),floor:Float32Array.from([-90,NaN,-90])};const stats=windowStats(m,2401,3);assert.ok(stats.coverage<.7);assert.equal(stats.activity,.5);
});
test('mixed advice respects pinned channels, digital width and predicts analog IM3 separately',()=>{
 const rows=[5658,5695,5732,5769,5806,5843,5880,5917].map((frequency,i)=>({name:`R${i+1}`,frequency,band:'R',channel:i+1,excessDb:0,activity:0}));
 const slots=[{frequency:5732,system:'hdzero',pinned:true},{frequency:5806,system:'analog'},{frequency:5880,system:'hdzeroNarrow'}];
 const picks=mixedRecommendations(rows,slots,37);assert.equal(picks.length,3);assert.equal(picks[0].frequency,5732);assert.ok(picks.every((p,i)=>picks.every((v,j)=>i===j||Math.abs(p.frequency-v.frequency)>=37)));
 assert.deepEqual(mixedRecommendations(rows,[{frequency:5500,system:'analog',pinned:true}],37),[]);
 const warning=interferenceWarnings([5658,5732,5806].map(frequency=>({frequency,system:'analog'})));assert.ok(warning.some(w=>w.kind==='im3'&&w.frequency===5806));
 assert.ok(interferenceWarnings([{frequency:5800,system:'hdzero'},{frequency:5820,system:'digital'}]).some(w=>w.kind==='overlap'));
 assert.equal(interferenceWarnings([5658,5732,5806].map(frequency=>({frequency,system:'hdzero'}))).length,0);
});
test('analyzer config uses native ISM scan without writing race, gain or event data; cancellation cannot restart it',async()=>{
 const sent=[],device=new UsbDevice();device.refresh=async()=>({running:false});device.command=async c=>{sent.push(c);return 'OK';};
 assert.equal(await device.configureAnalyzer([{frequency:2400}],{band:'24'}),true);assert.ok(sent.includes('CHANNELS ISM=2400'));assert.ok(sent.includes('MODE SINGLE'));assert.ok(sent.includes('SCAN START'));assert.equal(device.analyzerBand,'24');assert.deepEqual(device.channels,[]);
 assert.ok(sent.every(c=>!c.startsWith('LT ')&&!c.includes('SAVE')&&!c.startsWith('GAIN')));
 sent.length=0;let valid=true;device.command=async c=>{sent.push(c);if(c==='MODE SINGLE')valid=false;};assert.equal(await device.configureAnalyzer([{frequency:5658}],{valid:()=>valid}),false);assert.ok(!sent.includes('SCAN START'));
 device.refresh=async()=>({running:true});sent.length=0;await assert.rejects(device.configureAnalyzer([{frequency:5658}]),/curso/);assert.equal(sent.length,0);
});
test('race pause cancels later scan pages and capture quality uses fresh LO metrics, not unrelated counters',async()=>{
 const view=Object.create(RfView.prototype);let calls=0;
 Object.assign(view,{running:true,scanGeneration:3,deviceMode:true,render:()=>{},root:{querySelector:()=>({})},onDeviceScan:()=>calls++});view.pauseForRace();await view.scanPage(3);assert.equal(calls,0);
 view.running=true;view.metrics=new Map([[5806000,{seq:900,saturated:10,at:performance.now()}]]);let captured;view.store={ingestDevice:s=>captured=s,floorByLo:new Map(),segments:new Map()};view.root.hidden=true;view.sweeps=0;
 view.ingestDevice({seq:4,loKhz:5806000});assert.equal(captured.saturated,10);
});

test('wide video suggestions account for energy and coverage beyond the 20 MHz analog window',()=>{
 const rows=[{frequency:5800,excessDb:0,activity:0,widths:{hdzero:{coverage:1,meanDb:20,activity:1}}},{frequency:5880,excessDb:0,activity:0,widths:{hdzero:{coverage:.5,meanDb:0,activity:0}}}];
 assert.deepEqual(mixedRecommendations(rows,[{system:'hdzero'}],37),[]);
 assert.equal(mixedRecommendations(rows,[{system:'analog'}],37).length,1);
});

test('all 80 narrow FHSS windows remain fully covered at the real C5 312.5 kHz bin spacing',()=>{
 const store=new PanoramaFeed();store.deviceMode=true;
 for(const loKhz of [2420000,2460000])store.ingestDevice({loKhz,startOffHz:-39882813,binHz:312500,seq:loKhz,db:new Float32Array(256).fill(-90)});
 const survey=new RfSurvey();survey.ingest(store,0);const result=survey.update(store,'24',[],0);
 assert.equal(result.measured,80);assert.ok(result.hops.every(h=>h.coverage>.99&&h.state==='quiet'));
});

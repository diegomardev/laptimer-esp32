import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, defaultPilots, validatePilots, formatTime, raceCsv } from '../dist/race.mjs';
import { translate } from '../dist/i18n.mjs';
import { BANDS, selectionFor, selectBandChannel, channelLabel } from '../dist/bands.mjs';
import { simulatedSpectrum, analyzeChannels, recommendChannels } from '../dist/analyzer.mjs';

test('RF demo produces finite samples and ranks a strong carrier above empty spectrum',()=>{
  const frame=simulatedSpectrum(0);
  assert.equal(frame.source,'simulation');assert.equal(frame.values.length,5601);assert.equal(frame.stepMhz,.125);assert.ok(frame.values.every(Number.isFinite));
  const rows=analyzeChannels(frame,'R');assert.equal(rows.length,8);
  assert.ok(rows.find(p=>p.name==='R3').excessDb>rows.find(p=>p.name==='R1').excessDb+20);
  const picks=recommendChannels(rows,4,37);
  assert.equal(picks.length,4);assert.ok(picks.every(p=>p.excessDb<12));
  for(let i=1;i<picks.length;i++)assert.ok(picks[i].frequency-picks[i-1].frequency>=37);
});
test('channel energy is averaged as power and requires full window coverage',()=>{
  assert.deepEqual(analyzeChannels(null),[]);
  const flat={minMhz:5300,stepMhz:1,noiseDbfs:-90,values:Array(701).fill(-90)};
  assert.ok(analyzeChannels(flat).every(c=>Math.abs(c.excessDb)<1e-10&&c.occupied===0));
  assert.deepEqual(analyzeChannels({...flat,minMhz:5800,values:[-90]}),[]);
  assert.throws(()=>analyzeChannels({...flat,stepMhz:0}));
});
test('RF selection finds a complete spaced plan instead of greedily taking one cheap channel',()=>{
  const rows=[{frequency:5400,excessDb:1},{frequency:5430,excessDb:0},{frequency:5460,excessDb:1}];
  assert.deepEqual(recommendChannels(rows,2,40).map(c=>c.frequency),[5400,5460]);
});
test('RF selection merges alias frequencies and reports shortages without occupied picks',()=>{
  const rows=[{frequency:5880,excessDb:2},{frequency:5880,excessDb:1},{frequency:5917,excessDb:20}];
  const picks=recommendChannels(rows,4,37);assert.equal(picks.length,1);assert.equal(picks[0].excessDb,1);
  assert.throws(()=>recommendChannels(rows,0,37));assert.throws(()=>recommendChannels(rows,4,NaN));
});

test('current lap starts on the first pass and resets only on accepted passes',()=>{
  const r=new Race(defaultPilots());
  assert.equal(r.currentLapMs('p1',0),null);r.start(0);
  assert.equal(r.currentLapMs('p1',1000),null);r.pass('p1',2000);
  assert.equal(r.currentLapMs('p1',5000),3000);
  r.pass('p1',6000);assert.equal(r.currentLapMs('p1',6500),4500);
  r.pass('p1',9000);assert.equal(r.currentLapMs('p1',9500),500);
  assert.equal(r.currentLapMs('unknown',10000),null);
});
test('current lap starts at the tone and freezes when the session ends',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone'});r.start(0);
  assert.equal(r.currentLapMs('p1',3200),3200);
  r.stop(8000);assert.equal(r.currentLapMs('p1',99999),8000);
});
test('current lap never grows past the timed race deadline',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone',mode:'race',durationMs:10000});r.start(0);
  assert.equal(r.currentLapMs('p1',12000),10000);
  r.tick(12000);assert.equal(r.currentLapMs('p1',14000),10000);
});

test('band and channel selection updates the frequency, including descending bands',()=>{
  const pilot=defaultPilots()[0];
  assert.equal(selectBandChannel(pilot,'R',8).frequency,5917);
  assert.equal(selectBandChannel(pilot,'A',1).frequency,5865);
  assert.equal(selectBandChannel(pilot,'A',8).frequency,5725);
  assert.equal(selectBandChannel(pilot,'L',1).frequency,5362);
  for(const band of BANDS)for(let n=1;n<=8;n++){
    const p=selectBandChannel(pilot,band.code,n);
    assert.deepEqual(selectionFor(p),{band:band.code,channel:n});
  }
});
test('frequency-only saved pilots migrate without losing manual or overlapping channels',()=>{
  assert.deepEqual(selectionFor({frequency:5880}),{band:'R',channel:7});
  const f8=selectBandChannel({frequency:5880},'F',8);
  assert.equal(channelLabel(f8),'F8');
  assert.deepEqual(selectionFor(JSON.parse(JSON.stringify(f8))),{band:'F',channel:8});
  assert.deepEqual(selectionFor({frequency:5785}),{band:'A',channel:5});
  assert.equal(channelLabel({frequency:5711}),'MAN');
  assert.equal(channelLabel(selectBandChannel(f8,'manual')),'MAN');
});
test('duplicate MHz across different bands are rejected and invalid channels cannot be selected',()=>{
  const p=defaultPilots();p[0]=selectBandChannel(p[0],'F',8);
  assert.throws(()=>validatePilots(p),/frecuencia/); // F8 and the fourth pilot's R7 are both 5880.
  for(const channel of [0,9,1.5,NaN])assert.throws(()=>selectBandChannel(p[0],'R',channel));
  assert.throws(()=>selectBandChannel(p[0],'X',1));
});

test('first pass is a holeshot; subsequent passes make laps',()=>{
  const r=new Race(defaultPilots());r.start(1000);
  assert.equal(r.pass('p1',2000).lapMs,null);
  assert.equal(r.pass('p1',14000).lapMs,12000);
  assert.equal(r.standings().find(p=>p.id==='p1').count,1);
});
test('a rejected short pass does not move the accepted anchor',()=>{
  const r=new Race(defaultPilots());r.start(0);r.pass('p1',1000);
  assert.equal(r.pass('p1',3000).accepted,false);
  assert.equal(r.pass('p1',11000).lapMs,10000);
  assert.deepEqual(r.pilots[0].laps,[10000]);
});
test('simultaneous start counts time from the tone, including a zero clock',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone'});r.start(0);
  assert.equal(r.pass('p1',8000).lapMs,8000);
  assert.equal(r.elapsed(9000),9000);
});
test('minimum lap boundary is accepted',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone'});r.start(0);
  assert.equal(r.pass('p1',5000).accepted,true);
});
test('a timed race rejects passes at and after the deadline',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone',mode:'race',durationMs:10000});r.start(1000);
  assert.equal(r.pass('p1',10999).accepted,true);
  assert.equal(r.pass('p2',11000).accepted,false);
  assert.equal(r.status,'finished');assert.equal(r.stoppedAt,11000);
});
test('manual stop freezes the clock and rejects later passes',()=>{
  const r=new Race(defaultPilots());r.start(0);r.stop(15000);
  assert.equal(r.elapsed(999999),15000);assert.equal(r.pass('p1',16000).accepted,false);
  assert.equal(r.start(17000),false);
});
test('best three must be consecutive laps',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone'});r.start(0);
  let time=0;for(const lap of [6000,20000,7000,8000,9000]){time+=lap;r.pass('p1',time);}
  assert.equal(r.standings().find(p=>p.id==='p1').best3,24000);
});
test('ranking prefers more laps, then less total lap time',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone'});r.start(0);
  r.pass('p1',6000);r.pass('p2',5000);r.pass('p2',11000);r.pass('p3',6500);
  assert.deepEqual(r.standings().map(p=>p.id),['p2','p1','p3','p4']);
});
test('duplicate event IDs and out-of-order passes cannot create laps',()=>{
  const r=new Race(defaultPilots(),{startMode:'tone'});r.start(0);
  r.pass('p1',6000,'simulation','a');
  assert.equal(r.pass('p1',12000,'simulation','a').reason,'duplicate');
  assert.equal(r.pass('p1',5000).reason,'order');
  assert.equal(r.pilots[0].laps.length,1);
});
test('invalid timestamps and disabled pilots do not create events',()=>{
  const pilots=defaultPilots();pilots[1].enabled=false;
  const r=new Race(pilots);r.start(1000);
  for(const time of [NaN,Infinity,-1,999])assert.equal(r.pass('p1',time).accepted,false);
  assert.equal(r.pass('p2',7000).accepted,false);assert.equal(r.events.length,0);
});
test('active pilots must use unique frequencies and valid thresholds',()=>{
  const p=defaultPilots();p[1].frequency=p[0].frequency;
  assert.throws(()=>validatePilots(p),/frecuencia/);p[1].enabled=false;assert.doesNotThrow(()=>validatePilots(p));
  p[0].exit=p[0].enter;assert.throws(()=>validatePilots(p),/Entrada/);
});
test('race snapshots are independent of later configuration changes',()=>{
  const p=defaultPilots();const r=new Race(p);p[0].name='Changed';r.start(0);r.pass('p1',1000);r.pass('p1',11000);r.stop(12000);
  const snapshot=r.snapshot();snapshot.pilots[0].laps.push(1);
  assert.equal(r.pilots[0].name,'Diego');assert.deepEqual(r.pilots[0].laps,[10000]);assert.equal(snapshot.elapsedMs,12000);
});
test('time formatting carries rounding into minutes',()=>{
  assert.equal(formatTime(null),'—');assert.equal(formatTime(59999.9),'1:00.000');assert.equal(formatTime(61234),'1:01.234');
});
test('CSV identifies simulation and escapes names and spreadsheet formulas',()=>{
  const snapshot={pilots:[{name:'=SUM(1,2)"',frequency:5658,laps:[12345]}]};
  const csv=raceCsv(snapshot);assert.match(csv,/SIMULACIÓN/);assert.match(csv,/12\.345/);assert.match(csv,/'=SUM\(1,2\)""/);
  assert.match(raceCsv(snapshot,'en'),/SIMULATION/);assert.match(raceCsv(snapshot,'en'),/Frequency MHz/);
});
test('English translates controls, dynamic counts and rejected passes',()=>{
  assert.equal(translate('Ajustes','en'),'Settings');assert.equal(translate('4 pilotos activos','en'),'4 active pilots');
  assert.equal(translate('Vuelta 3 · manual · 25.0 s','en'),'Lap 3 · manual · 25.0 s');
  assert.equal(translate('Descartada · vuelta corta · 3.0 s','en'),'Rejected · short lap · 3.0 s');
  assert.equal(translate('Carrera','es'),'Carrera');
  assert.equal(translate('Iniciar manga 12','en'),'Start heat 12');assert.equal(translate('Siguiente manga · 3','en'),'Next heat · 3');assert.equal(translate('Evento · Entrenamiento','en'),'Event · Practice');
});

test('lap finals rank by finish order and stop counting each pilot at the target',()=>{
 const p=defaultPilots().slice(0,2),r=new Race(p,{mode:'laps',targetLaps:2,startMode:'tone',minLapMs:0,durationMs:1000});r.start(10000);
 r.pass('p1',11000);r.pass('p2',12000);r.pass('p2',13000);assert.equal(r.pilots[1].finishedAt,3000);assert.equal(r.currentLapMs('p2',14000),null);assert.equal(r.pass('p2',14000).reason,'finished');assert.equal(r.pilots[1].laps.length,2);
 r.tick(14000);assert.equal(r.status,'running');r.pass('p1',15000);r.tick(15100);assert.equal(r.status,'finished');assert.equal(r.reason,'laps');assert.deepEqual(r.standings().map(p=>p.id),['p2','p1']);
 const recovered=Race.fromCheckpoint(r.snapshot());assert.equal(recovered.pilots[1].finishedAt,3000);assert.deepEqual(recovered.standings().map(p=>p.id),['p2','p1']);
});
test('short passes do not finish a lap final and an unfinished heat can be closed manually',()=>{
 const r=new Race(defaultPilots().slice(0,2),{mode:'laps',targetLaps:2,startMode:'tone',minLapMs:5000});r.start(0);assert.equal(r.pass('p1',1000).accepted,false);r.pass('p1',6000);assert.equal(r.pilots[0].finishedAt,null);r.pass('p1',12000);r.stop(15000);assert.equal(r.pilots[0].laps.length,2);assert.equal(r.pilots[1].laps.length,0);assert.equal(r.elapsed(999999),15000);
 for(const targetLaps of [0,101,2.5,NaN])assert.throws(()=>new Race(defaultPilots(),{mode:'laps',targetLaps}));
});


test('the panorama adapter keeps linear-power averages, holds, and frequency alignment',async()=>{
 const {PanoramaFeed}=await import('../dist/panorama-feed.mjs'),{composite,bandRange}=await import('../dist/widscan-panorama.mjs'),feed=new PanoramaFeed();feed.configure([5600,5601],[{name:'R1',frequency:5600.5}]);
 feed.ingest({minMhz:5600,stepMhz:.125,noiseDbfs:-90,values:Array(9).fill(-80)});feed.ingest({minMhz:5600,stepMhz:.125,noiseDbfs:-90,values:Array(9).fill(-60)});feed.ingest({minMhz:5600,stepMhz:.125,noiseDbfs:-90,values:Array(9).fill(-90)});
 const app={store:feed},range=bandRange(app),c=composite(app,...range,8);assert.ok(Math.abs(range[0]-5600000)<1e-6);assert.ok(c.live.every(v=>v===-90));assert.ok(c.max.every(v=>v===-60));assert.ok(c.floor.every(v=>v===-90));const expected=10*Math.log10((1e-8+.05*(1e-6-1e-8))*.95+1e-9*.05);assert.ok(Math.abs(c.avg[0]-expected)<.001);assert.equal(feed.waterfallVersion,3);
 feed.resetHolds();const reset=composite(app,...range,8);assert.ok(reset.max.every(v=>v===-90));assert.ok(reset.avg.every(v=>Math.abs(v+90)<.001));
 feed.configure([5600.5,5601],[{name:'R2',frequency:5601}]);assert.ok(Math.abs(bandRange(app)[0]-5600500)<1e-6);assert.equal(feed.profile.channels[0].name,'R2');
 const before=JSON.stringify(feed.frame);assert.throws(()=>feed.ingest({minMhz:5600,stepMhz:0,noiseDbfs:-90,values:[0]}));assert.equal(JSON.stringify(feed.frame),before);
});


test('signal markers follow counted lap timestamps and exclude holeshots, rejects and other pilots',async()=>{
 const {lapMarkers}=await import('../dist/race.mjs'),r=new Race(defaultPilots(),{minLapMs:1000,startMode:'first-pass'});r.start(0);
 r.pass('p1',100);r.pass('p1',500);r.pass('p1',2100,'simulation');r.pass('p2',2200);r.pass('p2',4200);r.pass('p1',4100,'manual');r.stop(5000);
 assert.deepEqual(lapMarkers(r.events,'p1',0,5000).map(e=>[e.at,e.source]),[[2100,'simulation'],[4100,'manual']]);assert.deepEqual(lapMarkers(r.events,'p1',3000,5000).map(e=>e.at),[4100]);assert.deepEqual(lapMarkers(r.snapshot().events,'p1',4100,4100).map(e=>e.at),[4100]);assert.deepEqual(lapMarkers(new Race(defaultPilots()).events,'p1',0,5000),[]);
});

test('signal windows retain 20 real seconds at USB and simulator capture rates',async()=>{
 const {signalWindow}=await import('../dist/race.mjs');
 for(const interval of [10,20,100]){
  const samples=Array.from({length:40000/interval+1},(_,i)=>[i*interval,15]);
  const before=JSON.stringify(samples),window=signalWindow(samples,30000);
  assert.equal(window[0][0],10000);assert.equal(window.at(-1)[0],30000);
  assert.equal(window.length,20000/interval+1);assert.equal(JSON.stringify(samples),before);
  const initial=signalWindow(samples,9126);assert.equal(initial[0][0],0);assert.equal(initial.at(-1)[0],Math.floor(9126/interval)*interval);
 }
 assert.deepEqual(signalWindow(undefined,1000),[]);
 assert.deepEqual(signalWindow([[100,10],[1234,11],[32000,12]],25000),[]);
 assert.deepEqual(signalWindow([[1,10],[5001,11],[25000,12],[25001,13]],25000),[[5001,11],[25000,12]]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, defaultPilots, validatePilots, formatTime, raceCsv } from '../dist/race.mjs';
import { translate } from '../dist/i18n.mjs';
import { BANDS, selectionFor, selectBandChannel, channelLabel } from '../dist/bands.mjs';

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
});

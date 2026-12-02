export const DEFAULT_THRESHOLDS={enter:72,exit:56};
export const calibrationKey=p=>`${p.id}@${p.frequency}`;
export function validThresholds(value){return Number.isFinite(value?.enter)&&Number.isFinite(value?.exit)&&value.exit>=0&&value.enter<=100&&value.enter>value.exit;}
export function clampThreshold(value,field,thresholds){return field==='enter'?Math.max(Math.floor(thresholds.exit)+1,Math.min(100,value)):Math.min(Math.ceil(thresholds.enter)-1,Math.max(0,value));}
export function readProfiles(saved){
  const entries={};
  if(saved?.schema===1)for(const value of Object.values(saved.entries??{}))if(typeof value?.pilotId==='string'&&Number.isInteger(value.frequency)&&value.frequency>=5300&&value.frequency<=6000&&validThresholds(value))entries[calibrationKey({id:value.pilotId,frequency:value.frequency})]={...value};
  return {schema:1,entries};
}
export function withCalibration(pilot,profiles){
  const profile=profiles.entries[calibrationKey(pilot)];
  const thresholds=profile??(pilot.calibrationFrequency&&pilot.calibrationFrequency!==pilot.frequency?DEFAULT_THRESHOLDS:pilot);
  return {...pilot,enter:thresholds.enter,exit:thresholds.exit};
}
export function saveCalibration(profiles,roster,current,drafts,savedAt=new Date().toISOString()){
  if(!drafts.length||new Set(drafts.map(calibrationKey)).size!==drafts.length||drafts.some(p=>!current.some(c=>calibrationKey(c)===calibrationKey(p))||!roster.some(r=>r.id===p.id)||!validThresholds(p)))throw new Error('Revisa los umbrales: entrada debe superar salida, entre 0 y 100.');
  const next=readProfiles(profiles);
  for(const p of drafts)next.entries[calibrationKey(p)]={pilotId:p.id,frequency:p.frequency,enter:p.enter,exit:p.exit,savedAt};
  return {profiles:next,pilots:roster.map(p=>{const d=drafts.find(d=>calibrationKey(d)===calibrationKey(p));return d?{...p,enter:d.enter,exit:d.exit,calibrationFrequency:p.frequency}:p;})};
}
export class SignalGate{
  constructor(thresholds){if(!validThresholds(thresholds))throw new Error('Revisa los umbrales: entrada debe superar salida, entre 0 y 100.');this.enter=thresholds.enter;this.exit=thresholds.exit;this.active=false;}
  sample(level){
    if(!Number.isFinite(level))return false;
    if(this.active){if(level<=this.exit)this.active=false;return false;}
    if(level>=this.enter){this.active=true;return true;}return false;
  }
}
export class SignalPeakGate{
  constructor(thresholds){this.configure(thresholds);this.peak=null;}
  configure(thresholds){if(!validThresholds(thresholds))throw new Error('Revisa los umbrales: entrada debe superar salida, entre 0 y 100.');this.enter=thresholds.enter;this.exit=thresholds.exit;}
  sample(level,at){
    if(!Number.isFinite(level)||!Number.isFinite(at))return null;
    if(!this.peak){if(level>=this.enter)this.peak={level,at};return null;}
    // Keep the first sample of a flat maximum rather than moving its timestamp.
    if(level>this.peak.level)this.peak={level,at};
    if(level<=this.exit)return this.flush();
    return null;
  }
  flush(){const at=this.peak?.at??null;this.peak=null;return at;}
}
// Keep each pilot’s manual and automatic passes ordered while a peak is open.
// A channel whose exit threshold is too low must not stall other pilots.
export class PeakPassQueue{
  constructor(pilots){this.gates=new Map(pilots.map(p=>[p.id,new SignalPeakGate(p)]));this.pending=[];this.sequence=0;}
  sample(pilotId,level,at){const peak=this.gates.get(pilotId).sample(level,at);if(peak!==null)this.pending.push({pilotId,at:peak,source:'simulation',order:this.sequence++});}
  manual(pilotId,at){const pass={pilotId,at,source:'manual',order:this.sequence++};this.pending.push(pass);return pass;}
  drain(finish=false){
    if(finish)for(const [pilotId,gate]of this.gates){const at=gate.flush();if(at!==null)this.pending.push({pilotId,at,source:'simulation',order:this.sequence++});}
    this.pending.sort((a,b)=>a.at-b.at||(a.source==='manual'?1:0)-(b.source==='manual'?1:0)||a.order-b.order);
    const ready=this.pending.filter(p=>p.at<(this.gates.get(p.pilotId).peak?.at??Infinity));this.pending=this.pending.filter(p=>!ready.includes(p));return ready;
  }
}
export function applyLiveThresholds(race,queue,pilotId,thresholds,at){
  if(race.status!=='running')throw new Error('La manga ha terminado. Los umbrales en directo están bloqueados.');
  const pilot=race.pilots.find(p=>p.id===pilotId),series=race.signalHistory?.series.find(s=>s.pilotId===pilotId),gate=queue?.gates.get(pilotId);
  if(!pilot||!series||!gate||!Number.isFinite(at)||at<0||at<=(series.samples.at(-1)?.[0]??-1)||!validThresholds(thresholds))throw new Error('Revisa los umbrales: entrada debe superar salida, entre 0 y 100.');
  if(pilot.enter===thresholds.enter&&pilot.exit===thresholds.exit)return false;
  series.initialThresholds??={enter:pilot.enter,exit:pilot.exit};
  const change={at,enter:thresholds.enter,exit:thresholds.exit};series.thresholdChanges??=[];
  if(series.thresholdChanges.at(-1)?.at===at)series.thresholdChanges[series.thresholdChanges.length-1]=change;else series.thresholdChanges.push(change);
  // Keep the open peak and queued manual passes; moving a line is not a pass.
  gate.configure(thresholds);pilot.enter=thresholds.enter;pilot.exit=thresholds.exit;return true;
}
// Deliberately different strengths make the browser calibration demo useful.
export function simulationLevels(pilot){const hash=[...pilot.id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0),i=hash%4;return {floor:[20,24,18,26][i],peak:[94,82,65,91][i],offset:hash%13};}
export function simulatedPilotLevel(pilot,distance,t,cycle=0){
  const shape=simulationLevels(pilot),seed=shape.offset+cycle*2.399963;
  // One stable shape per pass: varying height, width and approach/departure.
  // Deterministic cycles keep live display, saved samples and catch-up consistent.
  const strength=.72+.28*(Math.sin(seed*1.73)+1)/2,width=420+470*(Math.cos(seed*.91)+1)/2,asymmetry=distance<0?1.12:.88;
  const background=shape.floor+Math.sin(t*.00037+shape.offset)*1.3,noise=Math.sin(t*.009+shape.offset)*.65+Math.cos(t*.017+shape.offset)*.35;
  return Math.max(0,Math.min(100,background+(shape.peak-shape.floor)*strength*Math.exp(-((distance/(width*asymmetry))**2))+noise));
}

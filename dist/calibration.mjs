export const DEFAULT_THRESHOLDS={enter:72,exit:56};
export const calibrationKey=p=>`${p.id}@${p.frequency}`;
export function validThresholds(value){return Number.isFinite(value?.enter)&&Number.isFinite(value?.exit)&&value.exit>=0&&value.enter<=100&&value.enter>value.exit;}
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
// Deliberately different strengths make the browser calibration demo useful.
export function simulationLevels(pilot){const hash=[...pilot.id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0),i=hash%4;return {floor:[20,24,18,26][i],peak:[94,82,65,91][i],offset:hash%13};}
export function simulatedPilotLevel(pilot,distance,t){const shape=simulationLevels(pilot);return Math.max(0,Math.min(100,shape.floor+(shape.peak-shape.floor)*Math.exp(-((distance/650)**2))+Math.sin(t*.009+shape.offset)*.65+Math.cos(t*.017+shape.offset)*.35));}

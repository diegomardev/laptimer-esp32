import { syncAutomaticAdvancers } from './event.mjs?v=20261203-gwl-config1';
import { Race } from './race.mjs?v=20261203-perf1';
import { SignalPeakGate,validThresholds } from './calibration.mjs?v=20261202-usb';
export const SIGNAL_INTERVAL_MS=100;
// Estimate each pilot independently. Median smoothing removes one-sample spikes;
// the lower quartile of distinct peaks keeps a strong pass from hiding weaker ones.
export function suggestThresholds(samples){
  if(!Array.isArray(samples)||samples.length<10||samples.some((s,i)=>!Array.isArray(s)||s.length!==2||!Number.isFinite(s[0])||!Number.isFinite(s[1])||s[1]<0||s[1]>100||(i&&s[0]<=samples[i-1][0])))return null;
  const quantile=(values,q)=>{const a=[...values].sort((a,b)=>a-b),at=(a.length-1)*q,lo=Math.floor(at);return a[lo]+(a[Math.ceil(at)]-a[lo])*(at-lo);};
  const smooth=samples.map((s,i)=>i&&i<samples.length-1?[samples[i-1][1],s[1],samples[i+1][1]].sort((a,b)=>a-b)[1]:s[1]);
  const floor=quantile(smooth,.2),noise=Math.max(1,quantile(smooth,.5)-floor),cutoff=floor+Math.max(8,noise*4),peaks=[];
  let start=-1,peak=0;
  for(let i=0;i<=smooth.length;i++){
    if(i<smooth.length&&smooth[i]>cutoff){if(start<0){start=i;peak=smooth[i];}else peak=Math.max(peak,smooth[i]);}
    else if(start>=0){if(start>0&&i<smooth.length&&samples[i-1][0]-samples[start][0]>=100&&peak-floor>=Math.max(12,noise*6))peaks.push(peak);start=-1;}
  }
  if(!peaks.length)return null;
  const height=quantile(peaks,.25)-floor,enter=Math.min(100,Math.ceil(floor+height*.65)),exit=Math.max(0,Math.floor(floor+height*.35));
  return validThresholds({enter,exit})?{enter,exit}:null;
}
export function signalHistoryAvailable(snapshot){
  const history=snapshot?.signalHistory;
  if(history?.schema!==1||!Array.isArray(history.series)||!Number.isFinite(snapshot.elapsedMs)||snapshot.elapsedMs<=0)return false;
  return snapshot.pilots.every(p=>{
    const series=history.series.find(s=>s.pilotId===p.id&&s.frequency===p.frequency),samples=series?.samples;
    if(!Array.isArray(samples)||!samples.length||samples[0][0]>(snapshot.source==='device'?150:0)||samples.at(-1)[0]<snapshot.elapsedMs-SIGNAL_INTERVAL_MS*1.5)return false;
    return samples.every((sample,i)=>Array.isArray(sample)&&sample.length===2&&Number.isFinite(sample[0])&&sample[0]>=0&&sample[0]<=snapshot.elapsedMs&&Number.isFinite(sample[1])&&sample[1]>=0&&sample[1]<=100&&(!i||(sample[0]>samples[i-1][0]&&sample[0]-samples[i-1][0]<=SIGNAL_INTERVAL_MS*1.5)));
  });
}
export function recalculateSignal(snapshot,thresholds,{useLiveThresholds=false}={}){
  if(!signalHistoryAvailable(snapshot))throw new Error('Esta manga no tiene un histórico completo de señal.');
  if(thresholds.length!==snapshot.pilots.length||new Set(thresholds.map(p=>p.id)).size!==thresholds.length||thresholds.some(p=>!snapshot.pilots.some(s=>s.id===p.id&&s.frequency===p.frequency)||!validThresholds(p)))throw new Error('Revisa los umbrales: entrada debe superar salida, entre 0 y 100.');
  const pilots=snapshot.pilots.map(p=>({...p,...thresholds.find(t=>t.id===p.id),enabled:true})),race=new Race(pilots,snapshot.rules),passes=[];race.source=snapshot.source;race.start(0);
  for(const pilot of pilots){
    const series=snapshot.signalHistory.series.find(s=>s.pilotId===pilot.id),gate=new SignalPeakGate(useLiveThresholds?(series.initialThresholds??pilot):pilot),changes=useLiveThresholds?(series.thresholdChanges??[]):[];let next=0;
    for(const [at,value]of series.samples){while(next<changes.length&&changes[next].at<=at)gate.configure(changes[next++]);const peak=gate.sample(value,at);if(peak!==null)passes.push({pilotId:pilot.id,at:peak,source:snapshot.source==='device'?'device':'simulation'});}
    const peak=gate.flush();if(peak!==null)passes.push({pilotId:pilot.id,at:peak,source:snapshot.source==='device'?'device':'simulation'});
  }
  for(const e of [...(snapshot.events??[]),...(snapshot.pendingManual??[])])if(e.source==='manual')passes.push({...e});
  passes.sort((a,b)=>a.at-b.at||(a.source==='manual'?1:0)-(b.source==='manual'?1:0)||(a.seq??0)-(b.seq??0));
  for(const p of passes)race.pass(p.pilotId,p.at,p.source);
  race.stop(snapshot.elapsedMs,snapshot.reason??'manual');
  return {...snapshot,...race.snapshot(),reason:snapshot.reason,signalHistory:{...snapshot.signalHistory,timing:'peak',...(snapshot.signalHistory.timingByPilot?{timingByPilot:Object.fromEntries(snapshot.pilots.map(p=>[p.id,'peak']))}:{})},pendingManual:[]};
}
function previousResult(snapshot){const {signalHistory,corrections,...result}=snapshot;return structuredClone(result);}
export function correctedSnapshot(snapshot,thresholds,expectedVersion=snapshot.reviewVersion??0){
  if(expectedVersion!==(snapshot.reviewVersion??0))throw new Error('El resultado ha cambiado. Abre de nuevo la revisión.');
  const result=recalculateSignal(snapshot,thresholds);
  return {...result,reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...(snapshot.corrections??[]),{savedAt:new Date().toISOString(),action:'thresholds',signalTiming:snapshot.signalHistory?.timing??'entry',timingByPilot:{...snapshot.signalHistory?.timingByPilot},previous:previousResult(snapshot)}]};
}
export function originalSnapshot(snapshot){
  const original=snapshot.corrections?.[0]?.previous;if(!original)throw new Error('No hay una corrección anterior.');
  return {...original,signalHistory:{...snapshot.signalHistory,timing:snapshot.corrections[0].signalTiming??'entry',timingByPilot:{...snapshot.corrections[0].timingByPilot}},reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...snapshot.corrections,{savedAt:new Date().toISOString(),action:'restore-original',previous:previousResult(snapshot)}]};
}
export function heatReviewWritable(event,heat){
  return Boolean(heat?.result&&['complete','interrupted'].includes(heat.status)&&!(heat.phase==='qualifying'&&event.finals.length)&&!(heat.phase==='finals'&&!event.finals.at(-1)?.heats.some(h=>h.id===heat.id)));
}
export function applyHeatReview(event,heat,thresholds,expectedVersion,pilotId=null){
  if(!heatReviewWritable(event,heat))throw new Error('Esta fase está cerrada. La revisión es de solo lectura.');
  heat.result=pilotId?correctedPilotSnapshot(heat.result,thresholds,pilotId,expectedVersion):correctedSnapshot(heat.result,thresholds,expectedVersion);
  if(heat.phase==='finals'){delete heat.advancers;delete heat.advancementMode;delete heat.advancementReason;delete event.champion;syncAutomaticAdvancers(event);}
  return heat.result;
}

export const pilotUsesPeakTiming=(snapshot,id)=>(snapshot.signalHistory?.timingByPilot?.[id]??snapshot.signalHistory?.timing)==='peak';
function mergePilotResult(snapshot,result,id,timing){
  const pilot=result.pilots.find(p=>p.id===id);
  if(!pilot||!snapshot.pilots.some(p=>p.id===id&&p.frequency===pilot.frequency))throw new Error('El resultado ha cambiado. Abre de nuevo la revisión.');
  const events=[...(snapshot.events??[]).filter(e=>e.pilotId!==id),...(result.events??[]).filter(e=>e.pilotId===id)].map(e=>({...e}));
  events.sort((a,b)=>a.at-b.at||(a.source==='manual'?1:0)-(b.source==='manual'?1:0)||(a.seq??0)-(b.seq??0));events.forEach((e,i)=>e.seq=i+1);
  return {...snapshot,pilots:snapshot.pilots.map(p=>p.id===id?structuredClone(pilot):p),events,pendingManual:(snapshot.pendingManual??[]).filter(p=>p.pilotId!==id),signalHistory:{...snapshot.signalHistory,timingByPilot:{...snapshot.signalHistory?.timingByPilot,[id]:timing}}};
}
function pilotAudit(snapshot,id,action){return {savedAt:new Date().toISOString(),action,pilotId:id,signalTiming:snapshot.signalHistory?.timing??'entry',timingByPilot:{...snapshot.signalHistory?.timingByPilot},previous:previousResult(snapshot)};}
export function correctedPilotSnapshot(snapshot,threshold,id,expectedVersion=snapshot.reviewVersion??0){
  if(expectedVersion!==(snapshot.reviewVersion??0)||threshold?.id!==id||!snapshot.pilots.some(p=>p.id===id&&p.frequency===threshold.frequency))throw new Error('El resultado ha cambiado. Abre de nuevo la revisión.');
  const thresholds=snapshot.pilots.map(p=>p.id===id?threshold:p),replayed=recalculateSignal(snapshot,thresholds),result=mergePilotResult(snapshot,replayed,id,'peak');
  return {...result,reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...(snapshot.corrections??[]),pilotAudit(snapshot,id,'pilot-thresholds')]};
}
function pilotOriginal(snapshot,id){return snapshot.corrections?.find(c=>c.previous?.pilots?.some(p=>p.id===id));}
export function pilotCanRestore(snapshot,id){
  const record=pilotOriginal(snapshot,id),original=record?.previous.pilots.find(p=>p.id===id),current=snapshot.pilots.find(p=>p.id===id);if(!original||!current)return false;
  const events=s=>(s.events??[]).filter(e=>e.pilotId===id).map(({seq,...e})=>e);
  return JSON.stringify(original)!==JSON.stringify(current)||JSON.stringify(events(snapshot))!==JSON.stringify(events(record.previous))||pilotUsesPeakTiming(snapshot,id)!==((record.timingByPilot?.[id]??record.signalTiming??'entry')==='peak');
}
export function originalPilotSnapshot(snapshot,id,expectedVersion=snapshot.reviewVersion??0){
  if(expectedVersion!==(snapshot.reviewVersion??0))throw new Error('El resultado ha cambiado. Abre de nuevo la revisión.');
  const record=pilotOriginal(snapshot,id);if(!record)throw new Error('No hay una corrección anterior.');
  const result=mergePilotResult(snapshot,record.previous,id,record.timingByPilot?.[id]??record.signalTiming??'entry');
  return {...result,reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...snapshot.corrections,pilotAudit(snapshot,id,'restore-pilot-original')]};
}

import { Race } from './race.mjs?v=20261202-compact-review';
import { SignalPeakGate,validThresholds } from './calibration.mjs?v=20261202-compact-review';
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
    if(!Array.isArray(samples)||!samples.length||samples[0][0]!==0||samples.at(-1)[0]<snapshot.elapsedMs-SIGNAL_INTERVAL_MS*1.5)return false;
    return samples.every((sample,i)=>Array.isArray(sample)&&sample.length===2&&Number.isFinite(sample[0])&&sample[0]>=0&&sample[0]<=snapshot.elapsedMs&&Number.isFinite(sample[1])&&sample[1]>=0&&sample[1]<=100&&(!i||(sample[0]>samples[i-1][0]&&sample[0]-samples[i-1][0]<=SIGNAL_INTERVAL_MS*1.5)));
  });
}
export function recalculateSignal(snapshot,thresholds){
  if(!signalHistoryAvailable(snapshot))throw new Error('Esta manga no tiene un histórico completo de señal.');
  if(thresholds.length!==snapshot.pilots.length||new Set(thresholds.map(p=>p.id)).size!==thresholds.length||thresholds.some(p=>!snapshot.pilots.some(s=>s.id===p.id&&s.frequency===p.frequency)||!validThresholds(p)))throw new Error('Revisa los umbrales: entrada debe superar salida, entre 0 y 100.');
  const pilots=snapshot.pilots.map(p=>({...p,...thresholds.find(t=>t.id===p.id),enabled:true})),race=new Race(pilots,snapshot.rules),passes=[];race.start(0);
  for(const pilot of pilots){const gate=new SignalPeakGate(pilot),series=snapshot.signalHistory.series.find(s=>s.pilotId===pilot.id);for(const [at,value]of series.samples){const peak=gate.sample(value,at);if(peak!==null)passes.push({pilotId:pilot.id,at:peak,source:'simulation'});}const peak=gate.flush();if(peak!==null)passes.push({pilotId:pilot.id,at:peak,source:'simulation'});}
  for(const e of [...(snapshot.events??[]),...(snapshot.pendingManual??[])])if(e.source==='manual')passes.push({...e});
  passes.sort((a,b)=>a.at-b.at||(a.source==='manual'?1:0)-(b.source==='manual'?1:0)||(a.seq??0)-(b.seq??0));
  for(const p of passes)race.pass(p.pilotId,p.at,p.source);
  race.stop(snapshot.elapsedMs,snapshot.reason??'manual');
  return {...snapshot,...race.snapshot(),reason:snapshot.reason,signalHistory:{...snapshot.signalHistory,timing:'peak'},pendingManual:[]};
}
function previousResult(snapshot){const {signalHistory,corrections,...result}=snapshot;return structuredClone(result);}
export function correctedSnapshot(snapshot,thresholds,expectedVersion=snapshot.reviewVersion??0){
  if(expectedVersion!==(snapshot.reviewVersion??0))throw new Error('El resultado ha cambiado. Abre de nuevo la revisión.');
  const result=recalculateSignal(snapshot,thresholds);
  return {...result,reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...(snapshot.corrections??[]),{savedAt:new Date().toISOString(),action:'thresholds',signalTiming:snapshot.signalHistory?.timing??'entry',previous:previousResult(snapshot)}]};
}
export function originalSnapshot(snapshot){
  const original=snapshot.corrections?.[0]?.previous;if(!original)throw new Error('No hay una corrección anterior.');
  return {...original,signalHistory:{...snapshot.signalHistory,timing:snapshot.corrections[0].signalTiming??'entry'},reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...snapshot.corrections,{savedAt:new Date().toISOString(),action:'restore-original',previous:previousResult(snapshot)}]};
}
export function heatReviewWritable(event,heat){
  return Boolean(heat?.result&&['complete','interrupted'].includes(heat.status)&&!(heat.phase==='qualifying'&&event.finals.length)&&!(heat.phase==='finals'&&!event.finals.at(-1)?.heats.some(h=>h.id===heat.id)));
}
export function applyHeatReview(event,heat,thresholds,expectedVersion){
  if(!heatReviewWritable(event,heat))throw new Error('Esta fase está cerrada. La revisión es de solo lectura.');
  heat.result=correctedSnapshot(heat.result,thresholds,expectedVersion);
  if(heat.phase==='finals'){delete heat.advancers;delete event.champion;}
  return heat.result;
}

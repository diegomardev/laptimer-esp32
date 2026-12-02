import { Race } from './race.mjs?v=20261202-signal-review';
import { SignalGate,validThresholds } from './calibration.mjs?v=20261202-signal-review';
export const SIGNAL_INTERVAL_MS=100;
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
  for(const pilot of pilots){const gate=new SignalGate(pilot),series=snapshot.signalHistory.series.find(s=>s.pilotId===pilot.id);for(const [at,value]of series.samples)if(gate.sample(value))passes.push({pilotId:pilot.id,at,source:'simulation'});}
  for(const e of snapshot.events??[])if(e.source==='manual')passes.push({...e});
  passes.sort((a,b)=>a.at-b.at||(a.source==='manual'?1:0)-(b.source==='manual'?1:0)||(a.seq??0)-(b.seq??0));
  for(const p of passes)race.pass(p.pilotId,p.at,p.source);
  race.stop(snapshot.elapsedMs,snapshot.reason??'manual');
  return {...snapshot,...race.snapshot(),reason:snapshot.reason,signalHistory:snapshot.signalHistory};
}
function previousResult(snapshot){const {signalHistory,corrections,...result}=snapshot;return structuredClone(result);}
export function correctedSnapshot(snapshot,thresholds,expectedVersion=snapshot.reviewVersion??0){
  if(expectedVersion!==(snapshot.reviewVersion??0))throw new Error('El resultado ha cambiado. Abre de nuevo la revisión.');
  const result=recalculateSignal(snapshot,thresholds);
  return {...result,reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...(snapshot.corrections??[]),{savedAt:new Date().toISOString(),action:'thresholds',previous:previousResult(snapshot)}]};
}
export function originalSnapshot(snapshot){
  const original=snapshot.corrections?.[0]?.previous;if(!original)throw new Error('No hay una corrección anterior.');
  return {...original,signalHistory:snapshot.signalHistory,reviewVersion:(snapshot.reviewVersion??0)+1,corrections:[...snapshot.corrections,{savedAt:new Date().toISOString(),action:'restore-original',previous:previousResult(snapshot)}]};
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

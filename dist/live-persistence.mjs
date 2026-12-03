// Compact timing checkpoints and incremental waveforms. No old events travel on a lap.
export function signalDelta(history,cursors){
 if(!history)return null;
 return {...history,series:history.series.map(({samples,...fields})=>{
  const key=`${fields.pilotId}@${fields.frequency}`,from=Math.min(cursors.get(key)??0,samples.length);
  cursors.set(key,samples.length);return {...fields,from,samples:samples.slice(from)};
 })};
}
export function mergeLive(previous,checkpoint,delta){
 const same=previous?.activeSession?.id===checkpoint.activeSession?.id,old=same?previous.activeSession.snapshot.signalHistory:null;
 let signal=old;
 if(delta){signal={...delta,series:delta.series.map(({from,samples,...fields})=>{
  const prior=old?.series.find(s=>s.pilotId===fields.pilotId&&s.frequency===fields.frequency)?.samples??[];
  // Trim overlaps on a retry; retain gaps as gaps so review cannot invent laps.
  return {...fields,samples:[...prior.slice(0,from),...samples]};
 })};}
 return {...checkpoint,activeSession:{...checkpoint.activeSession,snapshot:{...checkpoint.activeSession.snapshot,...(signal?{signalHistory:signal}:{})}}};
}
export function recoverLive(base,local,durable){
 const newest=(durable?.savedSeq??0)>(local?.savedSeq??0)?durable:local;
 if(!newest?.activeSession||(newest.savedSeq??0)<=(base.savedSeq??0))return base;
 let activeSession=structuredClone(newest.activeSession);
 if(durable?.activeSession?.id===activeSession.id&&durable.activeSession.snapshot.signalHistory)activeSession.snapshot.signalHistory=durable.activeSession.snapshot.signalHistory;
 return {...base,...newest,activeSession};
}
export class PersistenceClient{
 constructor({worker,onError=()=>{}}){this.worker=worker;this.next=0;this.pending=new Map();this.onError=onError;
  worker.onmessage=({data})=>{const job=this.pending.get(data.id);if(!job)return;this.pending.delete(data.id);data.error?job.reject(Error(data.error)):job.resolve();};
  worker.onerror=event=>{const error=Error(event.message??'Persistence worker failed');this.failed=error;for(const job of this.pending.values())job.reject(error);this.pending.clear();onError(error);};
 }
 send(message){if(this.failed)return Promise.reject(this.failed);return new Promise((resolve,reject)=>{const id=++this.next;this.pending.set(id,{resolve,reject});try{this.worker.postMessage({...message,id});}catch(error){this.pending.delete(id);reject(error);}});}
 full(key,value){return this.send({kind:'full',key,value});}
 live(key,value,delta){return this.send({kind:'live',key,value,delta});}
 flush(){return this.send({kind:'flush'});}
}

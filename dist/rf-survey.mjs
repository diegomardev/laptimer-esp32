// Independent spectrum survey, GPL-3.0-or-later. These are sampled observations,
// never packet loss, true airtime, SSIDs or decoded ELRS/WiFi identities.
import {VIDEO_WIDTH} from './rf-coexistence.mjs?v=20261204-wifinames1';
import {spectrumMosaic} from './signal-types.mjs?v=20261204-wifinames1';
export const ELRS_CENTERS=Array.from({length:80},(_,i)=>2400.4+i);
export const WIFI24=Array.from({length:13},(_,i)=>({channel:i+1,frequency:2412+5*i}));
export const WIFI58=[...Array.from({length:8},(_,i)=>36+4*i),...Array.from({length:12},(_,i)=>100+4*i),...Array.from({length:8},(_,i)=>149+4*i)].map(channel=>({channel,frequency:5000+5*channel}));
export function capturePages(band,bands){
 if(band==='24')return [[{name:'ISM',frequency:2400}]];
 const frequencies=(band==='all'?bands:bands.filter(b=>b.code===band)).flatMap(b=>b.frequencies);
 if(!frequencies.length)return [];
 const low=Math.max(5321,Math.min(...frequencies)-22),high=Math.min(5961,Math.max(...frequencies)+22),los=[];
 for(let lo=low+24;;lo+=40){los.push(Math.min(5937,Math.round(lo)));if(los.at(-1)+24>=high)break;if(los.length>20)throw Error('Invalid capture range');}
 return Array.from({length:Math.ceil(los.length/8)},(_,i)=>los.slice(i*8,i*8+8).map((lo,j)=>({name:`S${j+1}`,frequency:lo+8})));
}
export function windowStats(m,center,width){
 if(!m||width<=0)return {coverage:0,meanDb:NaN,peakDb:NaN,activity:NaN,noiseDbfs:NaN};
 const low=center-width/2,high=center+width/2,first=Math.max(0,Math.ceil((low-m.start-m.step/2)/m.step)),last=Math.min(m.db.length-1,Math.floor((high-m.start+m.step/2)/m.step));let covered=0,power=0,peak=-Infinity,active=0,noise=0;
 // A bin represents a frequency interval, not just its centre. Weight the
 // partially intersecting edge bins; narrow FHSS windows otherwise alternate
 // between two and three bins and falsely report missing C5 coverage.
 for(let i=first;i<=last;i++)if(Number.isFinite(m.db[i])){const frequency=m.start+i*m.step,weight=Math.max(0,Math.min(high,frequency+m.step/2)-Math.max(low,frequency-m.step/2));if(!weight)continue;covered+=weight;power+=weight*10**((m.db[i]-m.floor[i])/10);peak=Math.max(peak,m.peak?.[i]??m.db[i]-m.floor[i]);active+=weight*(m.activity?.[i]??Number(m.db[i]-m.floor[i]>=6));noise+=weight*m.floor[i];}
 return {coverage:Math.min(1,covered/width),meanDb:covered?10*Math.log10(power/covered):NaN,peakDb:covered?peak:NaN,activity:covered?active/covered:NaN,noiseDbfs:covered?noise/covered:NaN};
}
export class RfSurvey{
 constructor({limit=32}={}){this.limit=limit;this.reset();}
 reset(){this.history=new Map();this.wifi=new Map();this.lastUpdate=-Infinity;this.result=null;}
 ingest(store,at=performance.now()){
  for(const [key,s]of store.segments){const f=s.latest,prior=this.history.get(key);if(prior?.seq===f.seq)continue;
   if(!prior||prior.frames[0].db.length!==f.db.length||prior.frames[0].startOffHz!==f.startOffHz||prior.frames[0].binHz!==f.binHz)this.history.set(key,{seq:f.seq,frames:[{...f,db:Float32Array.from(f.db),at}]});
   else{prior.seq=f.seq;prior.frames.push({...f,db:Float32Array.from(f.db),at});if(prior.frames.length>this.limit)prior.frames.shift();}
  }
  while(this.history.size>32)this.history.delete(this.history.keys().next().value);
 }
 update(store,band,signals,at=performance.now()){
  if(at-this.lastUpdate<500&&this.result)return this.result;this.lastUpdate=at;
  const base=spectrumMosaic(store);if(!base)return null;
  const segments=new Map(),peaks=new Map(),activity=new Map();
  for(const [key,s]of store.segments){const frames=(this.history.get(key)?.frames??[s.latest]).filter(f=>f.at===undefined||at-f.at<=15000);if(!frames.length)continue;
   const n=s.latest.db.length,mean=new Float32Array(n),peak=new Float32Array(n).fill(-Infinity),duty=new Float32Array(n),floor=base.segments.find(v=>v.key===key)?.floor??store.floorByLo.get(key);
   for(let i=0;i<n;i++){let p=0;for(const f of frames){p+=10**(f.db[i]/10);peak[i]=Math.max(peak[i],f.db[i]-floor);duty[i]+=Number(f.db[i]-floor>=6)/frames.length;}mean[i]=10*Math.log10(p/frames.length);}
   segments.set(key,{latest:{...s.latest,db:mean}});peaks.set(key,peak);activity.set(key,duty);
  }
  const mosaic=spectrumMosaic({...store,segments});if(!mosaic)return null;
  mosaic.peak=new Float32Array(mosaic.db.length).fill(NaN);mosaic.activity=new Float32Array(mosaic.db.length).fill(NaN);
  for(let i=0;i<mosaic.db.length;i++){const owner=mosaic.segments[mosaic.owner[i]];if(!owner)continue;const k=Math.round((mosaic.start+i*mosaic.step-owner.start)/owner.step)+(owner.offset??0);mosaic.peak[i]=peaks.get(owner.key)?.[k]??NaN;mosaic.activity[i]=activity.get(owner.key)?.[k]??NaN;}
  // Retain broad, WiFi-compatible evidence for five minutes. A continuous
  // known FPV block is excluded; narrow hoppers alone cannot invent WiFi.
  const grid=band==='24'?WIFI24:WIFI58;
  for(const c of grid){const s=windowStats(mosaic,c.frequency,16.6),left=windowStats(mosaic,c.frequency-5,3),right=windowStats(mosaic,c.frequency+5,3),known=signals.some(v=>['hdzero','analog'].includes(v.kind)&&v.present&&Math.abs(v.centerMhz-c.frequency)<18);
   const seenAt=Math.max(-Infinity,...[...this.history.values()].flatMap(h=>h.frames.filter(f=>Math.abs(f.loKhz/1000-c.frequency)<(store.deviceMode?32:1000)).slice(-1).map(f=>f.at)));
   if(at-seenAt<2000&&s.coverage>=.9&&s.meanDb>=8&&left.activity>=.2&&right.activity>=.2&&!known){const old=this.wifi.get(c.channel);this.wifi.set(c.channel,{...c,...s,lastSeen:seenAt,firstSeen:old?.firstSeen??seenAt});}
  }
  for(const [key,w]of this.wifi)if(at-w.lastSeen>300000)this.wifi.delete(key);
  const wifi=[...this.wifi.values()].map(w=>({...w,remembered:at-w.lastSeen>1500,ageMs:at-w.lastSeen})).sort((a,b)=>a.frequency-b.frequency);
  const hops=band==='24'?ELRS_CENTERS.map((frequency,i)=>{const s=windowStats(mosaic,frequency,.9);return {...s,index:i+1,frequency,state:s.coverage<.7?'unknown':s.meanDb>=15||s.activity>=.6?'busy':s.activity>=.15||s.peakDb>=20?'moderate':'quiet',wifi:wifi.filter(w=>Math.abs(w.frequency-frequency)<=8.3).map(w=>w.channel)};}):[];
  const measured=hops.filter(h=>h.state!=='unknown'),bounds=band==='24'?[2400,2483.5]:[mosaic.start,mosaic.start+(mosaic.db.length-1)*mosaic.step],summary=windowStats(mosaic,(bounds[0]+bounds[1])/2,bounds[1]-bounds[0]);
  summary.saturated=base.segments.some(s=>s.saturated>0);
  this.result={mosaic,wifi,hops,summary,measured:measured.length,quiet:measured.filter(h=>h.state==='quiet').length,busy:measured.filter(h=>h.state==='busy').length,possibleHoppers:band==='24'&&hops.filter(h=>h.state!=='unknown'&&h.peakDb>15&&h.activity>0&&h.activity<.35&&!h.wifi.length).length>=8};return this.result;
 }
}
export function sampledChannels(mosaic,bands,band){
 return (band==='all'?bands:bands.filter(b=>b.code===band)).flatMap(b=>b.frequencies.map((frequency,i)=>{const s=windowStats(mosaic,frequency,20);return s.coverage<.9?null:{...s,band:b.code,channel:i+1,name:`${b.code}${i+1}`,frequency,excessDb:s.meanDb,peakDbfs:s.noiseDbfs+s.peakDb,occupied:s.activity*100,widths:Object.fromEntries(Object.entries(VIDEO_WIDTH).map(([system,width])=>[system,windowStats(mosaic,frequency,width)]))};}).filter(Boolean)).sort((a,b)=>a.frequency-b.frequency);
}

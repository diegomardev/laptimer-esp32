// Spectrum-shape estimates, not protocol or video decoding. GPL-3.0-or-later.
// Independent implementation; see THIRD_PARTY_NOTICES.md for research references.
const HDZERO=[5658,5695,5732,5769,5806,5843,5880,5917,5705,5740,5760,5800,5362,5399,5436,5473,5510,5547,5584,5621];
const median=a=>{const sorted=[...a].sort((a,b)=>a-b);return sorted.length?sorted[Math.floor(sorted.length/2)]:NaN;};
const quantile=(a,q)=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor((s.length-1)*q)];};
export const SIGNAL_COLORS=['#69bde4','#d8a56a','#b193e9','#76c5aa','#e198b5','#b4c567'];
export const SIGNAL_LABELS={wifi:'Compatible con WiFi',hdzero:'Compatible con HDZero',analog:'Analógico probable',burst:'Digital a ráfagas · DJI/WiFi posible',digital:'Digital sin identificar',narrow:'Señal estrecha',unknown:'Desconocida'};
export function signalShortLabel(signal,language='es'){
 const en=language==='en';
 return {analog:en?'Analog':'Analógico',hdzero:'HDZero',wifi:'WiFi',burst:'DJI/WiFi',digital:'Digital',narrow:en?'Narrowband':'Estrecha',unknown:en?'Unknown':'Desconocida'}[signal?.kind]??(en?'Unknown':'Desconocida');
}


// Join only measured bins. Prefer the LO closest to a bin, and preserve holes
// and missing band edges: an incomplete block cannot establish its true width.
export function spectrumMosaic(store){
 const segments=[...store.segments.entries()].map(([key,s])=>{
  const f=s.latest,rawStart=f.loKhz/1000+f.startOffHz/1e6,step=f.binHz/1e6;
  const offset=store.deviceMode?Math.max(0,Math.ceil((-24-f.startOffHz/1e6)/step)):0,last=store.deviceMode?Math.min(f.db?.length??0,Math.floor((24-f.startOffHz/1e6)/step)+1):f.db?.length,start=rawStart+offset*step;
  if(!Number.isFinite(start)||!Number.isFinite(step)||step<=0||!f.db?.length||f.db.length>16384)return null;
  const values=Array.from(f.db).slice(offset,last);if(!values.length)return null;const floor=store.deviceMode?quantile(values.filter(Number.isFinite),.2):store.floorByLo.get(key);
  return {key,start,step,offset,end:start+(values.length-1)*step,values,lo:f.loKhz/1000,seq:f.seq,saturated:f.saturated??0,floor:Number.isFinite(floor)?floor:quantile(values.filter(Number.isFinite),.2)};
 }).filter(s=>s&&Number.isFinite(s.floor)).sort((a,b)=>a.lo-b.lo).slice(0,64);
 if(!segments.length)return null;
 // A wide occupied step can raise its own percentile floor. A neighbouring
 // measured step bounds that rise, with allowance for the receiver's slope.
 for(let i=1;i<segments.length;i++){const a=segments[i-1],b=segments[i];if(b.lo-a.lo<70)b.floor=Math.min(b.floor,a.floor+2+(b.lo-a.lo)*.04);}
 for(let i=segments.length-2;i>=0;i--){const a=segments[i],b=segments[i+1];if(b.lo-a.lo<70)a.floor=Math.min(a.floor,b.floor+2+(b.lo-a.lo)*.04);}
 const start=Math.min(...segments.map(s=>s.start)),end=Math.max(...segments.map(s=>s.end)),step=Math.max(.05,...segments.map(s=>s.step)),n=Math.ceil((end-start)/step)+1;
 if(!Number.isFinite(n)||n<1||n>16384)return null;
 const db=new Float32Array(n).fill(NaN),floor=new Float32Array(n).fill(NaN),owner=new Int16Array(n).fill(-1),distance=new Float32Array(n).fill(Infinity);
 for(const [j,s]of segments.entries())for(let i=Math.max(0,Math.ceil((s.start-start)/step));i<n&&start+i*step<=s.end+step*.1;i++){
  const mhz=start+i*step,k=Math.round((mhz-s.start)/s.step),value=s.values[k],d=Math.abs(mhz-s.lo);
  if(Number.isFinite(value)&&d<distance[i]){db[i]=value;floor[i]=s.floor;owner[i]=j;distance[i]=d;}
 }
 return {start,step,db,floor,owner,segments};
}
export function detectSpectrumSignals(m){
 if(!m)return [];
 const excess=Array.from(m.db,(v,i)=>Number.isFinite(v)?v-m.floor[i]:NaN),smooth=excess.map((v,i)=>Number.isFinite(v)?median(excess.slice(Math.max(0,i-1),i+2).filter(Number.isFinite)):NaN),regions=[];
 for(let i=0;i<smooth.length;){
  if(!(smooth[i]>=6)){i++;continue;}const first=i;let last=i;
  while(i+1<smooth.length){
   if(smooth[i+1]>=6){last=++i;continue;}
   let next=i+1;while(next<smooth.length&&Number.isFinite(smooth[next])&&smooth[next]<6&&(next-last)*m.step<=.5)next++;
   if(next<smooth.length&&Number.isFinite(smooth[next])&&smooth[next]>=6&&(next-last)*m.step<=.5){i=last=next;continue;}break;
  }
  i=last+1;
  const values=Array.from(m.db.slice(first,last+1)),top=Math.max(...values),snr=Math.max(...excess.slice(first,last+1));if(snr<10)continue;
  const width=(last-first+1)*m.step,trim=Math.floor(values.length*.15),core=values.slice(trim,Math.max(trim+1,values.length-trim)),mid=median(core),flatness=core.filter(v=>Math.abs(v-mid)<=3).length/core.length,ripple=quantile(core,.9)-quantile(core,.1);
  const owners=[...new Set(Array.from(m.owner.slice(first,last+1)))].filter(i=>i>=0).map(i=>m.segments[i].key),left=m.start+(first-.5)*m.step,right=m.start+(last+.5)*m.step;
  const clipped=first===0||last===smooth.length-1||!Number.isFinite(smooth[first-1])||!Number.isFinite(smooth[last+1]);
  regions.push({startMhz:left,endMhz:right,centerMhz:(left+right)/2,widthMhz:width,peakDbfs:top,snrDb:snr,flatness,rippleDb:ripple,peakinessDb:top-mid,clipped,owners,saturated:owners.some(key=>m.segments.find(s=>s.key===key)?.saturated>0),resolutionMhz:m.step});
 }
 return regions.sort((a,b)=>b.snrDb-a.snrDb).slice(0,32).sort((a,b)=>a.centerMhz-b.centerMhz);
}
export function estimateSignalType(signal){
 const s=signal,history=s.observations??[],presence=history.length?history.filter(Boolean).length/history.length:1;
 const sampled=history.length>=6,missing=sampled&&history.filter(v=>!v).length>=2,shapeFlat=s.flatness>=.65&&s.rippleDb<=7;
 if(s.saturated)return {kind:'unknown',confidence:'low',reason:'La captura está saturada. Revisa la ganancia en Calibración y repite el barrido.'};
 if(s.clipped)return {kind:'unknown',confidence:'low',reason:'El bloque llega al límite de cobertura; su ancho está incompleto.'};
 if(s.widthMhz<3)return {kind:'narrow',confidence:'low',reason:'Señal demasiado estrecha para asignar un sistema de vídeo.'};
 if(s.widthMhz>45)return {kind:'unknown',confidence:'low',reason:'Bloque muy ancho: puede incluir varias señales o interferencia.'};
 if(shapeFlat&&missing)return {kind:'burst',confidence:'low',reason:'Bloque plano con apariciones y ausencias. El espectro no distingue DJI de WiFi.'};
 if(shapeFlat){
  const onHdz=HDZERO.some(f=>Math.abs(f-s.centerMhz)<=2),wide=s.widthMhz>=22&&s.widthMhz<=31,narrow=s.widthMhz>=14&&s.widthMhz<22;
  if(onHdz&&(wide||narrow))return {kind:'hdzero',mode:wide?'wide':'narrow',confidence:sampled&&presence>=.9?'medium':'low',reason:wide?'Ancho y centro compatibles con HDZero de 27 MHz; otros sistemas pueden parecerse.':'Ancho y centro compatibles con HDZero de 17 MHz; otros sistemas pueden parecerse.'};
  return {kind:'digital',confidence:'low',reason:'Bloque plano compatible con una señal digital. Sin identificación de protocolo.'};
 }
 if(s.widthMhz>=5&&s.widthMhz<=24&&s.peakinessDb>=4&&s.rippleDb>=6&&s.flatness<.65)return {kind:'analog',confidence:sampled&&!missing?'medium':'low',reason:'Espectro irregular con picos, compatible con vídeo FM analógico. No se ha comprobado el sincronismo.'};
 return {kind:'unknown',confidence:'low',reason:'La forma del espectro no permite una estimación fiable.'};
}
export class SignalClassifier{
 constructor(){this.reset();}
 reset(){this.tracks=[];this.serial=0;this.lastUpdate=-Infinity;this.sequences=new Map();}
 update(store,at=performance.now()){
  if(at-this.lastUpdate<250)return this.signals(at);this.lastUpdate=at;
  const m=spectrumMosaic(store);if(!m){this.tracks=[];return [];}
  const fresh=new Set();for(const s of m.segments){if(s.seq===undefined||this.sequences.get(s.key)!==s.seq)fresh.add(s.key);this.sequences.set(s.key,s.seq);}
  if(!fresh.size)return this.signals(at);
  const candidates=detectSpectrumSignals(m),matched=new Set();
  for(const candidate of candidates){
   if(!candidate.owners.some(key=>fresh.has(key)))continue;
   const eligible=this.tracks.filter(t=>!matched.has(t.id)&&at-t.lastSeen<=5000&&Math.abs(t.centerMhz-candidate.centerMhz)<=Math.max(1.5,Math.min(t.widthMhz,candidate.widthMhz)*.2));
   const prior=eligible.sort((a,b)=>Math.abs(a.centerMhz-candidate.centerMhz)-Math.abs(b.centerMhz-candidate.centerMhz))[0];
   const track=prior??{id:'signal-'+(++this.serial),number:this.serial,observations:[]};
   Object.assign(track,candidate,{lastSeen:at,present:true,observations:[...track.observations,true].slice(-24)});matched.add(track.id);if(!prior)this.tracks.push(track);
  }
  for(const track of this.tracks)if(!matched.has(track.id)){
   // A missing sweep segment is not evidence that a transmitter went off.
   const covering=m.segments.filter(s=>fresh.has(s.key)&&track.centerMhz>=s.start&&track.centerMhz<=s.end);
   if(covering.length){track.observations=[...track.observations,false].slice(-24);track.present=false;}
  }
  this.tracks=this.tracks.filter(t=>at-t.lastSeen<=5000).sort((a,b)=>b.lastSeen-a.lastSeen||b.snrDb-a.snrDb).slice(0,32);return this.signals(at);
 }
 signals(at){return this.tracks.filter(t=>at-t.lastSeen<=5000).map(t=>({...t,...estimateSignalType(t),color:SIGNAL_COLORS[(t.number-1)%SIGNAL_COLORS.length]})).sort((a,b)=>a.centerMhz-b.centerMhz);}
}

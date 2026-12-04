import { BANDS } from './bands.mjs?v=20261202-usb';

// Original, simplified demo model. UI inspiration: Pwn3dP4nd4/FPVDesktopWiFiReceiver.
// No RF hardware is read and no third-party advisor algorithm is incorporated.
export function simulatedSpectrum(timeMs) {
  const noiseDbfs=-92,stepMhz=.125;
  const burstOn=Math.floor(timeMs/700)%4!==2;
  const values=Array.from({length:5601},(_,i)=>{
    const frequency=5300+i*stepMhz;
    let level=noiseDbfs+1.1*Math.sin(i*.11+timeMs*.0007)+.6*Math.cos(i*.79);
    // FM-like irregular spectrum; no true video-sync evidence is supplied.
    const analogDistance=Math.abs(frequency-5732);
    if(analogDistance<10){const edge=Math.min(1,(10-analogDistance)/1.2),shape=-68+17*Math.exp(-(((frequency-5730)/1.3)**2))+8*Math.exp(-(((frequency-5736)/2)**2));level=Math.max(level,noiseDbfs+(shape-noiseDbfs)*edge);}
    // Continuous flat block of 27 MHz on an HDZero-compatible channel.
    const hdzDistance=Math.abs(frequency-5806);
    if(hdzDistance<13.8){const edge=Math.min(1,(13.8-hdzDistance)/.5),shape=-51+.8*Math.sin(i*.41);level=Math.max(level,noiseDbfs+(shape-noiseDbfs)*edge);}
    // Slow synthetic bursts illustrate observation changes, not DJI's 2.5 ms frame.
    const digitalDistance=Math.abs(frequency-5885);
    if(burstOn&&digitalDistance<9.3){const edge=Math.min(1,(9.3-digitalDistance)/.5),shape=-55+.6*Math.sin(i*.37);level=Math.max(level,noiseDbfs+(shape-noiseDbfs)*edge);}
    return level;
  });
  return {source:'simulation',seq:Math.floor(timeMs/100),minMhz:5300,stepMhz,noiseDbfs,values};
}

export function analyzeChannels(frame,bandCode='R') {
  if(!frame)return [];
  if(!Array.isArray(frame.values)||frame.values.some(v=>!Number.isFinite(v))||!Number.isFinite(frame.noiseDbfs)||!Number.isFinite(frame.minMhz)||!Number.isFinite(frame.stepMhz)||frame.stepMhz<=0)throw new Error('Invalid spectrum');
  const bands=bandCode==='all'?BANDS:BANDS.filter(b=>b.code===bandCode);
  return bands.flatMap(b=>b.frequencies.map((frequency,i)=>{
    const start=Math.ceil((frequency-10-frame.minMhz)/frame.stepMhz),end=Math.floor((frequency+10-frame.minMhz)/frame.stepMhz);
    if(start<0||end>=frame.values.length||end<start)return null;
    const values=frame.values.slice(start,end+1);
    const excessDb=10*Math.log10(values.reduce((sum,v)=>sum+10**((v-frame.noiseDbfs)/10),0)/values.length);
    return {band:b.code,channel:i+1,name:`${b.code}${i+1}`,frequency,excessDb,peakDbfs:Math.max(...values),occupied:values.filter(v=>v-frame.noiseDbfs>10).length/values.length*100};
  }).filter(Boolean)).sort((a,b)=>a.frequency-b.frequency);
}

// Choose as many requested channels as possible, then minimize total excess
// energy under the spacing constraint. This is not a guarantee of RF quality.
export function recommendChannels(candidates,count,spacingMhz=37) {
  if(!Number.isInteger(count)||count<1||count>8||!Number.isFinite(spacingMhz)||spacingMhz<1)throw new Error('Invalid selection constraints');
  const unique=new Map();
  for(const candidate of candidates){
    if(!Number.isFinite(candidate.frequency)||!Number.isFinite(candidate.excessDb)||candidate.excessDb>=12)continue;
    if(!unique.has(candidate.frequency)||unique.get(candidate.frequency).excessDb>candidate.excessDb)unique.set(candidate.frequency,candidate);
  }
  const sorted=[...unique.values()].sort((a,b)=>a.frequency-b.frequency);
  const dp=Array.from({length:sorted.length+1},()=>Array(count+1).fill(null));
  dp[0][0]={cost:0,picks:[]};
  for(let i=1;i<=sorted.length;i++){
    const candidate=sorted[i-1];let previous=i-2;
    while(previous>=0&&candidate.frequency-sorted[previous].frequency<spacingMhz)previous--;
    for(let k=0;k<=count;k++){
      const skip=dp[i-1][k];
      const before=k?dp[previous+1][k-1]:null;
      const take=before?{cost:before.cost+candidate.excessDb,picks:[...before.picks,candidate]}:null;
      dp[i][k]=take&&(!skip||take.cost<skip.cost)?take:skip;
    }
  }
  for(let k=count;k>=0;k--)if(dp[sorted.length][k])return dp[sorted.length][k].picks;
  return [];
}

export function simulatedSpectrum24(timeMs){
 const minMhz=2400,stepMhz=.125,noiseDbfs=-92,hop=ELRS_DEMO_HOPS[Math.floor(timeMs/100)%ELRS_DEMO_HOPS.length];
 const values=Array.from({length:669},(_,i)=>{const f=minMhz+i*stepMhz;let db=noiseDbfs+Math.sin(i*.7+timeMs*.001);
  if(Math.abs(f-2437)<8.3&&Math.floor(timeMs/400)%5!==0)db=-57+Math.sin(i*.4);
  if(Math.abs(f-hop)<.4)db=-49+Math.sin(i);return db;});
 return {source:'simulation',seq:Math.floor(timeMs/100),minMhz,stepMhz,noiseDbfs,values};
}
const ELRS_DEMO_HOPS=[2401.4,2477.4,2406.4,2467.4,2412.4,2470.4,2418.4,2462.4,2423.4,2474.4];

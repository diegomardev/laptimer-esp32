import { BANDS } from './bands.mjs?v=20261202-widscan-panorama';

// Original, simplified demo model. UI inspiration: Pwn3dP4nd4/FPVDesktopWiFiReceiver.
// No RF hardware is read and no third-party advisor algorithm is incorporated.
export function simulatedSpectrum(timeMs) {
  const noiseDbfs=-92,stepMhz=.125;
  const carriers=[{center:5732,width:7,peak:-39},{center:5800,width:16,peak:-52},{center:5885,width:9,peak:-47}];
  const values=Array.from({length:5601},(_,i)=>{
    const frequency=5300+i*stepMhz;
    let level=noiseDbfs+1.8*Math.sin(i*stepMhz*.47+timeMs*.0007)+.9*Math.cos(i*stepMhz*.91)+.8*Math.sin(i*1.73+timeMs*.003);
    for(const c of carriers){
      const envelope=Math.exp(-(((frequency-c.center)/c.width)**4));
      const peak=c.peak+2*Math.sin(timeMs*.001+c.center);
      level=Math.max(level,noiseDbfs+(peak-noiseDbfs)*envelope);
    }
    // Intermittent synthetic burst illustrates why a peak hold is useful.
    if(Math.sin(timeMs*.001)>0.6)level=Math.max(level,noiseDbfs+24*Math.exp(-(((frequency-5680)/5)**2)));
    return level;
  });
  return {source:'simulation',minMhz:5300,stepMhz,noiseDbfs,values};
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

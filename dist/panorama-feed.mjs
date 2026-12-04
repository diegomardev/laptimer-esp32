// Adapter from Laptimer spectrum frames to the widscan58 Panorama interface.
// SPDX-License-Identifier: GPL-3.0-or-later
export class PanoramaFeed {
  constructor(onChange=()=>{}){this.onChange=onChange;this.segments=new Map();this.floorByLo=new Map();this.spursKhz=[];this.waterfallVersion=0;this.frame=null;this.hold=[];this.average=[];this.profile={scale:1,band_khz:[5300000,6000000],channels:[],rssi_hz:5e6,search_hz:12e6};this.status=null;this.start=performance.now();}
  now(){return (performance.now()-this.start)/1000;}
  configure([lo,hi],channels){
    this.profile={...this.profile,band_khz:[lo*1000,hi*1000],channels:channels.map(c=>({name:c.name,khz:c.frequency*1000}))};if(!this.deviceMode)this.refresh();
  }
  ingest(frame){
    if(!Array.isArray(frame?.values)||!frame.values.length||frame.values.some(v=>!Number.isFinite(v))||!Number.isFinite(frame.minMhz)||!Number.isFinite(frame.stepMhz)||frame.stepMhz<=0||!Number.isFinite(frame.noiseDbfs))throw new Error('Invalid spectrum');
    const changed=!this.frame||this.frame.minMhz!==frame.minMhz||this.frame.stepMhz!==frame.stepMhz||this.frame.values.length!==frame.values.length;
    if(changed){this.hold=Float32Array.from(frame.values);this.average=Float32Array.from(frame.values,v=>10**(v/10));}
    else for(let i=0;i<frame.values.length;i++){this.hold[i]=Math.max(this.hold[i],frame.values[i]);this.average[i]+=.05*(10**(frame.values[i]/10)-this.average[i]);}
    this.frame=frame;this.waterfallVersion++;this.refresh();
  }
  refresh(){
    this.segments.clear();this.floorByLo.clear();if(!this.frame)return;
    const f=this.frame,[lo,hi]=this.profile.band_khz.map(v=>v/1000),first=Math.max(0,Math.ceil((lo-f.minMhz)/f.stepMhz)),last=Math.min(f.values.length-1,Math.floor((hi-f.minMhz)/f.stepMhz));if(last<first)return;
    const start=f.minMhz+first*f.stepMhz,center=(start+f.minMhz+last*f.stepMhz)/2,key=center*1000;
    this.segments.set(key,{latest:{seq:f.seq,loKhz:key,startOffHz:(start-center)*1e6,binHz:f.stepMhz*1e6,db:Float32Array.from(f.values.slice(first,last+1))},maxHold:this.hold.slice(first,last+1),avg:this.average.slice(first,last+1)});
    this.floorByLo.set(key,f.noiseDbfs);this.status={enabled:2**this.profile.channels.length-1,rssi_hz:this.profile.rssi_hz,search_hz:this.profile.search_hz,plan:[{lo_khz:key}]};
  }
  ingestDevice(spectrum){
    const key=spectrum.loKhz,prior=this.segments.get(key),db=spectrum.db;
    if(!db?.length)return;
    const maxHold=Float32Array.from(db,(v,i)=>Math.max(v,prior?.maxHold?.[i]??-Infinity));
    const avg=Float32Array.from(db,(v,i)=>{const power=10**(v/10),before=prior?.avg?.[i]??power;return before+.05*(power-before);});
    this.segments.set(key,{latest:spectrum,maxHold,avg});
    const sorted=Array.from(db).filter((_,i)=>Math.abs(spectrum.startOffHz+i*spectrum.binHz)<=24000000).sort((a,b)=>a-b);this.floorByLo.set(key,sorted[Math.floor(sorted.length*.2)]);
    this.status={enabled:2**this.profile.channels.length-1,rssi_hz:this.profile.rssi_hz,search_hz:this.profile.search_hz,plan:[...this.segments.keys()].map(lo_khz=>({lo_khz}))};this.waterfallVersion++;
  }
  resetHolds(){if(this.deviceMode){for(const segment of this.segments.values()){segment.maxHold=Float32Array.from(segment.latest.db);segment.avg=Float32Array.from(segment.latest.db,v=>10**(v/10));}this.onChange();return;}if(this.frame){this.hold=Float32Array.from(this.frame.values);this.average=Float32Array.from(this.frame.values,v=>10**(v/10));this.refresh();}this.onChange();}
}

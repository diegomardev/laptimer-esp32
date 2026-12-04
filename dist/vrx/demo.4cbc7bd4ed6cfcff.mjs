// SPDX-License-Identifier: GPL-3.0-only
// Synthetic test pattern, never presented as radio reception.
export function demoPackets(frameNumber,pixels=128){
 const packets=[];let seq=frameNumber*12;
 for(let first=0;first<576;first+=96){const payload=new Uint8Array(96*(8+pixels)),dv=new DataView(payload.buffer);
  for(let i=0;i<96;i++){const y=first+i,field=y%2,line=field?336+(y-1)/2:23+y/2,o=i*(8+pixels);dv.setUint16(o,line,true);payload[o+2]=8|(field?2:0);payload[o+3]=frameNumber&255;
   for(let x=0;x<pixels;x++){const bars=[.75,.6645,.52575,.44025,.30975,.22425,.0855,0];let v=bars[Math.min(7,Math.floor(x*8/pixels))];if(y>420)v=(Math.sin(x*.06+frameNumber*.1)+1)/2;if(Math.abs(x/pixels-((frameNumber%120)/120))<.035&&y>90&&y<350)v=1-v;payload[o+8+x]=Math.round(64+149*v);}
  }packets.push({header:{seq:seq++>>>0,lines:96,pixels,status:3,gap:0},payload});
 }return packets;
}

// Synthetic PAL bars with known YUV, never used for RF reception.
export function demoColorPackets(frameNumber,segments=16){
 const bars=[[.75,.75,.75],[.75,.75,0],[0,.75,.75],[0,.75,0],[.75,0,.75],[.75,0,0],[0,0,.75],[0,0,0]],packets=[];let seq=frameNumber*12+6;
 for(let first=0;first<576;first+=96){const payload=new Uint8Array(96*(10+2*segments)),dv=new DataView(payload.buffer);
  for(let i=0;i<96;i++){const y=first+i,field=y%2,line=field?336+(y-1)/2:23+y/2,o=i*(10+2*segments);dv.setUint16(o,line,true);payload[o+2]=8|(field?16:0);payload[o+3]=32;
   for(let k=0;k<segments;k++){const [r,g,b]=bars[Math.min(7,Math.floor(k*8/segments))],Y=.299*r+.587*g+.114*b;dv.setInt8(o+10+2*k,Math.round(.493*(b-Y)*149));dv.setInt8(o+11+2*k,Math.round(.877*(r-Y)*149));}}
  packets.push({header:{seq:seq++>>>0,lines:96,segments},payload});
 }return packets;
}

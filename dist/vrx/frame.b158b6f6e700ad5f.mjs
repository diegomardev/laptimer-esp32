// SPDX-License-Identifier: GPL-3.0-only
// VFL/VFC and Y'UV scales: ESPsoup / Peter Holzhauser, docs/espsoup-c5.md.
// Colour reconstruction follows tools/vfm_color_view.py: per-line burst
// reference, vertical interpolation/low-pass, horizontal interpolation, Y'UV RGB.
import {coherentTime,rowPlan} from './line-coherence.614ef51a05a0f80b.mjs';
export function activeRow(line,ntsc){
 if(ntsc){if(line>=22&&line<=261)return 2*(line-22);if(line>=285&&line<=524)return 2*(line-285)+1;}
 else{if(line>=23&&line<=310)return 2*(line-23);if(line>=336&&line<=623)return 2*(line-336)+1;}
 return -1;
}
const fresh=(time,at,ttl)=>Number.isFinite(time)&&at-time>=0&&at-time<=ttl;
export class VideoFrame{
 constructor(){this.colorEnabled=false;this.coherent=true;this.coherenceMs=80;this.autoColor=true;this.deinterlace=true;this.saturation=1;this.reset();}
 reset(keepPicture=false){const saved=keepPicture&&this.wholePicture?Object.fromEntries(['wholePicture','completeFrames','pictureTimes','width','height','ntsc','output','lastPacket','receivedLines'].map(k=>[k,this[k]])):null;this.wholePicture=null;this.completeFrames=0;this.pictureTimes=[];this.width=128;this.height=576;this.ntsc=false;this.allocateLuma();this.allocateColor(16);this.lastPacket=-Infinity;this.lastSeq=null;this.locked=false;this.receivedLines=0;this.receivedColorLines=0;this.gapSamples=0;if(saved)Object.assign(this,saved);}
 allocateLuma(){this.latestLumaStamp=0;this.latestLumaAt=-Infinity;this.hasLumaStamp=false;this.data=new Float32Array(this.width*this.height);this.rowAt=new Float64Array(this.height).fill(-Infinity);this.rowStamp=new Uint32Array(this.height);this.output=new Uint8ClampedArray(this.width*this.height*4);}
 allocateColor(segments){this.chromaGain=1;this.burstHistory=[];this.segments=segments;this.uv=new Float32Array(this.height*segments*2);this.colorAt=new Float64Array(this.height).fill(-Infinity);this.colorStamp=new Uint32Array(this.height);this.weakAt=new Float64Array(this.height).fill(-Infinity);}
 acceptSequence(seq){if(this.lastSeq!==null){const delta=(seq-this.lastSeq)>>>0;if(!delta||delta>=0x80000000)return false;}this.lastSeq=seq;return true;}
 ingest({header:h,payload},at=performance.now()){
  if(payload.length!==h.lines*(8+h.pixels))throw Error('Incomplete line payload');
  if(!this.acceptSequence(h.seq))return false;this.gapSamples+=h.gap;
  const ntsc=Boolean(h.status&4);if(ntsc!==this.ntsc||h.pixels!==this.width){this.ntsc=ntsc;this.width=h.pixels;this.height=ntsc?480:576;this.allocateLuma();this.allocateColor(this.segments);}
  this.lastPacket=at;this.locked=Boolean(h.status&2);if(!this.locked)return false;
  const dv=new DataView(payload.buffer,payload.byteOffset,payload.byteLength);let changed=false;
  for(let i=0;i<h.lines;i++){const o=i*(8+h.pixels),line=dv.getUint16(o,true),flags=dv.getUint8(o+2);
   if(!(flags&8)||(flags&4)||(flags&64)||Boolean(flags&32)!==ntsc)continue;
   const row=activeRow(line,ntsc);if(row<0)continue;
   // Keep headroom until the final RGB conversion, rather than clipping Y first.
   for(let x=0;x<this.width;x++)this.data[row*this.width+x]=(payload[o+8+x]-64)*255/149;
   this.rowAt[row]=at;this.rowStamp[row]=dv.getUint32(o+4,true);
   if(!this.hasLumaStamp||((this.rowStamp[row]-this.latestLumaStamp)|0)>=0){this.latestLumaStamp=this.rowStamp[row];this.latestLumaAt=at;this.hasLumaStamp=true;}this.receivedLines++;changed=true;
  }
  return changed;
 }
 ingestPicture({header:h,payload},at=performance.now()){
  if(payload.length!==h.bytes||h.bytes!==h.height*(h.width+h.segments))throw Error('Incomplete picture');
  if(!this.acceptSequence(h.seq))return false;
  // Commit one immutable, complete picture. No earlier rows or UV are retained.
  this.width=h.width;this.height=h.height;this.ntsc=h.standard===2;
  this.output=new Uint8ClampedArray(this.width*this.height*4);
  this.wholePicture={payload:payload.slice(),segments:h.segments};
  this.lastPacket=at;this.locked=true;this.completeFrames++;this.receivedLines+=h.height;
  this.pictureTimes.push(at);this.pictureTimes=this.pictureTimes.filter(t=>at-t<=1000);
  return true;
 }
 pictureRgba(at,ttl){
  const out=this.output,valid=true,p=this.wholePicture,n=p.segments,base=this.width*this.height,colors=this.colorEnabled&&n;
  const signed=x=>x>127?x-256:x;
  for(let y=0;y<this.height;y++)for(let x=0;x<this.width;x++){
   const o=(y*this.width+x)*4;let R=0,G=0,B=0;
   if(valid){
    const Y=(p.payload[y*this.width+x]-64)*255/149;let U=0,V=0;
    if(colors){
     const cx=(x+.5)*n/this.width-.5,cy=(y+.5)/2-.5;
     const left=Math.max(0,Math.min(n-1,Math.floor(cx))),right=Math.max(0,Math.min(n-1,Math.floor(cx)+1)),tx=Math.max(0,Math.min(1,cx-Math.floor(cx)));
     const top=Math.max(0,Math.min(this.height/2-1,Math.floor(cy))),bottom=Math.max(0,Math.min(this.height/2-1,Math.floor(cy)+1)),ty=Math.max(0,Math.min(1,cy-Math.floor(cy)));
     const sample=(row,c)=>signed(p.payload[base+2*(row*n+left)+c])*(1-tx)+signed(p.payload[base+2*(row*n+right)+c])*tx;
     U=(sample(top,0)*(1-ty)+sample(bottom,0)*ty)*255/149*this.saturation;
     V=(sample(top,1)*(1-ty)+sample(bottom,1)*ty)*255/149*this.saturation;
    }
    R=Y+V/.877;B=Y+U/.493;G=(Y-.299*R-.114*B)/.587;
   }
   out[o]=R;out[o+1]=G;out[o+2]=B;out[o+3]=255;
  }
  return out;
 }
 ingestColor({header:h,payload},at=performance.now()){
  const stride=10+2*h.segments;if(payload.length!==h.lines*stride)throw Error('Incomplete colour payload');
  if(!this.acceptSequence(h.seq)||!this.colorEnabled)return false;
  if(h.segments!==this.segments)this.allocateColor(h.segments);
  const dv=new DataView(payload.buffer,payload.byteOffset,payload.byteLength);let changed=false;
  for(let i=0;i<h.lines;i++){const o=i*stride,flags=payload[o+2];
   if(!(flags&8)||Boolean(flags&32)!==this.ntsc)continue;
   const row=activeRow(dv.getUint16(o,true),this.ntsc);if(row<0)continue;
   if((flags&4)||payload[o+3]<4){this.colorAt[row]=-Infinity;this.weakAt[row]=at;continue;}
   // Bounded automatic colour control, following ESPsoup's burst reference.
   // Median rejects individual noisy lines; do not amplify weak/noisy bursts.
   const burst=payload[o+3];if(burst>=16&&burst<=48){this.burstHistory.push(burst);if(this.burstHistory.length>31)this.burstHistory.shift();const ordered=[...this.burstHistory].sort((a,b)=>a-b),target=Math.max(.8,Math.min(1.25,32/ordered[ordered.length>>1]));this.chromaGain=this.burstHistory.length===1?target:this.chromaGain+.1*(target-this.chromaGain);}
   for(let k=0;k<2*this.segments;k++)this.uv[row*2*this.segments+k]=dv.getInt8(o+10+k)*255/149;
   this.colorAt[row]=at;this.weakAt[row]=-Infinity;this.colorStamp[row]=dv.getUint32(o+4,true);this.receivedColorLines++;changed=true;
  }
  return changed;
 }
 status(at=performance.now(),ttl=2000){
  if(this.wholePicture){const valid=fresh(this.lastPacket,at,Math.min(ttl,500)),times=this.pictureTimes.filter(t=>at-t<=1000),fps=times.length>=2?1000*(times.length-1)/(times.at(-1)-times[0]):0;return {width:this.width,height:this.height,standard:this.ntsc?'NTSC':'PAL',locked:valid,coverage:valid?1:0,colorCoverage:valid&&this.wholePicture.segments?1:0,color:this.colorEnabled,lines:this.receivedLines,frames:this.completeFrames,fps,whole:true,staleMs:Math.max(0,at-this.lastPacket),gapSamples:0};}
  let luma=0,color=0;for(let y=0;y<this.height;y++){luma+=fresh(this.rowAt[y],at,ttl);color+=fresh(this.colorAt[y],at,1500);}return {width:this.width,height:this.height,standard:this.ntsc?'NTSC':'PAL',locked:this.locked&&fresh(this.lastPacket,at,ttl),coverage:luma/this.height,colorCoverage:color/this.height,color:this.colorEnabled,lines:this.receivedLines,colorLines:this.receivedColorLines,gapSamples:this.gapSamples};}
 colorPlane(at){
  const stride=2*this.segments,plane=new Float32Array(this.height*stride),rows=[];
  for(let y=0;y<this.height;y++)if(fresh(this.colorAt[y],at,1500))rows.push(y);
  if(!rows.length)return plane;
  // Interpolate only nearby, fresh measurements. Weak bursts must stay neutral.
  let j=0;
  for(let y=0;y<this.height;y++){
   if(fresh(this.weakAt[y],at,1500))continue;
   while(j+1<rows.length&&rows[j+1]<=y)j++;
   const a=rows[j]<=y?rows[j]:rows[0],b=rows[j]<y&&j+1<rows.length?rows[j+1]:a;
   if(Math.min(Math.abs(y-a),Math.abs(y-b))>64)continue;
   const mix=a===b?0:Math.max(0,Math.min(1,(y-a)/(b-a)));
   for(let k=0;k<stride;k++)plane[y*stride+k]=this.uv[a*stride+k]*(1-mix)+this.uv[b*stride+k]*mix;
  }
  // Six-row chroma low-pass, following the reference receiver's measured setting.
  const smooth=new Float32Array(plane.length);
  for(let y=0;y<this.height;y++){
   if(fresh(this.weakAt[y],at,1500))continue;
   for(let dy=-2;dy<=3;dy++){const yy=Math.max(0,Math.min(this.height-1,y+dy));for(let k=0;k<stride;k++)smooth[y*stride+k]+=plane[yy*stride+k]/6;}
  }
  return smooth;
 }
 lumaPlan(at,ttl){
  const rows=[];
  for(let y=0;y<this.height;y+=this.deinterlace?2:1){
   let source=y;
   if(this.deinterlace){const other=Math.min(y+1,this.height-1),delta=(this.rowStamp[other]-this.rowStamp[y])|0;if(this.rowAt[other]>this.rowAt[y]||(this.rowAt[other]===this.rowAt[y]&&delta>0))source=other;}
   if(!fresh(this.rowAt[source],at,ttl)||!coherentTime(this.rowStamp[source],this.rowAt[source],this.latestLumaStamp,this.latestLumaAt,this.coherenceMs))continue;
   rows.push({y,source});if(this.deinterlace&&y+1<this.height)rows.push({y:y+1,source});
  }
  return rowPlan(rows,this.height);
 }
 rgba(at=performance.now(),ttl=2000){
  if(this.wholePicture)return this.pictureRgba(at,Math.min(ttl,500));
  const out=this.output,uv=this.colorEnabled?this.colorPlane(at):null,stride=2*this.segments,colorGain=this.saturation*(this.autoColor?this.chromaGain:1),plan=this.coherent?this.lumaPlan(at,ttl):null;
  for(let y=0;y<this.height;y++){
   // Bob deinterlacing: use the freshest row in each field pair instead of
   // weaving differently aged fields across moving objects.
   const pair=y&~1,other=Math.min(pair+1,this.height-1);
   const source=this.deinterlace?(this.rowAt[pair]>=this.rowAt[other]?pair:other):y;
   const line=plan?.[y],valid=plan?Boolean(line):fresh(this.rowAt[source],at,ttl);
   for(let x=0;x<this.width;x++){
    const o=(y*this.width+x)*4;if(!valid){out[o]=out[o+1]=out[o+2]=0;out[o+3]=255;continue;}
    const Y=plan?this.data[line.a*this.width+x]*(1-line.mix)+this.data[line.b*this.width+x]*line.mix:this.data[source*this.width+x];let U=0,V=0;
    if(uv){const cx=(x+.5)*this.segments/this.width-.5,left=Math.max(0,Math.min(this.segments-1,Math.floor(cx))),right=Math.max(0,Math.min(this.segments-1,Math.floor(cx)+1)),t=Math.max(0,Math.min(1,cx-Math.floor(cx)));
     U=(uv[y*stride+left*2]*(1-t)+uv[y*stride+right*2]*t)*colorGain;
     V=(uv[y*stride+left*2+1]*(1-t)+uv[y*stride+right*2+1]*t)*colorGain;}
    const R=Y+V/.877,B=Y+U/.493,G=(Y-.299*R-.114*B)/.587;
    out[o]=R;out[o+1]=G;out[o+2]=B;out[o+3]=255;
   }
  }
  return out;
 }
}

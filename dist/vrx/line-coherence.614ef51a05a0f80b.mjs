// SPDX-License-Identifier: GPL-3.0-only
// VFL/VFC t16 is an unsigned 32-bit capture time in 1/16 microseconds.
export const captureAgeMs=(latest,stamp)=>((latest-stamp)|0)/16000;
export function coherentTime(stamp,seen,latestStamp,latestSeen,windowMs){
 return Number.isFinite(seen)&&latestSeen-seen<=windowMs&&Math.abs(captureAgeMs(latestStamp,stamp))<=windowMs;
}
// Plan interpolation once per picture, then reuse it for all pixels. Missing
// rows never fall back to older imagery. Limit the vertical reach at RF loss.
export function rowPlan(rows,height,maxDistance=16){
 const plan=new Array(height);if(!rows.length)return plan;let j=0;
 for(let y=0;y<height;y++){
  while(j+1<rows.length&&rows[j+1].y<=y)j++;
  const a=rows[j].y<=y?rows[j]:rows[0],b=rows[j].y<y&&j+1<rows.length?rows[j+1]:a;
  if(Math.min(Math.abs(y-a.y),Math.abs(y-b.y))>maxDistance)continue;
  if(b.y-a.y>2*maxDistance){const nearest=Math.abs(y-a.y)<=Math.abs(y-b.y)?a:b;plan[y]={a:nearest.source,b:nearest.source,mix:0};continue;}
  plan[y]={a:a.source,b:b.source,mix:a.y===b.y?0:Math.max(0,Math.min(1,(y-a.y)/(b.y-a.y)))};
 }
 return plan;
}

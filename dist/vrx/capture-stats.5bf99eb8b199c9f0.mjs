// SPDX-License-Identifier: GPL-3.0-only
// Optional live device counters, independent of complete picture delivery.
const fields=['elapsed_ms','blocks','lines','vsyncs','frames','dropped','ny','height','nc','lost','late','status'];
export function parseCaptureStats(line){
 if(!line.startsWith('VFS '))return null;
 try{const input=JSON.parse(line.slice(4));if(!input||Array.isArray(input))return null;
  const value={};for(const name of fields){const n=input[name];if(!Number.isSafeInteger(n)||n<0)return null;value[name]=n;}
  if(value.status>15||![0,120,144].includes(value.height)||value.ny>144||value.nc>72)return null;
  return value;
 }catch{return null;}
}

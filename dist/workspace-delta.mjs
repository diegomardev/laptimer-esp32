// Transactional JSON changes. Keyed arrays retain unchanged heats and waveforms.
import {crc32} from './usb-parser.mjs?v=20261202-usb';
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keyed=a=>Array.isArray(a)&&a.every(v=>v&&typeof v==='object'&&typeof v.id==='string')&&new Set(a.map(v=>v.id)).size===a.length;
export function workspaceChanges(before,after){
 const ops=[];
 function walk(a,b,path){
  if(equal(a,b))return;
  if(Array.isArray(a)&&Array.isArray(b)){
   if(keyed(a)&&keyed(b)){
    const ids=a.map(v=>v.id),old=new Map(a.map(v=>[v.id,v]));
    for(let i=0;i<b.length;i++){
     const j=ids.indexOf(b[i].id,i);
     if(j<0){ops.push(['splice',path,i,0,b[i]]);ids.splice(i,0,b[i].id);}
     else{if(j!==i){ops.push(['move',path,j,i]);ids.splice(i,0,ids.splice(j,1)[0]);}walk(old.get(b[i].id),b[i],[...path,i]);}
    }
    if(ids.length>b.length)ops.push(['splice',path,b.length,ids.length-b.length]);
   }else{
    const shared=Math.min(a.length,b.length);for(let i=0;i<shared;i++)walk(a[i],b[i],[...path,i]);
    if(b.length>a.length)ops.push(['splice',path,a.length,0,...b.slice(a.length)]);
    else if(a.length>b.length)ops.push(['splice',path,b.length,a.length-b.length]);
   }
   return;
  }
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b)){
   for(const key of Object.keys(a))if(!Object.hasOwn(b,key))ops.push(['del',[...path,key]]);
   for(const key of Object.keys(b))if(!Object.hasOwn(a,key))ops.push(['set',[...path,key],b[key]]);else walk(a[key],b[key],[...path,key]);
   return;
  }
  ops.push(['set',path,b]);
 }
 walk(before,after,[]);return ops;
}
const bad=()=>{throw Error('Actualización incremental no válida.');};
const safePath=path=>Array.isArray(path)&&path.length<=40&&path.every(v=>(typeof v==='string'&&!['__proto__','prototype','constructor'].includes(v))||(Number.isSafeInteger(v)&&v>=0));
export function applyWorkspaceChanges(state,ops){
 if(!Array.isArray(ops)||ops.length>50000)bad();const next=structuredClone(state);
 const target=path=>{let v=next;for(const key of path){if(!v||typeof v!=='object'||!Object.hasOwn(v,key))bad();v=v[key];}return v;};
 for(const op of ops){
  if(!Array.isArray(op)||!safePath(op[1]))bad();const [type,path]=op;
  if(type==='set'||type==='del'){
   if(!path.length||op.length!==(type==='set'?3:2))bad();const p=target(path.slice(0,-1)),key=path.at(-1);
   if(!p||typeof p!=='object'||Array.isArray(p)&&(!Number.isSafeInteger(key)||key>=p.length||type==='del'))bad();
   if(type==='set')p[key]=structuredClone(op[2]);else{if(!Object.hasOwn(p,key))bad();delete p[key];}
  }else if(type==='splice'){
   const a=target(path),[i,n]=op.slice(2,4);if(!Array.isArray(a)||!Number.isSafeInteger(i)||!Number.isSafeInteger(n)||i<0||i>a.length||n<0||n>a.length-i)bad();a.splice(i,n,...structuredClone(op.slice(4)));
  }else if(type==='move'){
   const a=target(path),[from,to]=op.slice(2);if(op.length!==4||!Array.isArray(a)||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<0||from>=a.length||to>=a.length)bad();a.splice(to,0,a.splice(from,1)[0]);
  }else bad();
 }
 return next;
}
export async function encodeDelta(before,after,base,hash){
 const packet={schema:1,base,hash,ops:workspaceChanges(before,after)};
 if(packet.ops.length>50000||packet.ops.some(op=>!safePath(op[1])||op[0]==='splice'&&op.length>25004)){const error=Error('Actualización incremental no válida.');error.code='DELTA_LIMIT';throw error;}
 const raw=new TextEncoder().encode(JSON.stringify(packet));
 if(raw.length>8*1024*1024)throw Error('La actualización supera el tamaño admitido.');
 const bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 return {bytes,crc:crc32(bytes),rawBytes:raw.length,packet};
}
export async function decodeDelta(bytes,base){
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),chunks=[];let total=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>8*1024*1024)throw Error('La actualización supera el tamaño admitido.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const raw=new Uint8Array(total);let at=0;for(const chunk of chunks){raw.set(chunk,at);at+=chunk.length;}
 const packet=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 if(packet?.schema!==1||packet.base!==base||!Number.isInteger(packet.hash)||packet.hash<0||packet.hash>0xffffffff||!Array.isArray(packet.ops))bad();return packet;
}

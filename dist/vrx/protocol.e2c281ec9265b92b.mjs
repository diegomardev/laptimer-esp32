// SPDX-License-Identifier: GPL-3.0-only
// VFL wire format: ESPsoup / Peter Holzhauser, docs/espsoup-c5.md.
const crcTable=Uint32Array.from({length:256},(_,value)=>{let c=value;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;});
export function crc32(bytes){let crc=0xffffffff;for(const byte of bytes)crc=(crc>>>8)^crcTable[(crc^byte)&255];return (crc^0xffffffff)>>>0;}
const integer=(s,max=0xffffffff)=>/^\d+$/.test(s)&&Number.isSafeInteger(Number(s))&&Number(s)<=max;
export function vflHeader(line){
 const p=line.split(/\s+/);if(p.length!==10||p[0]!=='VFL'||!integer(p[1])||!integer(p[2],Number.MAX_SAFE_INTEGER)||!integer(p[3],256)||!integer(p[4],256)||Number(p[4])<16||!integer(p[5])||! /^[0-9a-f]{8}$/i.test(p[6])||! /^-?\d{1,9}$/.test(p[7])||! /^-?\d{1,9}$/.test(p[8])||!integer(p[9],15))throw Error('Invalid VFL header');
 const [seq,atUs,lines,pixels,gap]=p.slice(1,6).map(Number),bytes=lines*(8+pixels);if(bytes>65536)throw Error('VFL payload too large');
 return {seq,atUs,lines,pixels,gap,crc:parseInt(p[6],16),tipKhz:Number(p[7]),blankKhz:Number(p[8]),status:Number(p[9]),bytes};
}
export function vfcHeader(line){
 const p=line.split(/\s+/);
 if(p.length!==8||p[0]!=='VFC'||!integer(p[1])||!integer(p[2],Number.MAX_SAFE_INTEGER)||!integer(p[3],256)||!integer(p[4],130)||Number(p[4])<10||Number(p[4])%2||!integer(p[5],625)||! /^[0-9a-f]{8}$/i.test(p[6])||![1,2,4].includes(Number(p[7])))throw Error('Invalid VFC header');
 const [seq,atUs,lines,fieldSize,every]=p.slice(1,6).map(Number),segments=(fieldSize-2)/2,bytes=lines*(10+2*segments);
 return {seq,atUs,lines,segments,every,step:Number(p[7]),crc:parseInt(p[6],16),bytes};
}
export function vfrHeader(line){
 const p=line.split(/\s+/);
 if(p.length!==8||p[0]!=='VFR'||!integer(p[1])||!integer(p[2],Number.MAX_SAFE_INTEGER)||!p.slice(3,7).every(x=>integer(x,256))||![64,128,256].includes(Number(p[3]))||![120,144].includes(Number(p[4]))||![1,2].includes(Number(p[5]))||![0,8,16,32].includes(Number(p[6]))||! /^[0-9a-f]{8}$/i.test(p[7]))throw Error('Invalid VFR header');
 const [seq,atUs,width,height,standard,segments]=p.slice(1,7).map(Number);
 if(height!==(standard===2?120:144))throw Error('VFR picture/standard mismatch');
 return {picture:true,seq,atUs,width,height,standard,segments,bytes:height*(width+segments),crc:parseInt(p[7],16)};
}
export class VflParser{
 constructor(onMessage=()=>{}){this.onMessage=onMessage;this.reset();}
 reset(){this.buffer=new Uint8Array(0);this.header=null;this.stats={packets:0,crcErrors:0,invalidHeaders:0};}
 push(chunk){
  if(!(chunk instanceof Uint8Array))throw TypeError('Expected USB bytes');
  if(chunk.length+this.buffer.length>2097152)throw Error('USB input exceeds parser limit');
  const joined=new Uint8Array(this.buffer.length+chunk.length);joined.set(this.buffer);joined.set(chunk,this.buffer.length);this.buffer=joined;let offset=0;
  for(;;){
   if(this.header){const h=this.header;if(this.buffer.length-offset<h.bytes)break;
    const payload=this.buffer.slice(offset,offset+h.bytes);offset+=h.bytes;this.header=null;
    if(crc32(payload)!==h.crc){this.stats.crcErrors++;this.onMessage({kind:'error',code:'crc'});continue;}
    this.stats.packets++;this.onMessage({kind:h.picture?'picture':h.segments?'color':'lines',header:h,payload});continue;
   }
   const nl=this.buffer.indexOf(10,offset);if(nl<0){if(this.buffer.length-offset>1024){this.stats.invalidHeaders++;throw Error('Invalid serial stream: text exceeds limit');}break;}
   if(nl-offset>1024){this.stats.invalidHeaders++;offset=nl+1;continue;}
   const line=new TextDecoder().decode(this.buffer.subarray(offset,nl)).replace(/\r$/,'');offset=nl+1;if(!line)continue;
   if(line.startsWith('VFL ')){try{this.header=vflHeader(line);}catch{this.stats.invalidHeaders++;this.onMessage({kind:'error',code:'header'});}continue;}
   if(line.startsWith('VFR ')){try{this.header=vfrHeader(line);}catch{this.stats.invalidHeaders++;this.onMessage({kind:'error',code:'header'});}continue;}
   if(line.startsWith('VFC ')){try{this.header=vfcHeader(line);}catch{this.stats.invalidHeaders++;this.onMessage({kind:'error',code:'header'});}continue;}
   // Colour and unrelated binary protocols need their own parser. Never read
   // their payload as luminance or invent a frame from arbitrary USB data.
   if(/^(DATA|DATAT|PDATA|BLK|GPK)\b/.test(line))throw Error('Unsupported binary stream');
   this.onMessage({kind:'text',line});
  }
  if(offset)this.buffer=this.buffer.slice(offset);
 }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {VflParser,crc32,vfrHeader} from '../dist/vrx/protocol.e2c281ec9265b92b.mjs';
import {VideoFrame} from '../dist/vrx/frame.b158b6f6e700ad5f.mjs';
const picture=(seq,Y,standard=2,segments=8)=>{
 const width=64,height=standard===2?120:144,payload=new Uint8Array(height*(width+segments));
 payload.fill(Y,0,width*height);
 return {kind:'picture',header:{picture:true,seq,atUs:seq*50000,width,height,standard,segments,bytes:payload.length},payload};
};
const packet=m=>Buffer.concat([Buffer.from(`VFR ${m.header.seq} ${m.header.atUs} ${m.header.width} ${m.header.height} ${m.header.standard} ${m.header.segments} ${crc32(m.payload).toString(16).padStart(8,'0')}\n`),m.payload]);
test('USB fragments never expose an incomplete picture, CRC failure keeps last good picture',()=>{
 const frame=new VideoFrame();frame.colorEnabled=true;
 let at=100;const parser=new VflParser(m=>{if(m.kind==='picture')frame.ingestPicture(m,at++);});
 const first=packet(picture(1,213)),second=packet(picture(2,64));
 parser.push(first);const saved=frame.rgba(1000).slice();assert.equal(frame.completeFrames,1);
 parser.push(second.subarray(0,200));assert.deepEqual(frame.rgba(1000),saved);
 second[second.length-1]^=1;parser.push(second.subarray(200));assert.equal(parser.stats.crcErrors,1);assert.deepEqual(frame.rgba(1000),saved);
 parser.push(packet(picture(3,64)));assert.equal(frame.completeFrames,2);assert.equal(frame.rgba(1000)[0],0);
});
test('a complete new picture replaces EVERY pixel and colour from the earlier picture',()=>{
 const frame=new VideoFrame();frame.colorEnabled=true;
 const red=picture(1,120);red.payload.fill(60,64*120);frame.ingestPicture(red,100);
 assert.notEqual(frame.rgba(100)[0],frame.rgba(100)[2]);
 frame.ingestPicture(picture(2,64),150);
 const rgb=frame.rgba(150);for(let i=0;i<rgb.length;i+=4)assert.deepEqual([...rgb.subarray(i,i+4)],[0,0,0,255]);
 assert.equal(frame.status(150).coverage,1);assert.equal(frame.status(150).frames,2);
});
test('last good picture survives signal loss and automatic restart with a visible stale age',()=>{
 const frame=new VideoFrame();frame.ingestPicture(picture(1,213),100);
 const good=frame.rgba(100).slice();assert.deepEqual(frame.rgba(10000),good);
 assert.equal(frame.status(10000).locked,false);assert.equal(frame.status(10000).staleMs,9900);
 frame.reset(true);assert.deepEqual(frame.rgba(10000),good);assert.equal(frame.lastSeq,null);
 assert.ok(frame.ingestPicture(picture(0,64),11000));assert.equal(frame.rgba(11000)[0],0);
 frame.reset();assert.equal(frame.wholePicture,null);
});
test('PAL/NTSC sizes, payload bounds and malformed VFR headers are enforced',()=>{
 const messages=[],p=new VflParser(m=>messages.push(m));p.push(packet(picture(0,64,1,0)));
 assert.equal(messages[0].header.height,144);assert.equal(messages[0].kind,'picture');
 for(const h of ['VFR 0 0 64 144 2 0 00000000','VFR 0 0 256 480 2 32 00000000','VFR 0 0 8192 120 2 0 00000000'])assert.throws(()=>vfrHeader(h));
 const f=new VideoFrame(),m=picture(0,64);assert.throws(()=>f.ingestPicture({...m,payload:m.payload.subarray(1)}));
});

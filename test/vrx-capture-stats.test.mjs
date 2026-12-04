import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCaptureStats} from '../dist/vrx/capture-stats.5bf99eb8b199c9f0.mjs';
import {VideoReceiver} from '../dist/vrx/receiver.cee32e34edd63b76.mjs';
const counters={elapsed_ms:1000,blocks:4000,lines:10874,vsyncs:46,frames:0,dropped:46,ny:39,height:120,nc:10,lost:1884160,late:45,status:7};
test('live capture is observable without inventing a complete received picture',()=>{
 let deliver;const receiver=new VideoReceiver({transport:{subscribe(fn){deliver=fn;return()=>{};}},now:()=>1234});receiver.state='receiving';receiver.lastVideoAt=100;
 deliver({kind:'text',line:'VFS '+JSON.stringify(counters)});
 assert.equal(receiver.captureStats.lines,10874);assert.equal(receiver.captureStats.at,1234);
 assert.equal(receiver.frame.completeFrames,0);assert.equal(receiver.frame.wholePicture,null);
 assert.equal(receiver.lastVideoAt,100,'capture activity must not suppress picture recovery');
});
test('malformed telemetry does not replace valid counters or alter USB state',()=>{
 assert.deepEqual(parseCaptureStats('VFS '+JSON.stringify(counters)),counters);
 for(const field of Object.keys(counters))assert.equal(parseCaptureStats('VFS '+JSON.stringify({...counters,[field]:-1})),null);
 for(const bad of [{...counters,status:16},{...counters,height:999},{...counters,ny:145},{...counters,nc:73}])assert.equal(parseCaptureStats('VFS '+JSON.stringify(bad)),null);
 for(const bad of ['VFS []','VFS null','VFS {','DSTAT data'])assert.equal(parseCaptureStats(bad),null);
});

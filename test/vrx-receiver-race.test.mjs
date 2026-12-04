import test from 'node:test';
import assert from 'node:assert/strict';
import {VideoReceiver} from '../dist/vrx/receiver.7da82390de822ea0.mjs';
for(const restart of [false,true])test(`an END in the same USB batch as OK cannot resurrect a stopped ${restart?'recovery':'startup'}`,async()=>{
 let listener,at=0,r,endNow=!restart;
 const transport={connected:true,subscribe(fn){listener=fn;return()=>{};},async command(c){
  if(c==='INFO')return 'C5SDR test';if(c==='CAPS')return 'CAPS DEMODFM PARLIO VFRAMES';
  if(c==='STOP'){listener({kind:'text',line:'END VFM 0 3000 0 0 0 0 0 stop'});endNow=true;return 'END VFM 0 3000 0 0 0 0 0 stop';}
  if(c.startsWith('VFM ')){if(endNow)listener({kind:'text',line:'END VFM 0 1 0 0 0 0 0 capture_error'});return 'OK VFM 20000000';}return 'OK';
 }};
 let released=0;r=new VideoReceiver({transport,now:()=>at,acquire:async()=>()=>released++});await r.identify();
 if(restart){await r.start({color:false});at=2000;await assert.rejects(r.checkSignal(),/Capture ended during startup.*capture_error/);}
 else await assert.rejects(r.start({color:false}),/Capture ended during startup.*capture_error/);
 assert.equal(r.state,'ready');assert.equal(r.streaming,false);assert.equal(released,1);
});

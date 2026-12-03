import test from 'node:test';
import assert from 'node:assert/strict';
import {UsbDevice} from '../dist/usb-device.mjs';
import {ReceiverGain,savedReceiverGain,validReceiverGain} from '../dist/receiver-gain.mjs';

function fixture(initial=40){
 const device=new UsbDevice(),commands=[],saved=[];let current=initial,mode='MANUAL',reject=false,ignore=false;
 device.connected=true;
 device.command=async(text,match)=>{
  commands.push(text);let response;
  if(text==='GAIN?')response=`GAIN ${mode} ${current} 0 83`;
  else{if(reject)throw Error('ERR gain_range');if(!ignore){current=Number(text.split(' ').at(-1));mode='MANUAL';}response='OK';}
  assert.equal(match(response),true);return response;
 };
 const control=new ReceiverGain({device,getSaved:()=>saved.at(-1)??35,onSaved:value=>saved.push(value)});
 return {device,commands,saved,control,fail:()=>{reject=true;},ignore:()=>{ignore=true;},automatic:()=>{mode='HARDWARE';}};
}
test('default 35 and narrow bounds; preference is persisted only after board read-back',async()=>{
 assert.equal(savedReceiverGain({}),35);assert.equal(savedReceiverGain({receiverGain:45}),45);
 for(const value of [29,46,NaN,35.5,'35',null]){assert.equal(validReceiverGain(value),false);assert.equal(savedReceiverGain({receiverGain:value}),35);}
 const f=fixture();await f.control.connect();assert.deepEqual(f.commands,['GAIN?','GAIN MANUAL 35','GAIN?']);assert.equal(f.control.actual.value,35);assert.deepEqual(f.saved,[]);
 await f.control.set(30);await f.control.set(45);assert.deepEqual(f.saved,[30,45]);assert.equal(f.control.actual.value,45);
 const before=f.commands.length;await assert.rejects(f.control.set(46),/30 y 45/);assert.equal(f.commands.length,before);
});
test('active race recovery reads its actual gain without changing sensitivity',async()=>{
 const f=fixture(40);await f.control.connect({apply:false});assert.deepEqual(f.commands,['GAIN?']);assert.equal(f.control.actual.value,40);assert.deepEqual(f.saved,[]);
});
test('failure or mismatched confirmation never overwrites the saved preference',async()=>{
 for(const kind of ['fail','ignore']){
  const f=fixture();await f.control.connect({apply:false});f[kind]();await assert.rejects(f.control.set(35));assert.deepEqual(f.saved,[]);assert.equal(f.control.actual.value,40);assert.ok(f.control.error);assert.equal(f.control.pending,false);
 }
});
test('disconnection during a gain command cannot save or install a stale result',async()=>{
 const f=fixture();await f.control.connect({apply:false});let complete;
 f.device.setGain=()=>new Promise(resolve=>{complete=resolve;});
 const job=f.control.set(35);f.device.connected=false;f.control.disconnect();complete({mode:'MANUAL',value:35,min:0,max:83});
 await assert.rejects(job,/desconectado/);assert.deepEqual(f.saved,[]);assert.equal(f.control.actual,null);
});
test('reconnect reapplies saved gain after a power cycle; hardware automatic mode is explicit',async()=>{
 const f=fixture();f.automatic();await f.control.connect({apply:false});assert.equal(f.control.actual.mode,'HARDWARE');
 await f.control.set(37);f.control.disconnect();f.commands.length=0;await f.control.connect();assert.deepEqual(f.commands,['GAIN?']);assert.equal(f.control.actual.value,37);
 f.device.command=async(text,match)=>{f.commands.push(text);const response=text==='GAIN?'?`GAIN MANUAL ${f.commands.includes('GAIN MANUAL 37')?37:40} 0 83`:'OK';assert.ok(match(response));return response;};
 await f.control.connect();assert.ok(f.commands.includes('GAIN MANUAL 37'));
});


test('native gain preference uses only its small record and survives a new browser connection',async()=>{
 const f=fixture(40);f.device.status={gain_store:1,running:false};let saved={schema:1,value:35,revision:0,saved:false,fault:false},current=40;
 f.device.command=async(text,match)=>{
  f.commands.push(text);let response;
  if(text==='LT GAIN?')response='LT GAIN '+JSON.stringify(saved);
  else if(text.startsWith('LT GAIN ')){current=Number(text.slice(8));saved={...saved,value:current,revision:saved.revision+1,saved:true};response='LT GAIN '+JSON.stringify(saved);}
  else if(text==='GAIN?')response=`GAIN MANUAL ${current} 0 83`;
  else{current=Number(text.split(' ').at(-1));response='OK';}
  assert.ok(match(response));return response;
 };
 await f.control.connect();assert.equal(f.control.persisted,true);assert.equal(saved.value,35);
 f.commands.length=0;await f.control.set(36);assert.deepEqual(f.commands,['LT GAIN 36','GAIN?']);assert.equal(saved.value,36);assert.equal(f.saved.at(-1),36);
 // New computer: its default 35 must never replace the board's saved 36.
 const other=new ReceiverGain({device:f.device,getSaved:()=>35,onSaved:value=>assert.equal(value,36)});f.commands.length=0;await other.connect();assert.equal(other.actual.value,36);assert.deepEqual(f.commands,['GAIN?','LT GAIN?']);
 f.device.status.running=true;f.commands.length=0;await assert.rejects(other.set(35),/manga/);assert.deepEqual(f.commands,[]);
});
test('native storage failure does not fall back to a full event write or remember an unconfirmed value',async()=>{
 const f=fixture();await f.control.connect({apply:false});f.device.status={gain_store:1,running:false};f.commands.length=0;f.device.command=async text=>{f.commands.push(text);throw Error('LT ERR gain_storage');};
 await assert.rejects(f.control.set(35),/gain_storage/);assert.deepEqual(f.saved,[]);assert.deepEqual(f.commands,['LT GAIN 35']);assert.equal(f.control.persisted,false);
});

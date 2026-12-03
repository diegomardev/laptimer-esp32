import test from 'node:test';
import assert from 'node:assert/strict';
import {UsbDevice} from '../dist/usb-device.mjs';
import {releaseFlasherTransport} from '../dist/flasher-core.mjs';
Object.defineProperty(globalThis,'navigator',{value:{serial:{}},configurable:true});
function portAfterBoot(silentProbes=0,reject=false){
 let controller,probes=0,closed=false;const commands=[];
 const port={readable:new ReadableStream({start(c){controller=c;}}),writable:new WritableStream({write(bytes){
  const command=new TextDecoder().decode(bytes).trim();commands.push(command);let reply='';
  if(command==='LT INFO'){probes++;if(probes>silentProbes)reply=reject?'LT ERR invalid_or_busy\n':'LT STATUS {"protocol":1,"now":100,"running":false}\n';}
  else if(command==='PROTOCOL MONITOR'||command==='SPEC 0 256 40000000 MAX')reply='OK\n';
  if(reply)controller.enqueue(new TextEncoder().encode(reply));
 }}),async open(){},async close(){closed=true;}};
 return {port,commands,probes:()=>probes,closed:()=>closed};
}
test('post-flash connection waits for firmware startup before switching protocol',async()=>{
 const fixture=portAfterBoot(2),device=new UsbDevice();await device.connect(fixture.port);
 assert.equal(device.connected,true);assert.equal(fixture.probes(),3);assert.deepEqual(fixture.commands.slice(-2),['PROTOCOL MONITOR','SPEC 0 256 40000000 MAX']);assert.ok(fixture.commands.slice(0,-2).every(command=>command==='LT INFO'));
 await device.disconnect();assert.ok(fixture.closed());
});
test('explicit firmware errors are not retried as boot delays and release the port',async()=>{
 const fixture=portAfterBoot(0,true),device=new UsbDevice();await assert.rejects(device.connect(fixture.port),/LT ERR/);assert.equal(fixture.probes(),1);assert.equal(device.connected,false);assert.ok(fixture.closed());
});
test('leaving the flasher generates a reset pulse with normal boot selected',async()=>{
 let dtr=true,rts=false,time=0,heldAt=null,boots=0,closed=false;
 await releaseFlasherTransport({async setDTR(value){dtr=value;},async setRTS(value){if(value)heldAt=time;else if(rts&&time-heldAt>=100&&!dtr)boots++;rts=value;},async disconnect(){closed=true;}},async ms=>{time+=ms;});
 assert.equal(boots,1);assert.equal(dtr,false);assert.equal(rts,false);assert.ok(closed);
});
test('reset failures remain visible while the flasher still releases the serial port',async()=>{
 let closed=false;await assert.rejects(releaseFlasherTransport({async setDTR(){throw Error('USB unplugged');},async disconnect(){closed=true;}}),/USB unplugged/);assert.ok(closed);
});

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
 return {port,commands,probes:()=>probes,closed:()=>closed,end:()=>controller.close()};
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

test('unplugged streams release both locks and the port before reconnecting',async()=>{
 const fixture=portAfterBoot(),device=new UsbDevice();await device.connect(fixture.port);
 // Closing a stream models an unplug without calling the normal disconnect button.
 fixture.end();await device.loop;assert.equal(device.connected,false);assert.equal(fixture.closed(),true);assert.equal(fixture.port.readable.locked,false);assert.equal(fixture.port.writable.locked,false);
 const second=portAfterBoot();await device.connect(second.port);assert.equal(device.connected,true);await device.disconnect();
});

test('queued commands from an old connection cannot run on the next board connection',async()=>{
 const fixture=portAfterBoot(),device=new UsbDevice();await device.connect(fixture.port);
 const first=device.command('NO REPLY'),stale=device.command('LT PASS 0'),settled=Promise.allSettled([first,stale]);
 await Promise.resolve();await device.disconnect();const second=portAfterBoot();await device.connect(second.port);
 assert.ok((await settled).every(r=>r.status==='rejected'));assert.ok(!second.commands.includes('LT PASS 0'));await device.disconnect();
});
test('a normal command timeout closes the ambiguous connection and cancels queued writes',async()=>{
 const fixture=portAfterBoot(),device=new UsbDevice();await device.connect(fixture.port);
 const first=device.command('NO REPLY',undefined,10),queued=device.command('LT PASS 0');const settled=await Promise.allSettled([first,queued]);await device.loop;
 assert.equal(settled[0].reason.code,'USB_TIMEOUT');assert.equal(settled[1].status,'rejected');assert.equal(device.connected,false);assert.ok(!fixture.commands.includes('LT PASS 0'));
});
test('a late rejection of an old write cannot reject a newer pending response',async()=>{
 const device=new UsbDevice();let failOld;device.connected=true;device.writer={write:()=>new Promise((resolve,reject)=>{failOld=reject;}),releaseLock(){}};
 const old=device.command('LT INFO',l=>l==='LT STATUS',10,{allowTimeout:true});const rejected=assert.rejects(old,e=>e.code==='USB_TIMEOUT');await rejected;
 device.writer={async write(){},releaseLock(){}};const newer=device.command('NEW',l=>l==='NEW OK');await Promise.resolve();await Promise.resolve();failOld(Error('late USB failure'));await Promise.resolve();device.text('NEW OK');assert.equal(await newer,'NEW OK');await device.disconnect();
});

test('a synchronous write failure clears the timer and closes the broken connection',async()=>{
 const device=new UsbDevice();device.connected=true;device.writer={write(){throw Error('writer closed');},releaseLock(){}};
 await assert.rejects(device.command('LT PASS 0'),/writer closed/);assert.equal(device.pending,null);assert.equal(device.connected,false);assert.equal(device.stats.timeouts,0);
});

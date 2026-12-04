import test from 'node:test';
import assert from 'node:assert/strict';
import {VrxDiagnostics,extendedVrxReport} from '../dist/vrx-diagnostics.mjs';
function fixture(capabilities=['VRXTRACE']){
 let listener,at=0;const commands=[];
 const transport={connected:true,subscribe(fn){listener=fn;},async command(c){commands.push(c);return c.startsWith('VRUN?')?'VRUN '+c.at(-1)+' id 1':'OK';}};
 const trace=new VrxDiagnostics(transport,{now:()=>++at,limit:8});
 const receiver={generation:1,state:'ready',capabilities:new Set(capabilities),async diagnostics(){return 'DSTAT blocks 0';}};
 return {transport,trace,receiver,commands,emit:m=>listener(m)};
}
test('bounded diagnostics retain commands, end reasons and counts without image payloads',async()=>{
 const f=fixture();for(let i=0;i<20;i++)await f.transport.command('GAIN MANUAL 34');
 f.emit({kind:'picture',payload:new Uint8Array([99,98])});f.emit({kind:'lines',header:{lines:0}});
 f.emit({kind:'text',line:'END VFM 0 1 0 0 0 0 0 stop'});
 const report=await extendedVrxReport(f.receiver,f.transport,f.trace);
 assert.equal(f.trace.entries.length,8);assert.match(report,/WEB_RX.*"pictures":1.*"heartbeats":1/);assert.match(report,/RX END VFM/);
 assert.deepEqual(f.commands.slice(-4),['VRUN? 0','VRUN? 1','VRUN? 2','VRUN? 3']);assert.match(report,/VRUN 3 id/);
 const saved=[...f.trace.entries];await extendedVrxReport(f.receiver,f.transport,f.trace);assert.deepEqual(f.trace.entries,saved);
 assert.ok(!report.includes('99,98'));assert.ok(!report.includes('TX VRUN?')); // freeze before queries
});
test('old firmware still provides the available report without unknown commands',async()=>{
 const f=fixture([]);assert.match(await extendedVrxReport(f.receiver,f.transport,f.trace),/DSTAT/);assert.deepEqual(f.commands,[]);
});
test('disconnection or starting video during diagnostics cancels additional queries',async()=>{
 const f=fixture();f.receiver.diagnostics=async()=>{f.receiver.generation++;return 'DSTAT';};
 await assert.rejects(extendedVrxReport(f.receiver,f.transport,f.trace),/state changed/);assert.deepEqual(f.commands,[]);
});

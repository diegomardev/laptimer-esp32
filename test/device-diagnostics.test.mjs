import test from 'node:test';
import assert from 'node:assert/strict';
import {deviceDiagnostics} from '../dist/device-status-view.mjs';
test('diagnostics only inspect cached state and do not send commands or change the connection',()=>{
 const device={connected:true,status:{version:'0.3.0',running:false,fault:false,journal_free:100},telemetry:{heapFree:14000,rotationHz:50,linkFill:.1,drops:4,captureErrors:0},telemetryAt:100,parser:{crcErrors:0},stats:{lastMs:2,maxMs:10,timeouts:0},command:()=>{throw Error('must not send commands');},disconnect:()=>{throw Error('must not disconnect');}};
 const before=JSON.stringify(device),d=deviceDiagnostics(device,{readyMs:300,longTasks:1,maxTaskMs:55},150);
 assert.equal(d.journalFree,6400);assert.equal(d.telemetryAge,50);assert.equal(d.version,'0.3.0');assert.equal(d.maxMs,10);assert.equal(d.readyMs,300);assert.equal(JSON.stringify(device),before);
 const missing=deviceDiagnostics({connected:false}, {},0);assert.equal(missing.heapFree,null);assert.equal(missing.version,null);assert.equal(missing.telemetryAge,null);
});

import assert from 'node:assert/strict';
import {StreamParser,encodeFrame} from '../dist/usb-parser.mjs';
import {deviceRace,shouldRecoverDeviceSession} from '../dist/device-session.mjs';
import {Race,raceCsv} from '../dist/race.mjs';
import {UsbDevice,normalizedRssi} from '../dist/usb-device.mjs';
const base={boot:7,session:11,at:0,lap_ms:0,count:0,level:0,manual:0,value:0,extra:0};
const records=[{kind:1,seat:2,value:10000,extra:1000,level:2,manual:1,count:1},{kind:2,seat:0,value:5658,level:72,manual:56},{kind:2,seat:1,value:5732,level:72,manual:56},{kind:4,seat:1,at:1234,lap_ms:1234,count:1},{kind:4,seat:0,at:1800,lap_ms:1800,count:1},{kind:6,at:1900}].map((e,i)=>({...base,seq:i+1,...e}));
const recovered=deviceRace([...records,...records]);assert.equal(recovered.source,'device');assert.equal(recovered.status,'finished');assert.equal(recovered.standings()[0].frequency,5732);assert.equal(recovered.snapshot().device.boot,7);assert.equal(Race.fromCheckpoint(recovered.snapshot()).source,'device');assert.match(raceCsv(recovered.snapshot()),/ESP32-C5/);assert.doesNotMatch(raceCsv(recovered.snapshot()),/SIMULA/);
const partial=deviceRace(records.slice(0,4));assert.equal(partial.reason,'interrupted');const running=deviceRace(records.slice(0,4),null,{running:true,startAt:200});assert.equal(running.status,'running');assert.equal(running.pilots[1].anchor,1434);
assert.equal(deviceRace([...records.slice(0,3),{...base,seq:4,kind:6,at:0}]).reason,'cancelled');
assert.throws(()=>deviceRace(records.filter(e=>e.seq!==2)),/incompleta/);assert.throws(()=>deviceRace(records.map(e=>e.kind===4?{...e,lap_ms:1}:e)),/coherente/);
assert.equal(normalizedRssi(-63.75),0);assert.equal(normalizedRssi(0),100);assert.equal(normalizedRssi(-999),0);assert.equal(normalizedRssi(9),100);
const frame=encodeFrame(7,new Uint8Array([9,0,0,0,2,70,0,0])),parser=new StreamParser();let items=[];for(const byte of frame)items.push(...parser.push(new Uint8Array([byte])));assert.equal(items.length,1);assert.equal(items[0].payload.getUint32(0,true),9);
const bad=frame.slice();bad[10]^=1;assert.equal(parser.push(bad).length,0);assert.equal(parser.crcErrors,1);assert.equal(parser.push(new TextEncoder().encode('\nLT OK\n'))[0].line,'LT OK');
// Exercise the actual transport with chunked serial data and interleaved frames.
const commands=[],events=[],frames=[];let controller;
const readable=new ReadableStream({start(c){controller=c;}}),write=text=>controller.enqueue(new TextEncoder().encode(text));
const port={readable,writable:new WritableStream({write(bytes){const cmd=new TextDecoder().decode(bytes).trim();commands.push(cmd);if(cmd==='LT INFO'||cmd==='LT STATUS')write('LT STATUS {"protocol":1,"now":100,"running":false}\n');else if(cmd.startsWith('LT READ')){write('LT EVENT '+JSON.stringify(records[0])+'\n');write('LT END {"next":2,"more":false}\n');}else {controller.enqueue(frame);write(cmd.startsWith('LT ')?'LT OK\n':'OK\n');}}}),async open(){},async close(){}};
Object.defineProperty(globalThis,'navigator',{value:{serial:{async requestPort(){return port;}}},configurable:true});
const telemetry=new Uint8Array(59),tv=new DataView(telemetry.buffer);tv.setUint32(12,50000,true);tv.setUint32(46,14500,true);tv.setUint8(58,1);
const usb=new UsbDevice({onEvent:e=>events.push(e),onFrame:(type,data)=>frames.push([type,data])});await usb.connect();assert.ok(commands.includes('SPEC 0 256 40000000 MAX'));assert.ok(!commands.includes('SPEC 4 256 40000000 MAX'));const beforeConfigure=commands.length;await usb.configure([{frequency:5658,enter:72,exit:56}]);await usb.journal();controller.enqueue(encodeFrame(3,telemetry));await new Promise(resolve=>setTimeout(resolve,0));assert.equal(usb.telemetry.heapFree,14500);assert.equal(usb.telemetry.rotationHz,50);assert.ok(usb.telemetryAt>0);assert.ok(usb.stats.commands>0);assert.equal(usb.stats.timeouts,0);assert.equal(events[0].session,11);assert.ok(frames.some(([type,data])=>type===7&&data.level===70));assert.ok(commands.includes('CHANNELS P1=5658'));assert.ok(commands.slice(beforeConfigure).includes('SPEC 0 256 40000000 MAX'));assert.ok(!commands.slice(beforeConfigure).includes('SPEC 4 256 40000000 MAX'));const beforeManualScan=commands.length;await usb.configure([{frequency:5658,enter:72,exit:56}],{spectrum:true});assert.ok(commands.slice(beforeManualScan).includes('SPEC 4 256 40000000 MAX'));const beforeStart=commands.length;await usb.start(12,[{frequency:5658,enter:72,exit:56}],{mode:'training',durationMs:120000,minLapMs:5000,startMode:'first-pass',targetLaps:3});const startCommands=commands.slice(beforeStart);assert.ok(startCommands.includes('SPEC 0 256 40000000 MAX'));assert.ok(!startCommands.includes('SPEC 4 256 40000000 MAX'));assert.ok(startCommands.indexOf('SPEC 0 256 40000000 MAX')<startCommands.findIndex(c=>c.startsWith('LT START')));assert.ok(startCommands.includes('SCAN START'));await usb.disconnect();assert.equal(usb.connected,false);
console.log('USB protocol, CRC, partial streams, native recovery, deduplication and source labels passed.');

const binding={boot:7,session:11,webId:'saved',firstSeq:1};
const finished={...recovered.snapshot(),id:'saved',sessionId:'saved'};
assert.equal(shouldRecoverDeviceSession(records,binding,[finished]),false);
// Reviews of an already finished race are authoritative, including lap corrections.
const reviewed=structuredClone(finished);reviewed.pilots[0].laps=[999];
assert.equal(shouldRecoverDeviceSession(records,binding,[reviewed]),false);
assert.equal(shouldRecoverDeviceSession(records,binding,[finished],{active:true}),true);
assert.equal(shouldRecoverDeviceSession(records,binding,[]),true);
assert.equal(shouldRecoverDeviceSession(records,binding,[{...finished,reason:'interrupted'}]),true);
assert.equal(shouldRecoverDeviceSession(records,binding,[{...finished,elapsedMs:1}]),true);
const interrupted={...partial.snapshot(),id:'saved',sessionId:'saved'};
assert.equal(shouldRecoverDeviceSession(records.slice(0,4),binding,[interrupted]),false);
assert.equal(shouldRecoverDeviceSession(records.slice(0,5),binding,[interrupted]),true);
assert.equal(shouldRecoverDeviceSession(records,binding,[interrupted]),true);
console.log('Unchanged reconnect preserves archived results and manual reviews; new and active records still recover.');

// A reviewed event heat remains authoritative after it leaves the 30-item history.
assert.equal(shouldRecoverDeviceSession(records,binding,[],{heatResult:reviewed}),false);
assert.equal(shouldRecoverDeviceSession(records,binding,[],{heatResult:{...reviewed,sessionId:'other',id:'other'}}),true);

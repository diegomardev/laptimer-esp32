import test from 'node:test';
import assert from 'node:assert/strict';
import {UnifiedVrxSession,vrxErrorMessage} from '../dist/vrx-session.mjs';
class Transport {
 constructor(){this.connected=false;this.commands=[];this.listeners=[];this.generation=0;}
 subscribe(fn){this.listeners.push(fn);return()=>{};}
 async open(port){this.port=port;this.connected=true;}
 async command(command){this.commands.push(command);if(command===this.fail)throw Error('rejected');if(command==='INFO')return 'C5SDR laptimer-0.3.5 VRX';if(command==='CAPS')return 'CAPS DEMODFM PARLIO VFMCOLOR VBSD32 VFRAMES UNIFIED';if(command.startsWith('VFM '))return 'OK VFM 20000000';if(command==='STOP')return 'END VFM 1';return command.startsWith('VRX ')?'OK '+command:'OK';}
 async close(){this.connected=false;for(const listener of this.listeners)listener({kind:'closed'});}
}
test('an active heat never changes USB or radio ownership',async()=>{
 const transport=new Transport(),s=new UnifiedVrxSession({transport,canEnter:()=>false,prepare:()=>assert.fail('must not prepare')});
 await assert.rejects(s.connect({}),/Termina/);assert.deepEqual(transport.commands,[]);assert.equal(s.active,false);
});
test('prepare drains timing first; a changed race state during handover blocks VRX ENTER',async()=>{
 let allowed=true;const transport=new Transport(),s=new UnifiedVrxSession({transport,canEnter:()=>allowed,prepare:async()=>{allowed=false;}});
 await assert.rejects(s.connect({}),/cronometraje/);assert.deepEqual(transport.commands,[]);assert.equal(s.active,false);
});
test('one firmware switches to VRX, streams pictures, stops, and returns to timing without flash or event writes',async()=>{
 const transport=new Transport(),steps=[],s=new UnifiedVrxSession({transport,prepare:async()=>{steps.push('timing closed');}});
 await s.connect({});assert.deepEqual(steps,['timing closed']);assert.deepEqual(transport.commands.slice(0,3),['VRX ENTER','INFO','CAPS']);assert.equal(s.active,true);
 await s.receiver.start({pixels:128,capture:'d32'});assert.equal(s.receiver.state,'receiving');assert.ok(transport.commands.includes('PVFRAME 1'));
 await s.disconnect();assert.deepEqual(transport.commands.slice(-2),['STOP','VRX EXIT']);assert.equal(s.active,false);
 assert.ok(transport.commands.every(c=>!/LT STORE|FLASH|ERASE/.test(c)));
 await s.connect({});await s.disconnect();assert.equal(s.active,false);
});
test('failure while identifying releases VRX and the serial port',async()=>{
 const transport=new Transport();transport.fail='CAPS';const s=new UnifiedVrxSession({transport});
 await assert.rejects(s.connect({}),/rejected/);assert.equal(transport.commands.at(-1),'VRX EXIT');assert.equal(s.active,false);
});
test('old firmware rejecting ENTER is closed and never configured for video',async()=>{
 const transport=new Transport();transport.fail='VRX ENTER';const s=new UnifiedVrxSession({transport});
 await assert.rejects(s.connect({}));assert.deepEqual(transport.commands,['VRX ENTER']);assert.equal(s.active,false);
});
test('two simultaneous connects cannot acquire two owners',async()=>{
 const transport=new Transport();let release;const s=new UnifiedVrxSession({transport,prepare:()=>new Promise(resolve=>{release=resolve;})});const first=s.connect({});
 await assert.rejects(s.connect({}),/Termina/);release();await first;await s.disconnect();
});
test('exit failure still closes host USB, allowing a new Laptimer connection to recover the mode',async()=>{
 const transport=new Transport(),s=new UnifiedVrxSession({transport});await s.connect({});transport.fail='VRX EXIT';
 await assert.rejects(s.disconnect());assert.equal(transport.connected,false);assert.equal(s.active,false);
});

test('leaving the tab during preparation cancels connection before the board changes mode',async()=>{
 const transport=new Transport();let prepared;const s=new UnifiedVrxSession({transport,prepare:()=>new Promise(resolve=>{prepared=resolve;})});
 const connecting=s.connect({}),closing=s.disconnect();prepared();await assert.rejects(connecting,/cancelada/);await closing;
 assert.deepEqual(transport.commands,[]);assert.equal(s.active,false);
});
test('leaving while ENTER is acknowledged exits the acquired firmware mode before closing',async()=>{
 const transport=new Transport(),original=transport.command.bind(transport);let acknowledge,entered;
 const atEnter=new Promise(resolve=>{entered=resolve;});
 transport.command=async command=>{if(command==='VRX ENTER'){entered();await new Promise(resolve=>{acknowledge=resolve;});}return original(command);};
 const s=new UnifiedVrxSession({transport});const connecting=s.connect({});await atEnter;
 const closing=s.disconnect();acknowledge();await assert.rejects(connecting,/cancelada/);await closing;
 assert.deepEqual(transport.commands,['VRX ENTER','VRX EXIT']);assert.equal(s.active,false);
});

test('video memory errors identify the firmware correction in both languages',()=>{
 for(const code of ['ERR vframe_memory','ERR vfm_memory largest 8000']){
  assert.match(vrxErrorMessage(Error(code)),/0.3.12.*Flashear ESP32/);
  assert.match(vrxErrorMessage(code,'en'),/0.3.12.*Flash ESP32/);
 }
 assert.equal(vrxErrorMessage('ERR vfm_parlio'),'ERR vfm_parlio');
});

test('tuning failures explain the frequency readback and diagnostics in both languages',()=>{
 assert.match(vrxErrorMessage('ERR vrx_tune ESP_ERR_INVALID_STATE'),/frecuencia.*Diagnóstico/);
 assert.match(vrxErrorMessage('ERR vrx_tune ESP_FAIL','en'),/frequency.*Diagnostics/);
});

test('boot failure retains the startup diagnostic instead of blaming a firmware mismatch',async()=>{
 const transport=new Transport();transport.command=async()=>{throw Error('ERR boot esp_wifi_init(&cfg) ESP_ERR_NO_MEM heap=22540 largest=15360');};
 const session=new UnifiedVrxSession({transport});
 await assert.rejects(session.connect({}),error=>error.message.startsWith('El ESP32 no pudo arrancar: ERR boot')&&!error.message.includes('necesita el firmware'));
 assert.equal(transport.connected,false);assert.equal(session.active,false);
});

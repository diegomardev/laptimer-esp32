import test from 'node:test';
import assert from 'node:assert/strict';
import {saveBrowserBackup,readBrowserBackup} from '../dist/browser-backup.mjs';
const key='backup',old={savedAt:'2026-12-01T10:00:00Z'},value={savedAt:'2026-12-03T10:00:00Z',history:[{signalHistory:{samples:[1,2,3]}}]};
test('waveform backups recover when localStorage is full',async()=>{
 let saved;const storage={setItem(){throw Error('QuotaExceededError');},getItem(){return JSON.stringify(old);}};
 await saveBrowserBackup(key,value,{write:async(k,v)=>{assert.equal(k,key);saved=structuredClone(v);},storage});
 assert.deepEqual(await readBrowserBackup(key,{read:async()=>saved,storage}),value);
});
test('failed IndexedDB can use a local backup; both failures stop replacement',async()=>{
 let raw;const storage={setItem(k,v){raw=v;},getItem(){return raw;}};
 await saveBrowserBackup(key,value,{write:async()=>{throw Error('blocked');},storage});
 assert.deepEqual(await readBrowserBackup(key,{read:async()=>old,storage}),value);
 await assert.rejects(saveBrowserBackup(key,value,{write:async()=>{throw Error('full');},storage:{setItem(){throw Error('full');}}}),/respaldo/);
 assert.equal(await readBrowserBackup(key,{read:async()=>null,storage:{getItem(){return '{broken';}}}),null);
});

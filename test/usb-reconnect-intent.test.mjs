import test from 'node:test';
import assert from 'node:assert/strict';
import {UsbReconnect} from '../dist/usb-reconnect.mjs';
function fixture(){const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};return {data,storage,reconnect:new UsbReconnect(()=>storage)};}
const port=(vendor=0x303a,product=0x1001)=>({getInfo:()=>({usbVendorId:vendor,usbProductId:product})});
test('reload restores the previously connected authorized port without requesting permission',async()=>{
 const {storage,reconnect}=fixture(),board=port();let lists=0;
 assert.equal(await reconnect.authorizedPort({getPorts:()=>{throw Error('must not enumerate before a connection');}}),null);
 assert.equal(reconnect.remember(board),true);
 const reloaded=new UsbReconnect(()=>storage),serial={getPorts:async()=>{lists++;return [port(1,2),board];},requestPort:()=>{throw Error('automatic reconnection must never open the chooser');}};
 assert.equal(await reloaded.authorizedPort(serial),board);assert.equal(lists,1);
 reloaded.clear();assert.equal(await reloaded.authorizedPort(serial),null);assert.equal(lists,1);
});
test('missing, revoked, ambiguous and unrelated ports are never guessed',async()=>{
 const {reconnect}=fixture();reconnect.remember(port());
 for(const ports of [[],[port(1,2)],[port(),port()]])assert.equal(await reconnect.authorizedPort({getPorts:async()=>ports}),null);
 assert.equal(await reconnect.authorizedPort({getPorts:async()=>{throw Error('permission revoked');}}),null);
 assert.equal(await reconnect.authorizedPort(undefined),null);
});
test('explicit disconnect while enumerating cancels reconnection',async()=>{
 const {reconnect}=fixture();reconnect.remember(port());let finish;
 const result=reconnect.authorizedPort({getPorts:()=>new Promise(resolve=>{finish=resolve;})});reconnect.clear();finish([port()]);assert.equal(await result,null);
});
test('unavailable storage and malformed intent do not break manual USB connection',async()=>{
 const blocked=new UsbReconnect(()=>{throw Error('storage blocked');});assert.equal(blocked.read(),null);assert.equal(blocked.remember(port()),false);blocked.clear();assert.equal(await blocked.authorizedPort({}),null);
 const {storage,reconnect}=fixture();storage.setItem(reconnect.key,'broken');assert.equal(reconnect.read(),null);storage.setItem(reconnect.key,JSON.stringify({schema:1,vendor:null,product:0x1001}));assert.equal(reconnect.read(),null);
 assert.equal(reconnect.remember({getInfo:()=>({})}),false);
});

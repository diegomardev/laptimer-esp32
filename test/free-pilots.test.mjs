import test from 'node:test';
import assert from 'node:assert/strict';
import {replaceFreePilot,changeFreeChannel} from '../dist/free-pilots.mjs';
import {defaultPilots} from '../dist/race.mjs';
import {withCalibration} from '../dist/calibration.mjs';
const roster=()=>[...defaultPilots(),{id:'p5',name:'Otro piloto',frequency:5806,enabled:false,enter:74,exit:51}];
test('replacement keeps the receiver seat and active count without changing the registered identities',()=>{
 const original=roster(),copy=structuredClone(original),next=replaceFreePilot(original,'p1','p5');
 assert.deepEqual(original,copy);assert.deepEqual(next.filter(p=>p.enabled).map(p=>p.id),['p5','p2','p3','p4']);assert.equal(next[0].frequency,5658);assert.equal(next.find(p=>p.id==='p1').enabled,false);assert.equal(new Set(next.map(p=>p.id)).size,5);assert.equal(next[0].name,'Otro piloto');
 const profile={schema:1,entries:{'p5@5658':{enter:66,exit:48}}};assert.equal(withCalibration(next[0],profile).enter,66);
});
test('choosing another active pilot swaps identities while both physical seat frequencies stay fixed',()=>{
 const original=roster(),next=replaceFreePilot(original,'p1','p3');assert.deepEqual(next.filter(p=>p.enabled).map(p=>p.id),['p3','p2','p1','p4']);assert.deepEqual(next.filter(p=>p.enabled).map(p=>p.frequency),[5658,5732,5806,5880]);assert.deepEqual(original,roster());
});
test('band/channel selection updates MHz, manual frequency works, and occupied frequencies are rejected atomically',()=>{
 const original=roster(),next=changeFreeChannel(original,'p1',{band:'F',channel:1});assert.equal(next[0].frequency,5740);assert.equal(next[0].band,'F');assert.equal(next[0].channel,1);assert.deepEqual(original,roster());
 assert.equal(changeFreeChannel(original,'p1',{band:'manual',frequency:5660})[0].frequency,5660);
 for(const draft of [{band:'R',channel:3},{band:'manual',frequency:5880},{band:'manual',frequency:6001},{band:'R',channel:9}])assert.throws(()=>changeFreeChannel(original,'p1',draft));
 assert.deepEqual(original,roster());
});
test('stale or unknown pilot selections cannot alter active slots',()=>{
 const original=roster();assert.throws(()=>replaceFreePilot(original,'p5','p1'));assert.throws(()=>replaceFreePilot(original,'p1','unknown'));assert.throws(()=>changeFreeChannel(original,'p5',{band:'R',channel:2}));assert.deepEqual(replaceFreePilot(original,'p1','p1'),original);
});

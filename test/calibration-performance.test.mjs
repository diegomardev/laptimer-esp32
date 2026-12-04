import test from 'node:test';
import assert from 'node:assert/strict';
import {CalibrationView} from '../dist/calibration-view.mjs';
const pilots=Array.from({length:4},(_,i)=>({id:'pilot-'+i,frequency:5658+i*37,enter:72,exit:56}));
test('all 200 RF samples per second are captured while painting at most 30 times',()=>{
 let busy=false,draws=0,controls=0;
 const root={hidden:false,addEventListener(){}},view=new CalibrationView({root,getPilots:()=>pilots,busy:()=>busy});
 view.draw=()=>draws++;view.updateState=()=>controls++;
 let next=0;
 for(let f=0;f<60;f++){const at=f*1000/60;while(next<=at){view.capture(pilots.map(pilot=>({pilot,level:next%100===0?80:20})),next);next+=20;}view.frame(at);}
 assert.equal([...view.histories.values()].reduce((n,s)=>n+s.length,0),200);assert.ok(draws<=30&&draws>=25);assert.equal(controls,1);
 busy=true;view.frame(1050);assert.equal(controls,2);
 const visibleDraws=draws;root.hidden=true;view.capture([{pilot:pilots[0],level:10}],1060);view.frame(1100);assert.equal(draws,visibleDraws);
 root.hidden=false;view.frame(1150);assert.equal(draws,visibleDraws+1);
 view.paused=true;const samples=view.histories.get('pilot-0@5658').length;view.capture([{pilot:pilots[0],level:90}],1200);view.frame(1200);assert.equal(view.histories.get('pilot-0@5658').length,samples);assert.equal(draws,visibleDraws+1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {signalShortLabel} from '../dist/signal-types.mjs';
import {Panorama} from '../dist/widscan-panorama.mjs';
test('short spectrum types preserve uncertainty and English/Spanish labels',()=>{
 assert.equal(signalShortLabel({kind:'analog'}),'Analógico');assert.equal(signalShortLabel({kind:'analog'},'en'),'Analog');
 assert.equal(signalShortLabel({kind:'hdzero'}),'HDZero');assert.equal(signalShortLabel({kind:'burst'}),'DJI/WiFi');
 assert.equal(signalShortLabel({kind:'unknown'}),'Desconocida');assert.equal(signalShortLabel({},'en'),'Unknown');
});
test('even a narrow spectrum band draws its signal ID and estimated type at the bottom',()=>{
 const text=[],ctx={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},moveTo(){},lineTo(){},stroke(){},fillText(...args){text.push(args);}};
 const signal={id:'one',number:6,startMhz:5840,endMhz:5843,color:'#fff',present:true,kind:'hdzero'};
 const view={app:{signals:()=>[signal],selectedSignal:()=>null,signalShortLabel:s=>signalShortLabel(s)}};
 Panorama.prototype.drawSignals.call(view,ctx,{left:0,right:500,top:10,bottom:200,sx:khz=>(khz-5800000)/1000});
 assert.deepEqual(text.map(item=>item[0]),['S6 · HDZero']);assert.ok(text.every(item=>item[2]>=169&&item[2]<200));
});

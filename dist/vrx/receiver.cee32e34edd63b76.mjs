import {parseCaptureStats} from './capture-stats.5bf99eb8b199c9f0.mjs';
// SPDX-License-Identifier: GPL-3.0-only
import {VideoFrame} from './frame.b158b6f6e700ad5f.mjs';
export function videoOptions(value={}){const o={frequency:5843,gain:34,pixels:256,standard:0,budget:800,color:true,segments:16,loOffset:0,capture:'iq',...value};
 if(!['iq','d32'].includes(o.capture)||!Number.isInteger(o.frequency)||o.frequency<5345||o.frequency>5945||!Number.isInteger(o.gain)||o.gain<30||o.gain>45||![64,128,256].includes(o.pixels)||![0,1,2].includes(o.standard)||!Number.isInteger(o.budget)||o.budget<50||o.budget>850||typeof o.color!=='boolean'||![8,16,32].includes(o.segments)||!Number.isInteger(o.loOffset)||o.loOffset< -3||o.loOffset>3)throw Error('Invalid video settings');return o;
}
export class VideoReceiver{
 constructor({transport,canStart=()=>true,acquire=async()=>()=>{},onState=()=>{},now=()=>performance.now(),recoveryAfterMs=1500}){Object.assign(this,{transport,canStart,acquire,onState,now,recoveryAfterMs});this.endSerial=0;this.recoveries=0;this.frame=new VideoFrame();this.state='disconnected';this.generation=0;this.errors=0;this.unsubscribe=transport.subscribe(m=>this.message(m));}
 change(state,error=null){this.state=state;this.onState({state,error});}
 message(m){
  if(m.kind==='text'&&m.line.startsWith('VFS ')){const stats=parseCaptureStats(m.line);if(stats)this.captureStats={...stats,at:this.now()};return;}
  if(m.kind==='picture'&&this.state==='receiving'){
   const at=this.now();if(this.frame.ingestPicture(m,at))this.lastVideoAt=at;
  }else if(m.kind==='lines'&&this.state==='receiving'){
   const at=this.now();if(!this.framed&&this.frame.ingest(m,at))this.lastVideoAt=at;
   this.checkSignal();
  }else if(m.kind==='color'&&this.state==='receiving')this.frame.ingestColor(m,this.now());
  else if(m.kind==='error'){this.errors++;this.checkSignal();}
  else if(m.kind==='fault'||m.kind==='closed'){this.streaming=false;this.generation++;this.identified=false;this.release?.();this.release=null;this.change('disconnected',m.error??null);}
  else if(m.kind==='text'&&m.line.startsWith('END VFM ')){this.lastEnd=m.line;this.endSerial++;this.streaming=false;if(this.state==='receiving'){this.release?.();this.release=null;this.change('ready');}}
 }
 async configureStream(options,generation){
  this.framed=this.capabilities.has('VFRAMES');
  const commands=[`FREQ ${options.frequency+options.loOffset}`,`GAIN MANUAL ${options.gain}`,'VFMSRC 1','PLSB AUTO',...(this.framed?['PVFRAME 1']:[]),...(this.capabilities.has('VBSD32')?[`PVBS ${options.capture==='d32'?1:0}`]:[])];
  for(const command of commands){if(generation!==this.generation)return;await this.transport.command(command);}
  if(generation!==this.generation)return;
  this.captureStats=null;this.frame.reset(this.state==='recovering');this.frame.colorEnabled=options.color;
  const endSerial=this.endSerial;
  await this.transport.command(`VFM 2 2 ${options.pixels} ${options.standard} 0 1 ${options.budget}${options.color?` ${this.framed?16:options.capture==='d32'?32:options.segments} 0 ${options.capture==='d32'?1:2}`:''}`,l=>l.startsWith('OK VFM '),8000);
  if(generation!==this.generation){
   // A manual stop must still stop a VFM that was acknowledged meanwhile.
   if(this.transport.connected&&this.state==='stopping')this.streaming=true;
   return;
  }
  // OK and END can arrive in one USB read, before the command promise resumes.
  // Never mark an already ended device stream as receiving.
  if(this.endSerial!==endSerial)throw Error('Capture ended during startup: '+this.lastEnd);
  this.streaming=true;this.lastVideoAt=this.now();this.change('receiving');
 }
 checkSignal(){
  // Called by received heartbeats, so recovery also works in a background tab.
  // Do not recalibrate a healthy stream or change radio ownership.
  if(this.state!=='receiving'||!this.transport.connected||!this.options||!this.canStart()||this.now()-this.lastVideoAt<this.recoveryAfterMs)return null;
  const generation=this.generation;this.recoveries++;this.change('recovering');
  this.operation=(async()=>{try{
   if(this.streaming){await this.transport.command('STOP',l=>l.startsWith('END VFM '),8000);this.streaming=false;}
   if(generation!==this.generation)return;
   await this.configureStream(this.options,generation);
  }catch(error){
   if(generation!==this.generation)return;
   this.release?.();this.release=null;if(this.transport.connected)this.change('ready',error.message);throw error;
  }})();
  // Transport callbacks cannot await promises; keep errors handled and visible.
  this.operation.catch(()=>{});return this.operation;
 }
 async identify(){
  this.lastEnd=null;
  let info;const deadline=performance.now()+8000;for(;;){try{info=await this.transport.command('INFO',l=>l.startsWith('C5SDR ')||l.startsWith('INFO '),500,{allowTimeout:true});break;}catch(error){if(!this.transport.connected||performance.now()>=deadline||!error.message.startsWith('USB response timeout:'))throw error;}}
  if(!info.startsWith('C5SDR '))throw Error('Firmware Laptimer: requiere firmware experimental de vídeo; no se ha cambiado la configuración.');
  this.info=info;const caps=await this.transport.command('CAPS',l=>l.startsWith('CAPS ')),tokens=new Set(caps.split(/\s+/).slice(1));
  if(!tokens.has('DEMODFM')||!tokens.has('PARLIO'))throw Error('Firmware sin DEMODFM/PARLIO');this.capabilities=tokens;this.identified=true;this.change('ready');return {info,caps:[...tokens]};
 }
 async start(value){
  const options=videoOptions(value);if(!this.identified||this.state!=='ready'||!this.canStart())throw Error('Video unavailable while timing or USB is busy');
  if(options.color&&!this.capabilities.has('VFMCOLOR'))throw Error('Firmware sin VFMCOLOR; selecciona blanco y negro o actualiza el firmware de vídeo.');
  if(options.capture==='d32'&&!this.capabilities.has('VBSD32'))throw Error('Esta captura necesita el firmware experimental D32.');
  const generation=++this.generation;this.options=options;this.recoveries=0;this.change('starting');
  this.operation=(async()=>{try{
   this.release=await this.acquire();if(typeof this.release!=='function')throw Error('Radio lease unavailable');
   await this.configureStream(options,generation);
  }catch(error){if(generation!==this.generation)return;this.release?.();this.release=null;if(this.transport.connected)this.change('ready',error.message);throw error;}})();return this.operation;
 }
 async stop(){this.generation++;if(this.state==='disconnected')return;this.change('stopping');await this.operation?.catch(()=>{});
  try{if(this.streaming&&this.transport.connected)await this.transport.command('STOP',l=>l.startsWith('END VFM '),8000);}finally{this.streaming=false;this.release?.();this.release=null;if(this.transport.connected)this.change('ready');}
 }
 async diagnostics(){
  if(this.state!=='ready'||!this.transport.connected||!this.identified||!this.canStart())throw Error('Stop video before reading diagnostics');
  const generation=this.generation,report=[],release=await this.acquire();
  if(typeof release!=='function')throw Error('Radio lease unavailable');
  try{
   for(const [command,prefix] of [['DSTAT?','DSTAT'],['PSTAT?','PSTAT'],['DCCAL?','DCCAL'],['GAIN?','GAIN '],['PCFG?','PCFG']]){
    if(generation!==this.generation||this.state!=='ready')throw Error('Video state changed during diagnostics');
    report.push(await this.transport.command(command,line=>line.startsWith(prefix),4000));
   }
   if(this.capabilities.has('VBSD32')){if(generation!==this.generation||this.state!=='ready')throw Error('Video state changed during diagnostics');report.push(await this.transport.command('PVBS?',line=>line.startsWith('PVBS '),4000));}
   if(this.capabilities.has('VFRAMES'))report.push(await this.transport.command('PVFRAME?',line=>line.startsWith('PVFRAME '),4000));
   if(this.lastEnd)report.unshift('USB '+this.lastEnd);
   if(this.info)report.unshift('FIRMWARE '+this.info);
   if(this.recoveries)report.unshift(`WEB auto_reacquisitions ${this.recoveries}`);
   return report.join('\n');
  }finally{release();}
 }
 async destroy(){await this.stop();this.unsubscribe();}
}

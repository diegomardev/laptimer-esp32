import {VrxDiagnostics,extendedVrxReport} from './vrx-diagnostics.mjs?v=20261204-vrxboot1';
// SPDX-License-Identifier: GPL-3.0-only
// One firmware / one USB owner. Never flash or change event data to enter VRX.
import {VideoReceiver} from './vrx/receiver.cee32e34edd63b76.mjs';
export class UnifiedVrxSession {
 constructor({transport,canEnter=()=>true,prepare=async()=>{},onState=()=>{}}){
  Object.assign(this,{transport,canEnter,prepare,onState});this.entered=false;this.transition=false;this.generation=0;
  this.trace=new VrxDiagnostics(transport);
  this.receiver=new VideoReceiver({transport,canStart:()=>this.entered&&!this.transition, onState:value=>this.onState(value)});
  transport.subscribe(message=>{if(message.kind==='closed'||message.kind==='fault')this.entered=false;});
 }
 get active(){return this.transition||Boolean(this.closing)||this.entered||this.transport.connected;}
 async connect(port){
  if(this.active||!this.canEnter())throw Error('Termina la manga o la operación USB antes de entrar en VRX.');
  const generation=++this.generation;
  const check=()=>{if(generation!==this.generation)throw Error('Conexión VRX cancelada.');};
  this.transition=true;this.onState({state:'connecting'});
  this.opening=(async()=>{try{
   await this.prepare();check();
   // Recheck after pending writes/USB handover, before changing the board mode.
   if(!this.canEnter())throw Error('El cronometraje sigue activo.');
   await this.transport.open(port);check();
   try{await this.transport.command('VRX ENTER',line=>line==='OK VRX ENTER',8000);}
   catch(error){if(/ERR boot\b/.test(error.message))throw Error('El ESP32 no pudo arrancar: '+error.message);throw Error('VRX necesita el firmware unificado 0.3.12. Usa Flashear ESP32. '+error.message);}
   this.entered=true;check();
   await this.receiver.identify();check();
   if(!this.receiver.capabilities.has('UNIFIED'))throw Error('Instala el firmware unificado desde Flashear ESP32.');
  }catch(error){
   if(this.entered&&this.transport.connected)await this.transport.command('VRX EXIT',line=>line==='OK VRX EXIT',4000).catch(()=>{});
   this.entered=false;await this.transport.close();throw error;
  }finally{if(!this.closing)this.transition=false;this.onState({state:this.receiver.state});}})();
  try{return await this.opening;}finally{this.opening=null;}
 }
 async diagnostics(){return extendedVrxReport(this.receiver,this.transport,this.trace);}
 async disconnect(){
  if(this.closing)return this.closing;
  this.generation++;
  this.closing=(async()=>{
   this.transition=true;this.onState({state:'stopping'});
   try{
    await this.opening?.catch(()=>{});
    await this.receiver.stop();
    if(this.entered&&this.transport.connected)await this.transport.command('VRX EXIT',line=>line==='OK VRX EXIT',4000);
   }finally{this.entered=false;await this.transport.close();this.transition=false;this.onState({state:'disconnected'});}
  })();try{return await this.closing;}finally{this.closing=null;}
 }
}

export function vrxErrorMessage(error,language='es'){
 const message=String(error?.message??error??'');
 if(/\bERR vrx_tune\b/.test(message))return language==='en'
  ?'The receiver could not verify the selected frequency. Stop video and read Diagnostics (PCFG). Install unified firmware 0.3.12 if needed. ('+message+')'
  :'El receptor no pudo verificar la frecuencia seleccionada. Detén el vídeo y lee Diagnóstico (PCFG). Instala el firmware unificado 0.3.12 si es necesario. ('+message+')';
 if(/\bERR (?:vframe_memory|vfm_memory)\b/.test(message))return language==='en'
  ?'VRX could not reserve video memory. Install unified firmware 0.3.12 from Flash ESP32 and reconnect. ('+message+')'
  :'VRX no pudo reservar la memoria del vídeo. Instala el firmware unificado 0.3.12 desde Flashear ESP32 y vuelve a conectar. ('+message+')';
 return message;
}

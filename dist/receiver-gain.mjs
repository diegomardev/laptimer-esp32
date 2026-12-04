// Shared receiver sensitivity, independent of each pilot's thresholds.
import {translate} from './i18n.mjs?v=20261204-wifinames1';
export const DEFAULT_RX_GAIN=35,MIN_RX_GAIN=30,MAX_RX_GAIN=45;
export const validReceiverGain=value=>Number.isInteger(value)&&value>=MIN_RX_GAIN&&value<=MAX_RX_GAIN;
export const savedReceiverGain=settings=>validReceiverGain(settings?.receiverGain)?settings.receiverGain:DEFAULT_RX_GAIN;

export class ReceiverGain{
 constructor({device,getSaved,onSaved,onChange=()=>{},blocked=()=>false}){Object.assign(this,{device,getSaved,onSaved,onChange,blocked});this.actual=null;this.pending=false;this.persisted=false;this.error='';this.generation=0;}
 disconnect(){this.generation++;this.actual=null;this.pending=false;this.persisted=false;this.error='';this.onChange();}
 async run(action){
  if(this.pending)throw Error('Espera a que termine el ajuste de ganancia.');
  if(!this.device.connected)throw Error('Conecta el ESP32 para ajustar la ganancia.');
  const generation=this.generation;this.pending=true;this.error='';this.onChange();
  try{return await action(()=>{if(generation!==this.generation||!this.device.connected)throw Error('ESP32 desconectado.');});}
  catch(error){if(generation===this.generation)this.error=error.message;throw error;}
  finally{if(generation===this.generation){this.pending=false;this.onChange();}}
 }
 async connect({apply=true}={}){
  return this.run(async check=>{
   const initial=await this.device.readGain();check();this.actual=initial;
   let value=this.getSaved();this.persisted=false;
   if(this.device.status?.gain_store===1){
    let saved=await this.device.savedGain();check();
    if(saved.saved){value=saved.value;this.persisted=true;this.onSaved(value);}
    else if(apply){saved=await this.device.savedGain(value);check();this.persisted=saved.saved;this.onSaved(value);}
   }
   // Recovering an active race must preserve the board's current sensitivity.
   if(apply&&(this.actual.mode!=='MANUAL'||this.actual.value!==value)){
    if(value>this.actual.max)throw Error('La placa no admite esta ganancia.');
    const changed=await this.device.setGain(value);check();this.actual=changed;
   }
   return this.actual;
  });
 }
 async set(value){
  if(!validReceiverGain(value))throw Error('La ganancia debe estar entre 30 y 45.');
  if(this.device.status?.running)throw Error('Termina la manga antes de guardar la ganancia.');
  if(this.blocked())throw Error('Espera a que termine la operación del ESP32.');
  return this.run(async check=>{
   if(!this.actual)throw Error('Consulta la ganancia al conectar el ESP32.');
   if(value>this.actual.max)throw Error('La placa no admite esta ganancia.');
   this.persisted=false;
   let changed;
   if(this.device.status?.gain_store===1){
    const saved=await this.device.savedGain(value);check();
    changed=await this.device.readGain();check();
    if(changed.mode!=='MANUAL'||changed.value!==value)throw Error('El ESP32 no ha confirmado la ganancia solicitada.');
    this.persisted=saved.saved;
   }else{changed=await this.device.setGain(value);check();}
   this.actual=changed;
   this.onSaved(value);return this.actual;
  });
 }
}

export class ReceiverGainView{
 constructor({control,language}){
  Object.assign(this,{control,language});this.root=document.createElement('section');this.root.className='panel receiver-gain';
  this.root.innerHTML='<div class="receiver-gain-heading"><label for="receiver-gain-slider" data-gain-label></label><output for="receiver-gain-slider" data-gain-value></output></div><div class="receiver-gain-slider"><span>30</span><input id="receiver-gain-slider" type="range" min="30" max="45" step="1" value="35"><span>45</span></div><div class="receiver-gain-foot"><span data-gain-default></span><span data-gain-state role="status"></span></div><p data-gain-note></p><p data-gain-error role="alert" hidden></p>';
  this.input=this.root.querySelector('input');
  this.input.addEventListener('input',()=>{this.preview=true;this.root.querySelector('[data-gain-value]').textContent=this.input.value;});
  this.input.addEventListener('change',()=>{const value=Number(this.input.value);this.preview=false;this.control.set(value).catch(error=>{this.control.error=error.message;this.update();});});
  this.input.addEventListener('blur',()=>{this.preview=false;this.update();});
 }
 mount(parent){if(parent){parent.replaceChildren(this.root);this.update();}}
 update(){
  if(!this.root.isConnected)return;
  const c=this.control,en=this.language()==='en',t=(es,english)=>en?english:es,actual=c.device.connected?c.actual:null;
  this.root.querySelector('[data-gain-label]').textContent=t('Ganancia del receptor','Receiver gain');
  const value=actual?.mode==='MANUAL'?actual.value:c.getSaved();
  if(!this.preview){this.input.value=String(value);this.root.querySelector('[data-gain-value]').textContent=actual?.mode==='HARDWARE'?t('Automática','Automatic'):String(value);}
  this.input.disabled=!c.device.connected||!actual||c.pending||c.blocked()||Boolean(c.device.status?.running);
  this.input.max=String(Math.min(MAX_RX_GAIN,actual?.max??MAX_RX_GAIN));
  this.input.setAttribute('aria-valuetext',actual?.mode==='HARDWARE'?t('Automática','Automatic'):String(this.input.value));
  this.root.querySelector('[data-gain-default]').textContent=t('Por defecto: 35','Default: 35');
  this.root.querySelector('[data-gain-note]').textContent=t('Afecta a todos los canales. Un valor menor reduce la sensibilidad. Revisa los umbrales después de cambiarlo. Se guarda por separado, sin reenviar el evento.','Affects all channels. Lower values reduce sensitivity. Check thresholds after a change. Saved separately, without resending the event.');
  this.root.querySelector('[data-gain-state]').textContent=c.pending?t('Aplicando…','Applying…'):!c.device.connected?t('Conecta el ESP32 para ajustar','Connect the ESP32 to adjust'):c.device.status?.running?t('Termina la manga para ajustar','Finish the heat to adjust'):c.error?t('Cambio sin confirmar','Change not confirmed'):c.persisted?t('Ganancia guardada en ESP32','Gain saved on ESP32'):actual?t('Aplicada · actualiza firmware para guardar','Applied · update firmware to save'):t('Ganancia sin confirmar','Gain not confirmed');
  const error=this.root.querySelector('[data-gain-error]');error.hidden=!c.error;error.textContent=translate(c.error,this.language());
 }
}

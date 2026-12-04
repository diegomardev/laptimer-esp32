// SPDX-License-Identifier: GPL-3.0-only
import {UnifiedVrxSession,vrxErrorMessage} from './vrx-session.mjs?v=20261204-nativevrx1';
import {WebSerialTransport} from './vrx/transport.287b3c817d3cd8cc.mjs';
import {selectEspPort} from './vrx/usb-port.d717f7eea80b0b85.mjs';
import {CanvasVideoView} from './vrx/renderer.78ca0297fb81d8a8.mjs';
import {readVideoPreferences,saveVideoPreferences,recommendedVideoOptions} from './vrx/video-preferences.265af59098f2548c.mjs';
import {BANDS} from './bands.mjs?v=20261202-usb';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export class VrxView {
 constructor({root,language,canEnter,prepare,onState,notify,onReturn}){
  Object.assign(this,{root,language,canEnter,notify});this.storage={getItem:key=>localStorage.getItem('laptimer.vrx.'+key),setItem:(key,value)=>localStorage.setItem('laptimer.vrx.'+key,value)};this.options=readVideoPreferences(this.storage);this.state='disconnected';
  this.session=new UnifiedVrxSession({transport:new WebSerialTransport(),canEnter,prepare,onState:value=>{this.state=value.state;this.update();onState?.();if(value.error)this.error(value.error);}});
  root.innerHTML=`<div class="vrx-heading"><div><h2>VRX</h2><p data-vrx="intro"></p></div><button class="button secondary small" data-vrx="fullscreen"></button></div>
  <div class="vrx-layout"><section class="panel vrx-screen"><div class="vrx-status"><span data-vrx="status" role="status"></span><span>PAL / NTSC · USB</span><button type="button" class="button secondary small vrx-exit-fullscreen" data-vrx="exit-fullscreen" aria-label="Cerrar pantalla completa">×</button></div><div class="vrx-picture"><canvas width="128" height="120" aria-label="Vídeo VRX"></canvas><span data-vrx="empty"></span></div><div class="vrx-metrics" data-vrx="metrics"></div></section>
  <section class="panel vrx-controls"><h3 data-vrx="receiver"></h3><label><span data-vrx="channel-label"></span><select data-vrx="channel"></select></label>
  <div class="vrx-fields"><label>MHz<input data-vrx="frequency" type="number" min="5345" max="5945"></label><label><span data-vrx="gain-label"></span><input data-vrx="gain" type="number" min="30" max="45"></label></div>
  <div class="vrx-fields"><label><span data-vrx="standard-label"></span><select data-vrx="standard"><option value="0">Auto</option><option value="1">PAL</option><option value="2">NTSC</option></select></label><label><span data-vrx="pixels-label"></span><select data-vrx="pixels"><option>64</option><option>128</option><option>256</option></select></label></div>
  <label class="checkbox-label"><input data-vrx="color" type="checkbox"><span data-vrx="color-label"></span></label>
  <button class="button primary" data-vrx="connect"></button><div class="vrx-fields"><button class="button secondary" data-vrx="start"></button><button class="button secondary" data-vrx="stop"></button></div>
  <button class="button text" data-vrx="defaults"></button><p class="vrx-error" data-vrx="error" role="alert"></p><p class="subtle" data-vrx="exclusive"></p><p class="subtle" data-vrx="quality"></p>
  <details><summary data-vrx="diagnostics-label"></summary><button class="button secondary small" data-vrx="diagnostics"></button><pre data-vrx="report"></pre></details>
  </section></div>`;
  this.q=name=>root.querySelector(`[data-vrx="${name}"]`);this.canvas=root.querySelector('canvas');this.renderer=new CanvasVideoView(this.canvas);
  this.q('channel').innerHTML=BANDS.flatMap(value=>value.frequencies.map((frequency,i)=>`<option value="${frequency}">${esc(value.code)}${i+1} · ${frequency} MHz</option>`)).join('');
  this.writeOptions();this.refreshLanguage();
  this.q('channel').onchange=()=>{this.q('frequency').value=this.q('channel').value;this.readOptions();};
  for(const name of ['frequency','gain','standard','pixels','color'])this.q(name).onchange=()=>this.run(()=>this.readOptions());
  this.q('connect').onclick=()=>this.run(()=>this.active?(onReturn?onReturn():this.disconnect()):this.connect());
  this.q('start').onclick=()=>this.run(async()=>{this.readOptions();await this.session.receiver.start(this.options);});
  this.q('stop').onclick=()=>this.run(()=>this.session.receiver.stop());
  this.q('defaults').onclick=()=>{this.options=recommendedVideoOptions();this.writeOptions();this.readOptions();};
  this.q('diagnostics').onclick=()=>this.run(async()=>{this.q('report').textContent=await this.session.receiver.diagnostics();});
  this.q('fullscreen').onclick=()=>this.run(async()=>{
   const panel=this.root.querySelector('.vrx-screen');
   if(document.fullscreenElement){await document.exitFullscreen();return;}
   try{await panel.requestFullscreen();}catch{panel.classList.add('vrx-expanded');}
  });
  this.q('exit-fullscreen').onclick=()=>this.run(async()=>{this.root.querySelector('.vrx-screen').classList.remove('vrx-expanded');if(document.fullscreenElement)await document.exitFullscreen();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')this.root.querySelector('.vrx-screen').classList.remove('vrx-expanded');});
  this.session.transport.subscribe(message=>{if(message.kind==='closed'||message.kind==='fault'){this.session.entered=false;this.update();onState?.();}});
  this.update();
 }
 get active(){return this.session.active;}
 get port(){return this.session.transport.port;}
 error(text){this.q('error').textContent=vrxErrorMessage(text,this.language());}
 async run(action){this.error('');try{await action();}catch(e){this.error(e.message);this.notify(e.message);}finally{this.update();}}
 async connect(){
  if(!navigator.serial)throw Error(this.language()==='en'?'Use Chrome or Edge with Web Serial.':'Usa Chrome o Edge con Web Serial.');
  if(!this.canEnter())throw Error(this.language()==='en'?'Finish timing before entering VRX.':'Termina el cronometraje antes de entrar en VRX.');
  const port=await selectEspPort(navigator.serial);if(this.root.hidden)return;await this.session.connect(port);
 }
 async disconnect(){await this.session.disconnect();}
 readOptions(){
  const o={...this.options,frequency:Number(this.q('frequency').value),gain:Number(this.q('gain').value),standard:Number(this.q('standard').value),pixels:Number(this.q('pixels').value),color:this.q('color').checked,capture:'d32',loOffset:0};
  // Validation belongs to the same module as receiver.start.
  if(!saveVideoPreferences(this.storage,o))this.notify(this.language()==='en'?'Could not save video settings.':'No se pudieron guardar los ajustes de vídeo.');
  this.options=o;this.q('channel').value=String(o.frequency);
 }
 writeOptions(){for(const key of ['frequency','gain','standard','pixels'])this.q(key).value=this.options[key];this.q('color').checked=this.options.color;this.q('channel').value=String(this.options.frequency);}
 refreshLanguage(){
  const en=this.language()==='en',t=(es,eng)=>en?eng:es;
  for(const [name,text] of Object.entries({intro:t('Vídeo analógico con el mismo ESP32-C5 y firmware del laptimer.','Analog video using the same ESP32-C5 and Laptimer firmware.'),fullscreen:t('Pantalla completa','Fullscreen'),receiver:t('Receptor de vídeo','Video receiver'),'channel-label':t('Canal de vídeo','Video channel'),'gain-label':t('Ganancia','Gain'),'standard-label':t('Estándar','Standard'),'pixels-label':t('Píxeles por línea','Pixels per line'),'color-label':t('Imagen en color','Color video'),start:t('Iniciar vídeo','Start video'),stop:t('Detener','Stop'),defaults:t('Restablecer recomendados','Restore recommended settings'),exclusive:t('VRX y cronometraje son excluyentes. Al salir de esta pestaña se detiene el vídeo y se vuelve al laptimer.','VRX and timing are exclusive. Leaving this tab stops video and returns to Laptimer.'),quality:t('Recepción experimental a resolución reducida. Se conserva la última imagen válida si falla un fotograma.','Experimental reception at reduced resolution. The last valid picture is retained when a frame fails.'),'diagnostics-label':t('Diagnóstico','Diagnostics'),diagnostics:t('Leer diagnóstico','Read diagnostics')}))this.q(name).textContent=text;
  this.update();
 }
 update(){
  if(!this.q)return;
  const en=this.language()==='en',connected=this.session.transport.connected,s=this.session.receiver.state,transition=this.session.transition;
  const labels=en?{disconnected:'Disconnected',connecting:'Connecting',ready:'Ready',starting:'Starting',receiving:'Receiving',recovering:'Reacquiring signal',stopping:'Stopping'}:{disconnected:'Desconectado',connecting:'Conectando',ready:'Preparado',starting:'Iniciando',receiving:'Recibiendo',recovering:'Buscando sincronismo',stopping:'Deteniendo'};
  this.q('status').textContent=labels[this.state]??this.state;this.q('status').dataset.connected=String(connected);
  this.q('connect').textContent=this.active?(en?'Return to Laptimer':'Volver a Laptimer'):(en?'Connect VRX':'Conectar VRX');this.q('connect').disabled=transition||!this.active&&!this.canEnter();
  this.q('start').disabled=!connected||s!=='ready'||transition;this.q('stop').disabled=!['receiving','recovering','starting'].includes(s)||transition;
  this.q('diagnostics').disabled=!connected||s!=='ready'||transition;
  const locked=transition||connected&&s!=='ready';for(const name of ['channel','frequency','gain','standard','pixels','color','defaults'])this.q(name).disabled=locked;
  this.q('empty').textContent=en?'Waiting for video':'Esperando vídeo';this.q('empty').hidden=Boolean(this.session.receiver.frame.wholePicture);
 }
 frame(at){
  if(this.root.hidden)return;
  const frame=this.session.receiver.frame;if(frame.wholePicture)this.renderer.draw(frame,at);
  if(!this.lastUpdate||at-this.lastUpdate>300){this.lastUpdate=at;this.update();const status=frame.status(at),en=this.language()==='en';this.q('empty').hidden=Boolean(frame.wholePicture);this.q('metrics').textContent=frame.wholePicture?`${frame.width} × ${frame.height} · ${Number(status.fps??0).toFixed(1)} fps · ${status.locked?(en?'Signal locked':'Señal sincronizada'):(en?'Last valid picture':'Última imagen válida')} · CRC ${this.session.receiver.errors}`:(en?'No valid picture received':'Sin imagen válida recibida');}
 }
}

import {readBrowserBackup} from './browser-backup.mjs?v=20261204-wifinames1';
import {signalArchiveBytes} from './signal-archive.mjs?v=20261203-audit1';
// Event storage controls; only a confirmed commit is labelled saved. GPL-3.0-or-later.
import {BoardStore,workspaceSnapshot,workspaceHash,syncDecision} from './board-store.mjs?v=20261204-wifinames1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bytes=n=>n<1024?n+' B':n>=1048576?(n/1048576).toFixed(2)+' MiB':(n/1024).toFixed(1)+' KiB';
export class BoardSyncView{
 constructor({device,root,getState,applyState,getBaseline,setBaseline,language,notify,onState,onArchiveChange,onArchiveLimit,beforeWrite,preparing,onArchiveExisting,onArchiveSessions,archiveAvailable,timingActive=()=>false,confirmed=null,onSnapshot=()=>{}}){
  Object.assign(this,{device,root,getState,applyState,getBaseline,setBaseline,language,notify,onState,onArchiveChange,onArchiveLimit,beforeWrite,preparing,onArchiveExisting,onArchiveSessions,archiveAvailable,timingActive,confirmed,onSnapshot});this.snapshot=null;this.store=new BoardStore(device);this.connected=false;this.busy=false;this.blocked=false;this.pending=false;this.message='';this.timer=null;this.task=null;this.render();
 }
 text(es,en){return this.language()==='en'?en:es;}
 render(){
  const t=(es,en)=>this.text(es,en),info=this.store.info,archive=this.getState().signalArchive;
  this.root.innerHTML=`<div class="panel-heading"><h2>${t('Evento guardado en ESP32','Event stored on ESP32')}</h2></div><p role="status">${esc(this.message)||t('Conecta la placa para sincronizar pilotos, calibración, mangas y resultados.','Connect the board to synchronize pilots, calibration, heats and results.')}</p>${info?`<dl class="board-space"><div><dt>${t(info.schema===2?'Base comprimida':'Evento comprimido',info.schema===2?'Compressed base':'Compressed workspace')}</dt><dd>${bytes(info.length)} / ${bytes(info.capacity)}</dd></div><div><dt>${t('Zona reservada · dos bancos','Reserved area · two banks')}</dt><dd>${bytes(info.partition)}</dd></div><div><dt>${t('Copias en uso','Snapshot log usage')}</dt><dd>${bytes(info.used)}</dd></div><div><dt>${t('Registro de vueltas libre','Free timing journal')}</dt><dd>${bytes((this.device.status?.journal_free??0)*64)}</dd></div><div><dt>${t('Versión guardada','Saved revision')}</dt><dd>${info.revision}</dd></div>${info.schema===2?`<div><dt>${t('Actualizaciones guardadas','Stored updates')}</dt><dd>${info.delta_count}</dd></div>`:''}${this.lastWrite?`<div><dt>${t('Último envío','Last transfer')}</dt><dd>${bytes(this.lastWrite.sentBytes)} · ${(this.lastWrite.durationMs/1000).toFixed(3)} s · ${this.lastWrite.incremental?t('Solo cambios','Changes only'):t('Copia general','Full copy')}</dd></div>${this.lastWrite.heatMs!=null?`<div><dt>${t('Desde terminar la manga','Since finishing the heat')}</dt><dd>${(this.lastWrite.heatMs/1000).toFixed(3)} s</dd></div>`:''}`:''}</dl>`:''}<p class="subtle">${t('Eventos, pilotos, calibración y resultados tienen prioridad. Al terminar se envían las señales recientes; las copias anteriores permanecen en el navegador.','Events, pilots, calibration and results take priority. Recent waveforms are sent after finishing; earlier copies remain in the browser.')}</p><div class="signal-archive-controls"><label>${t('Límite para señales en ESP32','ESP32 waveform limit')}<select data-sync-limit ${this.busy||this.preparing?.()?'disabled':''}>${[0,65536,131072,262144,393216].map(n=>`<option value="${n}" ${archive?.limitBytes===n?'selected':''}>${n?bytes(n):t('Desactivado','Disabled')}</option>`).join('')}</select></label><label>${t('Máximo de sesiones','Maximum sessions')}<select data-sync-count ${this.busy||this.preparing?.()?'disabled':''}>${[10,30,100].map(n=>`<option value="${n}" ${archive?.maxSessions===n?'selected':''}>${n}</option>`).join('')}</select></label><span>${t('Señales conservadas','Retained waveforms')}: ${archive?.entries.length??0} / ${archive?.maxSessions??10} · ${bytes(archive?signalArchiveBytes(archive):0)}</span><span>${t('Históricos disponibles en este navegador','Waveforms available in this browser')}: ${this.archiveAvailable?.()??0}</span><button type="button" class="button secondary" data-sync="archive-existing" ${this.busy||this.preparing?.()?'disabled':''}>${t('Guardar históricos existentes','Save existing waveforms')}</button><p class="subtle">${t('Se eliminan primero las señales más antiguas de la copia de la placa. Una señal que exceda el límite queda en el navegador. Conexión USB necesaria al enviar.','Oldest board waveform copies are removed first. A waveform exceeding the limit remains in the browser. USB is required for transfer.')}</p></div><div class="board-sync-actions"><button type="button" class="button primary" data-sync="save" ${!this.connected||this.busy||this.blocked?'disabled':''}>${t('Guardar ahora en ESP32','Save to ESP32 now')}</button><button type="button" class="button secondary" data-sync="restore-local">${t('Descargar respaldo anterior','Download previous browser backup')}</button></div><dialog class="board-conflict"><h2>${t('Hay dos versiones del evento','Two workspace versions found')}</h2><p>${t('La placa y este navegador tienen cambios diferentes. Elige cuál utilizar. Antes de sustituir la copia del navegador se conserva un respaldo local descargable.','The board and this browser contain different changes. Choose which to use. A downloadable local backup is kept before replacing the browser copy.')}</p><div class="board-sync-actions"><button type="button" class="button primary" data-sync="pull">${t('Usar los datos del ESP32','Use ESP32 data')}</button><button type="button" class="button secondary" data-sync="push">${t('Enviar esta web al ESP32','Send this browser to ESP32')}</button><button type="button" class="button ghost" data-sync="later">${t('Resolver después','Resolve later')}</button></div></dialog>`;
  this.root.querySelector('[data-sync-count]').onchange=e=>this.onArchiveSessions?.(Number(e.target.value));
  this.root.querySelector('[data-sync=archive-existing]').onclick=()=>Promise.resolve(this.onArchiveExisting?.()).catch(e=>this.fail(e));
  this.root.querySelector('[data-sync-limit]').onchange=e=>this.onArchiveLimit?.(Number(e.target.value));
  for(const name of ['save','pull','push','archive-existing'])this.root.querySelector(`[data-sync=${name}]`).disabled||=this.timingActive();
  for(const name of ['limit','count'])this.root.querySelector(`[data-sync-${name}]`).disabled||=this.timingActive();
  this.root.querySelector('[data-sync=save]').onclick=()=>this.flush().catch(e=>this.fail(e));
  this.root.querySelector('[data-sync=restore-local]').onclick=()=>this.backupDownload().catch(e=>this.notify(e.message));
  this.root.querySelector('[data-sync=pull]').onclick=()=>this.resolve('pull');this.root.querySelector('[data-sync=push]').onclick=()=>this.resolve('push');this.root.querySelector('[data-sync=later]').onclick=()=>this.root.querySelector('dialog').close();
  this.root.querySelector('dialog').addEventListener('cancel',()=>{});
  if(this.blocked&&this.connected&&!this.busy){location.hash='ajustes';requestAnimationFrame(()=>{const dialog=this.root.querySelector('dialog');if(dialog?.isConnected&&!dialog.open)dialog.showModal();});}
  this.renderBadge();this.onState?.();
 }
 renderBadge(){
  const t=(es,en)=>this.text(es,en);
  const active=this.timingActive();
  for(const name of ['save','pull','push','archive-existing']){const button=this.root.querySelector(`[data-sync=${name}]`);if(button)button.disabled=active||this.busy||(name==='save'&&(!this.connected||this.blocked));}
  for(const name of ['limit','count']){const input=this.root.querySelector(`[data-sync-${name}]`);if(input)input.disabled=active||this.busy||Boolean(this.preparing?.());}
  const badge=document.querySelector('#board-sync-state');if(badge){badge.hidden=!this.device.connected;badge.textContent=active?t('Vueltas en ESP32 · evento al terminar','Laps on ESP32 · event after heat'):this.preparing?.()?t('Preparando señal…','Preparing waveform…'):this.busy?(this.operation==='read'?t('Recuperando del ESP32…','Reading from ESP32…'):t('Guardando en ESP32…','Saving to ESP32…')):this.blocked?t('Revisar sincronización','Review sync'):this.pending?t('Pendiente de guardar','Changes pending'):this.connected?t('Guardado en ESP32','Saved to ESP32'):t('Sin copia en placa','No board copy');badge.onclick=()=>{location.hash='ajustes';if(this.blocked)requestAnimationFrame(()=>{const dialog=this.root.querySelector('dialog');if(dialog?.isConnected&&!dialog.open)dialog.showModal();});};}
 }
 baseline(extra={}){const info=this.store.info;this.setBaseline({board:info.board,revision:info.revision,crc:info.crc,hash:workspaceHash(this.getState()),...extra});}
 remember(state){this.snapshot=workspaceSnapshot(state);const info=this.store.info;this.confirmed={board:info.board,revision:info.revision,crc:info.crc,hash:workspaceHash(this.snapshot),state:this.snapshot};try{this.onSnapshot(this.confirmed);}catch{}}
 async connect(){
  clearTimeout(this.timer);this.connected=false;this.busy=true;this.blocked=false;this.render();
  try{
   const info=await this.store.refresh(),decision=syncDecision(info,this.getBaseline(),this.getState());this.connected=true;
   const cached=this.confirmed,base=this.getBaseline();this.snapshot=null;
   try{if(cached?.board===info.board&&cached.revision===info.revision&&cached.crc===info.crc&&workspaceHash(cached.state)===base?.hash)this.snapshot=workspaceSnapshot(cached.state);}catch{this.confirmed=null;}
   if(decision==='conflict'){this.blocked=true;this.pending=true;this.message=this.text('Elige qué copia utilizar antes de continuar.','Choose which copy to use before continuing.');return false;}
   if(decision==='pull')await this.pull();else if(decision==='push'){if(this.timingActive())this.pending=true;else await this.push();}else{this.remember(this.getState());this.pending=false;this.message=this.text('Evento sincronizado con el ESP32.','Workspace synchronized with ESP32.');}
   return true;
  }catch(error){this.connected=false;this.pending=true;this.message=this.text('No se pudo guardar en la placa: ','Board save unavailable: ')+error.message;this.notify(this.message);return true;}
  finally{this.busy=false;this.render();}
 }
 heatFinished(){this.heatStoppedAt=this.device.connected&&this.connected?performance.now():null;}
 disconnect(){this.heatStoppedAt=null;clearTimeout(this.timer);this.connected=false;this.busy=false;this.pending=true;this.message=this.text('Placa desconectada. Los cambios permanecen en el navegador.','Board disconnected. Changes remain in this browser.');this.render();}
 changed(){
  if(this.timingActive()){this.pending=true;clearTimeout(this.timer);this.renderBadge();return;}
  if(!this.connected||this.blocked||workspaceHash(this.getState())===this.getBaseline()?.hash)return;
  this.pending=true;clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush().catch(e=>this.fail(e)),this.store.info?.schema===2?250:1200);if(!this.busy)this.render();
 }
 async push(){
  if(this.timingActive())throw Error(this.text('El evento se guarda al terminar la manga.','The event is saved after the heat.'));
  await this.beforeWrite?.();const state=workspaceSnapshot(this.getState()),expected=this.store.info.revision;
  if(!this.snapshot&&this.store.info.schema===2&&expected){const previous=await this.store.read();if(previous.info.revision!==expected)throw Error('La copia de la placa ha cambiado. Revisa la sincronización.');this.snapshot=previous.state;}
  const result=await this.store.write(state,expected,this.snapshot);
  const {signalArchive,evicted,snapshot,incremental,sentBytes,durationMs,...token}=result;this.lastWrite={incremental,sentBytes,durationMs,heatMs:this.heatStoppedAt==null?null:performance.now()-this.heatStoppedAt};this.heatStoppedAt=null;if(signalArchive)this.onArchiveChange?.(signalArchive,state.signalArchive);this.remember(snapshot);this.setBaseline(token);this.pending=workspaceHash(this.getState())!==token.hash;this.message=this.text('Evento confirmado en la flash del ESP32.','Workspace confirmed in ESP32 flash.');
 }
 async pull(){
  this.operation='read';this.renderBadge();
  let cached=this.confirmed,base=this.getBaseline();
  // Legacy caches predate their own hash; the matching baseline supplies it.
  if(cached&&base&&cached.board===base.board&&cached.revision===base.revision&&cached.crc===base.crc)cached={...cached,hash:cached.hash??base.hash};else cached=null;
  let result;try{result=await this.store.read({cached});}finally{this.operation=null;}
  if(!result)return;
  const confirmed=workspaceSnapshot(result.state);await this.applyState(result.state);this.remember(confirmed);this.baseline({hash:workspaceHash(confirmed)});this.pending=workspaceHash(this.getState())!==workspaceHash(confirmed);this.message=this.text('Evento recuperado del ESP32.','Workspace recovered from ESP32.');
 }
 flush(){if(this.timingActive()){this.pending=true;clearTimeout(this.timer);return Promise.resolve(false);}return Promise.resolve(this.beforeWrite?.()).then(()=>this.flushReady());}
 flushReady(){
  clearTimeout(this.timer);
  if(this.timingActive()){this.pending=true;return Promise.resolve(false);}
  if(this.task)return this.task.then(()=>this.pending?this.flush():undefined);
  if(!this.device.connected||!this.connected)return Promise.reject(Error(this.text('Conecta y actualiza el firmware para guardar el evento en la placa.','Connect and update firmware to store the event on the board.')));
  if(this.blocked)return Promise.reject(Error(this.text('Resuelve primero las dos versiones en Ajustes.','Resolve the two versions in Settings first.')));
  if(workspaceHash(this.getState())===this.getBaseline()?.hash){this.pending=false;return Promise.resolve();}
  this.task=(async()=>{let succeeded=false;this.busy=true;this.render();try{await this.store.refresh();const base=this.getBaseline();if(!base||this.store.info.revision!==base.revision||this.store.info.crc!==base.crc){this.blocked=true;throw Error(this.text('La copia de la placa ha cambiado. Revisa la sincronización.','Board copy changed. Review synchronization.'));}await this.push();succeeded=true;}finally{this.task=null;this.busy=false;this.render();if(succeeded&&this.pending&&!this.blocked&&this.connected)this.changed();}})();return this.task;
 }
 async resolve(choice){
  if(this.timingActive()){this.notify(this.text('Termina la manga antes de sustituir el evento.','Finish the heat before replacing the workspace.'));return false;}
  this.busy=true;this.render();
  try{await this.store.refresh();if(choice==='pull')await this.pull();else await this.push();this.blocked=false;this.notify(this.message);this.onResolved?.();}catch(e){this.fail(e);}finally{this.busy=false;this.render();}
 }
 fail(error){this.pending=true;this.message=this.text('Guardado pendiente: ','Save pending: ')+error.message;this.notify(this.message);this.render();}
 async backupDownload(){
  const backup=await readBrowserBackup('laptimer-esp32.before-board');if(!backup){this.notify(this.text('No hay un respaldo anterior.','No previous browser backup.'));return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));a.download='laptimer-respaldo-navegador.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 }
}

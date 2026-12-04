// SPDX-License-Identifier: GPL-3.0-or-later
import {readPortableBackup,backupSummary,MAX_BACKUP_BYTES} from './portable-backup.mjs?v=20261204-backup1';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export class PortableBackupView{
 constructor({root,language,busy,connected,onExport,onRestore,onPrevious,notify}){Object.assign(this,{root,language,busy,connected,onExport,onRestore,onPrevious,notify});this.pending=null;this.working=false;this.render();}
 t(es,en){return this.language()==='en'?en:es;}
 async run(action){if(this.working)return;this.working=true;this.render();try{await action();}catch(e){this.notify(e.message);}finally{this.working=false;this.render();}}
 render(){
  if(this.dialog?.open)return;
  const t=(es,en)=>this.t(es,en),locked=this.working||this.busy();
  this.root.innerHTML=`<div class="panel-heading"><h2>${t('Respaldo completo del navegador','Complete browser backup')}</h2></div><div class="form-fields"><p>${t('Incluye todos los eventos, pilotos, canales, calibraciones, tiempos, señales guardadas y preferencias. Descarga el archivo para trasladarlo a otro ordenador.','Includes all events, pilots, channels, calibrations, times, saved waveforms and preferences. Download the file to move them to another computer.')}</p><div class="board-sync-actions"><button type="button" class="button primary" data-backup="export" ${locked?'disabled':''}>${t('Descargar respaldo completo','Download full backup')}</button><button type="button" class="button secondary" data-backup="import" ${locked||this.connected()?'disabled':''}>${t('Restaurar desde archivo','Restore from file')}</button><button type="button" class="button secondary small" data-backup="previous" ${locked?'disabled':''}>${t('Descargar copia anterior a la restauración','Download pre-restore copy')}</button></div><p class="subtle">${t('Para restaurar, desconecta el ESP32 y termina cualquier sesión. Se conserva una copia del navegador antes de reemplazar sus datos. El archivo no modifica la placa.','To restore, disconnect the ESP32 and finish any session. A browser copy is kept before replacing its data. The file does not modify the board.')}</p><p role="status">${this.working?t('Preparando respaldo…','Preparing backup…'):''}</p><input data-backup="file" type="file" accept=".json,application/json" hidden></div><dialog class="portable-restore-dialog"><h2>${t('Restaurar respaldo completo','Restore full backup')}</h2><div data-backup="summary"></div><p>${t('Reemplazará la configuración de este navegador. La copia actual se conservará como respaldo anterior.','This replaces this browser’s configuration. Its current copy will be preserved as the pre-restore backup.')}</p><div class="board-sync-actions"><button type="button" class="button primary" data-backup="confirm">${t('Restaurar este respaldo','Restore this backup')}</button><button type="button" class="button secondary" data-backup="cancel">${t('Cancelar','Cancel')}</button></div></dialog>`;
  const q=name=>this.root.querySelector(`[data-backup="${name}"]`);this.dialog=this.root.querySelector('dialog');
  q('export').onclick=()=>this.run(()=>this.onExport());q('previous').onclick=()=>this.run(()=>this.onPrevious());q('import').onclick=()=>q('file').click();
  q('file').onchange=event=>this.run(async()=>{
   const file=event.target.files[0];if(!file)return;if(file.size>MAX_BACKUP_BYTES)throw Error('El respaldo supera 64 MiB.');
   const packet=await readPortableBackup(await file.text());if(this.busy()||this.connected())throw Error(t('Desconecta el ESP32 y termina la sesión antes de restaurar.','Disconnect the ESP32 and finish timing before restoring.'));
   this.pending=packet;const info=backupSummary(packet);
   q('summary').innerHTML=`<p>${esc(new Date(info.createdAt).toLocaleString(this.language()==='en'?'en-GB':'es-ES'))}</p><p>${info.events} ${t('eventos','events')} · ${info.pilots} ${t('pilotos','pilots')} · ${info.sessions} ${t('sesiones','sessions')} · ${info.profiles} ${t('calibraciones','calibrations')}</p><ul>${info.names.map(name=>`<li>${esc(name)}</li>`).join('')}</ul>`;this.dialog.showModal();
  });
  q('confirm').onclick=async()=>{
   if(this.working)return;const packet=this.pending;
   if(!packet||this.busy()||this.connected()){this.notify(t('Desconecta el ESP32 y termina la sesión antes de restaurar.','Disconnect the ESP32 and finish timing before restoring.'));return;}
   this.working=true;q('confirm').disabled=true;q('cancel').disabled=true;
   try{await this.onRestore(packet);this.pending=null;this.dialog.close();}catch(e){this.notify(e.message);this.dialog.close();}
   finally{this.working=false;this.render();}
  };
  q('cancel').onclick=()=>{this.pending=null;this.dialog.close();};this.dialog.oncancel=event=>{if(this.working){event.preventDefault();return;}this.pending=null;};
 }
}

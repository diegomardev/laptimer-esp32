// Integrated USB installer UI. GPL-3.0-or-later.
import {prepareFirmware,prepareBoard,installFirmware,readRegion,FLASH_BYTES,releaseFlasherTransport,legacyDataRiskAllowed} from './flasher-core.mjs?v=20261213-migration-override2';
const strings={
 'Flashear ESP32':'Flash ESP32','Cerrar':'Close','Instalar firmware':'Install firmware','Seleccionar y preparar placa':'Select and prepare board','Descargar copia de seguridad':'Download backup','Conectar al cronómetro':'Connect to lap timer',
 'Instalador USB':'USB installer','Firmware incluido':'Included firmware','Preparando instalador…':'Preparing installer…','Selecciona la placa para empezar.':'Select the board to begin.',
 'No desconectes el cable durante la instalación.':'Keep the cable connected during installation.','La placa se reiniciará. El registro de vueltas y la configuración se conservan.':'The board will restart. The lap journal and settings are preserved.',
 'Termina la manga antes de flashear el ESP32.':'Finish the heat before flashing the ESP32.','Necesitas Chrome o Edge con Web Serial y una conexión HTTPS o localhost.':'Use Chrome or Edge with Web Serial over HTTPS or localhost.',
 'Conectando y comprobando la placa…':'Connecting and checking the board…','Placa preparada para instalar.':'Board ready for installation.','Instalando firmware…':'Installing firmware…','Verificando la escritura…':'Verifying flash…','Firmware instalado y verificado.':'Firmware installed and verified.','Leyendo copia de seguridad…':'Reading backup…','Copia preparada. Guárdala en tu ordenador.':'Backup ready. Save it on your computer.','Detalles técnicos':'Technical details',
 'La zona de eventos contiene datos de un formato anterior. Descarga una copia completa antes de continuar.':'The event area contains data from an older format. Download a full backup before continuing.',
 'La zona del registro contiene datos de otro firmware. El primer guardado podría sobrescribirlos.':'The lap journal area contains data from another firmware. The first save could overwrite it.',
 'Descarga la copia completa de la flash y guárdala antes de continuar.':'Download and save a full flash backup before continuing.',
 'He guardado la copia completa y acepto que los datos antiguos pueden no migrarse o sobrescribirse.':'I saved the full backup and accept that older data may not migrate or may be overwritten.',
 'Puedes volver a conectar la placa al cronómetro.':'You can reconnect the board to the lap timer.','No se seleccionó ningún puerto.':'No port was selected.'
};
export class FlasherView{
 constructor(options){
  Object.assign(this,options);this.busy=false;this.loader=null;this.transport=null;this.port=null;this.firmware=null;this.installed=false;this.eventMigrationRequired=false;this.foreignJournalData=false;this.backupComplete=false;
  this.root=document.createElement('dialog');this.root.className='flasher-dialog';this.root.setAttribute('aria-labelledby','flasher-title');document.body.append(this.root);
  this.root.addEventListener('cancel',e=>{if(this.busy)e.preventDefault();});
  this.root.addEventListener('close',async()=>{if(!this.busy&&this.transport){this.setBusy(true);try{await this.release();}catch(error){this.showError(error);}finally{this.setBusy(false);}}});
  this.root.addEventListener('click',e=>{const action=e.target.closest('[data-flash-action]')?.dataset.flashAction;if(action==='close'&&!this.busy)this.root.close();if(action==='prepare')this.connect();if(action==='install')this.install();if(action==='backup')this.backup();if(action==='reconnect')this.reconnect();});
  this.root.addEventListener('change',e=>{if(e.target.matches('[data-flash-migration-ack]'))this.update();});
 }
 t(text){return this.language()==='en'?(strings[text]??text):text;}
 label(text){this.message=text;const el=this.root.querySelector('[data-flash-message]');if(el)el.textContent=this.t(text);}
 log(text){const el=this.root.querySelector('[data-flash-log]');if(el){el.textContent=(el.textContent+text+'\n').slice(-16000);el.scrollTop=el.scrollHeight;}}
 showError(error){const el=this.root.querySelector('[data-flash-error]');if(el){el.textContent=this.t(error.name==='NotFoundError'?'No se seleccionó ningún puerto.':error.message);el.hidden=false;}}
 setBusy(busy){this.busy=busy;this.onBusy(busy);this.update();}
 update(){
  if(!this.root.open)return;
  const ready=!!this.loader,available=!!this.firmware&&!!this.sdk;
  for(const button of this.root.querySelectorAll('[data-flash-action]')){
   const action=button.dataset.flashAction,acknowledged=!!this.root.querySelector('[data-flash-migration-ack]')?.checked,risk=this.eventMigrationRequired||this.foreignJournalData;
   button.disabled=this.busy||(action==='prepare'&&(!available||ready))||(action==='install'&&(!ready||!legacyDataRiskAllowed(risk,this.backupComplete,acknowledged)))||(action==='backup'&&!ready)||(action==='reconnect'&&!this.installed);
  }
  const acknowledgement=this.root.querySelector('[data-flash-migration-ack]');if(acknowledgement)acknowledgement.disabled=this.busy||!this.backupComplete;
  this.root.querySelector('[data-flash-action=reconnect]').hidden=!this.installed;
 }
 async open(){
  if(this.appBusy()){this.notify(this.t('Termina la manga antes de flashear el ESP32.'));return;}
  if(this.root.open)return;
  this.installed=false;this.firmware=null;this.eventMigrationRequired=false;this.foreignJournalData=false;this.backupComplete=false;
  this.root.innerHTML=`<div class="flasher-heading"><div><span class="mini-tag">${this.t('Instalador USB')}</span><h2 id="flasher-title">${this.t('Flashear ESP32')}</h2></div><button class="button secondary small" data-flash-action="close">${this.t('Cerrar')}</button></div><p>${this.t('Firmware incluido')} · Laptimer 0.3.9 · ESP32-C5 · 4 MB</p><p class="subtle">${this.t('La placa se reiniciará. El registro de vueltas y la configuración se conservan.')}</p><p class="subtle">${this.t('No desconectes el cable durante la instalación.')}</p><div class="flasher-progress"><strong data-flash-message role="status"></strong><progress data-flash-progress max="100" value="0" aria-label="${this.t('Instalar firmware')}"></progress><p data-flash-error role="alert" hidden></p><div data-flash-migration hidden><p data-flash-event-warning role="alert">${this.t('La zona de eventos contiene datos de un formato anterior. Descarga una copia completa antes de continuar.')}</p><p data-flash-journal-warning role="alert" hidden>${this.t('La zona del registro contiene datos de otro firmware. El primer guardado podría sobrescribirlos.')}</p><p data-flash-backup-note hidden>${this.t('Descarga la copia completa de la flash y guárdala antes de continuar.')}</p><label><input data-flash-migration-ack type="checkbox" disabled> ${this.t('He guardado la copia completa y acepto que los datos antiguos pueden no migrarse o sobrescribirse.')}</label></div></div><div class="flasher-actions"><button class="button secondary" data-flash-action="prepare">${this.t('Seleccionar y preparar placa')}</button><button class="button primary" data-flash-action="install">${this.t('Instalar firmware')}</button><button class="button secondary" data-flash-action="backup">${this.t('Descargar copia de seguridad')}</button><button class="button primary" data-flash-action="reconnect" hidden>${this.t('Conectar al cronómetro')}</button></div><details><summary>${this.t('Detalles técnicos')}</summary><pre data-flash-log></pre></details><p class="subtle flasher-credit">Espressif esptool-js 0.7.1 · <a href="./FLASHER-LICENSES.txt" target="_blank" rel="noopener">Licencias / Licenses</a> · js-md5 0.8.3 · <a href="./JS-MD5-LICENSE.txt" target="_blank" rel="noopener">MIT</a></p>`;
  this.root.showModal();this.label('Preparando instalador…');this.setBusy(true);
  try{if(!navigator.serial||!window.isSecureContext)throw Error(this.t('Necesitas Chrome o Edge con Web Serial y una conexión HTTPS o localhost.'));
   [this.sdk,this.firmware]=await Promise.all([import('./esptool-v0.7.1.mjs'),prepareFirmware()]);this.label('Selecciona la placa para empezar.');
  }catch(error){this.showError(error);}finally{this.setBusy(false);}
 }
 async connect(){
  if(this.busy||!this.sdk||!this.firmware)return;
  if(this.appBusy()){this.notify(this.t('Termina la manga antes de flashear el ESP32.'));return;}
  this.root.querySelector('[data-flash-error]').hidden=true;
  // Request the picker directly in the click gesture; reuse an already-authorized port.
  const portRequest=this.getPort()??(async()=>{const known=(await navigator.serial.getPorts()).filter(port=>port.getInfo().usbVendorId===0x303a&&port.getInfo().usbProductId===0x1001);return known.length===1?known[0]:navigator.serial.requestPort({filters:[{usbVendorId:0x303a}]});})();
  this.setBusy(true);this.label('Conectando y comprobando la placa…');
  try{this.port=await portRequest;await this.disconnectApp();
   this.transport=new this.sdk.Transport(this.port,false);const loader=new this.sdk.ESPLoader({transport:this.transport,baudrate:115200,romBaudrate:115200,debugLogging:false,enableTracing:false,terminal:{clean:()=>{},write:text=>this.log(text),writeLine:text=>this.log(text)}});
   const prepared=await prepareBoard(loader);this.loader=loader;this.eventMigrationRequired=prepared.eventMigrationRequired;this.foreignJournalData=prepared.foreignJournalData;
   const risk=this.eventMigrationRequired||this.foreignJournalData;this.root.querySelector('[data-flash-migration]').hidden=!risk;this.root.querySelector('[data-flash-event-warning]').hidden=!this.eventMigrationRequired;this.root.querySelector('[data-flash-journal-warning]').hidden=!this.foreignJournalData;this.root.querySelector('[data-flash-backup-note]').hidden=!risk;
   this.log(prepared.description+' · 4 MB');if(this.eventMigrationRequired)this.log(this.t('La zona de eventos contiene datos de un formato anterior. Descarga una copia completa antes de continuar.'));if(this.foreignJournalData)this.log(this.t('La zona del registro contiene datos de otro firmware. El primer guardado podría sobrescribirlos.'));
   this.label('Placa preparada para instalar.');
  }catch(error){this.showError(error);await this.release().catch(e=>this.log(e.message));}finally{this.setBusy(false);}
 }
 async install(){
  if(this.busy||!this.loader||!legacyDataRiskAllowed(this.eventMigrationRequired||this.foreignJournalData,this.backupComplete,!!this.root.querySelector('[data-flash-migration-ack]')?.checked))return;this.installed=false;this.setBusy(true);this.root.querySelector('[data-flash-error]').hidden=true;
  try{await installFirmware(this.loader,this.firmware,(phase,fraction)=>{this.label(phase==='write'?'Instalando firmware…':phase==='verify'?'Verificando la escritura…':'Firmware instalado y verificado.');this.root.querySelector('[data-flash-progress]').value=phase==='write'?fraction*75:75+fraction*25;});
   this.installed=true;await this.release();this.label('Firmware instalado y verificado.');this.log(this.t('Puedes volver a conectar la placa al cronómetro.'));
  }catch(error){this.showError(error);this.log((error.code??'FLASH_ERROR')+': '+error.message);await this.release({reset:false}).catch(e=>this.log(e.message));}finally{this.setBusy(false);}
 }
 async backup(){
  if(this.busy||!this.loader)return;this.setBusy(true);this.label('Leyendo copia de seguridad…');
  try{const bytes=await readRegion(this.loader,0,FLASH_BYTES,(done,total)=>{this.root.querySelector('[data-flash-progress]').value=done/total*100;});
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'})),link=document.createElement('a');link.href=url;link.download=`laptimer-c5-backup-${new Date().toISOString().replaceAll(':','-')}.bin`;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);this.backupComplete=true;this.root.querySelector('[data-flash-backup-note]').hidden=true;this.label('Copia preparada. Guárdala en tu ordenador.');
  }catch(error){this.showError(error);}finally{this.setBusy(false);}
 }
 async release({reset=true}={}){
  this.loader=null;if(this.transport){const transport=this.transport;this.transport=null;
   if(reset)await releaseFlasherTransport(transport);else await transport.disconnect();
  }
 }
 async reconnect(){if(this.busy||!this.installed)return;const port=this.port;this.root.close();await this.onReconnect(port);}
}

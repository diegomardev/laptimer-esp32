// Laptimer USB serial transport. SPDX-License-Identifier: GPL-3.0-or-later
import {readWifiName} from './wifi-names.mjs?v=20261204-wifinames1';
import {StreamParser} from './usb-parser.mjs?v=20261202-usb';
import {parseMetrics,parseLevels,parseSpectrum,parseTelemetry} from './usb-frames.mjs?v=20261202-usb';
export const normalizedRssi=db=>Math.round(Math.max(0,Math.min(100,(db+63.75)*400/255)));
export class UsbDevice{
 constructor({onFrame=()=>{},onEvent=()=>{},onState=()=>{},onFault=()=>{}}={}){Object.assign(this,{onFrame,onEvent,onState,onFault});this.generation=0;this.connected=false;this.port=null;this.pending=null;this.queue=Promise.resolve();this.parser=new StreamParser();this.status=null;this.offset=0;this.telemetry=null;this.telemetryAt=0;this.stats={commands:0,timeouts:0,lastMs:0,maxMs:0};}
 boardNow(){return performance.now()-this.offset;}
 async connect(port=null){
  if(this.connected)throw Error('ESP32 ya conectado.');
  if(this.loop)await this.loop.catch(()=>{});
  this.generation++;
  this.parser=new StreamParser();this.telemetry=null;this.telemetryAt=0;this.stats={commands:0,timeouts:0,lastMs:0,maxMs:0};
  if(!navigator.serial)throw Error('USB requiere Chrome o Edge en HTTPS o localhost.');
  const known=port?[]:(await navigator.serial.getPorts?.()??[]).filter(p=>{const i=p.getInfo();return i.usbVendorId===0x303a&&i.usbProductId===0x1001;});
  this.port=port??(known.length===1?known[0]:await navigator.serial.requestPort({filters:[{usbVendorId:0x303a}]}));
  try{await this.port.open({baudRate:115200,bufferSize:1048576});this.writer=this.port.writable.getWriter();this.connected=true;this.loop=this.readLoop(this.generation);
   const line=await this.waitForFirmware();this.status=JSON.parse(line.slice(10));this.offset=performance.now()-this.status.now;
   if(this.status.protocol!==1)throw Error('Versión de firmware incompatible.');
   await this.command('PROTOCOL MONITOR',line=>line==='OK');await this.command('SPEC 0 256 40000000 MAX',line=>line==='OK');this.onState(true);return this.status;
  }catch(error){await this.disconnect();throw error;}
 }
 async waitForFirmware(){
  const deadline=performance.now()+8000;
  for(;;){try{return await this.command('LT INFO',line=>line.startsWith('LT STATUS '),500,{allowTimeout:true});}catch(error){if(error.code!=='USB_TIMEOUT'||!this.connected||performance.now()>=deadline)throw error;}}
 }
 command(text,match=line=>line==='LT OK',timeoutMs=5000,{allowTimeout=false}={}){
  const generation=this.generation;
  const run=()=>new Promise((resolve,reject)=>{
   if(!this.connected||generation!==this.generation){reject(Error('ESP32 desconectado.'));return;}
   const startedAt=performance.now();
   const timer=setTimeout(()=>{this.stats.timeouts++;if(this.pending?.timer===timer)this.pending=null;const error=Error('Sin respuesta del ESP32: '+text);error.code='USB_TIMEOUT';reject(error);if(!allowTimeout&&generation===this.generation)this.disconnect().catch(()=>{});},timeoutMs);
   const pending={match,resolve,reject,timer,startedAt};this.pending=pending;
   const failed=error=>{if(this.pending!==pending)return;this.rejectPending(error,pending);this.disconnect().catch(()=>{});};
   try{this.writer.write(new TextEncoder().encode(text+'\n')).catch(failed);}catch(error){failed(error);}
  });
  const next=this.queue.then(run,run);this.queue=next.catch(()=>{});return next;
 }
 rejectPending(error,expected=this.pending){if(this.pending&&this.pending===expected){clearTimeout(this.pending.timer);this.pending.reject(error);this.pending=null;}}
 async readLoop(generation){
  const port=this.port,reader=port.readable.getReader();this.reader=reader;
  try{for(;;){const {value,done}=await reader.read();if(done)break;for(const item of this.parser.push(value)){
   if(item.kind==='text')this.text(item.line);
   else try{const p=item.payload,data=item.type===1?parseMetrics(p):item.type===6?parseLevels(p):item.type===2?parseSpectrum(p):item.type===3?parseTelemetry(p):item.type===7&&p.byteLength===8?{at:p.getUint32(0,true),seat:p.getUint8(4),level:p.getUint8(5)}:null;if(data){if(item.type===3){this.telemetry=data;this.telemetryAt=performance.now();}this.onFrame(item.type,data);}}catch(error){this.onFault('Trama incompleta: '+error.message);}
  }}}catch(error){if(this.connected)this.onFault(error.message);}finally{reader.releaseLock();if(generation===this.generation){this.generation++;this.reader=null;this.connected=false;this.rejectPending(Error('Conexión USB cerrada.'));try{this.writer?.releaseLock();}catch{}this.writer=null;await port.close().catch(()=>{});this.port=null;this.onState(false);}}
 }
 text(line){
  if(this.wifiResults&&line.startsWith('WIFI AP ')){try{const ap=readWifiName(JSON.parse(line.slice(8)));if(this.wifiResults.length<32&&!this.wifiResults.some(a=>a.bssid===ap.bssid))this.wifiResults.push(ap);}catch(error){this.wifiResultError=error;}return;}
  if(line.startsWith('LT EVENT ')){try{this.onEvent(JSON.parse(line.slice(9)));}catch(error){this.onFault(error.message);}}
  if(line.startsWith('LT FAULT '))this.onFault(line);
  const p=this.pending;if(!p)return;
  if(line.startsWith('ERR ')||line.startsWith('LT ERR ')){this.rejectPending(Error(line));return;}
  if(p.match(line)){this.stats.commands++;this.stats.lastMs=performance.now()-p.startedAt;this.stats.maxMs=Math.max(this.stats.maxMs,this.stats.lastMs);clearTimeout(p.timer);this.pending=null;p.resolve(line);}
 }
 async refresh(){const line=await this.command('LT STATUS',line=>line.startsWith('LT STATUS '));this.status=JSON.parse(line.slice(10));this.offset=performance.now()-this.status.now;return this.status;}
 async readGain(){
  const line=await this.command('GAIN?',line=>line.startsWith('GAIN ')),match=/^GAIN (MANUAL|HARDWARE) (\d+) (\d+) (\d+)$/.exec(line);
  if(!match)throw Error('Respuesta de ganancia no válida.');
  const [,mode,value,min,max]=match,result={mode,value:Number(value),min:Number(min),max:Number(max)};
  if(result.min>result.max||result.max>255||result.value<result.min||result.value>result.max)throw Error('Respuesta de ganancia no válida.');
  return result;
 }
 async savedGain(value){
  if(value!==undefined&&(!Number.isInteger(value)||value<30||value>45))throw Error('La ganancia debe estar entre 30 y 45.');
  const line=await this.command(value===undefined?'LT GAIN?':`LT GAIN ${value}`,line=>line.startsWith('LT GAIN ')),result=JSON.parse(line.slice(8));
  if(result.schema!==1||!Number.isInteger(result.value)||result.value<30||result.value>45||!Number.isInteger(result.revision)||result.revision<0||typeof result.saved!=='boolean'||result.fault||value!==undefined&&(!result.saved||result.value!==value))throw Error('El ESP32 no ha confirmado la ganancia solicitada.');
  return result;
 }
 async setGain(value){
  if(!Number.isInteger(value)||value<0||value>255)throw Error('Ganancia no válida.');
  await this.command(`GAIN MANUAL ${value}`,line=>line==='OK');
  const actual=await this.readGain();
  if(actual.mode!=='MANUAL'||actual.value!==value)throw Error('El ESP32 no ha confirmado la ganancia solicitada.');
  return actual;
 }
 async configure(pilots,{spectrum=false}={}){
  if(pilots.some(p=>!Number.isInteger(p.frequency)||p.frequency<5345||p.frequency>5945))throw Error('El C5 admite de 5345 a 5945 MHz.');
  this.analyzerBand=null;this.channels=pilots.map(p=>({frequency:p.frequency}));
  await this.command('SCAN STOP',l=>l==='OK');
  await this.command('CHANNELS '+pilots.map((p,i)=>`P${i+1}=${p.frequency}`).join(' '),l=>l==='OK');
  for(const cmd of ['MODE GROUP','METRICS FULL','FFT 1024',`SPEC ${spectrum?4:0} 256 40000000 MAX`,'THROTTLE 50'])await this.command(cmd,l=>l==='OK');
  for(const [i,p]of pilots.entries())await this.command(`LT CFG ${i} ${p.frequency} ${Math.round(p.enter)} ${Math.round(p.exit)}`);
  await this.command('SCAN START',l=>l==='OK');
 }
 async scanWifiNames(band){
  if(!['24','58'].includes(band))throw Error('Banda WiFi no válida.');
  const status=await this.refresh();if(status.running)throw Error('La manga de la placa está en curso.');
  if(!status.wifi_names)throw Error('Actualiza el firmware para buscar nombres WiFi.');
  this.wifiResults=[];this.wifiResultError=null;
  try{const line=await this.command(`WIFI SCAN ${band}`,l=>l.startsWith('WIFI END '),12000),result=JSON.parse(line.slice(9));
   if(this.wifiResultError)throw this.wifiResultError;
   if(result.error!=='ESP_OK'||!Number.isInteger(result.count)||result.count!==this.wifiResults.length)throw Error('No se pudo completar la búsqueda de redes WiFi.');
   if(this.wifiResults.some(ap=>ap.band!==band))throw Error('Registro WiFi no válido.');
   return {...result,aps:this.wifiResults.sort((a,b)=>b.rssi-a.rssi)};
  }finally{this.wifiResults=null;}
 }
 async configureAnalyzer(channels,{band='R',valid=()=>true}={}){
  if(!channels.length||channels.length>8||channels.some(c=>!Number.isInteger(c.frequency)||(band==='24'?c.frequency!==2400:c.frequency<5345||c.frequency>5945)))throw Error('Plan de barrido no válido.');
  const status=await this.refresh();if(status.running)throw Error('La manga de la placa está en curso.');
  // Analysis never writes LT CFG, persistent settings or event storage. Every
  // command checks cancellation, so a stopped page cannot restart the scanner.
  const commands=['SCAN STOP','CHANNELS '+channels.map((c,i)=>`${band==='24'?'ISM':`S${i+1}`}=${c.frequency}`).join(' '),'MODE SINGLE','METRICS FULL','FFT 1024','SPEC 2 256 40000000 MAX','THROTTLE 20','SCAN START'];
  for(const cmd of commands){if(!valid())return false;await this.command(cmd,l=>l==='OK');}
  this.channels=[];this.analyzerBand=band;return true;
 }
 async start(session,pilots,rules){await this.configure(pilots,{spectrum:false});await this.command(`LT START ${session} ${pilots.length} ${['training','race','laps'].indexOf(rules.mode)} ${Math.round(rules.durationMs)} ${Math.round(rules.minLapMs)} ${rules.startMode==='tone'?1:0} ${rules.targetLaps??3} 3000`);return this.refresh();}
 async journal(from=1){let cursor=from;for(;;){const line=await this.command(`LT READ ${cursor} 32`,l=>l.startsWith('LT END ')),end=JSON.parse(line.slice(7));if(!end.more)break;if(end.next<=cursor)throw Error('Cursor del registro inválido.');cursor=end.next;}}
 async disconnect(){const generation=++this.generation,reader=this.reader,writer=this.writer,port=this.port,loop=this.loop;this.connected=false;this.rejectPending(Error('Conexión USB cerrada.'));await reader?.cancel().catch(()=>{});await loop?.catch(()=>{});try{writer?.releaseLock();}catch{}await port?.close().catch(()=>{});if(generation===this.generation){this.reader=null;this.writer=null;this.port=null;this.onState(false);}}
}

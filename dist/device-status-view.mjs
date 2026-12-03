// Read-only diagnostics use existing USB telemetry; opening this view sends no commands.
export class PagePerformance{
 constructor(){
  this.readyMs=null;this.longTasks=0;this.maxTaskMs=0;
  try{this.observer=new PerformanceObserver(list=>{for(const entry of list.getEntries()){this.longTasks++;this.maxTaskMs=Math.max(this.maxTaskMs,entry.duration);}});this.observer.observe({type:'longtask',buffered:true});}catch{}
 }
 ready(){this.readyMs=performance.now();}
}
export function deviceDiagnostics(device,page={},at=performance.now()){
 const t=device.telemetry,s=device.status;
 return {connected:device.connected,version:s?.version??null,running:s?Boolean(s.running):null,fault:s?Boolean(s.fault):null,heapFree:t?.heapFree??null,rotationHz:t?.rotationHz??null,linkFill:t?.linkFill??null,drops:t?.drops??null,captureErrors:t?.captureErrors??null,journalFree:s?.journal_free==null?null:s.journal_free*64,crcErrors:device.parser?.crcErrors??0,telemetryAge:t?Math.max(0,at-device.telemetryAt):null,lastMs:device.stats?.lastMs??null,maxMs:device.stats?.maxMs??null,timeouts:device.stats?.timeouts??0,readyMs:page.readyMs??null,longTasks:page.longTasks??0,maxTaskMs:page.maxTaskMs??0};
}
export class DeviceStatusView{
 constructor({device,performance:page,language}){
  Object.assign(this,{device,page,language});this.root=document.createElement('dialog');this.root.className='device-status-dialog';this.root.setAttribute('aria-labelledby','device-status-title');document.body.append(this.root);
  this.root.addEventListener('close',()=>{clearInterval(this.timer);this.timer=null;});
  this.root.addEventListener('click',e=>{if(e.target===this.root||e.target.closest('[data-device-status-close]'))this.root.close();});
 }
 open(){if(this.root.open)return;this.render();this.root.showModal();this.timer=setInterval(()=>this.update(),1000);}
 render(){
  const en=this.language()==='en',t=(es,english)=>en?english:es;
  const rows=[['connected',t('Conexión USB','USB connection')],['version',t('Firmware instalado','Installed firmware')],['running',t('Cronometraje en la placa','Board timing')],['fault',t('Estado del registro','Timing journal state')],['journalFree',t('Espacio libre para vueltas','Free lap journal space')],['heapFree',t('Memoria interna libre','Free internal memory')],['rotationHz',t('Lecturas por canal / segundo','Readings per channel / second')],['linkFill',t('Ocupación de la cola USB','USB queue usage')],['drops',t('Pérdidas de salida · desde arranque','Output drops · since boot')],['captureErrors',t('Errores de captura · desde arranque','Capture errors · since boot')],['crcErrors',t('Tramas USB con CRC incorrecto','USB frames with invalid CRC')],['lastMs',t('Última respuesta USB','Last USB response')],['maxMs',t('Respuesta USB más lenta','Slowest USB response')],['timeouts',t('Comandos sin respuesta','Command timeouts')],['telemetryAge',t('Antigüedad de la telemetría','Telemetry age')],['readyMs',t('Interfaz lista tras cargar','Interface ready after load')],['longTasks',t('Tareas web de más de 50 ms','Web tasks longer than 50 ms')],['maxTaskMs',t('Tarea web más larga','Longest web task')]];
  this.root.innerHTML=`<div class="device-status-heading"><h2 id="device-status-title">${t('Estado del ESP32 y de la web','ESP32 and web status')}</h2><button type="button" class="button secondary small" data-device-status-close>${t('Cerrar','Close')}</button></div><dl>${rows.map(([key,label])=>`<div><dt>${label}</dt><dd data-diagnostic="${key}">—</dd></div>`).join('')}</dl><p class="subtle">${t('Lectura de la telemetría existente. Los contadores de la placa son acumulados; esta vista no inicia barridos ni modifica la carrera.','Reads existing telemetry. Board counters are cumulative; this view does not start scans or change the race.')}</p>`;
  this.update();
 }
 update(){
  const d=deviceDiagnostics(this.device,this.page),en=this.language()==='en',t=(es,english)=>en?english:es;
  const values={...d,connected:d.connected?t('Conectado','Connected'):t('Desconectado','Disconnected'),running:d.running==null?'—':d.running?t('Manga en curso','Heat running'):t('Sin manga en curso','No active heat'),fault:d.fault==null?'—':d.fault?t('Error detectado','Error detected'):t('Sin fallo declarado','No fault reported')};
  for(const key of ['journalFree','heapFree'])values[key]=d[key]==null?'—':`${(d[key]/1024).toFixed(1)} KiB`;
  for(const key of ['lastMs','maxMs','telemetryAge','readyMs','maxTaskMs'])values[key]=d[key]==null?'—':`${d[key].toFixed(1)} ms`;
  values.rotationHz=d.rotationHz?.toFixed(1)??'—';values.linkFill=d.linkFill==null?'—':`${(d.linkFill*100).toFixed(1)} %`;
  for(const el of this.root.querySelectorAll('[data-diagnostic]'))el.textContent=String(values[el.dataset.diagnostic]??'—');
 }
}

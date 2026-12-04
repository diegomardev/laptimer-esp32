import {wifiNamesAt} from './wifi-names.mjs?v=20261204-wifinames1';
import {RfSurvey,capturePages,sampledChannels} from './rf-survey.mjs?v=20261204-wifinames1';
import {mixedRecommendations,interferenceWarnings} from './rf-coexistence.mjs?v=20261204-wifinames1';
import {SignalClassifier,SIGNAL_LABELS,signalShortLabel} from './signal-types.mjs?v=20261204-signalbadge1';
import { Panorama } from './widscan-panorama.mjs?v=20261204-signalbadge1';
import { theme,invalidateTheme } from './widscan-canvas.mjs?v=20261202-usb';
import { PanoramaFeed } from './panorama-feed.mjs?v=20261204-wifinames1';
import { BANDS,channelLabel } from './bands.mjs?v=20261202-usb';
import { simulatedSpectrum, simulatedSpectrum24 } from './analyzer.mjs?v=20261204-wifinames1';
import { localize,translate } from './i18n.mjs?v=20261204-wifinames1';

export class RfView {
  constructor(options){
    Object.assign(this,options);this.wifiNames=new Map();this.scanGeneration=0;this.slotSettings=new Map();this.survey=new RfSurvey();this.metrics=new Map();this.detector=new SignalClassifier();this.signals=[];this.selectedSignal=null;this.frame=null;this.running=false;this.lastSample=-Infinity;this.sweeps=0;
    this.band='R';this.spacing=37;this.picks=[];this.rows=[];this.listeners=new Set();
    this.store=new PanoramaFeed(()=>this.draw());
    this.panoramaApp={language:()=>this.language(),store:this.store,settings:{selected:0,showMaxHold:true,showAverage:true,dbMin:-100,dbMax:-20},onChange:fn=>this.listeners.add(fn),changed:()=>{for(const fn of this.listeners)fn();this.draw();},channelName:i=>this.store.profile.channels[i]?.name??'',signals:()=>this.signals,signalLabel:s=>translate(SIGNAL_LABELS[s.kind],this.language()),signalShortLabel:s=>signalShortLabel(s,this.language()),selectedSignal:()=>this.selectedSignal,onSignalPick:id=>{this.selectedSignal=id;this.renderSignals();}};
    this.mountPanorama();
    this.root.querySelector('#rf-signals').addEventListener('click',e=>{const target=e.target.closest('[data-rf-signal]');if(!target)return;this.selectedSignal=target.dataset.rfSignal;this.renderSignals();this.draw();});
    this.root.querySelector('#rf-band').innerHTML='<option value="24">2,4 GHz · ELRS / WiFi</option><option value="all">5,8 GHz · Todas las bandas</option>'+BANDS.map(b=>`<option value="${b.code}" ${b.code==='R'?'selected':''}>${b.code} · ${b.name}</option>`).join('');
    this.root.querySelector('#rf-band').addEventListener('change',async e=>{const resume=this.running;await this.stopScan();this.band=e.target.value;this.clearData();this.panoramaApp.settings.selected=0;if(resume)await this.startScan();this.render();});
    this.root.querySelector('#rf-spacing').addEventListener('change',e=>{this.spacing=Math.max(20,Math.min(120,Number(e.target.value)||37));e.target.value=this.spacing;this.render();});
    this.root.querySelector('#rf-scan').addEventListener('click',()=>this.running?this.stopScan():this.startScan());
    this.root.querySelector('#rf-clear').addEventListener('click',async()=>{await this.stopScan();this.wifiNames.clear();this.clearData();this.render();});
    this.root.querySelector('#rf-wifi-scan').addEventListener('click',()=>this.scanWifiNames());
    this.root.querySelector('#rf-seat-systems').addEventListener('change',e=>{const id=e.target.dataset.seat;if(!id)return;const value=this.slotSettings.get(id)??{system:'analog',pinned:false};value[e.target.type==='checkbox'?'pinned':'system']=e.target.type==='checkbox'?e.target.checked:e.target.value;this.slotSettings.set(id,value);this.render();});
    this.root.querySelector('#rf-apply').addEventListener('click',()=>{
      if(this.busy()){this.notify('Detén la sesión antes de asignar canales.');return;}
      if(this.picks.length!==this.getPilots().filter(p=>p.enabled).length)return;
      this.applyPicks(this.picks);this.render();
    });
    this.root.querySelector('#rf-export').addEventListener('click',()=>{
      if(!this.frame)return;
      const blob=new Blob([JSON.stringify({schema:1,source:this.deviceMode?'device':'simulation',capturedAt:new Date().toISOString(),sweeps:this.sweeps,spectrum:this.frame,maxHold:Array.from(this.store.hold),averagePower:Array.from(this.store.average),...(this.deviceMode?{segments:[...this.store.segments.values()].map(s=>({latest:{...s.latest,db:Array.from(s.latest.db)},maxHold:Array.from(s.maxHold),averagePower:Array.from(s.avg)}))}:{}),channels:this.rows,suggestions:this.picks,survey:this.surveyResult?{wifi:this.surveyResult.wifi,hops:this.surveyResult.hops,summary:this.surveyResult.summary,readingsAreNotAirtime:true}:null,coexistence:this.warnings,identification:{method:'spectrum-shape-v1',protocolConfirmed:false,djiTimingAvailable:false,signals:this.signals.map(({owners,observations,...signal})=>signal)}},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=this.deviceMode?'laptimer-rf-esp32.json':'laptimer-rf-simulation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    });
    this.render();
  }
  pauseForRace(){this.scanGeneration=(this.scanGeneration??0)+1;clearTimeout(this.pageTimer);this.racePaused=true;this.running=false;clearTimeout(this.renderTimer);this.renderTimer=null;this.render();this.root.querySelector('#rf-scan').disabled=true;}
  clearSignals(){this.surveyRenderKey=null;this.recommendationsKey=null;this.lastGain=undefined;this.survey?.reset();this.surveyResult=null;this.metrics=new Map();this.detector?.reset();this.signals=[];this.selectedSignal=null;}
  clearData(){this.frame=null;this.sweeps=0;this.clearSignals();this.store=new PanoramaFeed(()=>this.draw());this.store.deviceMode=this.deviceMode;this.panoramaApp.store=this.store;this.viewKey=null;this.mountPanorama();}
  async scanWifiNames(){
    if(this.busy()||this.scanBusy||this.wifiScanning)return;
    const resume=this.running;await this.stopScan();this.wifiScanning=true;this.render();
    try{const band=this.band==='24'?'24':'58',result=this.deviceMode?await this.onDeviceWifiScan(band):{aps:[{name:'Red simulada',channel:band==='24'?6:161,frequency:band==='24'?2437:5805,rssi:-55,hidden:false,band}],scanned:band==='24'?13:28,skipped:0};this.wifiNames.set(band,{...result,at:Date.now(),simulation:!this.deviceMode});}
    catch(e){this.notify(e.message);}finally{this.wifiScanning=false;this.render();if(resume&&!this.busy())await this.startScan();}
  }
  renderWifiNames(){
    const t=s=>translate(s,this.language()),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),record=this.wifiNames.get(this.band==='24'?'24':'58');
    this.root.querySelector('#rf-wifi-scan').disabled=this.busy()||this.scanBusy||this.wifiScanning;
    this.root.querySelector('#rf-wifi-scan').textContent=this.wifiScanning?'Buscando nombres WiFi…':'Buscar nombres WiFi';
    this.root.querySelector('#rf-wifi-name-note').textContent=this.wifiScanning?t('Escucha pasiva: el barrido RF se pausa durante unos segundos.'):record?`${t(record.simulation?'Redes simuladas':'Redes anunciadas')} · ${new Date(record.at).toLocaleTimeString(this.language()==='es'?'es-ES':'en-GB')} · ${record.scanned} ${t('canales escuchados')} · ${record.skipped} ${t('no disponibles')}`:t('Sin búsqueda de nombres. La gráfica de energía no revela el nombre de la red.');
    this.root.querySelector('#rf-wifi-names').innerHTML=record?.aps.length?record.aps.map(a=>`<tr><td data-user-text>${esc(a.hidden?t('Red oculta'):a.name)}</td><td>${a.channel} · ${a.frequency} MHz</td><td>${a.rssi} dBm</td></tr>`).join(''):`<tr><td colspan="3">${t(record?'No se recibieron anuncios de redes durante esta búsqueda.':'Pulsa Buscar nombres WiFi para escuchar los anuncios de las redes.')}</td></tr>`;
  }
  async startScan(){
    if(this.busy()||this.scanBusy||this.wifiScanning){this.notify('Analizador RF pausado durante la manga.');return;}
    this.racePaused=false;this.running=true;this.lastSample=-Infinity;const generation=++this.scanGeneration;
    if(this.deviceMode){this.pages=capturePages(this.band,BANDS);this.pageIndex=0;await this.scanPage(generation);}this.render();
  }
  async scanPage(generation){
    if(!this.running||generation!==this.scanGeneration||!this.deviceMode)return;
    this.scanBusy=true;this.render();
    try{await this.onDeviceScan?.(this.pages[this.pageIndex],{band:this.band,valid:()=>this.running&&generation===this.scanGeneration});
      if(this.pages.length>1&&this.running&&generation===this.scanGeneration)this.pageTimer=setTimeout(()=>{this.pageIndex=(this.pageIndex+1)%this.pages.length;this.scanPage(generation);},1800);
    }catch(error){this.running=false;this.scanGeneration++;this.notify(error.message);}finally{this.scanBusy=false;this.render();}
  }
  async stopScan(){this.running=false;this.scanGeneration++;clearTimeout(this.pageTimer);if(this.deviceMode)try{await this.onDevicePause?.();}catch(e){this.notify(e.message);}this.render();}
  advisorSlots(){return this.getPilots().filter(p=>p.enabled).map(p=>({...p,system:'analog',pinned:false,...this.slotSettings.get(p.id)}));}
  setDeviceMode(enabled){if(this.deviceMode!==enabled){this.scanGeneration++;clearTimeout(this.pageTimer);}if(this.deviceMode!==undefined&&this.deviceMode!==enabled){this.wifiNames?.clear();this.running=false;this.frame=null;this.sweeps=0;this.clearSignals();this.store=new PanoramaFeed(()=>this.draw());this.panoramaApp.store=this.store;this.viewKey=null;}this.deviceMode=enabled;this.store.deviceMode=enabled;this.render();}
  resetForDevice({running=false}={}){this.wifiNames?.clear();this.scanGeneration=(this.scanGeneration??0)+1;clearTimeout(this.pageTimer);clearTimeout(this.renderTimer);this.renderTimer=null;this.racePaused=false;this.frame=null;this.sweeps=0;this.running=running;this.clearSignals();this.store=new PanoramaFeed(()=>this.draw());this.store.deviceMode=true;this.panoramaApp.store=this.store;this.viewKey=null;this.render();}
  ingestMetrics(metrics){if(!this.deviceMode||!this.running)return;if(this.lastGain!==undefined&&metrics.gain!==undefined&&metrics.gain!==this.lastGain){this.clearSignals();this.store.segments.clear();this.store.floorByLo.clear();this.frame=null;}this.lastGain=metrics.gain;this.metrics.set(metrics.loKhz,{seq:metrics.seq,saturated:metrics.saturated,at:performance.now()});if(this.metrics.size>64)this.metrics.delete(this.metrics.keys().next().value);}
  ingestDevice(spectrum){if(!this.deviceMode||!this.running)return;const quality=this.metrics?.get(spectrum.loKhz);if(quality&&performance.now()-quality.at<100)spectrum={...spectrum,saturated:quality.saturated};this.store.ingestDevice(spectrum);this.survey?.ingest(this.store);this.frame={source:'device',noiseDbfs:this.store.floorByLo.get(spectrum.loKhz),segments:[...this.store.segments.values()].map(s=>s.latest)};this.sweeps++;if(!this.root.hidden&&!this.renderTimer)this.renderTimer=setTimeout(()=>{this.renderTimer=null;this.render();},100);}
  tick(time){
    if(this.root.hidden||this.deviceMode||!this.running||time-this.lastSample<100)return;
    this.lastSample=time;this.frame=this.band==='24'?simulatedSpectrum24(time):simulatedSpectrum(time);this.sweeps++;
    this.store.ingest(this.frame);this.survey?.ingest(this.store);
    this.render();
  }
  mountPanorama(){
    this.listeners.clear();this.panorama=new Panorama(this.panoramaApp);this.root.querySelector('#rf-panorama').replaceChildren(this.panorama.el);
    const [canvas,water]=this.panorama.el.querySelectorAll('canvas');canvas.id='rf-spectrum';water.id='rf-waterfall';
    for(const [el,label] of [[canvas,'Panorama de banda'],[water,'Historial del espectro']]){el.setAttribute('role','img');el.setAttribute('aria-label',label);}
    for(const event of ['pointermove','pointerleave'])canvas.addEventListener(event,()=>this.draw());
  }
  chartChannels(){if(this.band==='24')return [{name:'ISM',frequency:2440}];const b=BANDS.find(b=>b.code===this.band);return b?b.frequencies.map((frequency,i)=>({name:`${b.code}${i+1}`,frequency})):this.getPilots().filter(p=>p.enabled).map(p=>({name:channelLabel(p),frequency:p.frequency}));}
  render(){
    if(this.root.hidden)return;
    this.root.querySelector('#rf-scan').disabled=this.busy()||this.scanBusy||this.wifiScanning;this.root.querySelector('#rf-clear').disabled=this.scanBusy||this.wifiScanning;this.root.querySelector('#rf-band').disabled=this.scanBusy||this.busy()||this.wifiScanning;this.renderWifiNames();
    const count=this.getPilots().filter(p=>p.enabled).length;
    const note=this.root.querySelector('.rf-limitation');if(note)note.textContent=this.deviceMode?'Medición RF real. Las sugerencias comparan energía y separación; no garantizan un canal libre.':'Simulación: no está midiendo tu entorno. Las sugerencias comparan energía y separación; no garantizan un canal libre.';
    if(this.frame&&this.running)this.signals=this.detector.update(this.store).map(s=>this.band==='24'&&['burst','digital','analog'].includes(s.kind)?{...s,kind:s.widthMhz>=14&&s.widthMhz<=23?'wifi':'unknown',confidence:'low',reason:'Actividad en 2,4 GHz. Un bloque ancho puede ser WiFi; no se ha decodificado el protocolo.'}:s);
    this.renderSignals();
    if(this.frame&&this.running)this.surveyResult=this.survey.update(this.store,this.band,this.signals);
    const slots=this.advisorSlots(),recommendationsKey=JSON.stringify([this.survey.lastUpdate,this.band,this.spacing,slots.map(p=>[p.id,p.frequency,p.system,p.pinned])]);
    if(this.recommendationsKey!==recommendationsKey){this.recommendationsKey=recommendationsKey;this.rows=this.band==='24'?[]:sampledChannels(this.surveyResult?.mosaic,BANDS,this.band);this.picks=this.band==='24'||this.surveyResult?.summary.saturated?[]:mixedRecommendations(this.rows,slots,this.spacing,this.surveyResult?.wifi);}
    this.warnings=interferenceWarnings(slots,this.signals);this.renderSurvey(slots);
    this.root.querySelector('#rf-scan').textContent=this.running?'Pausar barrido':this.deviceMode?'Iniciar barrido RF':'Iniciar barrido simulado';
    this.root.querySelector('#rf-state').textContent=this.racePaused?'RF · PAUSADO DURANTE LA MANGA':this.deviceMode?(this.frame?(this.running?'SEÑAL RF REAL':'RF · PAUSADO'):'RF · ESPERANDO DATOS'):this.frame?(this.running?'BARRIDO SIMULADO ACTIVO':'BARRIDO SIMULADO PAUSADO'):'SIN BARRIDO';
    this.root.querySelector('#rf-sweeps').textContent=String(this.sweeps);
    this.root.querySelector('#rf-noise').textContent=this.surveyResult?`${this.surveyResult.summary.noiseDbfs.toFixed(1)} dBFS`:'—';
    this.root.querySelector('#rf-export').disabled=!this.frame;
    this.root.querySelector('#rf-apply').disabled=!count||!this.frame||this.picks.length!==count||this.busy();
    this.root.querySelector('#rf-recommendations').innerHTML=this.picks.length?this.picks.map(p=>`<span class="rf-pick"><b>${p.name}</b>${p.frequency} MHz</span>`).join(''):'<p class="subtle">Inicia un barrido para comparar los canales.</p>';
    this.root.querySelector('#rf-result-note').textContent=!this.frame?'Se necesitan datos del barrido.':this.picks.length===count?this.picks.some(p=>p.excessDb>=12)?'Hay canales fijados con señal elevada. Revisa esos puestos antes de aplicar.':this.deviceMode?'Canales medidos con menor energía. Solo se comparan frecuencias cubiertas por el barrido.':'Sugerencia simulada con menor energía y separación entre canales.':'No hay suficientes canales con baja energía para esa separación.';
    this.root.querySelector('#rf-results').innerHTML=this.rows.length?this.rows.map(p=>{
      const state=p.excessDb<6?'Baja energía':p.excessDb<12?'Actividad moderada':'Señal elevada';
      const selected=this.picks.some(c=>c.frequency===p.frequency);
      return `<tr><td><span class="rf-channel ${selected?'selected':''}">${p.name}</span></td><td>${p.frequency}</td><td>${p.excessDb.toFixed(1)} dB</td><td>${p.peakDbfs.toFixed(1)}</td><td><span class="rf-meter"><i style="width:${Math.round(p.occupied)}%"></i></span>${Math.round(p.occupied)}%</td><td><span class="rf-quality ${p.excessDb<6?'quiet':p.excessDb>=12?'busy':''}">${state}</span></td></tr>`;
    }).join(''):'<tr><td colspan="6" class="rf-empty">Todavía no hay datos de espectro.</td></tr>';
    localize(this.root,this.language());this.draw();
  }
  renderSignals(){
    const t=s=>translate(s,this.language()),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const summary=this.root.querySelector('#rf-signals-summary');if(!summary)return;
    summary.textContent=`${this.signals.length} · ${t(this.deviceMode?'Señales estimadas':'Señales simuladas')}`;
    this.root.querySelector('#rf-classifier-status').textContent=this.racePaused?t('Identificación pausada durante la manga.'):this.running?t('Estimación activa · solo frecuencias medidas.'):t('Barrido detenido · se conserva la última estimación.');
    this.root.querySelector('#rf-signals').innerHTML=this.signals.length?this.signals.map(s=>`<tr class="${s.id===this.selectedSignal?'rf-signal-selected':''}" style="--signal-color:${s.color}"><td><button type="button" class="rf-signal-pick" data-rf-signal="${esc(s.id)}" aria-pressed="${s.id===this.selectedSignal}"><i></i>S${s.number} · ${s.centerMhz.toFixed(1)} MHz</button><small>${s.startMhz.toFixed(1)}–${s.endMhz.toFixed(1)} MHz</small></td><td>${s.clipped?'≥ ':''}${s.widthMhz.toFixed(1)} MHz${s.clipped?`<small>${t('Cobertura incompleta')}</small>`:''}</td><td><strong>${t(SIGNAL_LABELS[s.kind])}</strong><small>${t(s.present?'Presente en la última lectura':'Intermitente · vista recientemente')}</small></td><td><span class="rf-confidence">${t(s.confidence==='medium'?'Media':'Baja')}</span></td><td>${t(s.reason)}<small>${s.kind==='hdzero'?(s.mode==='narrow'?'HDZero Narrow · 17 MHz':'HDZero · 27 MHz')+' · ':''}${t('Pico sobre ruido')}: ${s.snrDb.toFixed(1)} dB</small></td></tr>`).join(''):`<tr><td colspan="5" class="rf-empty">${t(this.frame?'Sin señales que destaquen sobre el ruido en la zona medida.':'Inicia el barrido para identificar las señales.')}</td></tr>`;
  }
  renderSurvey(slots){
    const t=s=>translate(s,this.language()),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),r=this.surveyResult,is24=this.band==='24';
    this.root.querySelector('.rf-advice').hidden=is24;this.root.querySelector('.rf-table').hidden=is24;this.root.querySelector('#rf-mixed').hidden=is24;this.root.querySelector('#rf-elrs').hidden=!is24;
    const key=JSON.stringify([this.language(),slots.map(p=>[p.id,p.name,p.frequency])]);
    const renderKey=JSON.stringify([this.survey.lastUpdate,key,slots.map(p=>[p.system,p.pinned]),this.warnings,is24,this.wifiNames.get(is24?'24':'58')?.at]);if(this.surveyRenderKey===renderKey)return;this.surveyRenderKey=renderKey;
    if(this.slotKey!==key){this.slotKey=key;this.root.querySelector('#rf-seat-systems').innerHTML=slots.map((p,i)=>`<div class="rf-seat"><b data-user-text>${esc(p.name)}</b><span>${p.frequency} MHz</span><label>${t('Sistema de vídeo')}<select data-seat="${esc(p.id)}">${[['analog','Analógico · 20 MHz'],['hdzero','HDZero · 27 MHz'],['hdzeroNarrow','HDZero Narrow · 17 MHz'],['digital','Digital · 40 MHz']].map(([value,label])=>`<option value="${value}" ${p.system===value?'selected':''}>${t(label)}</option>`).join('')}</select></label><label class="checkbox-label"><input type="checkbox" data-seat="${esc(p.id)}" ${p.pinned?'checked':''}>${t('Fijar canal actual')}</label></div>`).join('');}
    this.root.querySelector('#rf-coexistence').innerHTML=this.warnings.length?this.warnings.slice(0,20).map(w=>`<li>${w.kind==='im3'?t('Intermodulación prevista')+` · 2f${w.seats[0]+1} − f${w.seats[1]+1} = ${w.frequency} MHz → ${t('Puesto')} ${w.seats[2]+1}`:w.kind==='signals'?t('Solapamiento de señales')+` · S${w.signals.join(' / S')}`:t('Canales demasiado próximos')+` · ${w.seats.map(i=>esc(slots[i].name)).join(' / ')}`}</li>`).join(''):`<li>${t('Sin conflictos previstos entre los canales actuales.')}</li>`;
    this.root.querySelector('#rf-survey-summary').textContent=r?`${t('Cobertura')}: ${Math.round(r.summary.coverage*100)}% · ${t('Actividad observada')}: ${Math.round(r.summary.activity*100)}% · ${t('Pico sobre ruido')}: ${r.summary.peakDb.toFixed(1)} dB${r.summary.saturated?' · '+t('Captura saturada: revisa la ganancia en Calibración.'):''}`:t('Se necesitan datos del barrido.');
    this.root.querySelector('#rf-wifi').innerHTML=r?.wifi.length?r.wifi.map(w=>`<tr><td>WiFi ${w.channel} · ${w.frequency} MHz</td><td data-user-text>${[...new Set(wifiNamesAt(this.wifiNames.get(is24?'24':'58')?.aps??[],w.channel,w.frequency).map(a=>a.hidden?t('Red oculta'):a.name))].map(esc).join(', ')||'—'}</td><td>${w.meanDb.toFixed(1)} dB</td><td>${w.peakDb.toFixed(1)} dB</td><td>${Math.round(w.activity*100)}%</td><td>${t(w.remembered?'En memoria':'Vista recientemente')} · ${Math.floor(w.ageMs/1000)} s</td></tr>`).join(''):`<tr><td colspan="6">${t('Sin bloques compatibles con WiFi en la zona medida.')}</td></tr>`;
    this.root.querySelector('#rf-elrs-summary').textContent=!r||r.measured<64?t('Cobertura insuficiente para valorar toda la banda de 2,4 GHz.'):`${r.measured}/80 · ${t('Baja actividad')}: ${r.quiet} · ${t('Actividad elevada')}: ${r.busy}`;
    this.root.querySelector('#rf-hop-grid').innerHTML=(r?.hops??[]).map(h=>`<span class="rf-hop ${h.state}" title="H${h.index} · ${h.frequency.toFixed(1)} MHz · ${t(h.state==='unknown'?'Sin medir':h.state==='quiet'?'Baja actividad':h.state==='busy'?'Actividad elevada':'Actividad moderada')}">${h.index}</span>`).join('');
    this.root.querySelector('#rf-hops').innerHTML=(r?.hops??[]).map(h=>`<tr><td>H${h.index} · ${h.frequency.toFixed(1)}</td><td>${h.state==='unknown'?'—':h.meanDb.toFixed(1)}</td><td>${h.state==='unknown'?'—':h.peakDb.toFixed(1)}</td><td>${h.state==='unknown'?'—':Math.round(h.activity*100)+'%'}</td><td>${h.wifi.length?'WiFi '+h.wifi.join(', '):'—'}</td></tr>`).join('');
    this.root.querySelector('#rf-hopper-note').textContent=t(r?.possibleHoppers?'Picos breves en varias frecuencias: posibles emisores con salto, como Bluetooth u otros enlaces. No confirma ELRS.':'El barrido no identifica ELRS ni mide la calidad del enlace o la pérdida de paquetes.');
  }
  bounds(){if(this.band==='24')return [2400,2483.5];const b=BANDS.find(b=>b.code===this.band);return b?[Math.min(...b.frequencies)-20,Math.max(...b.frequencies)+20]:[5300,6000];}
  draw(){
    if(this.root.hidden)return;
    const at=performance.now();if(at-(this.lastDraw??-Infinity)<33)return;this.lastDraw=at;
    const channels=this.chartChannels(),[lo,hi]=this.bounds(),key=JSON.stringify([lo,hi,channels]);
    if(key!==this.viewKey){this.store.configure([lo,hi],channels);this.viewKey=key;}
    invalidateTheme();this.panorama.render();
    const t=theme();this.panorama.el.querySelectorAll('.legend i').forEach((el,i)=>el.style.background=[t.ink,t.warning,t.accent,t.muted,t.muted][i]);
    const selected=channels[this.panoramaApp.settings.selected];this.root.querySelector('#rf-selected').textContent=selected?`${selected.name} · ${selected.frequency} MHz`:'';
    localize(this.panorama.el,this.language());
  }
}

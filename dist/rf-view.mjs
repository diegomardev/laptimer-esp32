import { Panorama } from './widscan-panorama.mjs?v=20261203-fullscreen1';
import { theme,invalidateTheme } from './widscan-canvas.mjs?v=20261202-usb';
import { PanoramaFeed } from './panorama-feed.mjs?v=20261202-usb';
import { BANDS,channelLabel } from './bands.mjs?v=20261202-usb';
import { simulatedSpectrum, analyzeChannels, recommendChannels } from './analyzer.mjs?v=20261202-usb';
import { localize } from './i18n.mjs?v=20261203-fullscreen1';

export class RfView {
  constructor(options){
    Object.assign(this,options);this.frame=null;this.running=false;this.lastSample=-Infinity;this.sweeps=0;
    this.band='R';this.spacing=37;this.picks=[];this.rows=[];this.listeners=new Set();
    this.store=new PanoramaFeed(()=>this.draw());
    this.panoramaApp={language:()=>this.language(),store:this.store,settings:{selected:0,showMaxHold:true,showAverage:true,dbMin:-100,dbMax:-20},onChange:fn=>this.listeners.add(fn),changed:()=>{for(const fn of this.listeners)fn();this.draw();},channelName:i=>this.store.profile.channels[i]?.name??''};
    this.mountPanorama();
    this.root.querySelector('#rf-band').innerHTML='<option value="all">Todas las bandas</option>'+BANDS.map(b=>`<option value="${b.code}" ${b.code==='R'?'selected':''}>${b.code} · ${b.name}</option>`).join('');
    this.root.querySelector('#rf-band').addEventListener('change',e=>{this.band=e.target.value;this.panoramaApp.settings.selected=0;this.render();});
    this.root.querySelector('#rf-spacing').addEventListener('change',e=>{this.spacing=Math.max(20,Math.min(120,Number(e.target.value)||37));e.target.value=this.spacing;this.render();});
    this.root.querySelector('#rf-scan').addEventListener('click',()=>{if(this.busy()){this.notify('Analizador RF pausado durante la manga.');return;}this.racePaused=false;this.running=!this.running;if(this.running)this.lastSample=-Infinity;if(this.deviceMode){const task=this.running?this.onDeviceScan?.(this.chartChannels()):this.onDevicePause?.();task?.catch(e=>{this.running=false;this.render();this.notify(e.message);});}this.render();});
    this.root.querySelector('#rf-clear').addEventListener('click',()=>{if(this.deviceMode)this.onDevicePause?.().catch(e=>this.notify(e.message));this.running=false;this.frame=null;this.sweeps=0;this.store=new PanoramaFeed(()=>this.draw());this.store.deviceMode=this.deviceMode;this.panoramaApp.store=this.store;this.viewKey=null;this.mountPanorama();this.render();});
    this.root.querySelector('#rf-apply').addEventListener('click',()=>{
      if(this.busy()){this.notify('Detén la sesión antes de asignar canales.');return;}
      if(this.picks.length!==this.getPilots().filter(p=>p.enabled).length)return;
      this.applyPicks(this.picks);this.render();
    });
    this.root.querySelector('#rf-export').addEventListener('click',()=>{
      if(!this.frame)return;
      const blob=new Blob([JSON.stringify({schema:1,source:this.deviceMode?'device':'simulation',capturedAt:new Date().toISOString(),sweeps:this.sweeps,spectrum:this.frame,maxHold:Array.from(this.store.hold),averagePower:Array.from(this.store.average),...(this.deviceMode?{segments:[...this.store.segments.values()].map(s=>({latest:{...s.latest,db:Array.from(s.latest.db)},maxHold:Array.from(s.maxHold),averagePower:Array.from(s.avg)}))}:{}),channels:this.rows,suggestions:this.picks},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=this.deviceMode?'laptimer-rf-esp32.json':'laptimer-rf-simulation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    });
    this.render();
  }
  pauseForRace(){this.racePaused=true;this.running=false;clearTimeout(this.renderTimer);this.renderTimer=null;this.render();this.root.querySelector('#rf-scan').disabled=true;}
  setDeviceMode(enabled){this.deviceMode=enabled;this.store.deviceMode=enabled;this.render();}
  resetForDevice({running=false}={}){clearTimeout(this.renderTimer);this.renderTimer=null;this.racePaused=false;this.frame=null;this.sweeps=0;this.running=running;this.store=new PanoramaFeed(()=>this.draw());this.store.deviceMode=true;this.panoramaApp.store=this.store;this.viewKey=null;this.render();}
  ingestDevice(spectrum){if(!this.deviceMode||!this.running)return;this.store.ingestDevice(spectrum);this.frame={source:'device',noiseDbfs:this.store.floorByLo.get(spectrum.loKhz),segments:[...this.store.segments.values()].map(s=>s.latest)};this.sweeps++;if(!this.root.hidden&&!this.renderTimer)this.renderTimer=setTimeout(()=>{this.renderTimer=null;this.render();},100);}
  tick(time){
    if(this.root.hidden||this.deviceMode||!this.running||time-this.lastSample<100)return;
    this.lastSample=time;this.frame=simulatedSpectrum(time);this.sweeps++;
    this.store.ingest(this.frame);
    this.render();
  }
  mountPanorama(){
    this.listeners.clear();this.panorama=new Panorama(this.panoramaApp);this.root.querySelector('#rf-panorama').replaceChildren(this.panorama.el);
    const [canvas,water]=this.panorama.el.querySelectorAll('canvas');canvas.id='rf-spectrum';water.id='rf-waterfall';
    for(const [el,label] of [[canvas,'Panorama de banda'],[water,'Historial del espectro']]){el.setAttribute('role','img');el.setAttribute('aria-label',label);}
    for(const event of ['pointermove','pointerleave'])canvas.addEventListener(event,()=>this.draw());
  }
  chartChannels(){const b=BANDS.find(b=>b.code===this.band);return b?b.frequencies.map((frequency,i)=>({name:`${b.code}${i+1}`,frequency})):this.getPilots().filter(p=>p.enabled).map(p=>({name:channelLabel(p),frequency:p.frequency}));}
  render(){
    if(this.root.hidden)return;
    this.root.querySelector('#rf-scan').disabled=this.busy();
    const count=this.getPilots().filter(p=>p.enabled).length;
    const note=this.root.querySelector('.rf-limitation');if(note)note.textContent=this.deviceMode?'Medición RF real. Las sugerencias comparan energía y separación; no garantizan un canal libre.':'Simulación: no está midiendo tu entorno. Las sugerencias comparan energía y separación; no garantizan un canal libre.';
    this.rows=this.deviceMode?[...this.store.segments.values()].flatMap(segment=>{const f=segment.latest,values=Array.from(f.db);return analyzeChannels({values,minMhz:f.loKhz/1000+f.startOffHz/1e6,stepMhz:f.binHz/1e6,noiseDbfs:this.store.floorByLo.get(f.loKhz)},this.band);}).filter((row,i,rows)=>rows.findIndex(r=>r.name===row.name)===i):analyzeChannels(this.frame,this.band);this.picks=recommendChannels(this.rows,count,this.spacing);
    this.root.querySelector('#rf-scan').textContent=this.running?'Pausar barrido':this.deviceMode?'Iniciar barrido RF':'Iniciar barrido simulado';
    this.root.querySelector('#rf-state').textContent=this.racePaused?'RF · PAUSADO DURANTE LA MANGA':this.deviceMode?(this.frame?(this.running?'SEÑAL RF REAL':'RF · PAUSADO'):'RF · ESPERANDO DATOS'):this.frame?(this.running?'BARRIDO SIMULADO ACTIVO':'BARRIDO SIMULADO PAUSADO'):'SIN BARRIDO';
    this.root.querySelector('#rf-sweeps').textContent=String(this.sweeps);
    this.root.querySelector('#rf-noise').textContent=this.frame?`${Number(this.frame.noiseDbfs).toFixed(1)} dBFS`:'—';
    this.root.querySelector('#rf-export').disabled=!this.frame;
    this.root.querySelector('#rf-apply').disabled=!this.frame||this.picks.length!==count||this.busy();
    this.root.querySelector('#rf-recommendations').innerHTML=this.picks.length?this.picks.map(p=>`<span class="rf-pick"><b>${p.name}</b>${p.frequency} MHz</span>`).join(''):'<p class="subtle">Inicia un barrido para comparar los canales.</p>';
    this.root.querySelector('#rf-result-note').textContent=!this.frame?'Se necesitan datos del barrido.':this.picks.length===count?this.deviceMode?'Canales medidos con menor energía. Solo se comparan frecuencias cubiertas por el barrido.':'Sugerencia simulada con menor energía y separación entre canales.':'No hay suficientes canales con baja energía para esa separación.';
    this.root.querySelector('#rf-results').innerHTML=this.rows.length?this.rows.map(p=>{
      const state=p.excessDb<6?'Baja energía':p.excessDb<12?'Actividad moderada':'Señal elevada';
      const selected=this.picks.some(c=>c.frequency===p.frequency);
      return `<tr><td><span class="rf-channel ${selected?'selected':''}">${p.name}</span></td><td>${p.frequency}</td><td>${p.excessDb.toFixed(1)} dB</td><td>${p.peakDbfs.toFixed(1)}</td><td><span class="rf-meter"><i style="width:${Math.round(p.occupied)}%"></i></span>${Math.round(p.occupied)}%</td><td><span class="rf-quality ${p.excessDb<6?'quiet':p.excessDb>=12?'busy':''}">${state}</span></td></tr>`;
    }).join(''):'<tr><td colspan="6" class="rf-empty">Todavía no hay datos de espectro.</td></tr>';
    localize(this.root,this.language());this.draw();
  }
  bounds(){const b=BANDS.find(b=>b.code===this.band);return b?[Math.min(...b.frequencies)-20,Math.max(...b.frequencies)+20]:[5300,6000];}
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

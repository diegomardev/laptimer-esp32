import { calibrationKey,validThresholds,SignalGate,clampThreshold } from './calibration.mjs?v=20261202-usb';
import { channelLabel } from './bands.mjs?v=20261202-usb';
import { localize,translate } from './i18n.mjs?v=20261204-wifinames1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export class CalibrationView{
  constructor(options){
    Object.assign(this,options);this.drafts=new Map();this.histories=new Map();this.gates=new Map();this.crossings=new Map();this.paused=false;this.dirty=false;this.lastFrame=-Infinity;
    this.root.addEventListener('input',e=>{
      const input=e.target;if(!input.matches('[data-cal-field]')||this.busy())return;
      const p=this.drafts.get(input.dataset.calKey);if(!p)return;
      const field=input.dataset.calField,value=input.value===''?NaN:Number(input.value);p[field]=input.type==='range'?clampThreshold(value,field,p):value;if(input.type==='range')input.value=String(p[field]);
      this.root.querySelectorAll('[data-cal-field]').forEach(other=>{if(other.dataset.calKey===input.dataset.calKey&&other.dataset.calField===input.dataset.calField&&other!==input)other.value=String(p[input.dataset.calField]);});
      this.gates.delete(input.dataset.calKey);this.crossings.set(input.dataset.calKey,0);this.updateState();this.draw();
    });
    this.root.addEventListener('click',e=>{
      const button=e.target.closest('button');if(!button)return;
      if(button.id==='cal-save'){
        try{if(this.busy())throw new Error('Termina la manga antes de guardar umbrales.');const changed=this.changed();this.onSave(changed);for(const p of changed)this.drafts.delete(calibrationKey(p));this.render();this.notify('Umbrales guardados para cada piloto y frecuencia.');}catch(error){this.root.querySelector('#cal-error').textContent=translate(error.message,this.language());}
      }
      if(button.id==='cal-discard'){for(const p of this.getPilots())this.drafts.delete(calibrationKey(p));this.render();}
      if(button.id==='cal-pause'){this.paused=!this.paused;this.render();}
    });
  }
  entries(){return this.getPilots().map(p=>{const key=calibrationKey(p);if(!this.drafts.has(key))this.drafts.set(key,{id:p.id,frequency:p.frequency,enter:p.enter,exit:p.exit});return {...p,...this.drafts.get(key)};});}
  changed(){return this.entries().filter(p=>{const saved=this.getPilots().find(s=>calibrationKey(s)===calibrationKey(p));return p.enter!==saved.enter||p.exit!==saved.exit;});}
  render(){
    const entries=this.entries();
    this.root.innerHTML=`<div class="cal-heading"><div><span class="mini-tag">SEÑAL · 0–100</span><h2>Seleccionar umbrales</h2><p>Una gráfica por participante de la manga actual.</p></div><a class="button secondary small" href="#carrera">Volver a Carrera</a></div><div class="cal-setup"><div class="panel cal-toolbar"><div><strong>Calibración por piloto y frecuencia</strong><p>Entrada detecta el paso; salida rearma la detección. Se guardan los ajustes de este piloto en este canal. Revisa la calibración si cambia el dron o su potencia.</p><p class="cal-demo-note">Escala normalizada 0–100. Con USB conectado se muestra la señal de la placa.</p></div><button id="cal-pause" class="button secondary small">${this.paused?'Reanudar gráficas':'Pausar gráficas'}</button></div><div data-receiver-gain></div></div><div class="cal-detail-grid">${entries.map((p,i)=>{const key=calibrationKey(p);return `<article class="panel cal-detail-card" style="--pilot-color:${this.color(p.id)}" data-cal-card="${esc(key)}"><div class="cal-card-heading"><div><span class="cal-seat">Puesto ${i+1}</span><h3 data-user-text>${esc(p.name)}</h3></div><div class="cal-channel"><strong>${channelLabel(p)}</strong><span>${p.frequency} MHz</span></div></div><div class="cal-metrics"><span>Nivel actual <b data-cal-now="${esc(key)}">—</b></span><span>Mínimo <b data-cal-min="${esc(key)}">—</b></span><span>Pico <b data-cal-max="${esc(key)}">—</b></span><span>Cruces de prueba <b data-cal-count="${esc(key)}">0</b></span></div><canvas class="cal-detail-chart" data-cal-chart="${esc(key)}" role="img" aria-label="Señal y umbrales de ${esc(p.name)}"></canvas><div class="cal-chart-legend"><span class="cal-enter-line">Entrada</span><span class="cal-exit-line">Salida</span><span>Últimos 20 segundos · no suma vueltas</span></div><div class="cal-threshold-fields">${[['enter','Entrada',1,100],['exit','Salida',0,99]].map(([field,label,min,max])=>`<div><label>${label}<input type="number" min="${min}" max="${max}" step="1" value="${p[field]}" data-cal-key="${esc(key)}" data-cal-field="${field}"></label><input type="range" min="${min}" max="${max}" step="1" value="${p[field]}" data-cal-key="${esc(key)}" data-cal-field="${field}" aria-label="${label}"></div>`).join('')}</div><div class="cal-card-foot"><span data-cal-status="${esc(key)}"></span><span data-cal-level="${esc(key)}"></span></div></article>`;}).join('')}</div><div class="panel cal-save-bar"><div><strong id="cal-save-status">Sin cambios pendientes</strong><p id="cal-error" role="alert"></p><p id="cal-busy-note" hidden>Termina la manga antes de guardar umbrales.</p></div><div><button class="button secondary" id="cal-discard">Descartar cambios</button><button class="button primary" id="cal-save">Guardar umbrales</button></div></div>`;
    this.updateState();this.lastBusy=this.busy();localize(this.root,this.language());this.draw();this.onRendered?.();
  }
  updateState(){
    if(!this.root.querySelector('#cal-save'))return;
    const entries=this.entries(),changed=this.changed(),invalid=entries.some(p=>!validThresholds(p)),busy=this.busy();
    this.root.querySelector('#cal-save').disabled=busy||!changed.length||invalid;this.root.querySelector('#cal-discard').disabled=busy||!changed.length;
    this.root.querySelector('#cal-save-status').textContent=changed.length?'Cambios sin guardar':'Sin cambios pendientes';
    this.root.querySelector('#cal-error').textContent=invalid?'Revisa los umbrales: entrada debe superar salida, entre 0 y 100.':'';
    this.root.querySelector('#cal-busy-note').hidden=!busy;
    this.root.querySelectorAll('[data-cal-field]').forEach(input=>{input.disabled=busy;input.setAttribute('aria-invalid',String(!validThresholds(entries.find(p=>calibrationKey(p)===input.dataset.calKey))));});
    this.root.querySelectorAll('[data-cal-status]').forEach(span=>{const key=span.dataset.calStatus;span.textContent=changed.some(p=>calibrationKey(p)===key)?'Sin guardar':this.hasProfile(key)?'Calibrado y guardado':'Umbrales iniciales';});
    localize(this.root,this.language());
  }
  capture(frames,at=performance.now()){
    if(!this.paused)for(const {pilot,level} of frames){
      const key=calibrationKey(pilot),history=this.histories.get(key)??[];history.push({level,at});while(history.length&&history[0].at<at-20000)history.shift();this.histories.set(key,history);
      const draft=this.drafts.get(key)??pilot;if(!validThresholds(draft))continue;
      let gate=this.gates.get(key);if(!gate){gate=new SignalGate(draft);this.gates.set(key,gate);}
      if(gate.sample(level))this.crossings.set(key,(this.crossings.get(key)??0)+1);
    }
    if(!this.paused&&frames.length)this.dirty=true;
  }
  frame(at=performance.now()){
    if(this.root.hidden||at-this.lastFrame<33)return;this.lastFrame=at;
    if(this.lastBusy!==this.busy()){this.lastBusy=this.busy();this.updateState();}
    if(this.dirty){this.dirty=false;this.draw();}
  }
  draw(){
    if(this.root.hidden)return;
    const light=document.documentElement.dataset.theme==='light',text=light?'#54664b':'#9cad95',grid=light?'#dce5d6':'#2e392d';
    const entries=this.entries();
    for(const canvas of this.root.querySelectorAll('[data-cal-chart]')){
      const key=canvas.dataset.calChart,p=entries.find(p=>calibrationKey(p)===key),samples=this.histories.get(key)??[],values=samples.map(s=>s.level),rect=canvas.getBoundingClientRect();if(!rect.width)continue;
      const dpr=Math.min(devicePixelRatio||1,2),w=rect.width,h=rect.height;if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
      const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
      const left=34,right=42,top=16,bottom=28,width=w-left-right,height=h-top-bottom,y=v=>top+(100-v)*height/100,x=i=>left+(samples[i].at-((samples.at(-1)?.at??performance.now())-20000))*width/20000;
      ctx.font='11px ui-monospace,monospace';ctx.lineWidth=1;
      for(const value of [0,25,50,75,100]){ctx.strokeStyle=grid;ctx.beginPath();ctx.moveTo(left,y(value));ctx.lineTo(w-right,y(value));ctx.stroke();ctx.fillStyle=text;ctx.textAlign='right';ctx.fillText(String(value),left-7,y(value)+4);}
      ctx.textAlign='center';ctx.fillStyle=text;for(const seconds of [-20,-15,-10,-5,0])ctx.fillText(seconds?String(seconds):translate('Ahora',this.language()),left+(seconds+20)*width/20,h-8);
      if(values.length){ctx.strokeStyle=this.color(p.id);ctx.lineWidth=1.8;ctx.beginPath();values.forEach((v,i)=>{i?ctx.lineTo(x(i),y(v)):ctx.moveTo(x(i),y(v));});ctx.stroke();}
      if(validThresholds(p))for(const [field,color]of [['enter',light?'#b66a24':'#eab16e'],['exit',light?'#407ca1':'#83c8ed']]){ctx.setLineDash([6,4]);ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(left,y(p[field]));ctx.lineTo(w-right,y(p[field]));ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=color;ctx.textAlign='left';ctx.fillText(String(p[field]),w-right+7,y(p[field])+4);}
      const card=canvas.closest('[data-cal-card]'),current=values.at(-1);
      card.querySelector('[data-cal-now]').textContent=current===undefined?'—':current.toFixed(1);card.querySelector('[data-cal-min]').textContent=values.length?Math.min(...values).toFixed(1):'—';card.querySelector('[data-cal-max]').textContent=values.length?Math.max(...values).toFixed(1):'—';card.querySelector('[data-cal-count]').textContent=this.crossings.get(key)??0;
      const state=current===undefined?'Esperando señal':current>=p.enter?'Sobre entrada':current<=p.exit?'Por debajo de salida':'Entre umbrales';card.querySelector('[data-cal-level]').textContent=translate(state,this.language());
    }
  }
}

export class LiveThresholdView{
  constructor(options){
    Object.assign(this,options);this.root=document.createElement('dialog');this.root.className='live-threshold-dialog';document.body.append(this.root);this.pilotId=null;this.drag=null;
    this.root.addEventListener('input',e=>{const field=e.target.dataset.liveField;if(!field)return;const value=e.target.value===''?NaN:Number(e.target.value);this.draft[field]=e.target.type==='range'?clampThreshold(value,field,this.draft):value;this.syncInputs();this.apply();});
    this.root.addEventListener('change',()=>this.onCommit());
    this.root.addEventListener('close',()=>{this.drag=null;this.pilotId=null;this.onCommit();});
    this.root.addEventListener('click',e=>{if(e.target===this.root&&this.backdropStart&&this.outside(e)){this.root.close();return;}const button=e.target.closest('button');if(!button)return;if(button.hasAttribute('data-live-close'))this.root.close();if(button.hasAttribute('data-live-save')){try{this.onSave(this.pilotId,{...this.draft});this.update();this.notify('Umbrales guardados para cada piloto y frecuencia.');}catch(error){this.error(error.message);}}});
    this.root.addEventListener('pointerdown',e=>{this.backdropStart=e.target===this.root&&this.outside(e);const canvas=e.target.closest('[data-live-chart]');if(!canvas||e.button!==0||!this.source()?.editable)return;const field=this.hit(canvas,e);if(!field)return;e.preventDefault();this.drag={canvas,field,pointerId:e.pointerId};canvas.setPointerCapture(e.pointerId);});
    this.root.addEventListener('pointermove',e=>{if(this.drag){if(e.pointerId!==this.drag.pointerId||!this.source()?.editable)return;const {canvas,field}=this.drag,g=this.geometry(canvas),value=Math.round(Math.max(0,Math.min(100,(g.top+g.height-(e.clientY-g.rect.top))*100/g.height)));this.draft[field]=clampThreshold(value,field,this.draft);this.syncInputs();this.apply();}else{const canvas=e.target.closest('[data-live-chart]');if(canvas)canvas.style.cursor=this.source()?.editable&&this.hit(canvas,e)?'ns-resize':'';}});
    const end=e=>{if(!this.drag||e.pointerId!==this.drag.pointerId)return;const {canvas,pointerId}=this.drag;this.drag=null;if(canvas.hasPointerCapture(pointerId))canvas.releasePointerCapture(pointerId);this.onCommit();};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])this.root.addEventListener(name,end);
  }
  outside(e){const rect=this.root.getBoundingClientRect();return e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom;}
  source(){return this.pilotId?this.getSource(this.pilotId):null;}
  open(id){const source=this.getSource(id);if(!source)return;this.pilotId=id;this.draft={enter:source.pilot.enter,exit:source.pilot.exit};
    this.root.innerHTML=`<div class="live-threshold-heading"><div><span class="mini-tag">SEÑAL Y UMBRALES</span><h2 data-user-text>${esc(source.pilot.name)}</h2><span class="subtle">${channelLabel(source.pilot)} · ${source.pilot.frequency} MHz</span></div><button class="button secondary small" data-live-close>Cerrar</button></div><div class="live-threshold-metrics"><span>Tiempo de sesión <b data-live-clock></b></span><span>VUELTAS <b data-live-laps></b></span><span>ÚLTIMA VUELTA <b data-live-last></b></span><span>VUELTA EN CURSO <b data-live-current></b></span></div><canvas class="live-threshold-chart" data-live-chart role="img" aria-label="Señal y umbrales de ${esc(source.pilot.name)}"></canvas><div class="cal-chart-legend"><span class="cal-enter-line">Entrada</span><span class="cal-exit-line">Salida</span><span>Últimos 20 segundos</span><span class="cal-lap-line">Vueltas registradas</span></div><div class="live-threshold-controls">${[['enter','Entrada',1,100],['exit','Salida',0,99]].map(([f,label,min,max])=>`<div><label>${label}<input type="number" min="${min}" max="${max}" step="1" value="${this.draft[f]}" data-live-field="${f}"></label><input type="range" min="${min}" max="${max}" step="1" value="${this.draft[f]}" data-live-field="${f}" aria-label="${label}"></div>`).join('')}</div><p class="live-threshold-note" data-live-note>Los cambios se aplican desde ahora. Las vueltas anteriores se conservan.</p><div class="live-threshold-footer"><span data-live-state role="status"></span><button class="button primary" data-live-save>Guardar para próximas mangas</button></div><p class="program-error" data-live-error role="alert" hidden></p>`;
    this.root.setAttribute('aria-label',translate('Señal y umbrales',this.language()));this.root.showModal();localize(this.root,this.language());this.update();
  }
  syncInputs(){for(const input of this.root.querySelectorAll('[data-live-field]')){const value=this.draft[input.dataset.liveField];if(input!==document.activeElement||input.type==='range')input.value=Number.isFinite(value)?String(value):'';}}
  error(message){const box=this.root.querySelector('[data-live-error]');if(box){box.textContent=translate(message,this.language());box.hidden=!message;}}
  apply(){try{if(!validThresholds(this.draft))throw new Error('Revisa los umbrales: entrada debe superar salida, entre 0 y 100.');this.onApply(this.pilotId,this.draft);this.error('');}catch(error){this.error(error.message);}this.update();}
  geometry(canvas){const rect=canvas.getBoundingClientRect();return {rect,left:38,right:42,top:18,width:rect.width-80,height:rect.height-48};}
  hit(canvas,e){if(!validThresholds(this.draft))return null;const g=this.geometry(canvas),y=e.clientY-g.rect.top;if(e.clientX<g.rect.left||e.clientX>g.rect.right)return null;return ['enter','exit'].map(field=>({field,d:Math.abs(y-(g.top+(100-this.draft[field])*g.height/100))})).filter(v=>v.d<=14).sort((a,b)=>a.d-b.d)[0]?.field;}
  update(){
    if(!this.root.open)return;const source=this.source();if(!source){this.root.close();return;}const p=source.pilot;
    for(const [key,value]of Object.entries({clock:source.elapsed,laps:String(p.laps.length),last:source.last,current:source.current}))this.root.querySelector(`[data-live-${key}]`).textContent=value;
    this.root.querySelector('[data-live-state]').textContent=translate(source.running?'Aplicando en directo':source.finished?'Ajuste para próximas mangas':'Preparado',this.language());
    for(const input of this.root.querySelectorAll('[data-live-field]')){input.disabled=!source.editable;input.setAttribute('aria-invalid',String(!validThresholds(this.draft)));}
    this.root.querySelector('[data-live-note]').textContent=translate(source.running?'Los cambios se aplican desde ahora. Las vueltas anteriores se conservan.':source.finished?'Ajusta los umbrales y guarda el perfil para próximas mangas. Los tiempos guardados se conservan.':'Los cambios se aplican a la próxima salida. Guarda el perfil para usarlo también en otras mangas.',this.language());
    this.root.querySelector('[data-live-save]').disabled=!validThresholds(this.draft)||!this.canSave(p,this.draft);
    const canvas=this.root.querySelector('[data-live-chart]'),g=this.geometry(canvas),w=g.rect.width,h=g.rect.height;if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);const light=document.documentElement.dataset.theme==='light',text=light?'#54664b':'#9cad95',y=v=>g.top+(100-v)*g.height/100,end=source.at,start=Math.max(0,end-20000),span=20000,x=at=>g.left+(at-(end-span))*g.width/span;
    ctx.font='12px ui-monospace,monospace';ctx.lineWidth=1;
    for(const value of [0,25,50,75,100]){ctx.strokeStyle=light?'#dce5d6':'#2e392d';ctx.beginPath();ctx.moveTo(g.left,y(value));ctx.lineTo(w-g.right,y(value));ctx.stroke();ctx.fillStyle=text;ctx.textAlign='right';ctx.fillText(String(value),g.left-8,y(value)+4);}
    ctx.fillStyle=text;ctx.textAlign='center';for(const seconds of [-20,-15,-10,-5,0])ctx.fillText(seconds?String(seconds):translate('Ahora',this.language()),g.left+(seconds+20)*g.width/20,h-8);
    ctx.strokeStyle=this.color(p.id);ctx.lineWidth=2;ctx.beginPath();let begun=false;for(const [at,value]of source.samples){if(at<start)continue;begun?ctx.lineTo(x(at),y(value)):ctx.moveTo(x(at),y(value));begun=true;}ctx.stroke();
    canvas.setAttribute('aria-description',`${translate('Vueltas registradas en esta ventana',this.language())}: ${source.markers.length}`);
    for(const e of source.markers){ctx.strokeStyle=e.source==='manual'?'#bc97dc':this.color(p.id)+'99';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x(e.at),g.top);ctx.lineTo(x(e.at),g.top+g.height);ctx.stroke();}
    for(const [field,color]of [['enter',light?'#b66a24':'#eab16e'],['exit',light?'#407ca1':'#83c8ed']]){const value=validThresholds(this.draft)?this.draft[field]:p[field];ctx.strokeStyle=color;ctx.fillStyle=color;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(g.left,y(value));ctx.lineTo(w-g.right,y(value));ctx.stroke();ctx.setLineDash([]);ctx.fillRect(g.left-5,y(value)-6,10,12);ctx.fillRect(w-g.right-5,y(value)-6,10,12);ctx.textAlign='left';ctx.fillText(String(value),w-g.right+9,y(value)+4);}
  }
}

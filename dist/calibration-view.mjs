import { calibrationKey,validThresholds,SignalGate } from './calibration.mjs?v=20261202-threshold-tools';
import { channelLabel } from './bands.mjs?v=20261202-threshold-tools';
import { localize,translate } from './i18n.mjs?v=20261202-threshold-tools';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export class CalibrationView{
  constructor(options){
    Object.assign(this,options);this.drafts=new Map();this.histories=new Map();this.gates=new Map();this.crossings=new Map();this.paused=false;
    this.root.addEventListener('input',e=>{
      const input=e.target;if(!input.matches('[data-cal-field]')||this.busy())return;
      const p=this.drafts.get(input.dataset.calKey);if(!p)return;
      p[input.dataset.calField]=input.value===''?NaN:Number(input.value);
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
    this.root.innerHTML=`<div class="cal-heading"><div><span class="mini-tag">SEÑAL SIMULADA · 0–100</span><h2>Seleccionar umbrales</h2><p>Una gráfica por participante de la manga actual.</p></div><a class="button secondary small" href="#carrera">Volver a Carrera</a></div><div class="panel cal-toolbar"><div><strong>Calibración por piloto y frecuencia</strong><p>Entrada detecta el paso; salida rearma la detección. Se guardan los ajustes de este piloto en este canal. Revisa la calibración si cambia el dron o su potencia.</p><p class="cal-demo-note">Demostración con distinta intensidad por piloto. No mide la señal real del C5.</p></div><button id="cal-pause" class="button secondary small">${this.paused?'Reanudar gráficas':'Pausar gráficas'}</button></div><div class="cal-detail-grid">${entries.map((p,i)=>{const key=calibrationKey(p);return `<article class="panel cal-detail-card" style="--pilot-color:${this.color(p.id)}" data-cal-card="${esc(key)}"><div class="cal-card-heading"><div><span class="cal-seat">Puesto ${i+1}</span><h3 data-user-text>${esc(p.name)}</h3></div><div class="cal-channel"><strong>${channelLabel(p)}</strong><span>${p.frequency} MHz</span></div></div><div class="cal-metrics"><span>Nivel actual <b data-cal-now="${esc(key)}">—</b></span><span>Mínimo <b data-cal-min="${esc(key)}">—</b></span><span>Pico <b data-cal-max="${esc(key)}">—</b></span><span>Cruces de prueba <b data-cal-count="${esc(key)}">0</b></span></div><canvas class="cal-detail-chart" data-cal-chart="${esc(key)}" role="img" aria-label="Señal y umbrales simulados de ${esc(p.name)}"></canvas><div class="cal-chart-legend"><span class="cal-enter-line">Entrada</span><span class="cal-exit-line">Salida</span><span>Últimos 20 segundos · no suma vueltas</span></div><div class="cal-threshold-fields">${[['enter','Entrada',1,100],['exit','Salida',0,99]].map(([field,label,min,max])=>`<div><label>${label}<input type="number" min="${min}" max="${max}" step="1" value="${p[field]}" data-cal-key="${esc(key)}" data-cal-field="${field}"></label><input type="range" min="${min}" max="${max}" step="1" value="${p[field]}" data-cal-key="${esc(key)}" data-cal-field="${field}" aria-label="${label}"></div>`).join('')}</div><div class="cal-card-foot"><span data-cal-status="${esc(key)}"></span><span data-cal-level="${esc(key)}"></span></div></article>`;}).join('')}</div><div class="panel cal-save-bar"><div><strong id="cal-save-status">Sin cambios pendientes</strong><p id="cal-error" role="alert"></p><p id="cal-busy-note" hidden>Termina la manga antes de guardar umbrales.</p></div><div><button class="button secondary" id="cal-discard">Descartar cambios</button><button class="button primary" id="cal-save">Guardar umbrales</button></div></div>`;
    this.updateState();localize(this.root,this.language());this.draw();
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
    if(!this.root.hidden){this.updateState();this.draw();}
  }
  draw(){
    if(this.root.hidden)return;
    const light=document.documentElement.dataset.theme==='light',text=light?'#54664b':'#9cad95',grid=light?'#dce5d6':'#2e392d';
    for(const canvas of this.root.querySelectorAll('[data-cal-chart]')){
      const key=canvas.dataset.calChart,p=this.entries().find(p=>calibrationKey(p)===key),samples=this.histories.get(key)??[],values=samples.map(s=>s.level),rect=canvas.getBoundingClientRect();if(!rect.width)continue;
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

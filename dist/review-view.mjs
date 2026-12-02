import { formatTime } from './race.mjs?v=20261202-unlocked-thresholds';
import { validThresholds } from './calibration.mjs?v=20261202-unlocked-thresholds';
import { signalHistoryAvailable,recalculateSignal,suggestThresholds,pilotUsesPeakTiming,pilotCanRestore } from './signal-review.mjs?v=20261202-unlocked-thresholds';
import { localize,translate } from './i18n.mjs?v=20261202-unlocked-thresholds';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export class ReviewView{
  constructor(options){Object.assign(this,options);this.selection=null;this.draft=[];this.preview=null;this.version=0;
    this.root.addEventListener('input',e=>{const f=e.target.dataset.reviewField;if(!f){if(e.target.hasAttribute('data-review-future'))this.update();return;}const i=Number(e.target.dataset.reviewPilot);this.draft[i][f]=e.target.value===''?NaN:Number(e.target.value);this.syncInputs(i);this.update();});
    this.root.addEventListener('pointerdown',e=>{const canvas=e.target.closest('[data-review-chart]');if(!canvas||e.button!==0||this.drag)return;const hit=this.thresholdHit(canvas,e);if(!hit)return;e.preventDefault();this.drag={canvas,i:Number(canvas.dataset.reviewChart),field:hit,pointerId:e.pointerId};canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging');this.draw();});
    this.root.addEventListener('pointermove',e=>{
      if(this.drag){if(e.pointerId!==this.drag.pointerId)return;this.dragTo(e);return;}
      const canvas=e.target.closest('[data-review-chart]');if(canvas)canvas.style.cursor=this.thresholdHit(canvas,e)?'ns-resize':'';
    });
    const finish=e=>{if(!this.drag||e.pointerId!==this.drag.pointerId)return;if(e.type==='pointerup')this.dragTo(e);if(this.dragFrame){cancelAnimationFrame(this.dragFrame);this.dragFrame=null;this.update();}const {canvas,pointerId}=this.drag;this.drag=null;canvas.classList.remove('dragging');if(canvas.hasPointerCapture(pointerId))canvas.releasePointerCapture(pointerId);this.draw();};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])this.root.addEventListener(name,finish);
    this.root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-review-auto')){this.autoThresholds(Number(b.dataset.reviewAuto));return;}
      const action=b.dataset.reviewAction;if(!action)return;const i=Number(b.dataset.reviewIndex);
      try{
        if(action==='apply'){this.onApply(this.selection,{...this.draft[i]},this.version,this.root.querySelector(`[data-review-future="${i}"]`).checked);this.refreshAfterSave(i);this.notify('Corrección del piloto guardada.');}
        if(action==='reset')this.resetPilot(i);
        if(action==='restore'){this.onRestore(this.selection,this.draft[i].id,this.version);this.refreshAfterSave(i);this.notify('Resultado original del piloto restaurado.');}
      }catch(error){this.root.querySelector(`[data-review-error="${i}"]`).textContent=translate(error.message,this.language());}
    });
  }
  resetPilot(i){const p=this.source().snapshot.pilots[i];this.draft[i]={id:p.id,frequency:p.frequency,enter:p.enter,exit:p.exit};this.syncInputs(i);this.root.querySelector(`[data-review-future="${i}"]`).checked=false;this.update();}
  refreshAfterSave(i){
    const drafts=this.draft.map(p=>({...p})),future=[...this.root.querySelectorAll('[data-review-future]')].map(e=>e.checked);
    this.version=this.source().snapshot.reviewVersion??0;const p=this.source().snapshot.pilots[i];drafts[i]={id:p.id,frequency:p.frequency,enter:p.enter,exit:p.exit};this.draft=drafts;
    this.render();future.forEach((value,j)=>this.root.querySelector(`[data-review-future="${j}"]`).checked=value);this.update();
  }

  open(selection){if(this.dragFrame)cancelAnimationFrame(this.dragFrame);this.dragFrame=null;this.drag=null;this.selection=selection;const source=this.getSource(selection);this.version=source?.snapshot.reviewVersion??0;this.draft=source?.snapshot.pilots.map(p=>({id:p.id,frequency:p.frequency,enter:p.enter,exit:p.exit}))??[];this.render();}
  source(){return this.selection?this.getSource(this.selection):null;}
  syncInputs(i){for(const input of this.root.querySelectorAll(`[data-review-pilot="${i}"]`)){const value=this.draft[i][input.dataset.reviewField];input.value=Number.isFinite(value)?String(value):'';}}
  autoThresholds(i){const source=this.source();if(!source||!signalHistoryAvailable(source.snapshot))return;const p=source.snapshot.pilots[i],samples=source.snapshot.signalHistory.series.find(s=>s.pilotId===p.id)?.samples,proposal=suggestThresholds(samples);
    if(!proposal){this.notify('No se detectan picos claros. Ajusta los umbrales manualmente.');return;}
    Object.assign(this.draft[i],proposal);this.syncInputs(i);this.update();
  }
  thresholdHit(canvas,e){if(!signalHistoryAvailable(this.source()?.snapshot))return null;const p=this.draft[Number(canvas.dataset.reviewChart)];if(!validThresholds(p))return null;const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;if(x<40||x>r.width-12)return null;const tolerance=e.pointerType==='touch'?20:12;return ['enter','exit'].map(field=>({field,distance:Math.abs(y-(18+(100-p[field])*(r.height-50)/100))})).sort((a,b)=>a.distance-b.distance).find(hit=>hit.distance<=tolerance)?.field??null;}
  dragTo(e){const {canvas,i,field}=this.drag,r=canvas.getBoundingClientRect(),p=this.draft[i],value=Math.round(100-(e.clientY-r.top-18)*100/(r.height-50));p[field]=field==='enter'?Math.max(Math.floor(p.exit)+1,Math.min(100,value)):Math.min(Math.ceil(p.enter)-1,Math.max(0,value));this.syncInputs(i);if(!this.dragFrame)this.dragFrame=requestAnimationFrame(()=>{this.dragFrame=null;this.update();});}
  render(){const source=this.source();
    if(!source){this.root.innerHTML='<section class="panel review-empty"><h2>Revisión de señal y vueltas</h2><p>Abre una manga disputada desde Carrera o Mangas.</p><a class="button secondary" href="#carrera">Volver a Carrera</a></section>';localize(this.root,this.language());return;}
    const snapshot=source.snapshot,available=signalHistoryAvailable(snapshot);
    this.root.innerHTML=`<div class="review-heading"><div><span class="mini-tag">REVISIÓN DE MANGA</span><h2 data-user-text>${esc(source.title)}</h2></div><a class="button secondary" href="${source.back}">Volver</a></div><div class="panel review-intro" ${available&&source.writable?'hidden':''}><p ${available?'hidden':''}>Esta manga no tiene un histórico completo de señal. Se registra en las nuevas mangas a partir de esta versión.</p><p ${source.writable?'hidden':''}>Esta fase está cerrada. La revisión es de solo lectura.</p></div><div class="review-pilots">${snapshot.pilots.map((p,i)=>`<article class="panel review-pilot" data-review-card="${i}" style="--pilot-color:${this.color(p.id)}"><div class="review-pilot-heading"><div><h3 data-user-text>${esc(p.name)}</h3><span>${p.frequency} MHz</span></div><div class="review-header-controls"><div class="review-auto-controls"><button class="button secondary" data-review-auto="${i}" ${available?'':'disabled'}>Umbrales automáticos</button></div><div class="review-pilot-controls">${[['enter','Entrada',1,100],['exit','Salida',0,99]].map(([f,label,min,max])=>`<div><label>${label}<input type="number" min="${min}" max="${max}" step="1" value="${this.draft[i][f]}" data-review-pilot="${i}" data-review-field="${f}" ${available?'':'disabled'}></label><input type="range" min="${min}" max="${max}" step="1" value="${this.draft[i][f]}" data-review-pilot="${i}" data-review-field="${f}" aria-label="${label}" ${available?'':'disabled'}></div>`).join('')}<div><span>Umbrales guardados</span><strong>${p.enter} / ${p.exit}</strong></div></div></div><div class="review-pilot-actions" role="group" aria-label="Correcciones de piloto"><div class="review-pilot-buttons"><button class="button secondary" data-review-action="reset" data-review-index="${i}">Descartar</button><button class="button secondary" data-review-action="restore" data-review-index="${i}">Restaurar original</button><button class="button primary" data-review-action="apply" data-review-index="${i}">Aplicar</button></div><div class="review-pilot-save-options"><label class="checkbox-label"><input type="checkbox" data-review-future="${i}" ${source.futurePilotIds?.includes(p.id)?'':'disabled'}> Usar en próximas mangas</label><span data-review-status="${i}" role="status"></span></div><p data-review-error="${i}" role="alert"></p></div></div><div class="review-chart-row"><canvas class="review-chart" data-review-chart="${i}" role="img" aria-label="Histórico completo de señal de ${esc(p.name)}"></canvas><aside class="review-laps" data-review-laps="${i}" aria-label="Vueltas"></aside></div><div class="review-legend"><span>Señal</span><span class="review-enter">Entrada</span><span class="review-exit">Salida</span><span>Marcas verticales: pasos detectados</span></div></article>`).join('')}</div>`;
    this.update();localize(this.root,this.language());
  }
  update(){const source=this.source();if(!source)return;const snapshot=source.snapshot,available=signalHistoryAvailable(snapshot),invalid=this.draft.map(p=>!validThresholds(p));
    this.preview=available?recalculateSignal(snapshot,this.draft.map((p,i)=>invalid[i]?snapshot.pilots[i]:p)):null;
    if(this.preview){this.preview.pilots=this.preview.pilots.map((p,i)=>invalid[i]?snapshot.pilots[i]:p);const bad=new Set(snapshot.pilots.filter((p,i)=>invalid[i]).map(p=>p.id));this.preview.events=[...this.preview.events.filter(e=>!bad.has(e.pilotId)),...snapshot.events.filter(e=>bad.has(e.pilotId))];}
    for(const [i,p]of (this.preview??snapshot).pilots.entries()){
      const old=snapshot.pilots[i],changed=(available&&!pilotUsesPeakTiming(snapshot,p.id))||this.draft[i].enter!==old.enter||this.draft[i].exit!==old.exit,card=this.root.querySelector(`[data-review-card="${i}"]`);
      card.querySelector('[data-review-status]').textContent=changed?'Vista previa · sin aplicar':'Guardado en navegador';
      card.querySelector('[data-review-action="apply"]').disabled=!available||invalid[i]||!changed||!source.writable||this.busy();
      card.querySelector('[data-review-action="reset"]').disabled=!changed&&!card.querySelector('[data-review-future]').checked;
      card.querySelector('[data-review-action="restore"]').disabled=!pilotCanRestore(snapshot,p.id)||!source.writable||this.busy();
      card.querySelector('[data-review-error]').textContent=invalid[i]?'Revisa los umbrales: entrada debe superar salida, entre 0 y 100.':this.busy()?'Termina la manga en pista antes de aplicar correcciones.':'';
      const saved=old.laps,count=Math.max(saved.length,p.laps.length),lapPanel=card.querySelector('.review-laps'),scroll=lapPanel.querySelector('.review-lap-list')?.scrollTop??0;
      lapPanel.innerHTML=`<div class="review-lap-heading"><strong>Vueltas</strong><span>Guardadas</span><span>Vista previa</span></div><div class="review-lap-list">${count?Array.from({length:count},(_,j)=>`<div class="review-lap-row ${saved[j]!==p.laps[j]?'changed':''}"><b>${j+1}</b><span>${saved[j]===undefined?'—':formatTime(saved[j])}</span><span>${p.laps[j]===undefined?'—':formatTime(p.laps[j])}</span></div>`).join(''):'<p>Sin vueltas completas</p>'}</div>`;lapPanel.querySelector('.review-lap-list').scrollTop=scroll;
    }
    localize(this.root,this.language());this.draw();
  }

  draw(){const source=this.source();if(!source||this.root.hidden)return;const snapshot=source.snapshot,duration=Math.max(1,snapshot.elapsedMs),light=document.documentElement.dataset.theme==='light';
    for(const canvas of this.root.querySelectorAll('[data-review-chart]')){const i=Number(canvas.dataset.reviewChart),p=snapshot.pilots[i],draft=this.draft[i],samples=snapshot.signalHistory?.series.find(s=>s.pilotId===p.id)?.samples??[],r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);if(!r.width)continue;canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);const left=40,right=48,top=18,bottom=32,w=r.width-left-right,h=r.height-top-bottom,x=t=>left+t*w/duration,y=v=>top+(100-v)*h/100;
      ctx.font='12px ui-monospace,monospace';ctx.lineWidth=1;
      for(const value of [0,25,50,75,100]){ctx.strokeStyle=light?'#dde6d6':'#2e392d';ctx.beginPath();ctx.moveTo(left,y(value));ctx.lineTo(r.width-right,y(value));ctx.stroke();ctx.fillStyle=light?'#607155':'#9cad95';ctx.textAlign='right';ctx.fillText(String(value),left-7,y(value)+4);}
      ctx.textAlign='center';for(let j=0;j<=6;j++)ctx.fillText(formatTime(duration*j/6,1),x(duration*j/6),r.height-9);
      ctx.strokeStyle=this.color(p.id);ctx.lineWidth=1.5;ctx.beginPath();samples.forEach(([at,v],j)=>j?ctx.lineTo(x(at),y(v)):ctx.moveTo(x(at),y(v)));ctx.stroke();
      if(validThresholds(draft))for(const [field,color]of [['enter','#d99c57'],['exit','#66b6dd']]){ctx.strokeStyle=color;ctx.lineWidth=this.drag?.i===i&&this.drag.field===field?3:2;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(left,y(draft[field]));ctx.lineTo(r.width-right,y(draft[field]));ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=color;for(const handleX of [left,r.width-right]){ctx.beginPath();ctx.roundRect(handleX-5,y(draft[field])-7,10,14,3);ctx.fill();}ctx.textAlign='left';ctx.fillText(String(draft[field]),r.width-right+6,y(draft[field])+4);}
      for(const e of (this.preview??snapshot).events??[])if(e.pilotId===p.id&&e.accepted){ctx.strokeStyle=e.source==='manual'?'#bc97dc':light?'#73925088':'#c6f76b66';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x(e.at),top);ctx.lineTo(x(e.at),top+h);ctx.stroke();}
      if(!samples.length){ctx.fillStyle=light?'#607155':'#9cad95';ctx.textAlign='center';ctx.fillText(translate('Sin histórico de señal',this.language()),r.width/2,r.height/2);}
    }
  }
}

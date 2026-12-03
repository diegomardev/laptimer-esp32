import {phaseRoundPages,heatRoundPage} from './heat-rounds.mjs?v=20261203-fullscreen1';
import {readFixedProgram,applyFixedProgram,restoreProgram,canApplyFixedProgram,canAddFixedHeat} from './fixed-program.mjs?v=20261203-fixed1';
import {gwlHeatPosition} from './gwl-schedule.mjs?v=20261203-rounds1';
import {gwlConnections,gwlPilotColor,gwlRoutePath,roundedRoutePath} from './gwl-connections.mjs?v=20261203-corners1';
import {isCustomGwl} from './gwl-custom.mjs?v=20261203-ui1';
import {GWL_DEFAULTS,isGwl,gwlConfirmOrder,gwlStandings,gwlFinalSummary} from './gwl.mjs?v=20261203-ui1';
import { DEFAULT_EVENT_RULES,createEvent,addHeat,suggestHeatPilots,qualifyingRanking,findHeat,reopenHeat,createFinals,confirmAdvancers,nextFinalStage,advanceCount,bracketPreview,moveTiedPilot,programHeats,canEditProgram,updateHeatProgram,deleteHeat,restoreHeat,syncAutomaticAdvancers,useAutomaticAdvancers,setFinalLapTarget,canEditHeat,updateSingleHeat,updateEventRules,eventConfigLocks,finalistSelection,heatResultOrder,updateProjectedHeat,finalRoundName } from './event.mjs?v=20261203-fixed1';
import { formatTime,csvCell } from './race.mjs?v=20261203-perf1';
import { channelLabel } from './bands.mjs?v=20261202-usb';
import { localize } from './i18n.mjs?v=20261203-fullscreen1';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statuses={pending:'Pendiente',running:'En pista',complete:'Completada',interrupted:'Interrumpida'};

export class EventView {
  constructor(options){
    Object.assign(this,options);this.tab=this.event()?'finals':'setup';this.page=0;this.details=null;this.programDraft=null;this.bracketZoom=.85;this.zoomFrame=null;this.pendingZoom=null;
    this.root.classList.add('event-map-view');
    this.root.addEventListener('fullscreenchange',()=>{this.syncFullscreenButton();requestAnimationFrame(()=>this.drawConnections());});
    this.root.addEventListener('keydown',event=>{if(event.key==='Escape'&&this.isBracketFullscreen()&&!this.root.querySelector('dialog[open]'))this.closeBracketFullscreen();});
    window.addEventListener('hashchange',()=>{if(this.root.hidden&&this.isBracketFullscreen())this.closeBracketFullscreen();});
    this.root.addEventListener('click',event=>this.click(event));
    const highlight=event=>{
      const active=event.target.closest('.gwl-route'),row=event.target.closest('[data-bracket-pilot]'),id=active?.dataset.routePilot||row?.dataset.bracketPilot,heat=row?.closest('[data-bracket-node]')?.dataset.bracketNode,seat=row?.dataset.bracketSeat;
      this.root.querySelectorAll('.gwl-route').forEach(line=>line.classList.toggle('route-highlight',Boolean(line===active||id&&line.dataset.routePilot===id||row&&(line.dataset.routeFrom===heat&&line.dataset.routeFromSeat===seat||line.dataset.routeTo===heat&&line.dataset.routeToSeat===seat))));
    };
    this.root.addEventListener('pointerover',highlight);this.root.addEventListener('focusin',highlight);
    this.root.addEventListener('pointerleave',()=>this.root.querySelectorAll('.route-highlight').forEach(line=>line.classList.remove('route-highlight')));
    this.root.addEventListener('wheel',event=>{
      if(!event.target.closest('.bracket-scroll')||!event.deltaY)return;
      event.preventDefault();const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?120:1);
      this.pendingZoom=Math.max(.3,Math.min(1.6,(this.pendingZoom??this.bracketZoom)*Math.exp(-Math.max(-120,Math.min(120,delta))*.0015)));
      this.zoomAnchor={x:event.clientX,y:event.clientY};
      if(!this.zoomFrame)this.zoomFrame=requestAnimationFrame(()=>{this.zoomFrame=null;const value=this.pendingZoom;this.pendingZoom=null;this.setBracketZoom(value,this.zoomAnchor);});
    },{passive:false});
    this.root.addEventListener('pointerdown',event=>{
      const map=event.target.closest('.bracket-scroll');if(!map||event.button!==0||event.isPrimary===false||event.target.closest('button,a,input,select,textarea,summary,[contenteditable]'))return;
      const r=map.getBoundingClientRect();if(event.clientX>=r.left+map.clientLeft+map.clientWidth||event.clientY>=r.top+map.clientTop+map.clientHeight)return;
      this.mapPan={map,id:event.pointerId,x:event.clientX,y:event.clientY,left:map.scrollLeft,top:map.scrollTop,moved:false};
      map.setPointerCapture(event.pointerId);event.preventDefault();
    });
    this.root.addEventListener('pointermove',event=>{
      const pan=this.mapPan;if(!pan||pan.id!==event.pointerId)return;const dx=event.clientX-pan.x,dy=event.clientY-pan.y;
      if(!pan.moved&&Math.hypot(dx,dy)<4)return;
      pan.moved=true;pan.map.classList.add('is-panning');pan.map.scrollLeft=pan.left-dx;pan.map.scrollTop=pan.top-dy;event.preventDefault();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])this.root.addEventListener(type,event=>{if(this.mapPan?.id===event.pointerId)this.stopMapPan();});
    this.root.addEventListener('submit',event=>this.submit(event));
    this.root.addEventListener('change',event=>{if(event.target.id==='fixed-program-file')this.importProgram(event);});
    this.root.addEventListener('change',event=>{
      if(event.target.matches('[data-program-slot]')&&this.programDraft){
        this.programDraft.heats[Number(event.target.dataset.programHeat)].pilotIds[Number(event.target.dataset.programSlot)]=event.target.value;
      }
      if(event.target.name==='finalFormat'){
        const form=event.target.form,f=form.elements,gwl=event.target.value==='gwl16';
        for(const name of ['capacity','lapCount','advance','finalists','seeding','consecutive','allFinalists']){
          const lock={capacity:'program',lapCount:'qualifying',advance:gwl?'qualifying':'finals',finalists:'qualifying',seeding:'qualifying',consecutive:'qualifying',allFinalists:'qualifying'}[name],locked=form.dataset[lock+'Locked']==='true';
          f[name].disabled=(gwl&&['finalists','seeding','allFinalists'].includes(name))||locked;
          if(gwl&&!locked){if(name==='allFinalists')f[name].checked=false;else if(name==='consecutive')f[name].checked=GWL_DEFAULTS.consecutive;else f[name].value=GWL_DEFAULTS[name];}
        }
        f.advance.max=Number(f.capacity.value)-1;if(!gwl)f.finalists.disabled=f.allFinalists.checked||form.dataset.qualifyingLocked==='true';
        f.seeding.querySelector('[value=snake]').textContent=gwl?(Number(f.capacity.value)===4&&Number(f.advance.value)===2?'Según cuadro GWL · A: 1, 16, 8, 9':'Reparto adaptado con repesca'):'Equilibrado · 1, 8, 9, 16';form.querySelector('[data-gwl-rules]').hidden=!gwl;form.querySelector('[data-gwl-schedule]').hidden=!gwl;localize(form,this.language());
      }
      if(event.target.name==='capacity'){const advance=event.target.form.elements.advance;advance.max=Number(event.target.value)-1;advance.value=Math.min(Number(advance.value),Number(advance.max));}
      if(['capacity','advance'].includes(event.target.name)){const f=event.target.form.elements;if(f.finalFormat.value==='gwl16'){f.seeding.querySelector('[value=snake]').textContent=Number(f.capacity.value)===4&&Number(f.advance.value)===2?'Según cuadro GWL · A: 1, 16, 8, 9':'Reparto adaptado con repesca';localize(event.target.form,this.language());}}
      if(event.target.name==='allFinalists'){const input=event.target.form.elements.finalists;input.disabled=event.target.checked||event.target.disabled;}
      if(event.target.matches('[data-heat-round-select]')){const bottom=Boolean(event.target.closest('[data-round-pagination=bottom]'));this.page=Number(event.target.value);this.render();if(bottom)this.root.querySelector('.event-round-group')?.scrollIntoView({block:'start'});return;}
      if(event.target.id==='event-select'){
        if(this.busy()){this.notify('Termina la sesión antes de cambiar de evento.');return;}
        this.getStore().activeId=event.target.value;this.tab='qualifying';this.page=0;this.changed();this.render();
      }
    });
  }
  stopMapPan(){
    const pan=this.mapPan;if(!pan)return;this.mapPan=null;pan.map.classList.remove('is-panning');if(pan.map.hasPointerCapture(pan.id))pan.map.releasePointerCapture(pan.id);
  }
  async importProgram(change){
    const file=change.target.files[0],event=this.event();change.target.value='';if(!file||!event)return;
    try{if(this.busy())throw Error('Termina la sesión antes de editar el programa.');if(file.size>512*1024)throw Error('El programa supera 512 KB.');const raw=readFixedProgram(await file.text());if(this.event()?.id!==event.id||this.busy())throw Error('La selección del evento ha cambiado.');applyFixedProgram(event,raw);this.onProgramChange?.(event);this.changed();this.render();this.notify('Programa fijo aplicado. Las próximas mangas siguen el orden importado.');}catch(error){this.notify(error.message);}
  }
  fixedProgramPanel(event){
    const locked=this.busy()||!canApplyFixedProgram(event),plan=event.fixedProgram;
    return `<section class="panel fixed-program-panel"><h2>Orden de las mangas</h2>${plan?`<p><strong data-user-text>${esc(plan.name)}</strong></p><p class="subtle">${plan.practice.length} ${this.language()==='en'?'practice heats':'mangas de entrenamiento'} · ${plan.qualifying.length} ${this.language()==='en'?'qualifying heats':'mangas de clasificación'}</p>`:'<p class="subtle">Reparto automático</p>'}<p class="event-note">Importa un programa para fijar pilotos, grupos y puestos. Se ajustan las mangas pendientes y las siguientes se añaden en ese orden. Los canales conservan su configuración.</p><div class="event-heat-tools"><button type="button" class="button secondary small" id="fixed-program-open" ${locked?'disabled':''}>Importar programa fijo</button><input id="fixed-program-file" type="file" accept=".json,application/json" hidden>${event.programBackup?`<button type="button" class="button secondary small" id="fixed-program-restore" ${locked?'disabled':''}>Restaurar programa anterior</button>`:''}</div><p class="subtle">Disponible antes de la primera salida del evento.</p></section>`;
  }
  isBracketFullscreen(){return document.fullscreenElement===this.root||this.root.classList.contains('bracket-fullscreen-fallback');}
  fullscreenLabel(){return this.language()==='en'?(this.isBracketFullscreen()?'Exit fullscreen':'Fullscreen'):(this.isBracketFullscreen()?'Salir de pantalla completa':'Pantalla completa');}
  syncFullscreenButton(){const button=this.root.querySelector('[data-bracket-fullscreen]');if(button){button.textContent=this.fullscreenLabel();button.setAttribute('aria-pressed',String(this.isBracketFullscreen()));}}
  setFullscreenFallback(active){
    if(active){this.pageOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}
    else document.body.style.overflow=this.pageOverflow??'';
    this.root.classList.toggle('bracket-fullscreen-fallback',active);this.syncFullscreenButton();requestAnimationFrame(()=>this.drawConnections());
  }
  closeBracketFullscreen(){
    this.stopMapPan();
    if(this.root.classList.contains('bracket-fullscreen-fallback'))this.setFullscreenFallback(false);
    if(document.fullscreenElement===this.root)document.exitFullscreen().catch(()=>{});
  }
  async toggleBracketFullscreen(){
    this.stopMapPan();
    if(this.isBracketFullscreen()){this.closeBracketFullscreen();return;}
    try{
      if(!this.root.requestFullscreen||!document.fullscreenEnabled)throw Error('fullscreen unavailable');
      await this.root.requestFullscreen();
    }catch{this.setFullscreenFallback(true);}
  }
  zoomControls(){return `<div class="bracket-zoom-toolbar"><span>Arrastra para moverte · Rueda para ampliar o reducir</span><div class="bracket-zoom-buttons" role="group" aria-label="Zoom del cuadro"><button class="button secondary small" type="button" data-bracket-zoom="out" aria-label="Reducir cuadro" ${this.bracketZoom<=.3?'disabled':''}>−</button><output data-bracket-zoom-value>${Math.round(this.bracketZoom*100)}%</output><button class="button secondary small" type="button" data-bracket-zoom="in" aria-label="Ampliar cuadro" ${this.bracketZoom>=1.6?'disabled':''}>+</button><button class="button secondary small" type="button" data-bracket-zoom="reset" aria-label="Tamaño original del cuadro">100%</button><button class="button secondary small" type="button" data-bracket-fullscreen aria-pressed="${this.isBracketFullscreen()}">${this.fullscreenLabel()}</button></div></div>`;}
  setBracketZoom(value,pointer){
    const scroller=this.root.querySelector('.bracket-scroll'),arena=scroller?.querySelector('.bracket-arena');if(!arena)return;
    if(this.zoomFrame){cancelAnimationFrame(this.zoomFrame);this.zoomFrame=null;this.pendingZoom=null;}
    const next=Math.round(Math.max(.3,Math.min(1.6,value))*10000)/10000;if(next===this.bracketZoom)return;
    const view=scroller.getBoundingClientRect(),before=arena.getBoundingClientRect(),anchor=pointer??{x:view.left+scroller.clientWidth/2,y:view.top+scroller.clientHeight/2};
    const x=(anchor.x-before.left)/this.bracketZoom,y=(anchor.y-before.top)/this.bracketZoom;
    this.bracketZoom=next;arena.style.zoom=String(next);
    const after=arena.getBoundingClientRect();scroller.scrollLeft+=after.left+x*next-anchor.x;scroller.scrollTop+=after.top+y*next-anchor.y;
    this.root.querySelector('[data-bracket-zoom-value]').textContent=`${Math.round(next*100)}%`;
    this.root.querySelector('[data-bracket-zoom="out"]').disabled=next<=.3;this.root.querySelector('[data-bracket-zoom="in"]').disabled=next>=1.6;
    this.drawConnections();
  }
  event(){return this.getStore().events.find(e=>e.id===this.getStore().activeId);}
  changed(){this.onChange();}
  download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  submit(event){
    if(event.target.id==='heat-program-form'){
      event.preventDefault();
      try{
        if(this.busy())throw new Error('Termina la sesión antes de editar el programa.');
        const draft=this.programDraft,selected=this.event();
        if(draft.adding){addHeat(selected,draft.phase,draft.heats[0].pilotIds,crypto.randomUUID());this.page=heatRoundPage(selected,draft.phase,selected[draft.phase].at(-1).id);}else if(draft.projected)updateProjectedHeat(selected,draft.stageIndex,draft.heatIndex,draft.heats[0].pilotIds);else if(draft.single)updateSingleHeat(selected,draft.heats[0].id,draft.heats[0].pilotIds);else updateHeatProgram(selected,draft.phase,draft.heats,draft.stageIndex);
        this.programDraft=null;this.onProgramChange?.(selected);this.changed();this.render();this.notify('Programa guardado. Los puestos determinan el canal de cada piloto.');
      }catch(error){const box=this.root.querySelector('#program-error');if(box){box.hidden=false;box.textContent=error.message;localize(box,this.language());}else this.notify(error.message);}
      return;
    }
    if(event.target.id==='event-settings'){
      event.preventDefault();try{
        if(this.busy())throw new Error('Termina la manga antes de editar la configuración del evento.');
        const selected=this.event(),rules=this.readRules(event.target.elements),slots=rules.capacity===selected.rules.capacity?selected.slots:this.getSlots(rules.capacity);
        updateEventRules(selected,rules,slots);this.onProgramChange?.(selected);this.changed();this.render();this.notify('Configuración del evento guardada.');
      }catch(error){this.notify(error.message);}return;
    }
    if(event.target.id!=='event-setup')return;event.preventDefault();
    if(this.busy()){this.notify('Termina la sesión antes de cambiar de evento.');return;}
    const f=event.target.elements;
    try{
      const rules=this.readRules(f);
      const created=createEvent(rules,this.getPilots(),this.getSlots(rules.capacity),crypto.randomUUID());
      this.getStore().events.push(created);this.getStore().activeId=created.id;this.tab=created.practice.length?'practice':'qualifying';this.page=0;this.changed();this.render();
    }catch(error){this.notify(error.message);}
  }
  click(event){
    const button=event.target.closest('button');if(!button)return;
    const data=button.dataset,selected=this.event();
    try{
      if(data.bracketFullscreen!==undefined){this.toggleBracketFullscreen();return;}
      if(data.bracketZoom){this.setBracketZoom(data.bracketZoom==='reset'?1:this.bracketZoom+(data.bracketZoom==='in'?.1:-.1));return;}
      if(data.eventTab){this.tab=data.eventTab;this.page=0;this.render();return;}
      if(data.eventPage){const bottom=Boolean(button.closest('[data-round-pagination=bottom]'));this.page+=Number(data.eventPage);this.render();if(bottom)this.root.querySelector('.event-round-group')?.scrollIntoView({block:'start'});return;}
      if(button.id==='event-export'&&selected){this.download(JSON.stringify({schema:1,event:selected},null,2),'laptimer-evento.json','application/json');return;}
      if(button.id==='event-csv'&&selected){
        const rows=[['Source','Pilot','Heat','Lap','Seconds']];
        for(const h of selected.qualifying)for(const p of h.result?.pilots??[])p.laps.forEach((time,i)=>rows.push([h.result.source==='device'?'ESP32-C5':'SIMULATION',p.name,h.number,i+1,(time/1000).toFixed(3)]));
        this.download('\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n'),'laptimer-clasificacion.csv','text/csv;charset=utf-8');return;
      }
      if(!selected)return;
      if(button.id==='fixed-program-open'){this.root.querySelector('#fixed-program-file').click();return;}
      if(button.id==='fixed-program-restore'){if(this.busy())throw Error('Termina la sesión antes de editar el programa.');restoreProgram(selected);this.onProgramChange?.(selected);this.changed();this.render();return;}
      if(data.previewLoad!==undefined||data.previewEdit!==undefined){
        if(this.busy())throw new Error('Termina la sesión antes de cargar otra manga.');
        if(Number(data.previewStage)!==selected.finals.length)throw new Error('El resultado ha cambiado. Abre de nuevo la revisión.');
        if(data.previewEdit!==undefined){const stage=bracketPreview(selected).find(s=>s.index===Number(data.previewStage)),index=Number(data.previewEdit),heat=stage?.heats[index];if(!heat?.pilotIds.every(Boolean))throw new Error('Esta manga todavía no tiene todos sus pilotos.');this.programDraft={single:true,projected:true,phase:'finals',stageIndex:stage.index,heatIndex:index,heats:[{id:heat.id,number:index+1,pilotIds:[...heat.pilotIds]}]};this.render();return;}
        nextFinalStage(selected);const heat=selected.finals.at(-1).heats[Number(data.previewLoad)];this.changed();this.loadHeat(selected,heat);return;
      }
      if(data.heatEdit){if(this.busy())throw new Error('Termina la sesión antes de editar el programa.');this.editHeat(selected,findHeat(selected,data.heatEdit));return;}
      if(data.heatRepeatEdit){
        if(this.busy())throw new Error('Termina la sesión antes de editar el programa.');reopenHeat(selected,data.heatRepeatEdit);this.onProgramChange?.(selected);this.changed();this.editHeat(selected,findHeat(selected,data.heatRepeatEdit));return;
      }
      if(data.addHeat){
        if(this.busy())throw Error('Termina la sesión antes de editar el programa.');
        const phase=data.addHeat;if(phase==='qualifying'&&selected.finals.length)throw Error('La clasificación está cerrada para las finales.');
        const proposed=suggestHeatPilots(selected,phase);this.programDraft={single:true,adding:true,phase,heats:[{number:selected[phase].length+1,pilotIds:Array.from({length:selected.rules.capacity},(_,i)=>proposed[i]??'')}]};this.render();return;
      }
      if(data.editProgram){
        if(this.busy())throw new Error('Termina la sesión antes de editar el programa.');
        const phase=data.editProgram,stageIndex=selected.finals.length-1;
        if(!canEditProgram(selected,phase,stageIndex))throw new Error('Solo se puede editar el programa antes de la primera salida de esa fase.');
        this.programDraft={phase,stageIndex,heats:programHeats(selected,phase,stageIndex).map(h=>({id:h.id,pilotIds:Array.from({length:selected.rules.capacity},(_,i)=>h.pilotIds[i]??'')}))};
        this.render();return;
      }
      if(button.id==='program-cancel'){this.programDraft=null;this.render();return;}
      if(data.programMove){
        const index=Number(data.programIndex),other=index+Number(data.programMove),heats=this.programDraft.heats;
        if(other>=0&&other<heats.length){[heats[index],heats[other]]=[heats[other],heats[index]];this.render();}
        return;
      }
      if(data.heatDelete||data.heatRestore){
        if(this.busy())throw new Error('Termina la sesión antes de editar el programa.');
        if(data.heatDelete)deleteHeat(selected,data.heatDelete);else restoreHeat(selected,data.heatRestore);
        this.onProgramChange?.(selected);this.changed();this.render();this.notify(data.heatDelete?'Manga enviada a la papelera. Puedes restaurarla.':'Manga restaurada.');return;
      }
      if(data.heatReview){const heat=findHeat(selected,data.heatReview);if(heat?.result&&heat.status!=='running')this.reviewHeat(selected,heat);return;}
      if(data.heatDetails){this.details=this.details===data.heatDetails?null:data.heatDetails;this.render();return;}
      if(data.heatLoad){
        if(this.busy())throw new Error('Termina la sesión antes de cargar otra manga.');
        const heat=findHeat(selected,data.heatLoad);if(heat.status==='complete')throw new Error('Esta manga ya está cerrada. Reábrela para repetirla.');
        this.loadHeat(selected,heat);return;
      }
      if(data.heatReopen){if(this.busy())throw new Error('Termina la sesión antes de cargar otra manga.');reopenHeat(selected,data.heatReopen);this.changed();this.render();return;}
      if(data.heatValidate){const heat=findHeat(selected,data.heatValidate);if(heat.status!=='interrupted'||!heat.result)return;heat.status='complete';syncAutomaticAdvancers(selected);this.changed();this.render();return;}
      if(data.tieMove){moveTiedPilot(selected,data.pilot,Number(data.tieMove));this.changed();this.render();return;}
      if(button.id==='event-create-finals'){createFinals(selected);this.tab='finals';this.changed();this.render();return;}
      if(button.id==='event-next-stage'){nextFinalStage(selected);this.changed();this.render();return;}
      if(data.gwlConfirm){const ids=[...this.root.querySelectorAll('[data-gwl-place]')].map(input=>input.value);gwlConfirmOrder(selected,data.gwlConfirm,ids);this.programDraft=null;this.changed();this.render();return;}
      if(data.autoHeat){useAutomaticAdvancers(selected,data.autoHeat);this.programDraft=null;this.changed();this.render();return;}
      if(data.confirmHeat){
        const ids=[...this.root.querySelectorAll('input[data-advance-heat]')].filter(input=>input.dataset.advanceHeat===data.confirmHeat&&input.checked).map(input=>input.value);
        confirmAdvancers(selected,data.confirmHeat,ids);this.programDraft=null;this.changed();this.render();
      }
    }catch(error){this.notify(error.message);}
  }
  editHeat(event,heat){
    if(!heat)throw new Error('Manga no encontrada.');
    const stageIndex=event.finals.findIndex(s=>s.heats.some(h=>h.id===heat.id));
    if(heat.phase==='qualifying'&&event.finals.length||heat.phase==='finals'&&stageIndex!==event.finals.length-1||heat.status==='running')throw new Error('La siguiente fase ya se ha creado.');
    if(heat.result)this.programDraft={resultHeatId:heat.id};
    else{if(!canEditHeat(event,heat.id))throw new Error('Solo se pueden editar mangas pendientes. Repite la manga para conservar sus tiempos y cambiar los pilotos.');this.programDraft={single:true,phase:heat.phase,stageIndex,heats:[{id:heat.id,number:heat.number,pilotIds:heat.phase==='finals'?[...heat.pilotIds]:Array.from({length:event.rules.capacity},(_,i)=>heat.pilotIds[i]??'')}]};}
    this.render();
  }
  programEditor(event){
    const draft=this.programDraft;if(!draft)return '';
    if(draft.resultHeatId){const heat=findHeat(event,draft.resultHeatId),people=heat.pilotIds.map(id=>event.roster.find(p=>p.id===id));return `<dialog id="heat-program-dialog" class="program-dialog" aria-labelledby="program-title"><div class="program-dialog-heading"><h2 id="program-title">Editar manga ${heat.gwlCode??heat.number}</h2><button id="program-cancel" class="button secondary small" type="button">Cancelar</button></div><div class="heat-result-editor"><p data-user-text>${people.map(p=>esc(p.name)).join(' · ')}</p>${heat.phase==='finals'&&heat.status==='complete'?this.advancementControls(event,heat,people,advanceCount(event,heat),true):''}<p class="event-note">Para cambiar pilotos se conserva el intento anterior y se repite la manga.</p><button class="button secondary" data-heat-repeat-edit="${heat.id}">Cambiar pilotos y repetir manga</button></div></dialog>`;}
    const allowed=!draft.single&&draft.phase==='finals'?new Set(programHeats(event,'finals',draft.stageIndex).flatMap(h=>h.pilotIds)):null;
    const roster=event.roster.filter(p=>!allowed||allowed.has(p.id));
    return `<dialog id="heat-program-dialog" class="program-dialog" aria-labelledby="program-title"><form id="heat-program-form"><div class="program-dialog-heading"><div><h2 id="program-title">${draft.adding?'Añadir manga':draft.single?`Editar manga ${draft.heats[0].number}`:'Editar mangas y orden'}</h2><p class="subtle">${draft.phase==='practice'?'Entrenamientos':draft.phase==='qualifying'?'Mangas de clasificación':'Finales'}</p></div><button id="program-cancel" class="button secondary small" type="button">Cancelar</button></div><p class="event-note">${draft.adding?(event.fixedProgram?'Siguiente manga del programa fijo. Puedes ajustar los puestos antes de guardar.':isGwl(event)?'Se continúa la ronda con los pilotos que todavía no tienen salida, variando grupos y canales. Puedes cambiar la propuesta antes de guardar.':'Se proponen los pilotos con menos mangas asignadas en esta fase. Puedes cambiar la selección antes de guardar.'):draft.single&&draft.phase==='finals'?'Puedes elegir cualquier inscrito del evento para corregir la parrilla. Si está en otra manga pendiente, se intercambian los pilotos. Los resultados disputados se conservan. El orden asigna los canales.':'Elige los pilotos de cada manga. El orden de los puestos asigna los canales; las mangas se vuelan de arriba abajo. Los puestos vacíos se eliminan al guardar, permitiendo grupos incompletos.'}</p><div class="program-heat-list">${draft.heats.map((h,i)=>`<section class="program-heat"><div class="program-heat-heading"><h3>Manga ${h.number??i+1}</h3><div ${draft.single?'hidden':''}><button type="button" class="button secondary small" data-program-index="${i}" data-program-move="-1" ${i===0?'disabled':''}>Mover antes</button><button type="button" class="button secondary small" data-program-index="${i}" data-program-move="1" ${i===draft.heats.length-1?'disabled':''}>Mover después</button></div></div><div class="program-slots">${h.pilotIds.map((id,slot)=>`<label><span>Puesto ${slot+1}</span><small>${channelLabel(event.slots[slot])} · ${event.slots[slot].frequency} MHz</small><select data-program-heat="${i}" data-program-slot="${slot}">${draft.single&&draft.phase==='finals'?'':'<option value="">Sin piloto</option>'}${roster.map(p=>`<option data-user-text value="${esc(p.id)}" ${p.id===id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`).join('')}</div></section>`).join('')}</div><div class="program-dialog-footer"><p id="program-error" class="program-error" role="alert" hidden></p><p class="subtle">${draft.single?'Solo se modifican mangas pendientes.':'Disponible antes de la primera salida de esta fase.'}</p><button class="button primary" type="submit">Guardar programa</button></div></form></dialog>`;
  }
  editProgramButton(event,phase){return canEditProgram(event,phase)?`<button class="button secondary small" data-edit-program="${phase}">Editar mangas y orden</button>`:'';}
  readRules(f){return {name:f.eventName.value.trim(),capacity:Number(f.capacity.value),practiceHeats:Number(f.practiceHeats.value),qualifyingHeats:Number(f.qualifyingHeats.value),lapCount:Number(f.lapCount.value),consecutive:f.consecutive.checked,advance:Number(f.advance.value),finalLaps:Number(f.finalLaps.value),finalists:f.allFinalists.checked?0:Number(f.finalists.value),seeding:f.seeding.value,finalFormat:f.finalFormat.value};}
  ruleFields(rules,rosterCount,locks={}){
    const disabled=key=>(this.busy()||locks[key])?'disabled':'',gwl=rules.finalFormat==='gwl16',fixed=key=>gwl?'disabled':disabled(key),all=!rules.finalists;
    return `<label>Nombre del evento<input name="eventName" value="${esc(rules.name)}" maxlength="80" ${disabled('name')} required></label><label>Formato de finales<select name="finalFormat" ${disabled('qualifying')}><option value="single" ${!gwl?'selected':''}>Eliminación simple</option><option value="gwl16" ${gwl?'selected':''}>Galicia Whoop League · Top 16 con repesca</option></select></label><p class="event-note" data-gwl-rules ${gwl?'':'hidden'}>Valores por defecto GWL: 4 pilotos por manga, 1 vuelta para clasificar y 2 avances. Puedes personalizarlos. Cambiar pilotos por manga o avances adapta el cuadro de repesca; la gran final conserva la ventaja de Winners.</p><p class="event-note" data-gwl-schedule ${gwl?'':'hidden'}>GWL: una salida por piloto en cada ronda, variando grupos y canales. Se conserva el orden de canales configurado para los puestos. Las cantidades indicadas siguen siendo mangas totales; una ronda completa contiene todas las salidas de los inscritos.</p><div class="form-row"><label>Pilotos por manga<select name="capacity" ${disabled('program')}><option value="3" ${rules.capacity===3?'selected':''}>3</option><option value="4" ${rules.capacity===4?'selected':''}>4</option></select></label><label>Vueltas por manga de finales<input name="finalLaps" type="number" min="1" max="100" value="${rules.finalLaps}" ${disabled('finals')} required></label></div><div class="form-row"><label>Mangas de entrenamiento<input name="practiceHeats" type="number" min="0" max="200" value="${rules.practiceHeats}" ${disabled('program')} required></label><label>Mangas de clasificación<input name="qualifyingHeats" type="number" min="1" max="400" value="${rules.qualifyingHeats}" ${disabled('program')} required></label></div><div class="form-row"><label>Vueltas para clasificar<input name="lapCount" type="number" min="1" max="20" value="${rules.lapCount}" ${disabled('qualifying')} required></label><label>Avanzan por eliminatoria<input name="advance" type="number" min="1" max="${rules.capacity-1}" value="${rules.advance}" ${disabled(gwl?'qualifying':'finals')} required></label></div><label class="checkbox-label"><input name="consecutive" type="checkbox" ${rules.consecutive?'checked':''} ${disabled('qualifying')}> Exigir vueltas consecutivas</label><div class="form-row"><label>Pilotos que pasan a finales<input name="finalists" type="number" min="2" max="${Math.max(2,rosterCount)}" value="${rules.finalists||Math.max(2,Math.min(16,rosterCount))}" ${all||gwl?'disabled':disabled('qualifying')} required></label><label>Orden de las primeras eliminatorias<select name="seeding" ${fixed('qualifying')}><option value="columns" ${rules.seeding==='columns'?'selected':''}>Por columnas · 1, 5, 9, 13</option><option value="snake" ${rules.seeding==='snake'?'selected':''}>${gwl?(isCustomGwl({rules})?'Reparto adaptado con repesca':'Según cuadro GWL · A: 1, 16, 8, 9'):'Equilibrado · 1, 8, 9, 16'}</option></select></label></div><label class="checkbox-label"><input type="checkbox" name="allFinalists" ${all?'checked':''} ${fixed('qualifying')}> Todos los pilotos con tiempo válido</label><p class="event-note">Pasan los primeros de la clasificación hasta el máximo indicado. Un empate en el corte se resuelve en Clasificación antes de crear las finales.</p>`;
  }
  setup(){
    const current=this.event(),rules={...DEFAULT_EVENT_RULES,...current?.rules},createForm=`<form id="event-setup" class="panel event-setup"><div class="panel-heading"><div><h2>Organizar un evento</h2><p class="subtle">Se incluye la lista seleccionada en Pilotos y canales, estén activos o no.</p></div><a href="#pilotos" class="text-button">Gestionar inscritos</a></div><div class="form-fields">${this.ruleFields(rules.finalFormat==='gwl16'?{...rules,...GWL_DEFAULTS}:rules,this.getPilots().length)}<p class="event-note">Los entrenamientos no puntúan. Los canales por puesto se toman de Pilotos al crear el programa.</p><button class="button primary" type="submit" ${this.busy()?'disabled':''}>Crear programa con los inscritos</button></div></form>`;
    if(!current)return createForm;const locks=eventConfigLocks(current),display={...rules,practiceHeats:current.practice.length,qualifyingHeats:current.qualifying.length,finalLaps:current.finals.at(-1)?.finalLaps??rules.finalLaps,advance:current.finals.at(-1)?.advance??rules.advance};
    return `<form id="event-settings" class="panel event-setup" data-program-locked="${locks.program}" data-qualifying-locked="${locks.qualifying}" data-finals-locked="${locks.finals}"><div class="panel-heading"><div><h2>Configuración del evento</h2><p class="subtle">Los cambios se guardan en el evento seleccionado.</p></div></div><div class="form-fields">${this.ruleFields(display,current.roster.length,locks)}<p class="event-note" ${locks.program?'':'hidden'}>El reparto inicial queda fijo después de la primera salida. Puedes añadir mangas desde Entrenamientos o Clasificación antes de crear las finales.</p><p class="event-note" ${locks.qualifying?'':'hidden'}>La puntuación y el acceso a finales quedan fijos al crear las finales.</p><p class="event-note" ${locks.finals?'':'hidden'}>Los ajustes de esta fase de finales quedan fijos después de su primera salida.</p><p class="event-note" ${locks.program?'hidden':''}>Cambiar pilotos por manga reorganiza el programa pendiente y conserva las parrillas anteriores en la papelera.</p><button class="button primary" type="submit" ${this.busy()?'disabled':''}>Guardar configuración</button></div></form>${this.fixedProgramPanel(current)}<details class="event-create-another"><summary>Crear otro evento</summary>${createForm}</details>`;
  }

  heatDetails(event,heat){
    if(!heat.result)return '';
    return `<div class="event-lap-detail"><span class="mini-tag">${heat.result.source==='device'?'ESP32-C5':'SIMULACIÓN'}</span>${heat.result.pilots.map(p=>`<div><strong data-user-text>${esc(p.name)}</strong><p>${p.laps.length?p.laps.map((time,i)=>`${i+1}: ${formatTime(time)} s`).join(' · '):'Sin vueltas completas'}</p></div>`).join('')}<p class="subtle">Pasos registrados: ${heat.result.events?.length??0} · Intentos anteriores: ${heat.attempts?.length??0}</p></div>`;
  }
  heatCard(event,heat,finalStage=null,actual=true){
    const order=heatResultOrder(event,heat),people=order.map(row=>event.roster.find(p=>p.id===row.id));
    const channels=order.map(row=>{const recorded=heat.result?.pilots.find(p=>p.id===row.id);return Number.isInteger(recorded?.frequency)?recorded:event.slots[row.seat];});
    const position=['practice','qualifying'].includes(heat.phase)?gwlHeatPosition(event,heat.phase,event[heat.phase].findIndex(h=>h.id===heat.id)):null;
    const locked=heat.phase==='qualifying'&&event.finals.length;
    const stageLocked=finalStage&&finalStage.index!==event.finals.at(-1)?.index;
    const count=actual&&heat.phase==='finals'?advanceCount(event,heat):0;
    const editDisabled=locked||stageLocked||heat.status==='running';
    const deleteDisabled=isGwl(event)&&heat.phase==='finals'||locked||stageLocked||(heat.phase==='qualifying'&&event.qualifying.length<=1)||(heat.phase==='finals'&&(!canEditProgram(event,'finals')||event.finals.at(-1).heats.length<=1))||heat.status==='running';
    return `<article class="event-heat ${actual?'':'ghost-heat'}" data-bracket-node="${esc(heat.id)}"><div class="heat-card-heading"><strong>${heat.gwlCode??`Manga ${heat.number??1}`}${position?`<small class="heat-round-label">${this.language()==='en'?'Round':'Ronda'} ${position.round} · ${this.language()==='en'?'Group':'Grupo'} ${position.group}</small>`:''}</strong><div class="heat-card-controls"><span class="heat-status ${heat.status}">${actual?statuses[heat.status]:heat.pilotIds.every(Boolean)?'Preparada':'Por determinar'}</span>${actual?`<button class="heat-edit" type="button" data-heat-edit="${heat.id}" aria-label="Editar manga ${heat.gwlCode??heat.number??1}" ${editDisabled?'disabled':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-5-5L4 14z"/></svg></button><button class="heat-delete" type="button" data-heat-delete="${heat.id}" aria-label="Eliminar manga ${heat.number??1}" ${deleteDisabled?'disabled':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7"/></svg></button>`:finalStage?.index===event.finals.length&&heat.pilotIds.every(Boolean)?`<button class="heat-edit" type="button" data-preview-stage="${finalStage.index}" data-preview-edit="${heat.number-1}" aria-label="Editar manga ${heat.gwlCode??heat.number}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-5-5L4 14z"/></svg></button>`:''}</div></div><div class="heat-people">${people.map((p,i)=>`<div class="heat-person ${p?'known-pilot ':''}${heat.advancers?.includes(p?.id)?'advanced':''}" data-bracket-pilot="${esc(p?.id??'')}" data-bracket-seat="${order[i].seat}" data-bracket-place="${i+1}" ${isGwl(event)&&p?`style="--route-color:${gwlPilotColor(event,p.id)}"`:''}><span class="heat-slot">${heat.status==='complete'?`${i+1}.º`:heat.phase==='finals'&&p?(event.seedOrder.includes(p.id)?'#'+(event.seedOrder.indexOf(p.id)+1):'—'):i+1}</span><span ${p?'data-user-text':''}>${esc(p?.name??heat.placeholders?.[i]??'Por determinar')}</span>${p?`<small>${channelLabel(channels[i])} · ${channels[i].frequency}</small>`:''}</div>`).join('')}</div>${actual?`<div class="heat-actions">${!locked&&!stageLocked&&heat.status==='pending'?`<button class="text-button" data-heat-load="${heat.id}">Cargar en cronómetro</button>`:''}${heat.result&&heat.status!=='running'?`<button class="text-button" data-heat-review="${heat.id}" aria-label="Revisar señal y vueltas">Señal y vueltas</button>`:''}${heat.result?`<button class="text-button" data-heat-details="${heat.id}" aria-label="Ver tiempos">Tiempos</button>`:''}${heat.result&&!locked&&!stageLocked&&heat.status!=='running'?`<button class="text-button" data-heat-reopen="${heat.id}" aria-label="Repetir manga">Repetir</button>`:''}${heat.status==='interrupted'?`<button class="text-button" data-heat-validate="${heat.id}">Validar resultado guardado</button>`:''}</div>`:finalStage?.ready?`<div class="heat-actions"><button class="text-button" data-preview-stage="${finalStage.index}" data-preview-load="${heat.number-1}">Cargar en cronómetro</button></div>`:''}${this.details===heat.id?this.heatDetails(event,heat):''}${actual&&heat.phase==='finals'&&heat.status==='complete'&&heat.pilotIds.length>1&&!stageLocked?this.advancementControls(event,heat,people,count):''}</article>`;
  }
  advancementControls(event,heat,people,count,editing=false){
    if(isGwl(event)){
      if(!editing)return heat.officialOrder?'':`<p class="event-note">${heat.advancementReason==='tie'?'Empate de llegada: confirma el orden con el lápiz.':'Revisa el orden de llegada con el lápiz.'}</p>`;
      const ids=heat.officialOrder??heatResultOrder(event,heat).map(r=>r.id);
      return `<fieldset class="heat-advance"><legend>Orden oficial de llegada</legend>${ids.map((id,i)=>`<label>${i+1}.º<select data-gwl-place>${people.map(p=>`<option value="${esc(p.id)}" data-user-text ${p.id===id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`).join('')}<button class="button secondary small" data-gwl-confirm="${heat.id}">Confirmar orden</button>${heat.orderMode==='manual'?`<button class="text-button" data-auto-heat="${heat.id}">Usar resultado automático</button>`:''}</fieldset>`;
    }
    const ready=heat.advancers?.length===count;
    const editor=`<fieldset class="heat-advance"><legend>Confirmar clasificados · ${count}</legend>${people.map(p=>`<label class="checkbox-label"><input type="checkbox" data-advance-heat="${heat.id}" value="${p.id}" ${heat.advancers?.includes(p.id)?'checked':''}><span data-user-text>${esc(p.name)}</span></label>`).join('')}<button class="button secondary small" data-confirm-heat="${heat.id}">Confirmar avance</button>${heat.advancementMode==='manual'?`<button class="text-button" data-auto-heat="${heat.id}">Usar resultado automático</button>`:''}</fieldset>`;
    if(editing)return editor;
    if(ready)return '';
    const note=heat.advancementReason==='tie'?'Empate en el corte: elige quién avanza.':'No hay suficientes pilotos con las vueltas necesarias. Revisa los clasificados.';
    return `<div class="heat-advancement-status"><p>${note}</p></div>`;
  }
  heats(event,phase){
    const heats=event[phase],pages=phaseRoundPages(event,phase),count=pages.length;
    this.page=Math.max(0,Math.min(this.page,count-1));
    const selected=pages[this.page],en=this.language()==='en',roundWord=en?'Round':'Ronda',roundsWord=en?'Rounds':'Rondas',groups=n=>en?(n===1?'group':'groups'):(n===1?'grupo':'grupos');
    const range=page=>page.length===1?String(page[0].round):`${page[0].round}–${page.at(-1).round}`;
    const pager=position=>count>1?`<div class="event-pagination" data-round-pagination="${position}"><button class="button secondary small" data-event-page="-1" aria-label="Página anterior" ${this.page<=0?'disabled':''}>Anterior</button><label class="heat-round-picker"><span>${roundsWord}</span><select id="heat-round-select-${position}" data-heat-round-select aria-label="Seleccionar rondas">${pages.map((page,i)=>`<option value="${i}" ${i===this.page?'selected':''}>${range(page)}</option>`).join('')}</select></label><span>${this.page+1} / ${count}</span><button class="button secondary small" data-event-page="1" aria-label="Página siguiente" ${this.page>=count-1?'disabled':''}>Siguiente</button></div>`:'';
    const content=selected?selected.map(round=>`<section class="event-round-group" data-heat-round="${round.round}" aria-labelledby="round-title-${phase}-${round.round}"><header class="event-round-heading"><h3 id="round-title-${phase}-${round.round}">${roundWord} ${round.round}</h3><span>${round.heats.length} ${groups(round.heats.length)} · ${round.heats.filter(h=>h.status==='complete').length} / ${round.heats.length} ${en?'completed':'completadas'}</span></header><div class="event-heat-grid">${round.heats.map(h=>this.heatCard(event,h)).join('')}</div></section>`).join(''):'<p class="subtle">No hay mangas de entrenamiento programadas.</p>';
    return `<div class="event-section-heading"><div><h2>${phase==='practice'?'Entrenamientos':'Mangas de clasificación'}</h2><p class="subtle">${heats.filter(h=>h.status==='complete').length} / ${heats.length} completadas</p></div><div class="event-heat-tools">${this.editProgramButton(event,phase)}<button class="button secondary small" data-add-heat="${phase}" ${this.busy()||!canAddFixedHeat(event,phase)||phase==='qualifying'&&event.finals.length||heats.length>=(phase==='practice'?200:400)?'disabled':''}>+ Añadir manga</button>${pager('top')}</div></div>${content}${count>1?`<div class="event-round-footer">${pager('bottom')}</div>`:''}`;
  }
  ranking(event){
    const ranking=qualifyingRanking(event),selection=finalistSelection(event),selected=new Set(selection.selected.map(p=>p.id));
    return `<section class="panel event-ranking"><div class="panel-heading"><div><h2>Clasificación general</h2><p class="subtle">Mejor suma por manga · ${event.rules.lapCount} vueltas${event.rules.consecutive?' consecutivas':''}</p></div><button class="button secondary small" id="event-csv">Exportar tiempos CSV</button></div><div class="table-scroll"><table><thead><tr><th>POS.</th><th>PILOTO</th><th>TIEMPO</th><th>MEJOR VUELTA</th><th>MANGAS</th><th>FINALES</th><th>DESEMPATE</th></tr></thead><tbody>${ranking.map(r=>`<tr><td>${r.score===null?'—':r.position}</td><td data-user-text>${esc(r.name)}</td><td class="best">${formatTime(r.score)}</td><td>${formatTime(r.bestLap)}</td><td>${r.completed}</td><td>${selection.unresolvedTie&&JSON.stringify(r.scores)===JSON.stringify(selection.selected.at(-1)?.scores)?'En empate':selected.has(r.id)?'Dentro':r.score===null?'Sin tiempo':'Fuera'}</td><td>${r.tied?`<span class="event-tie">Empate</span>${!event.finals.length?`<button class="tie-button" data-tie-move="-1" data-pilot="${r.id}" aria-label="Subir en el empate">↑</button><button class="tie-button" data-tie-move="1" data-pilot="${r.id}" aria-label="Bajar en el empate">↓</button>`:''}`:'—'}</td></tr>`).join('')}</tbody></table></div><p class="panel-foot">Desempate por siguientes mejores mangas. Un empate exacto permite ordenar la parrilla manualmente antes de crear las finales.</p></section>${this.heats(event,'qualifying')}`;
  }
  bracket(event){
    if(isGwl(event))return this.gwlBracket(event);
    const stages=bracketPreview(event);
    const champion=event.roster.find(p=>p.id===event.champion),selection=finalistSelection(event);
    return `<div class="event-section-heading"><div><h2>Cuadro de eliminatorias</h2><p class="subtle">Los entrenamientos no afectan a este cuadro.</p></div><div class="event-heat-tools">${event.finals.length?this.editProgramButton(event,'finals'):''}${!event.finals.length?`<button class="button primary" id="event-create-finals" ${selection.unresolvedTie?'disabled':''}>Crear cruces desde clasificación</button>`:''}</div></div>${champion?`<div class="event-champion"><span>GANADOR DEL EVENTO</span><strong data-user-text>${esc(champion.name)}</strong></div>`:''}<p class="event-note" ${!event.finals.length&&selection.unresolvedTie?'':'hidden'}>Hay empate en el corte de acceso a finales. Ordena ese empate en Clasificación.</p><p class="event-note">Los primeros avanzan automáticamente al terminar la manga. Solo necesitas intervenir ante empates, tiempos insuficientes o incidencias. En la última final gana el primero en completar las vueltas.</p>${this.zoomControls()}<div class="bracket-scroll"><div class="bracket-arena" style="zoom:${this.bracketZoom}"><svg class="bracket-lines" aria-hidden="true"></svg>${stages.map(stage=>`<section class="bracket-stage"><h3>${finalRoundName(stage)}</h3><div class="bracket-stage-heats">${stage.heats.map((h,i)=>this.heatCard(event,{...h,number:h.number??i+1},stage,stage.actual)).join('')}</div></section>`).join('')}</div></div>`;
  }
  gwlBracket(event){
    const stages=bracketPreview(event),summary=gwlFinalSummary(event),ranking=qualifyingRanking(event),standings=gwlStandings(event,ranking),champion=event.roster.find(p=>p.id===event.champion),selection=finalistSelection(event);
    const laneNames={groups:'Bloques',winners:'Winners',losers:'Repesca · Losers',final:'Gran final'};
    return `<div class="event-section-heading"><div><h2>Galicia Whoop League · Top 16</h2><p class="subtle">${isCustomGwl(event)?'Repesca personalizada':'Cuadro con repesca'}</p></div>${!event.finals.length?`<button class="button primary" id="event-create-finals" ${selection.unresolvedTie?'disabled':''}>Crear cruces desde clasificación</button>`:''}</div>${champion?`<div class="event-champion"><span>GANADOR DEL EVENTO</span><strong data-user-text>${esc(champion.name)}</strong></div>`:''}<p class="event-note">${isCustomGwl(event)?'El número de avances se aplica a cada manga; en grupos incompletos queda limitado para que siempre haya eliminación. Los descartados de Winners pasan a repesca.':'Los dos primeros de cada manga avanzan. En Winners, tercero y cuarto bajan a repesca. En Losers, quedan eliminados.'}</p><div class="gwl-final-summary"><strong>Gran final</strong><span>Winners: 1 victoria · Losers: 2 victorias · Máximo 3 mangas</span>${Object.entries(summary.origins).map(([id,origin])=>`<span data-user-text>${esc(event.roster.find(p=>p.id===id)?.name)} · ${origin==='winners'?'Winners':'Losers'} · ${summary.wins[id]??0} ${this.language()==='en'?'wins':'victorias'} · ${summary.points[id]??0} pts</span>`).join('')}</div>${selection.unresolvedTie&&!event.finals.length?'<p class="event-note">Hay empate en el corte de acceso a finales. Ordena ese empate en Clasificación.</p>':''}<div class="gwl-route-legend"><span class="route-pending">Ruta pendiente</span><span class="route-confirmed">Piloto confirmado</span></div>${this.zoomControls()}<div class="bracket-scroll"><div class="bracket-arena gwl-arena" style="zoom:${this.bracketZoom}"><svg class="bracket-lines" aria-hidden="true"></svg>${stages.map(stage=>`<section class="bracket-stage"><h3>${esc(stage.name)}</h3><div class="gwl-stage-heats">${['groups','winners','losers','final'].filter(lane=>stage.heats.some(h=>h.lane===lane)).map(lane=>`<div class="gwl-lane ${lane}"><h4>${laneNames[lane]}</h4>${stage.heats.filter(h=>h.lane===lane).map(h=>this.heatCard(event,h,stage,stage.actual)).join('')}</div>`).join('')}</div></section>`).join('')}</div></div>${standings.length?`<section class="panel event-ranking"><div class="panel-heading"><h2>Resultado GWL y puntos de liga</h2></div><div class="table-scroll"><table><thead><tr><th>POS.</th><th>PILOTO</th><th>RONDA</th><th>PUNTOS FINAL</th><th>PUNTOS LIGA</th></tr></thead><tbody>${standings.map(r=>`<tr><td>${r.position}</td><td data-user-text>${esc(event.roster.find(p=>p.id===r.id)?.name)}</td><td>${r.round}</td><td>${r.finalPoints??'—'}</td><td class="best">${r.points}</td></tr>`).join('')}</tbody></table></div></section>`:''}`;
  }
  trashView(event){
    const records=event.deletedHeats??[];if(!records.length)return '';
    return `<details class="event-trash panel"><summary>Mangas en la papelera · ${records.length}</summary><p class="event-note">Se conservan los pilotos, vueltas e intentos. Restaurar devuelve la manga al programa. En finales solo se puede modificar la fase actual antes de su primera salida.</p>${records.map(r=>`<div class="trash-heat"><div><strong>Manga ${r.heat.number}</strong><span>${r.phase==='practice'?'Entrenamientos':r.phase==='qualifying'?'Mangas de clasificación':'Finales'}</span><p data-user-text>${r.heat.pilotIds.map(id=>esc(event.roster.find(p=>p.id===id)?.name??id)).join(' · ')}</p></div><button class="button secondary small" data-heat-restore="${r.heat.id}" ${(r.phase==='qualifying'&&event.finals.length)||(r.phase==='finals'&&!canEditProgram(event,'finals',r.stageIndex))?'disabled':''}>Restaurar manga</button></div>`).join('')}</details>`;
  }
  render(){
    this.stopMapPan();
    const store=this.getStore(),event=this.event();
    const rosterCount=event?.roster.length??this.getPilots().length;
    this.root.innerHTML=`<div class="event-top"><div class="event-summary"><span class="mini-tag">ORGANIZACIÓN DE CARRERA</span><p>${rosterCount} inscritos</p></div><label>Evento guardado<select id="event-select">${store.events.map(e=>`<option data-user-text value="${e.id}" ${event?.id===e.id?'selected':''}>${esc(e.rules.name)}</option>`).join('')||'<option>Sin eventos</option>'}</select></label><span id="event-save-state" class="event-save-state">Guardado automático por paso</span>${event?'<button class="button secondary small" id="event-export">Exportar evento JSON</button>':''}</div><div class="event-tabs">${[['setup','Configuración'],['practice','Entrenamientos'],['qualifying','Clasificación'],['finals','Finales']].map(([tab,label])=>`<button class="${this.tab===tab?'active':''}" data-event-tab="${tab}" ${tab!=='setup'&&!event?'disabled':''}>${label}</button>`).join('')}</div>${this.tab==='setup'||!event?this.setup():this.tab==='practice'?this.heats(event,'practice'):this.tab==='qualifying'?this.ranking(event):this.bracket(event)}${event?this.trashView(event)+this.programEditor(event):''}`;
    localize(this.root,this.language());
    const dialog=this.root.querySelector('#heat-program-dialog');if(dialog){dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();this.programDraft=null;this.render();});}
    requestAnimationFrame(()=>this.drawConnections());
  }
  drawConnections(){
    const arena=this.root.querySelector('.bracket-arena');if(!arena||this.root.hidden)return;
    const svg=arena.querySelector('svg'),actual=arena.getBoundingClientRect(),scale=this.bracketZoom,bounds={left:actual.left/scale,top:actual.top/scale},columns=[...arena.querySelectorAll('.bracket-stage')];
    const rect=node=>{const r=node.getBoundingClientRect();return {left:r.left/scale,right:r.right/scale,top:r.top/scale,bottom:r.bottom/scale,height:r.height/scale};};
    svg.setAttribute('width',arena.scrollWidth);svg.setAttribute('height',arena.scrollHeight);
    const event=this.event(),stages=bracketPreview(event),paths=[];
    if(isGwl(event)){
      const nodes=new Map([...arena.querySelectorAll('[data-bracket-node]')].map(n=>[n.dataset.bracketNode,n]));
      const routes=gwlConnections(event,stages),tracks=new Map();
      const obstacles=[...arena.querySelectorAll('[data-bracket-node],.bracket-stage h3,.gwl-lane h4')].map(node=>{const r=rect(node);return {id:node.dataset.bracketNode,left:r.left-bounds.left,right:r.right-bounds.left,top:r.top-bounds.top,bottom:r.bottom-bounds.top};});
      for(const route of routes){
        const source=nodes.get(route.from),target=nodes.get(route.to);if(!source||!target)continue;
        const sourceRows=[...source.querySelectorAll('[data-bracket-seat]')],targetRows=[...target.querySelectorAll('[data-bracket-seat]')];
        const fromRow=route.pilotId?sourceRows.find(r=>r.dataset.bracketPilot===route.pilotId):route.fromSeat!==undefined?sourceRows.find(r=>Number(r.dataset.bracketSeat)===route.fromSeat):sourceRows.find(r=>Number(r.dataset.bracketPlace)===route.fromPlace);
        const toRow=targetRows.find(r=>Number(r.dataset.bracketSeat)===route.toSeat);if(!fromRow||!toRow)continue;
        const from=rect(fromRow),to=rect(toRow),fromCard=rect(source),toCard=rect(target);
        const x1=fromCard.right-bounds.left,y1=from.top+from.height/2-bounds.top,x2=toCard.left-bounds.left,y2=to.top+to.height/2-bounds.top;
        const key=route.fromStage,track=tracks.get(key)??0;tracks.set(key,track+1);
        const long=route.toStage-route.fromStage>1,d=gwlRoutePath({x1,y1,x2,y2,track,long,gap:170,obstacles:obstacles.filter(r=>r.id!==route.from&&r.id!==route.to)});
        const name=event.roster.find(p=>p.id===route.pilotId)?.name,label=route.confirmed?'Piloto confirmado':'Ruta pendiente';
        paths.push(`<g class="gwl-route ${route.confirmed?'confirmed':'pending'}" style="--route-color:${route.color}" data-route-pilot="${esc(route.pilotId??'')}" data-route-from="${esc(route.from)}" data-route-to="${esc(route.to)}" data-route-from-seat="${fromRow.dataset.bracketSeat}" data-route-to-seat="${toRow.dataset.bracketSeat}"><title>${esc(name??`${route.fromPlace}.º ${route.fromCode}`)} · ${route.fromCode} → ${route.toCode} · ${this.language()==='en'?(route.confirmed?'Confirmed pilot':'Pending route'):label}</title><path class="gwl-link" d="${d}"/><path class="gwl-route-hit" d="${d}"/><circle cx="${x1}" cy="${y1}" r="3"/><circle cx="${x2}" cy="${y2}" r="3"/></g>`);
      }
      svg.innerHTML=paths.join('');return;
    }
    columns.slice(0,-1).forEach((column,index)=>{
      const sources=[...column.querySelectorAll('[data-bracket-node]')],targets=[...columns[index+1].querySelectorAll('[data-bracket-node]')];
      sources.forEach((source,i)=>{
        const from=rect(source),heat=stages[index].heats[i];
        let targetIndices=[];
        if(stages[index+1].actual)stages[index+1].heats.forEach((target,j)=>{if(heat.advancers?.some(id=>target.pilotIds.includes(id)))targetIndices.push(j);});
        else stages[index+1].heats.forEach((target,j)=>{if(target.sourceHeatIds?.includes(heat.id))targetIndices.push(j);});
        for(const j of targetIndices){const to=rect(targets[j]),x1=from.right-bounds.left,y1=from.top+from.height/2-bounds.top,x2=to.left-bounds.left,y2=to.top+to.height/2-bounds.top,mid=(x1+x2)/2;paths.push(`<path d="${roundedRoutePath([[x1,y1],[mid,y1],[mid,y2],[x2,y2]])}"/>`);}
      });
    });
    svg.innerHTML=paths.join('');
  }
}

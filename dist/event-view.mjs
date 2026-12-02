import { DEFAULT_EVENT_RULES,createEvent,qualifyingRanking,findHeat,reopenHeat,createFinals,confirmAdvancers,nextFinalStage,advanceCount,bracketPreview,moveTiedPilot,programHeats,canEditProgram,updateHeatProgram,deleteHeat,restoreHeat,syncAutomaticAdvancers,useAutomaticAdvancers,setFinalLapTarget } from './event.mjs?v=20261202-lap-finals';
import { formatTime,csvCell } from './race.mjs?v=20261202-lap-finals';
import { channelLabel } from './bands.mjs?v=20261202-lap-finals';
import { localize } from './i18n.mjs?v=20261202-lap-finals';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statuses={pending:'Pendiente',running:'En pista',complete:'Completada',interrupted:'Interrumpida'};

export class EventView {
  constructor(options){
    Object.assign(this,options);this.tab=this.event()?'finals':'setup';this.page=0;this.details=null;this.programDraft=null;
    this.root.addEventListener('click',event=>this.click(event));
    this.root.addEventListener('submit',event=>this.submit(event));
    this.root.addEventListener('change',event=>{
      if(event.target.matches('[data-program-slot]')&&this.programDraft){
        this.programDraft.heats[Number(event.target.dataset.programHeat)].pilotIds[Number(event.target.dataset.programSlot)]=event.target.value;
      }
      if(event.target.id==='event-select'){
        if(this.busy()){this.notify('Termina la sesión antes de cambiar de evento.');return;}
        this.getStore().activeId=event.target.value;this.tab='qualifying';this.page=0;this.changed();this.render();
      }
    });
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
        updateHeatProgram(selected,draft.phase,draft.heats,draft.stageIndex);
        this.programDraft=null;this.onProgramChange?.(selected);this.changed();this.render();this.notify('Programa guardado. Los puestos determinan el canal de cada piloto.');
      }catch(error){const box=this.root.querySelector('#program-error');if(box){box.hidden=false;box.textContent=error.message;localize(box,this.language());}else this.notify(error.message);}
      return;
    }
    if(event.target.id==='event-final-settings'){
      event.preventDefault();try{if(this.busy())throw new Error('Termina la sesión antes de cambiar de evento.');setFinalLapTarget(this.event(),Number(event.target.elements.finalLaps.value));this.onProgramChange?.(this.event());this.changed();this.render();this.notify('Configuración de finales guardada.');}catch(error){this.notify(error.message);}return;
    }
    if(event.target.id!=='event-setup')return;event.preventDefault();
    if(this.busy()){this.notify('Termina la sesión antes de cambiar de evento.');return;}
    const f=event.target.elements;
    try{
      const rules={name:f.eventName.value.trim(),capacity:Number(f.capacity.value),practiceHeats:Number(f.practiceHeats.value),qualifyingHeats:Number(f.qualifyingHeats.value),lapCount:Number(f.lapCount.value),consecutive:f.consecutive.checked,advance:Number(f.advance.value),finalLaps:Number(f.finalLaps.value),seeding:f.seeding.value};
      const created=createEvent(rules,this.getPilots(),this.getSlots(rules.capacity),crypto.randomUUID());
      this.getStore().events.push(created);this.getStore().activeId=created.id;this.tab=created.practice.length?'practice':'qualifying';this.page=0;this.changed();this.render();
    }catch(error){this.notify(error.message);}
  }
  click(event){
    const button=event.target.closest('button');if(!button)return;
    const data=button.dataset,selected=this.event();
    try{
      if(data.eventTab){this.tab=data.eventTab;this.page=0;this.render();return;}
      if(data.eventPage){this.page+=Number(data.eventPage);this.render();return;}
      if(button.id==='event-export'&&selected){this.download(JSON.stringify({schema:1,source:'simulation',event:selected},null,2),'laptimer-evento.json','application/json');return;}
      if(button.id==='event-csv'&&selected){
        const rows=[['SIMULATION','Pilot','Heat','Lap','Seconds']];
        for(const h of selected.qualifying)for(const p of h.result?.pilots??[])p.laps.forEach((time,i)=>rows.push(['SIMULATION',p.name,h.number,i+1,(time/1000).toFixed(3)]));
        this.download('\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n'),'laptimer-clasificacion.csv','text/csv;charset=utf-8');return;
      }
      if(!selected)return;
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
      if(data.autoHeat){useAutomaticAdvancers(selected,data.autoHeat);this.changed();this.render();return;}
      if(data.confirmHeat){
        const ids=[...this.root.querySelectorAll('input[data-advance-heat]')].filter(input=>input.dataset.advanceHeat===data.confirmHeat&&input.checked).map(input=>input.value);
        confirmAdvancers(selected,data.confirmHeat,ids);this.changed();this.render();
      }
    }catch(error){this.notify(error.message);}
  }
  programEditor(event){
    const draft=this.programDraft;if(!draft)return '';
    const allowed=draft.phase==='finals'?new Set(programHeats(event,'finals',draft.stageIndex).flatMap(h=>h.pilotIds)):null;
    const roster=event.roster.filter(p=>!allowed||allowed.has(p.id));
    return `<dialog id="heat-program-dialog" class="program-dialog" aria-labelledby="program-title"><form id="heat-program-form"><div class="program-dialog-heading"><div><h2 id="program-title">Editar mangas y orden</h2><p class="subtle">${draft.phase==='practice'?'Entrenamientos':draft.phase==='qualifying'?'Mangas de clasificación':'Finales'}</p></div><button id="program-cancel" class="button secondary small" type="button">Cancelar</button></div><p class="event-note">Elige los pilotos de cada manga. El orden de los puestos asigna los canales; las mangas se vuelan de arriba abajo. Los puestos vacíos se eliminan al guardar, permitiendo grupos incompletos.</p><div class="program-heat-list">${draft.heats.map((h,i)=>`<section class="program-heat"><div class="program-heat-heading"><h3>Manga ${i+1}</h3><div><button type="button" class="button secondary small" data-program-index="${i}" data-program-move="-1" ${i===0?'disabled':''}>Mover antes</button><button type="button" class="button secondary small" data-program-index="${i}" data-program-move="1" ${i===draft.heats.length-1?'disabled':''}>Mover después</button></div></div><div class="program-slots">${h.pilotIds.map((id,slot)=>`<label><span>Puesto ${slot+1}</span><small>${channelLabel(event.slots[slot])} · ${event.slots[slot].frequency} MHz</small><select data-program-heat="${i}" data-program-slot="${slot}"><option value="">Sin piloto</option>${roster.map(p=>`<option data-user-text value="${esc(p.id)}" ${p.id===id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`).join('')}</div></section>`).join('')}</div><div class="program-dialog-footer"><p id="program-error" class="program-error" role="alert" hidden></p><p class="subtle">Disponible antes de la primera salida de esta fase.</p><button class="button primary" type="submit">Guardar programa</button></div></form></dialog>`;
  }
  editProgramButton(event,phase){return canEditProgram(event,phase)?`<button class="button secondary small" data-edit-program="${phase}">Editar mangas y orden</button>`:'';}
  setup(){
    const rules={...DEFAULT_EVENT_RULES,...this.event()?.rules};
    const createForm=`<form id="event-setup" class="panel event-setup"><div class="panel-heading"><div><h2>Organizar un evento</h2><p class="subtle">Se incluyen todos los pilotos de la sección Pilotos, estén activos o no.</p></div><a href="#pilotos" class="text-button">Gestionar inscritos</a></div><div class="form-fields"><label>Nombre del evento<input name="eventName" value="${esc(rules.name)}" maxlength="80" required></label><div class="form-row"><label>Pilotos por manga<select name="capacity"><option value="3" ${rules.capacity===3?'selected':''}>3</option><option value="4" ${rules.capacity===4?'selected':''}>4</option></select></label><label>Vueltas por manga de finales<input name="finalLaps" type="number" min="1" max="100" value="${rules.finalLaps??3}" required></label></div><div class="form-row"><label>Avanzan por eliminatoria<input name="advance" type="number" min="1" max="3" value="${rules.advance}" required></label></div><div class="form-row"><label>Mangas de entrenamiento<input name="practiceHeats" type="number" min="0" max="200" value="${rules.practiceHeats}" required></label><label>Mangas de clasificación<input name="qualifyingHeats" type="number" min="1" max="400" value="${rules.qualifyingHeats}" required></label></div><div class="form-row"><label>Vueltas para clasificar<input name="lapCount" type="number" min="1" max="20" value="${rules.lapCount}" required></label><label>Orden de las primeras eliminatorias<select name="seeding"><option value="columns" ${rules.seeding==='columns'?'selected':''}>Por columnas · 1, 5, 9, 13</option><option value="snake" ${rules.seeding==='snake'?'selected':''}>Equilibrado · 1, 8, 9, 16</option></select></label></div><label class="checkbox-label"><input name="consecutive" type="checkbox" ${rules.consecutive?'checked':''}> Exigir vueltas consecutivas</label><p class="event-note">Se toma el mejor resultado de una manga: suma de las mejores N vueltas, consecutivas si se exige. Los entrenamientos no puntúan. Las mangas se reparten por el orden de inscripción, equilibrando los grupos.</p><p class="event-note">Los canales por puesto se toman de Pilotos al crear el programa. Una manga puede tener menos pilotos. Los eventos anteriores se conservan.</p><button class="button primary" type="submit">Crear programa con los inscritos</button></div></form>`;
    const current=this.event();if(!current)return createForm;
    const editable=!this.busy()&&(!current.finals.length||canEditProgram(current,'finals'));
    return `<form id="event-final-settings" class="panel event-setup"><div class="panel-heading"><div><h2>Configuración de finales</h2><p class="subtle" data-user-text>${esc(current.rules.name)}</p></div></div><div class="form-fields"><label>Vueltas por manga de finales<input name="finalLaps" type="number" min="1" max="100" value="${current.finals.at(-1)?.finalLaps??current.rules.finalLaps??3}" ${editable?'':'disabled'} required></label><p class="event-note">Salida conjunta. Cada piloto termina al completar las vueltas y queda ordenado por su llegada. La manga se cierra cuando todos terminan; puedes terminarla antes si hay abandonos.</p><p class="event-note" ${editable?'hidden':''}>Las vueltas solo se pueden cambiar antes de iniciar la fase de finales.</p><button class="button primary" type="submit" ${editable?'':'disabled'}>Guardar configuración de finales</button></div></form><details class="event-create-another"><summary>Crear otro evento</summary>${createForm}</details>`;

  }
  heatDetails(event,heat){
    if(!heat.result)return '';
    return `<div class="event-lap-detail"><span class="mini-tag">SIMULACIÓN</span>${heat.result.pilots.map(p=>`<div><strong data-user-text>${esc(p.name)}</strong><p>${p.laps.length?p.laps.map((time,i)=>`${i+1}: ${formatTime(time)} s`).join(' · '):'Sin vueltas completas'}</p></div>`).join('')}<p class="subtle">Pasos registrados: ${heat.result.events?.length??0} · Intentos anteriores: ${heat.attempts?.length??0}</p></div>`;
  }
  heatCard(event,heat,finalStage=null,actual=true){
    const people=heat.pilotIds.map(id=>event.roster.find(p=>p.id===id));
    const locked=heat.phase==='qualifying'&&event.finals.length;
    const stageLocked=finalStage&&finalStage.index!==event.finals.at(-1)?.index;
    const count=actual&&heat.phase==='finals'?advanceCount(event,heat):0;
    const deleteDisabled=locked||stageLocked||(heat.phase==='qualifying'&&event.qualifying.length<=1)||(heat.phase==='finals'&&(!canEditProgram(event,'finals')||event.finals.at(-1).heats.length<=1))||heat.status==='running';
    return `<article class="event-heat ${actual?'':'ghost-heat'}" data-bracket-node="${esc(heat.id)}"><div class="heat-card-heading"><strong>Manga ${heat.number??1}</strong><div class="heat-card-controls"><span class="heat-status ${heat.status}">${actual?statuses[heat.status]:'Por determinar'}</span>${actual?`<button class="heat-delete" type="button" data-heat-delete="${heat.id}" aria-label="Eliminar manga ${heat.number??1}" ${deleteDisabled?'disabled':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7"/></svg></button>`:''}</div></div><div class="heat-people">${people.map((p,i)=>`<div class="heat-person ${heat.advancers?.includes(p?.id)?'advanced':''}"><span class="heat-slot">${heat.phase==='finals'&&p?'#'+(event.seedOrder.indexOf(p.id)+1):i+1}</span><span ${p?'data-user-text':''}>${esc(p?.name??heat.placeholders?.[i]??'Por determinar')}</span>${p?`<small>${channelLabel(event.slots[i])} · ${event.slots[i].frequency}</small>`:''}</div>`).join('')}</div>${actual?`<div class="heat-actions">${!locked&&!stageLocked&&heat.status==='pending'?`<button class="text-button" data-heat-load="${heat.id}">Cargar en cronómetro</button>`:''}${heat.result&&heat.status!=='running'?`<button class="text-button" data-heat-review="${heat.id}">Revisar señal y vueltas</button>`:''}${heat.result?`<button class="text-button" data-heat-details="${heat.id}">Ver tiempos</button>`:''}${heat.result&&!locked&&!stageLocked&&heat.status!=='running'?`<button class="text-button" data-heat-reopen="${heat.id}">Repetir manga</button>`:''}${heat.status==='interrupted'?`<button class="text-button" data-heat-validate="${heat.id}">Validar resultado guardado</button>`:''}</div>`:''}${this.details===heat.id?this.heatDetails(event,heat):''}${actual&&heat.phase==='finals'&&heat.status==='complete'&&heat.pilotIds.length>1&&!stageLocked?this.advancementControls(event,heat,people,count):''}</article>`;
  }
  advancementControls(event,heat,people,count){
    const ready=heat.advancers?.length===count;
    const editor=`<fieldset class="heat-advance"><legend>Confirmar clasificados · ${count}</legend>${people.map(p=>`<label class="checkbox-label"><input type="checkbox" data-advance-heat="${heat.id}" value="${p.id}" ${heat.advancers?.includes(p.id)?'checked':''}><span data-user-text>${esc(p.name)}</span></label>`).join('')}<button class="button secondary small" data-confirm-heat="${heat.id}">Confirmar avance</button>${heat.advancementMode==='manual'?`<button class="text-button" data-auto-heat="${heat.id}">Usar resultado automático</button>`:''}</fieldset>`;
    const note=heat.advancementMode==='automatic'?'Clasificados automáticamente':heat.advancementMode==='manual'?'Selección manual guardada':heat.advancementReason==='tie'?'Empate en el corte: elige quién avanza.':'No hay suficientes pilotos con las vueltas necesarias. Revisa los clasificados.';
    return `<div class="heat-advancement-status"><p>${note}</p>${ready?`<details><summary>Cambiar clasificados</summary>${editor}</details>`:editor}</div>`;
  }
  heats(event,phase){
    const heats=phase==='practice'?event.practice:event.qualifying;
    const count=Math.ceil(heats.length/10);this.page=Math.max(0,Math.min(this.page,count-1));
    return `<div class="event-section-heading"><div><h2>${phase==='practice'?'Entrenamientos':'Mangas de clasificación'}</h2><p class="subtle">${heats.filter(h=>h.status==='complete').length} / ${heats.length} completadas</p></div><div class="event-heat-tools">${this.editProgramButton(event,phase)}${count>1?`<div class="event-pagination"><button class="button secondary small" data-event-page="-1" ${this.page<=0?'disabled':''}>Anterior</button><span>${this.page+1} / ${count}</span><button class="button secondary small" data-event-page="1" ${this.page>=count-1?'disabled':''}>Siguiente</button></div>`:''}</div></div><div class="event-heat-grid">${heats.slice(this.page*10,this.page*10+10).map(h=>this.heatCard(event,h)).join('')||'<p class="subtle">No hay mangas de entrenamiento programadas.</p>'}</div>`;
  }
  ranking(event){
    const ranking=qualifyingRanking(event);
    return `<section class="panel event-ranking"><div class="panel-heading"><div><h2>Clasificación general</h2><p class="subtle">Mejor suma por manga · ${event.rules.lapCount} vueltas${event.rules.consecutive?' consecutivas':''}</p></div><button class="button secondary small" id="event-csv">Exportar tiempos CSV</button></div><div class="table-scroll"><table><thead><tr><th>POS.</th><th>PILOTO</th><th>TIEMPO</th><th>MEJOR VUELTA</th><th>MANGAS</th><th>DESEMPATE</th></tr></thead><tbody>${ranking.map(r=>`<tr><td>${r.score===null?'—':r.position}</td><td data-user-text>${esc(r.name)}</td><td class="best">${formatTime(r.score)}</td><td>${formatTime(r.bestLap)}</td><td>${r.completed}</td><td>${r.tied?`<span class="event-tie">Empate</span>${!event.finals.length?`<button class="tie-button" data-tie-move="-1" data-pilot="${r.id}" aria-label="Subir en el empate">↑</button><button class="tie-button" data-tie-move="1" data-pilot="${r.id}" aria-label="Bajar en el empate">↓</button>`:''}`:'—'}</td></tr>`).join('')}</tbody></table></div><p class="panel-foot">Desempate por siguientes mejores mangas. Un empate exacto permite ordenar la parrilla manualmente antes de crear las finales.</p></section>${this.heats(event,'qualifying')}`;
  }
  bracket(event){
    const stages=bracketPreview(event);
    const champion=event.roster.find(p=>p.id===event.champion);
    return `<div class="event-section-heading"><div><h2>Cuadro de eliminatorias</h2><p class="subtle">Los entrenamientos no afectan a este cuadro.</p></div><div class="event-heat-tools">${event.finals.length?this.editProgramButton(event,'finals'):''}${!event.finals.length?`<button class="button primary" id="event-create-finals">Crear cruces desde clasificación</button>`:event.finals.at(-1).heats.length>1?'<button class="button primary" id="event-next-stage">Crear siguiente fase</button>':''}</div></div>${champion?`<div class="event-champion"><span>GANADOR DEL EVENTO</span><strong data-user-text>${esc(champion.name)}</strong></div>`:''}<p class="event-note">Los primeros avanzan automáticamente al terminar la manga. Solo necesitas intervenir ante empates, tiempos insuficientes o incidencias. En la última final gana el primero en completar las vueltas.</p><div class="bracket-scroll"><div class="bracket-arena"><svg class="bracket-lines" aria-hidden="true"></svg>${stages.map(stage=>`<section class="bracket-stage"><h3>${stage.heats.length===1?'Final':stage.heats.length===2?'Semifinales':stage.heats.length===4?'Cuartos de final':`Eliminatoria ${stage.index+1}`}</h3><div class="bracket-stage-heats">${stage.heats.map((h,i)=>this.heatCard(event,{...h,number:h.number??i+1},stage,stage.actual)).join('')}</div></section>`).join('')}</div></div>`;
  }
  trashView(event){
    const records=event.deletedHeats??[];if(!records.length)return '';
    return `<details class="event-trash panel"><summary>Mangas en la papelera · ${records.length}</summary><p class="event-note">Se conservan los pilotos, vueltas e intentos. Restaurar devuelve la manga al programa. En finales solo se puede modificar la fase actual antes de su primera salida.</p>${records.map(r=>`<div class="trash-heat"><div><strong>Manga ${r.heat.number}</strong><span>${r.phase==='practice'?'Entrenamientos':r.phase==='qualifying'?'Mangas de clasificación':'Finales'}</span><p data-user-text>${r.heat.pilotIds.map(id=>esc(event.roster.find(p=>p.id===id)?.name??id)).join(' · ')}</p></div><button class="button secondary small" data-heat-restore="${r.heat.id}" ${(r.phase==='qualifying'&&event.finals.length)||(r.phase==='finals'&&!canEditProgram(event,'finals',r.stageIndex))?'disabled':''}>Restaurar manga</button></div>`).join('')}</details>`;
  }
  render(){
    const store=this.getStore(),event=this.event();
    const rosterCount=event?.roster.length??this.getPilots().length;
    this.root.innerHTML=`<div class="event-top"><div><span class="mini-tag">ORGANIZACIÓN DE CARRERA</span><p>${rosterCount} inscritos</p></div><label>Evento guardado<select id="event-select">${store.events.map(e=>`<option data-user-text value="${e.id}" ${event?.id===e.id?'selected':''}>${esc(e.rules.name)}</option>`).join('')||'<option>Sin eventos</option>'}</select></label><span id="event-save-state" class="event-save-state">Guardado automático por paso</span>${event?'<button class="button secondary small" id="event-export">Exportar evento JSON</button>':''}</div><div class="event-tabs">${[['setup','Configuración'],['practice','Entrenamientos'],['qualifying','Clasificación'],['finals','Finales']].map(([tab,label])=>`<button class="${this.tab===tab?'active':''}" data-event-tab="${tab}" ${tab!=='setup'&&!event?'disabled':''}>${label}</button>`).join('')}</div>${this.tab==='setup'||!event?this.setup():this.tab==='practice'?this.heats(event,'practice'):this.tab==='qualifying'?this.ranking(event):this.bracket(event)}${event?this.trashView(event)+this.programEditor(event):''}`;
    localize(this.root,this.language());
    const dialog=this.root.querySelector('#heat-program-dialog');if(dialog){dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();this.programDraft=null;this.render();});}
    requestAnimationFrame(()=>this.drawConnections());
  }
  drawConnections(){
    const arena=this.root.querySelector('.bracket-arena');if(!arena||this.root.hidden)return;
    const svg=arena.querySelector('svg'),bounds=arena.getBoundingClientRect(),columns=[...arena.querySelectorAll('.bracket-stage')];
    svg.setAttribute('width',arena.scrollWidth);svg.setAttribute('height',arena.scrollHeight);
    const event=this.event(),stages=bracketPreview(event),paths=[];
    columns.slice(0,-1).forEach((column,index)=>{
      const sources=[...column.querySelectorAll('[data-bracket-node]')],targets=[...columns[index+1].querySelectorAll('[data-bracket-node]')];
      sources.forEach((source,i)=>{
        const from=source.getBoundingClientRect(),heat=stages[index].heats[i];
        let targetIndices=[];
        if(stages[index+1].actual)stages[index+1].heats.forEach((target,j)=>{if(heat.advancers?.some(id=>target.pilotIds.includes(id)))targetIndices.push(j);});
        else targetIndices=[Math.min(targets.length-1,Math.floor(i*targets.length/sources.length))];
        for(const j of targetIndices){const to=targets[j].getBoundingClientRect(),x1=from.right-bounds.left,y1=from.top+from.height/2-bounds.top,x2=to.left-bounds.left,y2=to.top+to.height/2-bounds.top,mid=(x1+x2)/2;paths.push(`<path d="M${x1} ${y1} H${mid} V${y2} H${x2}"/>`);}
      });
    });
    svg.innerHTML=paths.join('');
  }
}

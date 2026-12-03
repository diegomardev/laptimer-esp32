import {BANDS,selectionFor} from './bands.mjs?v=20261202-usb';
import {localize,translate} from './i18n.mjs?v=20261203-gwl-config1';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export class FreePilotView{
 constructor(options){
  Object.assign(this,options);this.root=document.createElement('dialog');this.root.className='free-pilot-dialog';this.root.setAttribute('aria-labelledby','free-edit-title');document.body.append(this.root);
  this.root.addEventListener('click',e=>{if(e.target.closest('[data-free-cancel]')&&!this.saving)this.root.close();if(e.target===this.root&&!this.saving){const r=this.root.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.root.close();}});
  this.root.addEventListener('cancel',e=>{if(this.saving)e.preventDefault();});
  this.root.addEventListener('change',e=>{if(e.target.name==='band'||e.target.name==='channel')this.syncChannel();});
  this.root.addEventListener('submit',async e=>{
   e.preventDefault();if(this.saving)return;const f=e.target.elements,button=this.root.querySelector('[type=submit]');
   try{
    this.saving=true;button.disabled=true;button.textContent=translate('Guardando…',this.language());
    await this.onApply(this.mode,this.id,this.mode==='pilot'?f.pilot.value:{band:f.band.value,channel:Number(f.channel.value),frequency:Number(f.frequency.value)});
    this.root.close();
   }catch(error){const box=this.root.querySelector('[data-free-error]');box.textContent=translate(error.message,this.language());box.hidden=false;}
   finally{this.saving=false;button.disabled=false;button.textContent=translate('Guardar cambios',this.language());}
  });
 }
 open(mode,id){
  const reason=this.blocked();if(reason){this.notify(typeof reason==='string'?reason:'Termina la sesión antes de cambiar pilotos o canales.');return;}
  const pilot=this.getPilots().find(p=>p.id===id);if(!pilot)return;this.mode=mode;this.id=id;
  const selection=selectionFor(pilot);
  this.root.innerHTML=`<form><div class="free-edit-heading"><h2 id="free-edit-title">${mode==='pilot'?'Cambiar piloto':'Cambiar canal'}</h2><button class="button secondary small" type="button" data-free-cancel>Cancelar</button></div><p data-user-text class="subtle">${esc(pilot.name)}</p>${mode==='pilot'?`<label>Piloto<select name="pilot">${this.getRoster().map(p=>`<option value="${esc(p.id)}" data-user-text ${p.id===id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><p class="event-note">Se conserva el canal del puesto. Si eliges otro piloto activo, se intercambian los puestos.</p>`:`<div class="form-row"><label>Banda<select name="band">${BANDS.map(b=>`<option value="${b.code}" ${b.code===selection.band?'selected':''}>${b.code} · ${b.name}</option>`).join('')}<option value="manual" ${selection.band==='manual'?'selected':''}>Manual</option></select></label><label>Canal<select name="channel">${Array.from({length:8},(_,i)=>`<option value="${i+1}" ${selection.channel===i+1?'selected':''}>${i+1}</option>`).join('')}</select></label></div><label>Frecuencia (MHz)<input name="frequency" type="number" min="5300" max="6000" step="1" value="${pilot.frequency}" required></label>`}<p class="program-error" data-free-error role="alert" hidden></p><div class="free-edit-footer"><button class="button primary" type="submit">Guardar cambios</button></div></form>`;
  if(mode==='channel')this.syncChannel();localize(this.root,this.language());this.root.showModal();
 }
 syncChannel(){
  const f=this.root.querySelector('form').elements,band=BANDS.find(b=>b.code===f.band.value);f.channel.disabled=!band;f.frequency.readOnly=Boolean(band);
  if(band){f.frequency.value=band.frequencies[Number(f.channel.value)-1];for(const option of f.channel.options)option.textContent=band.code+option.value;}
 }
}

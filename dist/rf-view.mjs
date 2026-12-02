import { BANDS } from './bands.mjs?v=20261202-unlocked-thresholds';
import { simulatedSpectrum, analyzeChannels, recommendChannels } from './analyzer.mjs?v=20261202-unlocked-thresholds';
import { localize } from './i18n.mjs?v=20261202-unlocked-thresholds';

export class RfView {
  constructor(options){
    Object.assign(this,options);this.frame=null;this.frames=[];this.hold=[];this.running=false;this.lastSample=-Infinity;this.sweeps=0;
    this.band='R';this.spacing=37;this.picks=[];this.rows=[];
    this.root.querySelector('#rf-band').innerHTML='<option value="all">Todas las bandas</option>'+BANDS.map(b=>`<option value="${b.code}" ${b.code==='R'?'selected':''}>${b.code} · ${b.name}</option>`).join('');
    this.root.querySelector('#rf-band').addEventListener('change',e=>{this.band=e.target.value;this.render();});
    this.root.querySelector('#rf-spacing').addEventListener('change',e=>{this.spacing=Math.max(20,Math.min(120,Number(e.target.value)||37));e.target.value=this.spacing;this.render();});
    this.root.querySelector('#rf-scan').addEventListener('click',()=>{this.running=!this.running;if(this.running)this.lastSample=-Infinity;this.render();});
    this.root.querySelector('#rf-clear').addEventListener('click',()=>{this.running=false;this.frame=null;this.frames=[];this.hold=[];this.sweeps=0;this.render();});
    this.root.querySelector('#rf-apply').addEventListener('click',()=>{
      if(this.busy()){this.notify('Detén la sesión antes de asignar canales.');return;}
      if(this.picks.length!==this.getPilots().filter(p=>p.enabled).length)return;
      this.applyPicks(this.picks);this.render();
    });
    this.root.querySelector('#rf-export').addEventListener('click',()=>{
      if(!this.frame)return;
      const blob=new Blob([JSON.stringify({schema:1,source:'simulation',capturedAt:new Date().toISOString(),sweeps:this.sweeps,spectrum:this.frame,channels:this.rows,suggestions:this.picks},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='laptimer-rf-simulation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    });
    this.render();
  }
  tick(time){
    if(!this.running||time-this.lastSample<500)return;
    this.lastSample=time;this.frame=simulatedSpectrum(time);this.sweeps++;
    this.hold=this.frame.values.map((v,i)=>Math.max(v,this.hold[i]??-Infinity));
    this.frames.push(this.frame.values);if(this.frames.length>40)this.frames.shift();
    this.render();
  }
  render(){
    const count=this.getPilots().filter(p=>p.enabled).length;
    this.rows=analyzeChannels(this.frame,this.band);this.picks=recommendChannels(this.rows,count,this.spacing);
    this.root.querySelector('#rf-scan').textContent=this.running?'Pausar barrido':'Iniciar barrido simulado';
    this.root.querySelector('#rf-state').textContent=this.frame?(this.running?'BARRIDO SIMULADO ACTIVO':'BARRIDO SIMULADO PAUSADO'):'SIN BARRIDO';
    this.root.querySelector('#rf-sweeps').textContent=String(this.sweeps);
    this.root.querySelector('#rf-noise').textContent=this.frame?`${this.frame.noiseDbfs} dBFS`:'—';
    this.root.querySelector('#rf-export').disabled=!this.frame;
    this.root.querySelector('#rf-apply').disabled=!this.frame||this.picks.length!==count||this.busy();
    this.root.querySelector('#rf-recommendations').innerHTML=this.picks.length?this.picks.map(p=>`<span class="rf-pick"><b>${p.name}</b>${p.frequency} MHz</span>`).join(''):'<p class="subtle">Inicia un barrido para comparar los canales.</p>';
    this.root.querySelector('#rf-result-note').textContent=!this.frame?'Se necesitan datos del barrido.':this.picks.length===count?'Sugerencia simulada con menor energía y separación entre canales.':'No hay suficientes canales con baja energía para esa separación.';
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
    const canvas=this.root.querySelector('#rf-spectrum'),waterfall=this.root.querySelector('#rf-waterfall');
    const light=document.documentElement.dataset.theme==='light';
    const text=light?'#526b40':'#a7ba99',grid=light?'#dce7d3':'#34432b',line=light?'#507e28':'#c6f76b';
    const prepare=c=>{const box=c.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);c.width=Math.round(box.width*dpr);c.height=Math.round(box.height*dpr);const ctx=c.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return {ctx,w:box.width,h:box.height};};
    const {ctx,w,h}=prepare(canvas);if(!w||!h)return;
    const [lo,hi]=this.bounds(),left=48,right=w-16,top=15,bottom=h-30;
    const x=f=>left+(f-lo)/(hi-lo)*(right-left),y=v=>bottom-(v+100)/80*(bottom-top);
    ctx.font='12px ui-monospace,monospace';ctx.lineWidth=1;
    for(let v=-100;v<=-20;v+=20){ctx.strokeStyle=grid;ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();ctx.fillStyle=text;ctx.fillText(String(v),5,y(v)+4);}
    for(let i=0;i<=5;i++){const f=Math.round(lo+(hi-lo)*i/5);ctx.fillStyle=text;ctx.fillText(String(f),Math.min(w-46,Math.max(left-10,x(f)-17)),h-8);}
    if(this.frame){
      const trace=(values,color,dashed=false)=>{ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=1.6;ctx.setLineDash(dashed?[4,4]:[]);let started=false;values.forEach((v,i)=>{const f=5300+i;if(f<lo||f>hi)return;started?ctx.lineTo(x(f),y(v)):ctx.moveTo(x(f),y(v));started=true;});ctx.stroke();ctx.setLineDash([]);};
      trace(this.hold,light?'#b27820':'#d7ad60',true);trace(this.frame.values,line);
      ctx.strokeStyle=text;ctx.setLineDash([2,5]);ctx.beginPath();ctx.moveTo(left,y(this.frame.noiseDbfs));ctx.lineTo(right,y(this.frame.noiseDbfs));ctx.stroke();ctx.setLineDash([]);
      this.picks.forEach(p=>{ctx.fillStyle=line;ctx.fillRect(x(p.frequency)-1,top,2,7);ctx.fillText(p.name,x(p.frequency)-8,top+22);});
    }
    const wf=prepare(waterfall);
    wf.ctx.fillStyle=light?'#eff4ea':'#111a0d';wf.ctx.fillRect(0,0,wf.w,wf.h);
    this.frames.slice().reverse().forEach((frame,row)=>{for(let f=Math.ceil(lo);f<=hi;f++){const value=frame[f-5300];if(value===undefined)continue;const intensity=Math.max(0,Math.min(1,(value+92)/50));wf.ctx.fillStyle=`hsl(${120-intensity*85} 65% ${light?83-intensity*48:12+intensity*47}%)`;wf.ctx.fillRect((f-lo)/(hi-lo)*wf.w,row/40*wf.h,Math.ceil(wf.w/(hi-lo))+1,Math.ceil(wf.h/40));}});
  }
}

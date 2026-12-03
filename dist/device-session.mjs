// Rebuild native results from the CRC-protected flash journal. GPL-3.0-or-later.
import {Race} from './race.mjs?v=20261203-perf1';
export function deviceRace(records,roster=null,{running=false,startAt=0}={}){
 const ordered=[...new Map(records.map(e=>[`${e.boot}:${e.seq}`,e])).values()].sort((a,b)=>a.seq-b.seq),first=ordered.find(e=>e.kind===1);
 if(!first)throw Error('Registro sin inicio de manga.');
 const group=ordered.filter(e=>e.boot===first.boot&&e.session===first.session),configs=group.filter(e=>e.kind===2);
 if(configs.length!==first.seat||first.seat<1||first.seat>8)throw Error('Configuración incompleta en la placa.');
 const pilots=Array.from({length:first.seat},(_,i)=>{const c=configs.find(c=>c.seat===i);if(!c)throw Error('Puesto sin configuración.');return {...roster?.[i],id:roster?.[i]?.id??`c5-${first.boot}-${first.session}-${i}`,name:roster?.[i]?.name??`Piloto ${i+1}`,enabled:true,frequency:c.value,enter:c.level,exit:c.manual};});
 const race=new Race(pilots,{mode:['training','race','laps'][first.level],durationMs:first.value,minLapMs:first.extra,startMode:first.manual?'tone':'first-pass',targetLaps:first.count});race.source='device';race.device={boot:first.boot,session:first.session,firstSeq:first.seq};race.start(startAt);
 for(const e of group){const p=race.pilots[e.seat];if([3,4,5].includes(e.kind)){
  if(!p)throw Error('Puesto desconocido.');const result=race.pass(p.id,startAt+e.at,e.manual?'manual':'device',`${e.boot}:${e.seq}`);
  if(result.accepted!==(e.kind!==5)||(e.kind===4&&result.lapMs!==e.lap_ms))throw Error('El registro de vueltas no es coherente.');
 }else if(e.kind===7&&p){p.enter=e.level;p.exit=e.manual;}}
 const stop=group.findLast(e=>e.kind===6);
 if(stop)race.stop(startAt+stop.at,stop.at===0&&!race.events.length?'cancelled':race.rules.mode==='race'&&stop.at>=race.rules.durationMs?'time':race.rules.mode==='laps'&&race.pilots.every(p=>p.finishedAt!==null)?'laps':'manual');
 else if(!running)race.stop(startAt+Math.max(0,...group.map(e=>e.at)),'interrupted');
 return race;
}

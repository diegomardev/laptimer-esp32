// Independent browser prototype. Firmware will become the timing authority.
export const CHANNELS = [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917];
export const defaultPilots = () => ['Diego', 'Piloto 2', 'Piloto 3', 'Piloto 4'].map((name, i) => ({
  id: `p${i + 1}`, name, frequency: CHANNELS[i * 2], enabled: true,
  enter: 72, exit: 56,
}));

export function demoPilots() {
  return ['Álex FPV','Bruno FPV','Carla FPV','Dani FPV','Elena FPV','Fran FPV','Gala FPV','Hugo FPV','Iris FPV','Javi FPV','Kira FPV','Leo FPV','Mara FPV','Nico FPV','Olga FPV','Pablo FPV','Raquel FPV','Sergio FPV','Teo FPV','Vera FPV'].map((name,i)=>({id:`demo-pilot-${String(i+1).padStart(2,'0')}`,name,frequency:CHANNELS[(i%4)*2],enabled:false,enter:72,exit:56,demo:true}));
}

export function validatePilots(pilots) {
  if (!Array.isArray(pilots) || pilots.length > 128) throw new Error('Configura entre 1 y 128 pilotos inscritos.');
  const active = pilots.filter(p => p.enabled);
  if (!active.length) throw new Error('Activa al menos un piloto.');
  if (active.length > 8) throw new Error('Solo pueden estar activos hasta 8 puestos del cronómetro.');
  if (new Set(pilots.map(p => p.id)).size !== pilots.length) throw new Error('Los identificadores de piloto deben ser únicos.');
  if (new Set(active.map(p => p.frequency)).size !== active.length) throw new Error('Cada piloto activo necesita una frecuencia diferente.');
  for (const p of pilots) {
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 32) throw new Error('El nombre debe tener entre 1 y 32 caracteres.');
    if (!Number.isInteger(p.frequency) || p.frequency < 5300 || p.frequency > 6000) throw new Error('Frecuencia fuera de rango (5300–6000 MHz).');
    if (!Number.isFinite(p.enter) || !Number.isFinite(p.exit) || p.enter <= p.exit || p.exit < 0 || p.enter > 100) throw new Error('Entrada debe ser mayor que salida, entre 0 y 100.');
  }
  return active;
}

export class Race {
  static fromCheckpoint(snapshot) {
    if(!Array.isArray(snapshot?.events)||!Number.isFinite(snapshot.elapsedMs)||snapshot.elapsedMs<0)throw new Error('Invalid checkpoint');
    const race=new Race(snapshot.pilots,snapshot.rules);race.source=snapshot.source;race.device=snapshot.device;race.start(0);
    for(const event of snapshot.events){if(!Number.isFinite(event.at)||event.at<0||event.at>snapshot.elapsedMs)throw new Error('Invalid checkpoint event');race.pass(event.pilotId,event.at,event.source);}
    race.stop(snapshot.elapsedMs,'interrupted');race.reason='interrupted';race.signalHistory=snapshot.signalHistory?structuredClone(snapshot.signalHistory):null;return race;
  }
  constructor(pilots, rules = {}) {
    this.rules = { mode: 'training', targetLaps:3, durationMs: 120000, minLapMs: 5000, startMode: 'first-pass', ...rules };
    if (!['training', 'race','laps'].includes(this.rules.mode) || !['first-pass', 'tone'].includes(this.rules.startMode) ||
        !Number.isFinite(this.rules.durationMs) || this.rules.durationMs < 1000 ||
        (this.rules.mode==='laps'&&(!Number.isInteger(this.rules.targetLaps)||this.rules.targetLaps<1||this.rules.targetLaps>100))||
        !Number.isFinite(this.rules.minLapMs) || this.rules.minLapMs < 0) throw new Error('Reglas de carrera no válidas.');
    this.pilots = validatePilots(pilots).map(p => ({ ...p, laps: [], anchor: null, passes: 0,...(this.rules.mode==='laps'?{finishedAt:null}:{}) }));
    this.status = 'ready';
    this.startedAt = null;
    this.stoppedAt = null;
    this.signalHistory=null;
    this.events = [];
    this.seen = new Set();
    this.nextSeq = 0;
  }
  start(now) {
    if (this.status !== 'ready' || !Number.isFinite(now)) return false;
    this.startedAt = now;
    this.status = 'running';
    if (this.rules.startMode === 'tone') this.pilots.forEach(p => { p.anchor = now; });
    return true;
  }
  elapsed(now) {
    if (this.startedAt === null) return 0;
    return Math.max(0, (this.stoppedAt ?? now) - this.startedAt);
  }
  currentLapMs(id, now) {
    const pilot = this.pilots.find(p => p.id === id);
    if (this.status === 'ready' || pilot?.anchor == null || (this.rules.mode==='laps'&&pilot.finishedAt!==null) || !Number.isFinite(now)) return null;
    const end = this.stoppedAt ?? (this.rules.mode === 'race' ? Math.min(now, this.startedAt + this.rules.durationMs) : now);
    return Math.max(0, end - pilot.anchor);
  }
  tick(now) {
    if (this.status === 'running' && this.rules.mode === 'race' && now >= this.startedAt + this.rules.durationMs)
      this.stop(this.startedAt + this.rules.durationMs, 'time');
    if(this.status==='running'&&this.rules.mode==='laps'&&this.pilots.every(p=>p.finishedAt!==null))this.stop(now,'laps');
  }
  stop(now, reason = 'manual') {
    if (this.status !== 'running' || !Number.isFinite(now) || now < this.startedAt) return false;
    this.stoppedAt = this.rules.mode === 'race' ? Math.min(now, this.startedAt + this.rules.durationMs) : now;
    this.status = 'finished';
    this.reason = reason;
    return true;
  }
  pass(id, now, source = 'simulation', eventId = null) {
    if (!Number.isFinite(now)) return { accepted: false, reason: 'time' };
    if(this.rules.mode!=='laps')this.tick(now);
    if (this.status !== 'running' || now < this.startedAt) return { accepted: false, reason: 'inactive' };
    const p = this.pilots.find(p => p.id === id);
    if (!p) return { accepted: false, reason: 'pilot' };
    if(this.rules.mode==='laps'&&p.finishedAt!==null)return {accepted:false,reason:'finished'};
    if (eventId !== null && this.seen.has(eventId)) return { accepted: false, reason: 'duplicate' };
    if (eventId !== null) this.seen.add(eventId);
    const dt = p.anchor === null ? null : now - p.anchor;
    if (dt !== null && dt < 0) return { accepted: false, reason: 'order' };
    const event = { seq: ++this.nextSeq, pilotId: id, at: now - this.startedAt, source, lapMs: dt, accepted: true };
    if (dt !== null && dt < this.rules.minLapMs) {
      event.accepted = false;
      event.reason = 'short';
    } else {
      p.anchor = now;
      p.passes++;
      if (dt !== null) p.laps.push(dt);
      if(this.rules.mode==='laps'&&p.laps.length>=this.rules.targetLaps)p.finishedAt=now-this.startedAt;
    }
    this.events.push(event);
    return event;
  }
  standings() {
    return this.pilots.map(p => {
      const total = p.laps.reduce((sum, t) => sum + t, 0);
      let best3 = null;
      for (let i = 2; i < p.laps.length; i++) {
        const three = p.laps[i - 2] + p.laps[i - 1] + p.laps[i];
        if (best3 === null || three < best3) best3 = three;
      }
      return { ...p, count: p.laps.length, total, last: p.laps.at(-1) ?? null,
        best: p.laps.length ? Math.min(...p.laps) : null, average: p.laps.length ? total / p.laps.length : null, best3 };
    }).sort((a, b) => (this.rules.mode==='laps'?((a.finishedAt??Infinity)-(b.finishedAt??Infinity)):0)||b.count - a.count || a.total - b.total || (a.best ?? Infinity) - (b.best ?? Infinity) || a.id.localeCompare(b.id));
  }
  snapshot(now = this.stoppedAt ?? this.startedAt ?? 0,{includeSignal=true}={}) {
    return { schema: 1, source: this.source??'simulation', ...(this.device?{device:{...this.device}}:{}), rules: { ...this.rules }, status: this.status,
      elapsedMs: this.elapsed(now),
      reason: this.reason, ...(includeSignal&&this.signalHistory?{signalHistory:structuredClone(this.signalHistory)}:{}), ...(this.pendingManual?.length?{pendingManual:this.pendingManual.map(p=>({...p}))}:{}), pilots: this.pilots.map(p => ({ ...p, anchor: null, laps: [...p.laps] })), events: this.events.map(e => ({ ...e })) };
  }
}

export function formatTime(ms, decimals = 3) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  const factor = 10 ** decimals;
  const units = Math.round(Math.max(0, ms) / 1000 * factor);
  const minutes = Math.floor(units / (60 * factor));
  const seconds = ((units % (60 * factor)) / factor).toFixed(decimals);
  return minutes ? `${minutes}:${seconds.padStart(decimals ? decimals + 3 : 2, '0')}` : seconds;
}

export function lapMarkers(events,pilotId,startMs,endMs){return events.filter(e=>e.pilotId===pilotId&&e.accepted&&Number.isFinite(e.lapMs)&&Number.isFinite(e.at)&&e.at>=startMs&&e.at<=endMs);}

// Select by capture time, not sample count: USB and simulation have different rates.
export function signalWindow(samples=[],endMs,durationMs=20000){
  const lowerBound=value=>{let lo=0,hi=samples.length;while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(samples[mid][0]<value)lo=mid+1;else hi=mid;}return lo;};
  const start=lowerBound(Math.max(0,endMs-durationMs));
  let end=lowerBound(endMs);if(end<samples.length&&samples[end][0]===endMs)end++;
  return samples.slice(start,end);
}

export function csvCell(value) {
  return `"${String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""')}"`;
}

export function raceCsv(snapshot, language = 'es') {
  const rows = [language==='en'?['Source','Pilot','Frequency MHz','Lap','Time s']:['Origen', 'Piloto', 'Frecuencia MHz', 'Vuelta', 'Tiempo s']];
  for (const p of snapshot.pilots) p.laps.forEach((t, i) => rows.push([snapshot.source==='device'?'ESP32-C5':language==='en'?'SIMULATION':'SIMULACIÓN', p.name, p.frequency, i + 1, (t / 1000).toFixed(3)]));
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n');
}

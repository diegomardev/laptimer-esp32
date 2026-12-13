import {createPortableBackup} from './portable-backup.mjs?v=20261204-backup1';
import {PortableBackupView} from './portable-backup-view.mjs?v=20261204-backup1';
import {VrxView} from './vrx-view.mjs?v=20261204-vrxtrace2';
import {saveBrowserBackup,readBrowserBackup} from './browser-backup.mjs?v=20261204-wifinames1';
import {DeviceStatusView,PagePerformance} from './device-status-view.mjs?v=20261203-audit1';
import {UsbReconnect} from './usb-reconnect.mjs?v=20261203-autousb1';
import {heatRoundPage} from './heat-rounds.mjs?v=20261203-fullscreen1';
import {scopedPilots,setScopedPilots,pilotListFile,readPilotList,appendPilots} from './pilot-roster.mjs?v=20261203-ui1';
import {replaceFreePilot,changeFreeChannel} from './free-pilots.mjs?v=20261203-free1';
import {FreePilotView} from './free-pilot-view.mjs?v=20261204-wifinames1';
import {PersistenceClient,signalDelta,recoverLive,mergeLive} from './live-persistence.mjs?v=20261203-perf1';
import {emptySignalArchive,readSignalArchive,trimSignalArchive,archiveSignal,hydrateSignalArchive,signalArchiveKey,collectSignalSnapshots} from './signal-archive.mjs?v=20261203-audit1';
import {BoardSyncView} from './board-sync-view.mjs?v=20261204-backup1';
import {workspaceSnapshot} from './board-store.mjs?v=20261204-wifinames1';
import {FlasherView} from './flasher-view.mjs?v=20261213-migration-override2';
import {UsbDevice} from './usb-device.mjs?v=20261204-wifinames1';
import {ReceiverGain,ReceiverGainView,savedReceiverGain} from './receiver-gain.mjs?v=20261204-wifinames1';
import {deviceRace,shouldRecoverDeviceSession} from './device-session.mjs?v=20261204-wifinames1';
import { Race, CHANNELS, defaultPilots, validatePilots, formatTime, raceCsv,lapMarkers,signalWindow } from './race.mjs?v=20261203-perf1';
import { localize, translate } from './i18n.mjs?v=20261204-wifinames1';
import { BANDS, selectionFor, selectBandChannel, channelLabel } from './bands.mjs?v=20261202-usb';
import { RfView } from './rf-view.mjs?v=20261204-signalbadge1';
import { EventView } from './event-view.mjs?v=20261204-wifinames1';
import { findHeat,saveHeatResult,eventRaceStep,reopenHeat,syncAutomaticAdvancers,nextFinalStage,finalRoundName } from './event.mjs?v=20261203-fixed1';
import { readDurable,writeDurable } from './durable-store.mjs?v=20261203-perf1';
import { readProfiles,withCalibration,saveCalibration,PeakPassQueue,simulationLevels,simulatedPilotLevel,DEFAULT_THRESHOLDS,applyLiveThresholds } from './calibration.mjs?v=20261202-usb';
import { CalibrationView,LiveThresholdView } from './calibration-view.mjs?v=20261204-wifinames1';
import { SIGNAL_INTERVAL_MS,signalHistoryAvailable,recalculateSignal,correctedPilotSnapshot,originalPilotSnapshot,heatReviewWritable,applyHeatReview } from './signal-review.mjs?v=20261203-fixed1';
import { ReviewView } from './review-view.mjs?v=20261204-wifinames1';

const $ = s => document.querySelector(s);
const colors = ['#c6f76b', '#93baf5', '#ecb18c', '#c4a0ed', '#77d4c2', '#e898b3', '#e6d16e', '#9cce9b'];
const storageKey = 'laptimer-esp32.v1';
const now = () => performance.now();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const readStored = (key=storageKey) => { try { return JSON.parse(localStorage.getItem(key)) ?? {}; } catch { return {}; } };
const localSaved = readStored();
const [durableSaved,durableLive,confirmedBoardState] = await Promise.all([readDurable(storageKey),readDurable(storageKey+'.live'),readDurable(storageKey+'.board')]);
const saved = recoverLive((durableSaved?.savedSeq??0)>(localSaved.savedSeq??0)?durableSaved:localSaved,readStored(storageKey+'.live'),durableLive);
let savedSeq=saved.savedSeq??0;
let eventStore=saved.eventStore?.schema===1&&Array.isArray(saved.eventStore.events)?saved.eventStore:{schema:1,activeId:null,events:[]};
let eventCursor=saved.activeSession?.linkedHeat??saved.timerContext?.cursor??null;
let timerMode=saved.activeSession?.snapshot?(saved.activeSession.linkedHeat?'event':'free'):saved.timerContext?.mode==='free'?'free':saved.timerContext?.mode==='event'||eventStore.events.some(e=>e.id===eventStore.activeId)?'event':'free';
let linkedHeat=timerMode==='event'?eventCursor:null;
let lastSelectedEventId=eventStore.activeId;
let pilotScope=eventStore.pilotScope??(timerMode==='event'?(eventStore.activeId??'free'):'free');
let raceSessionId=crypto.randomUUID();
let calibrationProfiles=readProfiles(saved.calibrationProfiles);
let signalArchive;try{signalArchive=readSignalArchive(saved.signalArchive);}catch{signalArchive=emptySignalArchive();}
let signalArchiveJob=Promise.resolve(),signalArchiveBatch=Promise.resolve(),signalArchiveJobs=0,signalArchiveBatchBusy=false;
let peakPasses=null;
const readyThresholds=new Map();
let signalSampleAt=0;
let capturingSignals=false;
let lastSignalSaveAt=0;
let reviewSelection=saved.reviewSelection??null;
let mirrorErrorShown=false;
let language = saved.language === 'en' ? 'en' : 'es';
let theme = ['light','dark'].includes(saved.theme) ? saved.theme : (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
function applyPreferences() {
  document.documentElement.lang=language;
  document.documentElement.dataset.theme=theme;
  document.title=language==='en'?'Laptimer ESP32 · FPV timing':'Laptimer ESP32 · Cronometraje FPV';
  $('#language-toggle').textContent=language==='es'?'EN':'ES';
  $('#language-toggle').setAttribute('aria-label',language==='es'?'Switch to English':'Cambiar a español');
  $('#language-toggle').title=language==='es'?'Switch to English':'Cambiar a español';
  $('#theme-toggle').textContent=theme==='dark'?'☀':'☾';
  const label=language==='en'?(theme==='dark'?'Switch to light mode':'Switch to dark mode'):(theme==='dark'?'Cambiar a modo claro':'Cambiar a modo oscuro');
  $('#theme-toggle').setAttribute('aria-label',label);$('#theme-toggle').title=label;
  localize(document.body,language);
  boardSync?.render();calibrationView?.draw();vrxView?.refreshLanguage();portableBackupView?.render();
}
let pilots = defaultPilots();
try { validatePilots(saved.pilots); pilots = saved.pilots; } catch { /* use initial configuration */ }
let settings = { mode: 'training', durationMs: 120000, minLapMs: 5000, startMode: 'first-pass', voice: false, ...(saved.settings ?? {}) };
try { new Race(pilots, settings); } catch { settings = { mode: 'training', durationMs: 120000, minLapMs: 5000, startMode: 'first-pass', voice: false }; }
let history = Array.isArray(saved.history) ? saved.history.filter(h => h?.schema === 1 && ['simulation','device'].includes(h.source) && Array.isArray(h.pilots) && h.pilots.every(p => typeof p.name === 'string' && Array.isArray(p.laps) && p.laps.every(t => Number.isFinite(t) && t >= 0))).slice(0,30) : [];
const signalRestore=await hydrateSignalArchive({signalArchive,history,eventStore});
let race = new Race(scopedPilots(pilots,eventStore), settings);
let deviceBinding=saved.deviceBinding??null;
let boardBaseline=saved.boardBaseline??null,boardSync=null;
let hardwareMode=Boolean(saved.hardwareMode),deviceBusy=false,flashing=false;
let receiverGain=null,receiverGainView=null;
let vrxView=null,vrxLeaving=null,portableBackupView=null;
const vrxBusy=()=>Boolean(vrxView?.active)||Boolean(vrxLeaving);
const usbReconnect=new UsbReconnect();
const nativeRecords=new Map(),nativeLevels=new Map();
let recoveringDevice=false,deviceLastSave=0,lastHeartbeat=0;
let raceStartedWall = null;
let countdownAt = null;
let lastCountdown = null;
let archived = false;
let currentPage = '';
let schedule = new Map();
let flashUntil = new Map();
let toastTimer;
let audio;

let fullSaveTimer=null,liveSessionId=null,liveCursors=new Map(),fallbackLive=null;
let persistence;
try{persistence=new PersistenceClient({worker:new Worker(new URL('./persistence-worker.mjs?v=20261203-perf1',import.meta.url),{type:'module'})});}catch{ /* IndexedDB remains available when module workers are blocked. */ }
function saveStatus(sequence,ok,localOk=false){
 if(sequence!==savedSeq)return;
 const status=$('#event-save-state');if(status)status.textContent=translate(ok?'Guardado en navegador':localOk?'Guardado local de respaldo':'Error al guardar · exporta el evento',language);
 if(!ok&&!localOk&&!mirrorErrorShown){mirrorErrorShown=true;toast('El navegador no ha podido guardar los datos. Exporta tus resultados.');}
}
function saveLive(){
 clearTimeout(fullSaveTimer);
 const activeSession={id:raceSessionId,snapshot:race.snapshot(now(),{includeSignal:false}),startedAt:raceStartedWall,linkedHeat};
 const checkpoint={activeSession,pilots,settings,language,theme,calibrationProfiles,deviceBinding,hardwareMode,timerContext:{mode:timerMode,cursor:eventCursor},savedSeq:++savedSeq};
 if(liveSessionId!==raceSessionId){liveSessionId=raceSessionId;liveCursors=new Map();}
 const delta=signalDelta(race.signalHistory,liveCursors);let localOk=true;
 try{localStorage.setItem(storageKey+'.live',JSON.stringify(checkpoint));}catch{localOk=false;}
 const job=persistence?persistence.live(storageKey,checkpoint,delta):(fallbackLive=mergeLive(fallbackLive,checkpoint,delta),writeDurable(storageKey+'.live',fallbackLive));
 const sequence=savedSeq;job.then(()=>saveStatus(sequence,true)).catch(()=>saveStatus(sequence,false,localOk));
 boardSync?.changed();
}
function save(){
 if(isBusy()&&race.source==='device'){clearTimeout(fullSaveTimer);boardSync?.changed();return;}
 if(isBusy()){saveLive();return;}
 clearTimeout(fullSaveTimer);
 fullSaveTimer=setTimeout(persistFull,100);
 boardSync?.changed();
}
function persistFull(){
 clearTimeout(fullSaveTimer);fullSaveTimer=null;
 if(isBusy()){save();return;}

  const data={pilots,settings,history,language,theme,eventStore,activeSession:null,calibrationProfiles,signalArchive,reviewSelection,deviceBinding,boardBaseline,hardwareMode,timerContext:{mode:timerMode,cursor:eventCursor},savedSeq:++savedSeq};
  const status=$('#event-save-state');if(status)status.textContent=translate('Guardando…',language);
  const job=persistence?persistence.full(storageKey,data):writeDurable(storageKey,data),sequence=savedSeq;
  job.then(()=>saveStatus(sequence,true)).catch(()=>saveStatus(sequence,false));
 return job;
}
function workspaceState(){return {pilots,settings,eventStore,calibrationProfiles,deviceBinding,timerContext:{mode:timerMode,cursor:eventCursor},history,signalArchive};}
function queueSignalArchive(snapshot){
 const copy=structuredClone(snapshot);signalArchiveJobs++;boardSync?.render();
 signalArchiveJob=signalArchiveJob.catch(()=>{}).then(async()=>{
  const result=await archiveSignal(signalArchive,copy);signalArchive=result.archive;
  if(result.stored)save();
  else if(result.reason==='too-large')toast(language==='en'?'Waveform exceeds its limit and remains in this browser.':'La señal supera su límite y se conserva en este navegador.');
  else if(result.reason==='invalid')toast(language==='en'?'Waveform could not be archived. Saved times are preserved.':'No se pudo archivar la señal. Los tiempos se conservan.');
 }).catch(error=>toast(error.message)).finally(()=>{signalArchiveJobs--;boardSync?.render();});
 return signalArchiveJob;
}
function backfillSignalArchive(){
 if(signalArchiveBatchBusy)return signalArchiveBatch;
 signalArchiveBatch=(async()=>{
  signalArchiveBatchBusy=true;
  try{await signalArchiveJob;const recent=collectSignalSnapshots(workspaceState()).slice(0,signalArchive.maxSessions).reverse();
   for(const snapshot of recent)if(!signalArchive.entries.some(e=>e.id===(snapshot.sessionId??snapshot.id)))await queueSignalArchive(snapshot);
  }finally{signalArchiveBatchBusy=false;boardSync?.render();}
 })();return signalArchiveBatch;
}
async function restoreArchivedRace(recovered,sessionId){
 if(recovered.status!=='finished')return;
 const snapshot={...recovered.snapshot(),sessionId};
 await hydrateSignalArchive({signalArchive,history:[snapshot]});
 if(snapshot.signalHistory)recovered.signalHistory=snapshot.signalHistory;
}
async function applyBoardState(state,{preserveLocalSignals=true}={}){
 const backup=structuredClone({...workspaceState(),schema:1,savedAt:new Date().toISOString()});
 await saveBrowserBackup('laptimer-esp32.before-board',backup);
 // Keep local signal traces when the saved timing result is exactly the same.
 const traces=new Map();const collect=v=>{if(!v||typeof v!=='object')return;if(v.signalHistory)traces.set(JSON.stringify(workspaceSnapshot({history:[v]}).history[0]),v.signalHistory);for(const [k,item]of Object.entries(v))if(k!=='signalHistory')if(Array.isArray(item))item.forEach(collect);else if(item&&typeof item==='object')collect(item);};if(preserveLocalSignals)collect(workspaceState());
 const restore=v=>{if(!v||typeof v!=='object')return;if(v.schema===1&&v.pilots&&v.events){const trace=traces.get(JSON.stringify(workspaceSnapshot({history:[v]}).history[0]));if(trace)v.signalHistory=trace;}for(const [k,item]of Object.entries(v))if(k!=='signalHistory')if(Array.isArray(item))item.forEach(restore);else if(item&&typeof item==='object')restore(item);};if(preserveLocalSignals)restore(state);
 const restored=await hydrateSignalArchive(state);if(restored.warnings.length)toast(language==='en'?'Some waveforms could not be recovered. Event results are preserved.':'Algunas señales no se pudieron recuperar. Los resultados del evento se conservan.');
 signalArchive=readSignalArchive(state.signalArchive);
 pilots=state.pilots;settings=state.settings;eventStore=state.eventStore;pilotScope=eventStore.pilotScope??(eventStore.activeId??'free');calibrationProfiles=readProfiles(state.calibrationProfiles);deviceBinding=state.deviceBinding;history=state.history;timerMode=state.timerContext?.mode==='event'?'event':'free';eventCursor=state.timerContext?.cursor??null;linkedHeat=timerMode==='event'?eventCursor:null;lastSelectedEventId=eventStore.activeId;readyThresholds.clear();
 race=new Race(timerPilots(),sessionRules());countdownAt=null;archived=false;raceSessionId=crypto.randomUUID();
 for(const event of eventStore.events)for(const heat of [...event.practice,...event.qualifying,...event.finals.flatMap(s=>s.heats)])if(heat.status==='running')heat.status='interrupted';
 syncTimerContext(true);save();renderPilots();renderSettings();renderHistory();eventView.render();renderRace();
}
function savedBindingResult(){const event=eventStore.events.find(e=>e.id===deviceBinding?.linkedHeat?.eventId);return event&&findHeat(event,deviceBinding.linkedHeat.heatId)?.result;}
function currentHeat(){const event=eventStore.events.find(e=>e.id===linkedHeat?.eventId);return event?{event,heat:findHeat(event,linkedHeat.heatId)}:null;}
function timerPilots(){const linked=currentHeat();return (linked?.heat?linked.heat.pilotIds.map((id,i)=>({...linked.event.slots[i],id,name:linked.event.roster.find(p=>p.id===id)?.name,enabled:true})):scopedPilots(pilots,eventStore)).map(p=>({...withCalibration(p,calibrationProfiles),...readyThresholds.get(`${p.id}@${p.frequency}`)}));}
function calibrationPilots(){return race.pilots.map(p=>withCalibration(p,calibrationProfiles));}
function sessionRules(){const linked=currentHeat();if(linked?.heat?.phase==='finals'){const stage=linked.event.finals.find(s=>s.heats.some(h=>h.id===linked.heat.id));return {...settings,mode:'laps',targetLaps:stage?.finalLaps??linked.event.rules.finalLaps??3,startMode:'tone'};}return {...settings,...(linked?.heat?{mode:linked.heat.phase==='practice'?'training':'race'}:{})};}
function checkpointHeat(status='running'){
  const linked=currentHeat();if(linked?.heat)saveHeatResult(linked.event,linked.heat.id,{...race.snapshot(now(),{includeSignal:status!=='running'}),sessionId:raceSessionId},status);
}
function selectedTimerEvent(){return eventStore.events.find(e=>e.id===eventStore.activeId);}
function phaseName(phase){return phase==='practice'?'Entrenamiento':phase==='qualifying'?'Clasificación':'Finales';}
function showEventProgram(){
  const linked=currentHeat();eventView.tab=linked?.heat?.phase==='practice'?'practice':linked?.heat?.phase==='qualifying'?'qualifying':'finals';
  if(linked?.heat){eventView.page=['practice','qualifying'].includes(linked.heat.phase)?heatRoundPage(linked.event,linked.heat.phase,linked.heat.id):0;if(linked.heat.status==='interrupted')eventView.details=linked.heat.id;}
  eventView.render();location.hash='evento';
}
function syncTimerContext(force=false,render=true){
  if(timerMode!=='event'||isBusy())return;
  const event=selectedTimerEvent();if(!event){timerMode='free';linkedHeat=null;return;}
  let heat=eventCursor?.eventId===event.id?findHeat(event,eventCursor.heatId):null;
  if(!heat)heat=eventRaceStep(event).heat;
  if(!heat){linkedHeat=null;eventCursor={eventId:event.id,heatId:null};return;}
  const same=linkedHeat?.eventId===event.id&&linkedHeat?.heatId===heat.id;
  if(heat.status==='pending'&&!heat.result){if(force||!same||race.status!=='ready')prepareHeat(event,heat,{render});}
  else{
    linkedHeat={eventId:event.id,heatId:heat.id};eventCursor={...linkedHeat};
    if(heat.result&&(force||!same||race.status==='ready')){race=Race.fromCheckpoint(heat.result);if(heat.status==='complete')race.reason=heat.result.reason??'manual';archived=true;countdownAt=null;}
  }
}
function renderRaceContext(){
  const busy=isBusy(),picker=$('#race-context-mode'),event=selectedTimerEvent();
  picker.value=timerMode;picker.disabled=busy;picker.querySelector('[value=event]').disabled=!eventStore.events.length;
  $('#race-event-picker').hidden=timerMode!=='event';
  const eventPicker=$('#race-context-event');
  eventPicker.innerHTML=eventStore.events.map(e=>`<option data-user-text value="${esc(e.id)}" ${e.id===event?.id?'selected':''}>${esc(e.rules.name)}</option>`).join('');eventPicker.disabled=busy;
  $('#race-manage-event').hidden=timerMode==='event';
}
function nextEventAction(){
  const event=selectedTimerEvent();if(!event)return;
  const linked=currentHeat();
  if(linked?.heat&&linked.heat.status!=='complete'){showEventProgram();return;}
  const step=eventRaceStep(event,linked?.heat?.id);
  if(step.kind==='next-round'){nextFinalStage(event);prepareHeat(event,event.finals.at(-1).heats[0]);save();eventView.render();renderRace();}
  else if(step.kind==='heat'){prepareHeat(event,step.heat);save();renderRace();}
  else{eventView.tab=step.kind==='review'?(step.heat.phase==='practice'?'practice':step.heat.phase==='qualifying'?'qualifying':'finals'):'finals';eventView.details=step.heat?.id??null;eventView.render();location.hash='evento';}
}
function toast(message) {
  $('#toast').textContent = message;
  localize($('#toast'),language);
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 4000);
}
function channelName(pilot) { return channelLabel(pilot); }
function pilotColor(id) {
  const palette=theme==='light'?['#5d8122','#3f70af','#a76535','#8460af','#278777','#a34e77','#8c761b','#4a8755']:colors;
  return palette[Math.max(0,pilots.findIndex(p=>p.id===id))%palette.length];
}
function isBusy() { return race.status === 'running' || countdownAt !== null || flashing; }
function showInfo() { $('#info-dialog').showModal(); }
function tone(high = false) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.frequency.value = high ? 1000 : 600;
    gain.gain.setValueAtTime(.055, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .12);
    oscillator.connect(gain); gain.connect(audio.destination);
    oscillator.start(); oscillator.stop(audio.currentTime + .13);
  } catch { /* audio is optional */ }
}
function speak(pilot, time) {
  if (!settings.voice || !('speechSynthesis' in window)) return;
  const speech = new SpeechSynthesisUtterance(language==='en'?`${pilot.name}, ${(time/1000).toFixed(1)} seconds`:`${pilot.name}, ${(time / 1000).toFixed(1).replace('.', ',')} segundos`);
  speech.lang = language==='en'?'en-GB':'es-ES'; speech.rate = 1.15;
  if (speechSynthesis.pending) speechSynthesis.cancel();
  speechSynthesis.speak(speech);
}
function setupSchedule() {
  if(race.source==='device'){race.signalHistory??={schema:1,source:'device',timing:'peak',intervalMs:20,series:race.pilots.map(p=>({pilotId:p.id,frequency:p.frequency,initialThresholds:{enter:p.enter,exit:p.exit},samples:[]}))};schedule.clear();peakPasses=null;return;}
  signalSampleAt=0;lastSignalSaveAt=now();readyThresholds.clear();
  race.signalHistory={schema:1,source:'simulation',timing:'peak',intervalMs:SIGNAL_INTERVAL_MS,series:race.pilots.map(p=>({pilotId:p.id,frequency:p.frequency,initialThresholds:{enter:p.enter,exit:p.exit},samples:[]}))};
  peakPasses=new PeakPassQueue(race.pilots);race.pendingManual=[];
  schedule = new Map(race.pilots.map((p, i) => [p.id, { due: race.startedAt + 3000 + i * 850, period: 13200 + i * 1850, cycle: 0 }]));
}
function recordRaceSignals(t,finish=false){
  if(race.source==='device'||race.status!=='running'||!race.signalHistory)return false;
  const before=race.nextSeq,deadline=race.rules.mode==='race'?race.rules.durationMs:Infinity,end=Math.min(t-race.startedAt,deadline);
  capturingSignals=true;
  try{
    while(signalSampleAt<=end&&signalSampleAt<deadline){
      const at=race.startedAt+signalSampleAt;
      for(const [i,p]of race.pilots.entries()){
        const scheduled=schedule.get(p.id);
        while(at>scheduled.due+2500){scheduled.cycle++;scheduled.due+=scheduled.period+Math.sin(scheduled.cycle*2.7)*1300;}
        const level=Math.round(simulatedPilotLevel(p,scheduled.due-at,at,scheduled.cycle)*10)/10;
        race.signalHistory.series[i].samples.push([signalSampleAt,level]);
        peakPasses.sample(p.id,level,at);
      }
      commitPeakPasses();
      signalSampleAt+=SIGNAL_INTERVAL_MS;
    }
    if(finish||end>=deadline)commitPeakPasses(true);
  }finally{capturingSignals=false;}
  if(race.nextSeq!==before||t-lastSignalSaveAt>=2000){checkpointHeat();save();lastSignalSaveAt=t;}
  return race.nextSeq!==before;
}
async function begin() {
  if(vrxBusy()){toast(language==='en'?'Return from VRX before starting timing.':'Vuelve de VRX antes de iniciar el cronometraje.');return;}
  if(deviceBusy||flashing)return;
  if(hardwareMode){await beginDeviceRace();return;}
  if (isBusy()) {
    if (countdownAt !== null) { countdownAt = null; lastCountdown = null; toast('Salida cancelada.'); }
    else {const t=now();recordRaceSignals(t,true);race.stop(t);finish();}
    renderRace(); return;
  }
  if(timerMode==='event'&&(!currentHeat()?.heat||currentHeat().heat.status!=='pending')){nextEventAction();return;}
  try { race = new Race(timerPilots(), sessionRules()); } catch (e) { toast(e.message); return; }
  raceSessionId=crypto.randomUUID();
  archived = false;
  raceStartedWall = null;
  flashUntil.clear();
  rfView.pauseForRace();
  countdownAt = now() + 3000;
  lastCountdown = null;
  tone();
  renderRace();
}
function newRace() {
  if(timerMode==='event')showEventProgram();
  else{eventView.tab=selectedTimerEvent()?'practice':'setup';eventView.render();location.hash='evento';}
}
function repeatCurrentHeat(){
  if(isBusy()){toast('Termina la manga antes de repetirla.');return;}
  if(timerMode!=='event'){if(race.status!=='finished')return;race=new Race(timerPilots(),sessionRules());archived=false;countdownAt=null;flashUntil.clear();save();renderRace();return;}
  const linked=currentHeat();if(!linked?.heat?.result)return;
  try{
    reopenHeat(linked.event,linked.heat.id);
    prepareHeat(linked.event,linked.heat);save();eventView.render();
    toast('Intento anterior archivado. La misma manga está preparada para repetir.');
  }catch(error){toast(error.message);}
}
function finish() {
  if(race.reason==='cancelled'){deviceBinding=null;race=new Race(timerPilots(),sessionRules());countdownAt=null;archived=false;save();renderRace();return;}
  if (archived || race.status !== 'finished') return;
  archived = true;boardSync?.heatFinished();
  const snapshot = {...race.snapshot(),sessionId:raceSessionId};
  try{checkpointHeat(race.reason==='interrupted'?'interrupted':'complete');}catch(error){toast(error.message);}
  history.unshift({ ...snapshot, id:raceSessionId,eventId:linkedHeat?.eventId,heatId:linkedHeat?.heatId,savedAt:new Date().toISOString(),startedAt:raceStartedWall });
  history = history.slice(0, 30);
  queueSignalArchive({...snapshot,savedAt:history[0].savedAt});
  save();
  eventView.render();
  renderHistory();
  tone(true);
  toast(race.reason === 'time' ? 'Tiempo agotado. Sesión guardada.' : 'Sesión finalizada y guardada.');
}
function commitPeakPasses(finish=false){
  const results=[];
  for(const pass of peakPasses?.drain(finish)??[]){
    const event=commitPass(pass.pilotId,pass.at,pass.source);results.push({...pass,event});
    if(pass.source==='manual')race.pendingManual=race.pendingManual.filter(p=>p.order!==pass.order);
  }
  if(results.length){race.events.sort((a,b)=>a.at-b.at||(a.source==='manual'?1:0)-(b.source==='manual'?1:0)||a.seq-b.seq);race.events.forEach((event,i)=>event.seq=i+1);}
  return results;
}
function addPass(id,at,source='simulation'){
  if(race.source==='device'){device.command(`LT PASS ${race.pilots.findIndex(p=>p.id===id)}`).catch(e=>toast(e.message));return {accepted:false,reason:'pending'};}
  if(source!=='manual')return commitPass(id,at,source);
  recordRaceSignals(at);
  if(race.status!=='running')return {accepted:false,reason:'inactive'};
  const pass=peakPasses.manual(id,at);race.pendingManual.push({...pass,at:at-race.startedAt});
  const result=commitPeakPasses().find(p=>p.order===pass.order)?.event;
  checkpointHeat();save();return result??{accepted:false,reason:'pending'};
}
function commitPass(id,at,source){
  const event=race.pass(id,at,source);
  if(event.seq){flashUntil.set(id,now()+650);if(event.accepted&&event.lapMs!==null)speak(race.pilots.find(p=>p.id===id),event.lapMs);}
  return event;
}

const pencilIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-5-5L4 14z"/></svg>';
function quickEditReason(){if(timerMode!=='free'||isBusy()||vrxBusy()||device.status?.running)return 'Termina la sesión antes de cambiar pilotos o canales.';if(deviceBusy||boardSync?.busy)return 'Espera a que termine la conexión o el guardado.';return null;}
function quickEditBlocked(){return Boolean(quickEditReason());}
function quickEditButton(p,mode){const label=translate(mode==='pilot'?'Cambiar piloto':'Cambiar canal',language)+': '+p.name;return `<button type="button" class="pilot-quick-edit" data-free-edit="${mode}" data-free-pilot="${esc(p.id)}" aria-label="${esc(label)}" title="${esc(label)}" ${quickEditBlocked()?'disabled':''}>${pencilIcon}</button>`;}
let cardLayout=null;
function renderRace() {
  $('#usb-flash').disabled=isBusy()||vrxBusy()||deviceBusy||(Boolean(boardSync?.busy)||signalArchiveJobs>0);
  $('#start-race').disabled=flashing||vrxBusy()||deviceBusy;
  const standings = race.standings();
  $('#active-count').textContent = `${race.pilots.length} pilotos`;
  $('#pilot-caption').textContent = `${race.pilots.length} pilotos activos`;
  const linked=currentHeat(),eventMode=timerMode==='event',heat=linked?.heat;
  $('#race-mode-label').textContent=eventMode?`Evento · ${heat?(heat.phase==='finals'?finalRoundName(linked.event.finals.find(s=>s.heats.some(h=>h.id===heat.id))):phaseName(heat.phase)):'Finales'}`:race.rules.mode==='race'?'CARRERA POR TIEMPO':'ENTRENAMIENTO LIBRE';
  $('#start-label').textContent = race.rules.startMode === 'tone' ? 'Salida conjunta' : 'Inicio al primer paso';
  $('#race-name').textContent = eventMode?(heat?(heat.gwlCode??`Manga ${heat.number}`):selectedTimerEvent()?.champion?'Programa completado':'Preparar finales') : race.status === 'finished' ? 'Una sesión más cerca.' : race.status === 'running' ? 'Tu mejor vuelta te espera.' : 'Una nueva oportunidad.';
  const state = countdownAt !== null ? 'Cuenta atrás' : heat?.status==='complete'?'Manga completada':race.reason==='interrupted'?'Interrumpida':{ ready: 'Preparado', running: 'En pista', finished: 'Finalizado' }[race.status];
  $('#race-state').textContent = state;
  $('#race-state').classList.toggle('running', race.status === 'running');
  let action=isBusy()?(countdownAt!==null?'Cancelar salida':eventMode?`Terminar manga ${heat.gwlCode??heat.number}`:'Terminar sesión'):eventMode&&heat?.status==='pending'?`Iniciar manga ${heat.gwlCode??heat.number}`:'Iniciar sesión';
  if(eventMode&&!isBusy()&&heat?.status!=='pending'){
    const step=eventRaceStep(selectedTimerEvent(),heat?.id);
    action=step.kind==='heat'?(heat&&step.heat.phase!==heat.phase?step.heat.phase==='qualifying'?'Pasar a clasificación':'Pasar a finales':`Siguiente manga · ${step.heat.gwlCode??step.heat.number}`):step.kind==='review'?`Revisar manga ${step.heat.gwlCode??step.heat.number}`:step.kind==='complete'?'Ver resultado final':step.kind==='next-round'?`Pasar a ${step.roundName}`:'Preparar finales';
  }
  $('#start-race').innerHTML=`<span>${isBusy()?'■':'▶'}</span> <span>${esc(action)}</span>`;
  $('#new-race').textContent='Ver mangas';renderRaceContext();
  $('#select-thresholds').textContent='Revisar señal y vueltas';
  $('#select-thresholds').disabled=race.status!=='finished'||!((currentHeat()?.heat?.result)||history.some(h=>h.id===raceSessionId));
  $('#start-race').classList.toggle('danger', isBusy());
  $('#new-race').disabled = !eventStore.events.length;
  const repeatLocked=heat&&(heat.phase==='qualifying'&&linked.event.finals.length||heat.phase==='finals'&&!linked.event.finals.at(-1)?.heats.some(h=>h.id===heat.id));
  $('#repeat-heat').hidden=false;
  $('#repeat-heat').disabled=isBusy()||(eventMode?(!heat?.result||!['complete','interrupted'].includes(heat.status)||Boolean(repeatLocked)):race.status!=='finished');
  $('#repeat-heat').textContent=eventMode?(heat?`Repetir manga ${heat.gwlCode??heat.number}`:'Repetir manga'):'Repetir sesión';
  $('#export-race').disabled = !race.pilots.some(p => p.laps.length);
  const nextLayout=JSON.stringify([language,hardwareMode,timerMode,race.rules.mode,race.rules.targetLaps,race.pilots.map(p=>[p.id,p.name,p.frequency])]);
  if(cardLayout!==nextLayout){cardLayout=nextLayout;$('#pilot-cards').innerHTML = race.pilots.map(p => {
    const row = standings.find(r => r.id === p.id);
    return `<article class="pilot-card" data-card="${esc(p.id)}" style="--pilot-color:${pilotColor(p.id)}"><div class="pilot-top"><div class="pilot-identity"><span class="pilot-name" data-user-text>${esc(p.name)}</span>${timerMode==='free'?quickEditButton(p,'pilot'):''}</div><div class="pilot-channel-tools"><span class="channel-tag">${channelName(p)}</span>${timerMode==='free'?quickEditButton(p,'channel'):''}</div></div><div class="pilot-frequency">${p.frequency} MHz</div><div class="pilot-times"><div><div class="lap-number ${row.last === null ? 'empty' : ''}">${formatTime(row.last)}</div><div class="lap-caption">ÚLTIMA VUELTA</div></div><div><div class="lap-number current-lap empty" data-current-lap="${esc(p.id)}">—</div><div class="lap-caption">VUELTA EN CURSO</div></div></div><div class="pilot-stats"><span>VUELTAS<b>${row.count.toString().padStart(2,'0')}${race.rules.mode==='laps'?' / '+race.rules.targetLaps:''}</b></span><span>MEJOR<b>${formatTime(row.best)}</b></span><span>PROMEDIO<b>${formatTime(row.average)}</b></span></div><button type="button" class="signal-zoom" data-live-pilot="${esc(p.id)}" aria-label="${esc(translate('Ampliar señal y editar umbrales',language))}: ${esc(p.name)}" title="${esc(translate('Ampliar señal y editar umbrales',language))}"><canvas class="signal-chart" data-signal="${esc(p.id)}" data-thresholds="true" role="img" aria-label="Señal de ${esc(p.name)}"></canvas></button><button class="pilot-pass" data-pass="${esc(p.id)}" ${race.status !== 'running'||(race.rules.mode==='laps'&&p.finishedAt!==null) ? 'disabled' : ''}>${hardwareMode?'+ Paso manual':'+ Simular paso manual'}</button></article>`;
  }).join('');
  }
  for(const card of $('#pilot-cards').children){const p=standings.find(p=>p.id===card.dataset.card);if(!p)continue;const last=card.querySelector('.pilot-times .lap-number');last.textContent=formatTime(p.last);last.classList.toggle('empty',p.last===null);const stats=card.querySelectorAll('.pilot-stats b');stats[0].textContent=p.count.toString().padStart(2,'0')+(race.rules.mode==='laps'?' / '+race.rules.targetLaps:'');stats[1].textContent=formatTime(p.best);stats[2].textContent=formatTime(p.average);card.querySelector('.pilot-pass').disabled=race.status!=='running'||race.rules.mode==='laps'&&p.finishedAt!==null;}
  for(const button of $('#pilot-cards').querySelectorAll('[data-free-edit]'))button.disabled=quickEditBlocked();
  $('#standings').innerHTML = standings.map((p, i) => `<tr><td><span class="pos ${i === 0 && p.count ? 'first' : ''}">${String(i + 1).padStart(2,'0')}</span></td><td><span class="row-pilot" data-user-text><i style="background:${pilotColor(p.id)}"></i>${esc(p.name)}</span></td><td>${p.count}</td><td>${formatTime(p.last)}</td><td class="best">${formatTime(p.best)}</td><td>${formatTime(p.best3)}</td><td>${p.count ? formatTime(p.total) : '—'}</td></tr>`).join('');
  $('#activity').innerHTML = race.events.length ? race.events.slice(-20).reverse().map(e => {
    const p = race.pilots.find(p => p.id === e.pilotId);
    const title = !e.accepted ? 'Descartada · vuelta corta' : e.lapMs === null ? 'Inicio individual' : `Vuelta ${race.events.filter(x => x.pilotId === p.id && x.accepted && x.lapMs !== null && x.seq <= e.seq).length}${e.source === 'manual' ? ' · manual' : ''}`;
    return `<div class="activity-row ${!e.accepted ? 'rejected' : ''}" style="--pilot-color:${pilotColor(p.id)}"><span class="event-icon">${e.accepted ? '✓' : '!'}</span><div class="event-copy"><strong data-user-text>${esc(p.name)}</strong><small>${title} · ${formatTime(e.at,1)} s</small></div><span class="event-time">${formatTime(e.lapMs)}</span></div>`;
  }).join('') : '<div class="activity-empty"><span>◎</span>La meta está esperando.<br>Inicia una sesión para ver los pasos.</div>';
  $('.panel-foot').textContent = race.rules.startMode==='tone'?'La señal de salida inicia el tiempo individual. Las vueltas cortas se muestran como descartadas.':'La primera pasada inicia el tiempo individual. Las vueltas cortas se muestran como descartadas.';
  drawCharts(); updateClock(now());updateCurrentLaps(now());localize($('#page-carrera'),language);
}
function updateClock(t) {
  if (countdownAt !== null) {
    $('#race-clock').textContent = String(Math.max(1, Math.ceil((countdownAt - t) / 1000)));
    $('#timer-label').textContent = translate('PREPARADOS',language);
    $('#timer-note').textContent = translate('Salida en unos segundos…',language);
    return;
  }
  let ms = race.elapsed(t);
  const remaining = race.rules.mode === 'race';
  if (remaining) ms = Math.max(0, race.rules.durationMs - ms);
  const tenths = Math.floor(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor(tenths / 10) % 60;
  const clockHtml=`${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}<span>.${tenths % 10}</span>`;
  if($('#race-clock').innerHTML!==clockHtml)$('#race-clock').innerHTML=clockHtml;
  $('#timer-label').textContent = translate(remaining ? 'TIEMPO RESTANTE' :race.rules.mode==='laps'?`FINAL · ${race.rules.targetLaps} VUELTAS`:'TIEMPO DE SESIÓN',language);
  $('#timer-note').textContent = translate(race.status === 'finished' ? 'Resultados guardados en este navegador.' : race.status === 'running' ? race.rules.mode==='laps'?'Completa las vueltas para cruzar la meta.':race.source==='device'?'Cronometraje ESP32-C5 · USB':'Tiempos de simulación · reloj del navegador' : 'Pulsa iniciar y despega.',language);
}
function updateCurrentLaps(t) {
  document.querySelectorAll('[data-current-lap]').forEach(element=>{
    const elapsed=race.currentLapMs(element.dataset.currentLap,t);
    const pilot=race.pilots.find(p=>p.id===element.dataset.currentLap),finished=race.rules.mode==='laps'&&pilot?.finishedAt!=null;
    element.textContent=finished?translate('Meta',language):formatTime(elapsed,1);element.nextElementSibling.textContent=translate(finished?'Finalizado':'VUELTA EN CURSO',language);
    element.classList.toggle('empty',elapsed===null&&!finished);
  });
}
function editorEvent(){return eventStore.events.find(e=>e.id===pilotScope);}
function editorPilots(){return scopedPilots(pilots,eventStore,pilotScope);}
function pilotEditBlocked(){return isBusy()||vrxBusy()||deviceBusy||Boolean(boardSync?.busy)||Boolean(device.status?.running);}
function applyPilotList(next){
 if(pilotEditBlocked())throw Error('Termina la sesión antes de cambiar pilotos o canales.');
 pilots=setScopedPilots(pilots,eventStore,pilotScope,next);save();renderPilots();eventView.render();
 if(race.status==='ready'&&countdownAt===null){race=new Race(timerPilots(),sessionRules());renderRace();}
}
function renderPilots() {
  if(pilotScope!=='free'&&!editorEvent())pilotScope='free';
  const list=editorPilots(),event=editorEvent(),blocked=pilotEditBlocked();
  $('#nav-count').textContent = list.length;
  $('#pilot-context').innerHTML=`<option value="free" ${!event?'selected':''}>${translate('Sesión libre',language)}</option>`+eventStore.events.map(e=>`<option data-user-text value="${esc(e.id)}" ${e.id===pilotScope?'selected':''}>${esc(e.rules.name)}</option>`).join('');
  $('#pilot-scope-note').textContent=event?'Inscritos de este evento. Añade pilotos a las mangas con el lápiz; los canales se asignan por puesto.':'Pilotos de sesión libre. Activa los que van a volar.';
  $('#add-pilot').disabled = blocked||pilots.length >= 128;
  $('#bulk-pilot-add').disabled=blocked;$('#import-pilots').disabled=blocked;
  $('#export-pilots').disabled=!list.length;
  $('#pilot-event-channels').hidden=!event;
  $('#pilot-event-channels').innerHTML=event?`<h3>Canales por puesto de manga</h3><div class="event-seat-channels">${event.slots.map((p,i)=>{const selected=selectionFor(p),band=BANDS.find(b=>b.code===selected.band);return `<div class="event-seat-channel" data-event-seat="${i}"><strong>${translate('Puesto',language)} ${i+1}</strong><label>Banda<select data-seat-field="band" ${blocked?'disabled':''}>${BANDS.map(b=>`<option value="${b.code}" ${b.code===selected.band?'selected':''}>${b.code} · ${b.name}</option>`).join('')}<option value="manual" ${!band?'selected':''}>Manual</option></select></label><label>Canal<select data-seat-field="channel" ${!band||blocked?'disabled':''}>${band?band.frequencies.map((f,n)=>`<option value="${n+1}" ${n+1===selected.channel?'selected':''}>${band.code}${n+1}</option>`).join(''):'<option>—</option>'}</select></label><label>MHz<input data-seat-field="frequency" type="number" min="5300" max="6000" value="${p.frequency}" ${band?'readonly':''} ${blocked?'disabled':''}></label></div>`;}).join('')}</div>`:'';
  $('#pilot-editor').innerHTML = (event?'':'<p class="band-help subtle">Selecciona banda y canal: los MHz se actualizan automáticamente. Usa Manual para introducir otra frecuencia.</p>') + list.map((p, i) => {
    const selected = selectionFor(p);
    const band = BANDS.find(b => b.code === selected.band);
    return `<div class="pilot-edit-row" data-pilot="${esc(p.id)}" style="--pilot-color:${colors[i%colors.length]}"><span class="pilot-index">${String(i+1).padStart(2,'0')}</span><label class="pilot-name-field">Nombre del piloto<input data-field="name" value="${esc(p.name)}" maxlength="32" required></label><label class="pilot-band-field" ${event?'hidden':''}>Banda<select data-field="band">${BANDS.map(b=>`<option value="${b.code}" ${b.code===selected.band?'selected':''}>${b.code} · ${b.name}</option>`).join('')}<option value="manual" ${selected.band==='manual'?'selected':''}>Manual</option></select></label><label class="pilot-channel-field" ${event?'hidden':''}>Canal<select data-field="channel" ${band?'':'disabled'}>${band?band.frequencies.map((frequency,n)=>`<option value="${n+1}" ${n+1===selected.channel?'selected':''}>${band.code}${n+1}</option>`).join(''):'<option value="">—</option>'}</select></label><label class="pilot-mhz-field" ${event?'hidden':''}>Frecuencia (MHz)<input data-field="frequency" type="number" min="5300" max="6000" step="1" value="${p.frequency}" ${band?'readonly':''} required></label><label class="checkbox-label" ${event?'hidden':''}><input data-field="enabled" type="checkbox" ${p.enabled ? 'checked' : ''}> Activo</label><button class="remove-pilot" data-remove="${esc(p.id)}" aria-label="Eliminar ${esc(p.name)}">Eliminar</button></div>`;
  }).join('');
  $('#pilot-editor').classList.toggle('event-roster-editor',Boolean(event));
  $('#pilot-editor').querySelectorAll('input,select,button').forEach(el=>{if(blocked)el.disabled=true;});
  localize(document.body,language);
}
function renderCalibration(){calibrationView.render();}
function renderHistory() {
  $('#export-history').disabled = !history.length;
  $('#history-list').innerHTML = history.length ? history.map(h=>{
    const lapCount = h.pilots.reduce((sum,p)=>sum+p.laps.length,0);
    const date = new Intl.DateTimeFormat(language==='en'?'en-GB':'es-ES',{dateStyle:'medium',timeStyle:'short'}).format(new Date(h.savedAt));
    return `<article><div class="history-row"><div><span class="mini-tag">${h.source==='device'?'ESP32-C5':'SIMULACIÓN'}</span><h3>${h.rules.mode==='race'?'Carrera por tiempo':h.rules.mode==='laps'?'Final por vueltas':'Entrenamiento libre'}</h3><p>${esc(date)}</p></div><div class="history-meta">${h.pilots.length} pilotos · ${lapCount} vueltas<br>${formatTime(h.elapsedMs,1)} s de sesión</div><button class="text-button" data-history-review="${esc(h.id)}">Revisar señal y vueltas</button><button class="text-button" data-history-view="${esc(h.id)}">Ver vueltas</button><button class="button secondary small" data-history-csv="${esc(h.id)}">CSV</button></div><div id="detail-${esc(h.id)}" class="history-detail" hidden></div></article>`;
  }).join('') : '<div class="history-empty">Tu historial empieza en la próxima salida.<br>Las sesiones aparecerán aquí cuando las termines.</div>';
}
function renderSettings() {
  portableBackupView?.render();
  const f = $('#settings-form');
  f.elements.mode.value = settings.mode;
  f.elements.duration.value = settings.durationMs / 1000;
  f.elements.minLap.value = settings.minLapMs / 1000;
  f.elements.startMode.value = settings.startMode;
  f.elements.voice.checked = settings.voice;
}
const pages = {
  vrx:['VRX'],
  evento: ['Evento','Toda la carrera, de un vistazo.','Entrenamientos, clasificación y eliminatorias hasta la final.'],
  carrera: ['Carrera','Tu sesión de vuelo.','Cada paso cuenta. Cada vuelta, un poco más rápido.'],
  pilotos: ['Pilotos y canales','Tu equipo, en frecuencia.','Prepara la parrilla antes de la siguiente salida.'],
  revision:['Revisión de señal y vueltas'],
  calibracion: ['Calibración','El momento exacto.','Explora cómo cambia la detección con la señal.'],
  analizador: ['Analizador RF','Elige dónde volar.','Explora el espectro y compara canales antes de la salida.'],
  historial: ['Historial','Cada sesión deja huella.','Vuelve a tus tiempos. Encuentra dónde has mejorado.'],
  ajustes: ['Ajustes','A tu manera de volar.','Define las reglas y prepara tu siguiente sesión.'],
};
function navigate() {
  const previous=currentPage;
  currentPage = location.hash.slice(1) in pages ? location.hash.slice(1) : 'carrera';
  document.querySelectorAll('.page').forEach(p => { p.hidden = p.id !== `page-${currentPage}`; });
  document.querySelectorAll('nav a').forEach(a => { a.classList.toggle('active',a.dataset.page === currentPage); if(a.dataset.page===currentPage)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current'); });
  const [label] = pages[currentPage];
  $('#breadcrumb').textContent=label;$('#page-title').textContent=label;
  if(currentPage==='carrera'){syncTimerContext();renderRace();}
  if(currentPage==='pilotos')renderPilots();if(currentPage==='calibracion')renderCalibration();if(currentPage==='historial')renderHistory();if(currentPage==='ajustes')renderSettings();
  if(currentPage==='vrx')vrxView?.refreshLanguage();
  if(previous==='vrx'&&currentPage!=='vrx'&&vrxView?.active)leaveVrx({reconnect:true}).catch(error=>toast(error.message));
  if(currentPage==='analizador')rfView.render();
  if(currentPage==='evento')eventView.render();
  if(currentPage==='revision')reviewView.open(reviewSelection);
  drawCharts();renderDevice();localize(document.body,language);
}
function pilotSignalSource(id){
  const pilot=race.pilots.find(p=>p.id===id);if(!pilot)return null;
  const t=now(),ready=race.status==='ready',at=ready?t:race.elapsed(t),series=race.signalHistory?.series.find(s=>s.pilotId===id&&s.frequency===pilot.frequency),preview=ready?calibrationView.histories.get(`${pilot.id}@${pilot.frequency}`):null;
  return {pilot,running:race.status==='running',editable:true,finished:race.status==='finished',samples:preview?preview.map(s=>[s.at,s.level]):signalWindow(series?.samples,at),markers:ready?[]:lapMarkers(race.events,id,Math.max(0,at-20000),at),at,elapsed:formatTime(race.elapsed(t)),last:formatTime(pilot.laps.at(-1)??null),current:formatTime(race.currentLapMs(id,t))};
}
function drawCharts() {
  document.querySelectorAll('canvas[data-signal]').forEach(canvas => {
    if (!canvas.getClientRects().length) return;
    const id=canvas.dataset.signal,source=pilotSignalSource(id);if(!source)return;
    const dpr=Math.min(window.devicePixelRatio || 1,2),rect=canvas.getBoundingClientRect(),width=rect.width,height=rect.height;
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    const color=pilotColor(id),y=v=>height-5-v/100*(height-10),start=source.at-20000,x=at=>(at-start)/20000*width,points=source.samples.filter(s=>s[0]>=start);
    canvas.setAttribute('aria-description',`${translate('Vueltas registradas en esta ventana',language)}: ${source.markers.length}`);
    ctx.strokeStyle=theme==='light'?'#d4dfcb':'#34412b';ctx.lineWidth=.5;
    [25,50,75].forEach(v=>{ctx.beginPath();ctx.moveTo(0,y(v));ctx.lineTo(width,y(v));ctx.stroke();});
    const p=source.pilot;
    [p.enter,p.exit].forEach((value,i)=>{ctx.setLineDash([4,4]);ctx.strokeStyle=i?'#9aaa82':'#d6ed91';ctx.beginPath();ctx.moveTo(0,y(value));ctx.lineTo(width,y(value));ctx.stroke();});ctx.setLineDash([]);
    if(points.length){
      ctx.beginPath();points.forEach(([at,v],i)=>{i?ctx.lineTo(x(at),y(v)):ctx.moveTo(x(at),y(v));});ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();ctx.lineTo(x(points.at(-1)[0]),height);ctx.lineTo(x(points[0][0]),height);ctx.closePath();
      const gradient=ctx.createLinearGradient(0,0,0,height);gradient.addColorStop(0,color+'30');gradient.addColorStop(1,color+'00');ctx.fillStyle=gradient;ctx.fill();
    }
    for(const e of source.markers){ctx.strokeStyle=e.source==='manual'?'#bc97dc':color+'99';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x(e.at),2);ctx.lineTo(x(e.at),height-2);ctx.stroke();}
  });
}

function download(content, name, type) {
  const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function exportCsv(snapshot) { download(raceCsv(snapshot,language),`laptimer-${snapshot.source==='device'?'esp32':'simulation'}-${new Date().toISOString().slice(0,10)}.csv`,'text/csv;charset=utf-8'); }


function renderDevice(){
  receiverGainView?.update();
  for(const button of document.querySelectorAll('[data-free-edit]'))button.disabled=quickEditBlocked();
  const en=language==='en',connected=device.connected;
  $('#hardware-firmware-label').textContent=(connected?(en?'INSTALLED FIRMWARE ':'FIRMWARE INSTALADO '):(en?'INCLUDED FIRMWARE ':'FIRMWARE INCLUIDO '))+(connected?device.status?.version??'—':'0.3.7');
  $('#hardware-firmware-value').textContent='USB · '+(connected?device.status?.version??'—':'0.3.7');
  $('.hardware-panel h2').textContent=connected?(en?'ESP32-C5 connected by USB.':'ESP32-C5 conectado por USB.'):(en?'ESP32-C5 USB connection.':'Conexión USB con el ESP32-C5.');
  $('#usb-open').textContent=vrxBusy()?(en?'Return to Laptimer':'Volver a Laptimer'):currentPage==='vrx'&&connected?(en?'Connect VRX':'Conectar VRX'):connected?(en?'Disconnect ESP32':'Desconectar ESP32'):(en?'Connect ESP32':'Conectar ESP32');$('#usb-open').disabled=deviceBusy||flashing||(Boolean(boardSync?.busy)||signalArchiveJobs>0);
  $('#usb-flash').disabled=isBusy()||vrxBusy()||deviceBusy||Boolean(boardSync?.busy);
  $('.connection').textContent=vrxView?.session.transport.connected?(en?'Connected ESP32 C5 · VRX':'Conectado ESP32 C5 · VRX'):(hardwareMode||currentPage==='vrx')?(connected?(en?'Connected ESP32 C5':'Conectado ESP32 C5'):en?'ESP32 disconnected':'ESP32 desconectado'):en?'Simulator active':'Simulador activo';
  $('.connection').dataset.state=(connected||vrxView?.session.transport.connected)?'connected':(hardwareMode||currentPage==='vrx')?'disconnected':'simulation';
  $('.demo-banner').hidden=hardwareMode||currentPage==='vrx';
  $('#use-simulator').hidden=!hardwareMode;
  $('.demo-banner strong').textContent=hardwareMode?(connected?'ESP32-C5 · USB':en?'USB disconnected':'USB desconectado'):en?'Simulator mode':'Estás en modo simulador';
  $('.demo-banner div>span').textContent=hardwareMode?(en?'Timing and RF from the board. Passes are saved in flash.':'Cronometraje y señal RF desde la placa. Los pasos se guardan en la flash.'):(en?'Fictitious signals and times. Connect the ESP32 for real data.':'Señales y tiempos ficticios. Conecta el ESP32 para usar datos reales.');
  $('#demo-info').textContent=hardwareMode?(en?'Use simulator':'Volver al simulador'):(en?'How it works':'Cómo funciona');
  $('#recover-device').hidden=!connected;$('#recover-device').disabled=deviceBusy||isBusy()||Boolean(device.status?.running);
  if(typeof rfView!=='undefined')rfView.setDeviceMode(hardwareMode);
}
async function toggleDevice(port=null,{automatic=false}={}){
 if(vrxBusy()){if(automatic)return;await leaveVrx();}
 if(deviceBusy||flashing||boardSync?.busy)return;
 if(device.connected){usbReconnect.clear();await device.disconnect();boardSync?.disconnect();renderDevice();return;}
 if(isBusy()&&race.source!=='device'){toast('Termina la simulación antes de conectar el ESP32.');return;}
 deviceBusy=true;renderDevice();
 try{
  await backfillSignalArchive();
  const status=await device.connect(port);usbReconnect.remember(device.port);hardwareMode=true;nativeLevels.clear();rfView.resetForDevice();
  if(!await boardSync.connect()){renderRace();return;}
  if(deviceBinding){
   recoveringDevice=true;nativeRecords.clear();await device.journal(deviceBinding.firstSeq??1);recoveringDevice=false;
   const records=[...nativeRecords.values()].filter(e=>e.boot===deviceBinding.boot&&e.session===deviceBinding.session);
   if(records.length){
    const active=status.running&&status.boot===deviceBinding.boot&&status.session===deviceBinding.session;
    if(shouldRecoverDeviceSession(records,deviceBinding,history,{active,heatResult:savedBindingResult()})){
    // Decode before exposing a finished race to the render loop, which archives it.
    const recovered=deviceRace(records,deviceBinding.pilots,{running:active,startAt:active?device.offset+status.start_at:0});
    if(!active)await restoreArchivedRace(recovered,deviceBinding.webId);
    race=recovered;
    raceSessionId=deviceBinding.webId;linkedHeat=deviceBinding.linkedHeat;timerMode=linkedHeat?'event':'free';raceStartedWall=deviceBinding.startedAt;countdownAt=active&&race.startedAt>now()?race.startedAt:null;archived=false;
    setupSchedule();if(!active){history=history.filter(h=>h.id!==raceSessionId);finish();}else{checkpointHeat();save();}
    }
   }
  }
  if(status.running&&(!deviceBinding||deviceBinding.boot!==status.boot||deviceBinding.session!==status.session)){recoveringDevice=true;nativeRecords.clear();await device.journal();recoveringDevice=false;const records=[...nativeRecords.values()].filter(e=>e.boot===status.boot&&e.session===status.session);race=deviceRace(records,null,{running:true,startAt:device.offset+status.start_at});raceSessionId=crypto.randomUUID();linkedHeat=null;timerMode='free';archived=false;countdownAt=race.startedAt>now()?race.startedAt:null;deviceBinding={session:status.session,boot:status.boot,pilots:structuredClone(race.pilots),webId:raceSessionId,linkedHeat:null,firstSeq:records.find(e=>e.kind===1).seq,startedAt:new Date().toISOString()};setupSchedule();save();}
  if(!status.running)await device.configure(race.pilots,{spectrum:false});else{rfView.pauseForRace();await device.command('SPEC 0 256 40000000 MAX',l=>l==='OK');}
  await receiverGain.connect({apply:!status.running}).catch(error=>toast(error.message));
  toast('ESP32-C5 conectado. Señal RF real activa.');save();renderRace();
 }catch(error){recoveringDevice=false;if(!automatic)toast(error.message);return error;}finally{deviceBusy=false;renderDevice();}
}
async function reconnectDeviceAfterReload(){
 if(currentPage==='vrx'||vrxBusy())return;
 const port=await usbReconnect.authorizedPort(navigator.serial);if(!port)return;
 for(const delay of [0,300,800]){
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  if(!usbReconnect.read()||device.connected||deviceBusy||flashing||boardSync?.busy||isBusy()&&race.source!=='device')return;
  await toggleDevice(port,{automatic:true});
  if(device.connected)return;
 }
 if(usbReconnect.read())toast(language==='en'?'Automatic USB connection failed. Use Connect ESP32.':'No se pudo reconectar automáticamente. Pulsa Conectar ESP32.');
}
async function beginDeviceRace(){
 if(vrxBusy())throw Error('Sal de VRX antes de iniciar el cronometraje.');
 if(!device.connected){toast('Conecta el ESP32 para iniciar o terminar la manga.');return;}
 if(timerMode==='event'&&!isBusy()&&(!currentHeat()?.heat||currentHeat().heat.status!=='pending')){nextEventAction();return;}
 deviceBusy=true;renderDevice();
 try{
  if(isBusy()){
   if(countdownAt!==null&&race.status==='ready'){deviceBinding.cancelled=true;save();}await device.command('LT STOP');countdownAt=null;if(race.status==='running'){race.stop(Math.max(now(),race.startedAt),'manual');finish();}
  }else{
   if(boardSync.blocked)throw Error(language==='en'?'Resolve synchronization in Settings first.':'Resuelve la sincronización en Ajustes antes de iniciar.');
   await Promise.all([signalArchiveJob,signalArchiveBatch]);
   rfView.pauseForRace();
   const next=new Race(timerPilots(),sessionRules()),session=crypto.getRandomValues(new Uint32Array(1))[0]||1;
   race=next;race.source='device';raceSessionId=crypto.randomUUID();archived=false;flashUntil.clear();nativeRecords.clear();
   const prior=await device.refresh();
   deviceBinding={session,boot:prior.boot,pilots:structuredClone(race.pilots),webId:raceSessionId,linkedHeat:linkedHeat?{...linkedHeat}:null,firstSeq:prior.journal_next,startedAt:new Date(Date.now()+3000).toISOString()};
   save();await boardSync.flush();await persistFull();await persistence?.flush();const status=await device.start(session,race.pilots,race.rules);rfView.pauseForRace();race.device={boot:status.boot,session,firstSeq:deviceBinding.firstSeq};
   countdownAt=device.offset+status.start_at;lastCountdown=null;raceStartedWall=deviceBinding.startedAt;save();tone();
  }
 }catch(error){toast(error.message);}finally{deviceBusy=false;renderDevice();renderRace();}
}
let raceRenderPending=false;
function requestRaceRender(){if(raceRenderPending)return;raceRenderPending=true;requestAnimationFrame(()=>{raceRenderPending=false;renderRace();});}
function acceptDeviceEvent(e){
 nativeRecords.set(`${e.boot}:${e.seq}`,e);
 if(recoveringDevice||!deviceBinding||e.boot!==deviceBinding.boot||e.session!==deviceBinding.session)return;
 if(race.device)race.device.lastSeq=Math.max(race.device.lastSeq??0,e.seq);
 if(e.kind===6&&device.status)device.status.running=false;
 if([3,4,5].includes(e.kind)){
  if(race.status==='ready'){race.start(device.offset+(device.status?.start_at??0));countdownAt=null;setupSchedule();}
  const id=race.pilots[e.seat]?.id;if(!id)return;
  const result=race.pass(id,race.startedAt+e.at,e.manual?'manual':'device',`${e.boot}:${e.seq}`);
  if(result.seq){flashUntil.set(id,now()+650);checkpointHeat();save();}
 }else if(e.kind===7){const p=race.pilots[e.seat];if(p){p.enter=e.level;p.exit=e.manual;const series=race.signalHistory?.series[e.seat];if(series)(series.thresholdChanges??=[]).push({at:e.at,enter:e.level,exit:e.manual});}}
 else if(e.kind===6){if(deviceBinding.cancelled&&race.status==='ready'){countdownAt=null;deviceBinding=null;race=new Race(timerPilots(),sessionRules());archived=false;save();renderRace();renderDevice();return;}countdownAt=null;if(race.status==='ready'){race.start(0);setupSchedule();}race.stop(race.startedAt+e.at,race.rules.mode==='race'&&e.at>=race.rules.durationMs?'time':race.rules.mode==='laps'&&race.pilots.every(p=>p.finishedAt!==null)?'laps':'manual');finish();renderDevice();}
 requestRaceRender();
}
function acceptDeviceFrame(type,data){
 if(type===1||type===6){rfView.ingestMetrics(data);return;}
 if(type===2){rfView.ingestDevice(data);return;}
 if(type!==7||!hardwareMode)return;
 const pilot=race.pilots.find(p=>p.frequency===device.channels?.[data.seat]?.frequency)??(race.status==='running'?race.pilots[data.seat]:null);if(!pilot)return;
 // Nearest 64-bit uptime epoch to handle the uint32 RF timestamp rollover.
 const epoch=2**32,boardNow=device.boardNow(),at=data.at+Math.round((boardNow-data.at)/epoch)*epoch,t=device.offset+at;
 nativeLevels.set(data.seat,{at:t,level:data.level});calibrationView.capture([{pilot,level:data.level}],t);
 if(race.source==='device'&&race.status==='running'&&t>=race.startedAt){
  setupSchedule();const series=race.signalHistory.series[data.seat],relative=at-(device.status?.start_at??0),samples=series.samples;
  if(relative>=0&&(race.rules.mode!=='race'||relative<race.rules.durationMs)&&(!samples.length||relative>samples.at(-1)[0]))samples.push([relative,data.level]);
  if(now()-deviceLastSave>=2000){deviceLastSave=now();checkpointHeat();save();}
 }
}
const device=new UsbDevice({onFrame:acceptDeviceFrame,onEvent:acceptDeviceEvent,onState:connected=>{if(!connected){receiverGain?.disconnect();if(boardSync?.connected)boardSync.disconnect();}renderDevice();},onFault:message=>toast(message)});
receiverGain=new ReceiverGain({device,getSaved:()=>savedReceiverGain(settings),onSaved:value=>{settings.receiverGain=value;save();},onChange:()=>receiverGainView?.update(),blocked:()=>deviceBusy||flashing||Boolean(boardSync?.blocked)});
receiverGainView=new ReceiverGainView({control:receiverGain,language:()=>language});
const pagePerformance=new PagePerformance();
const deviceStatusView=new DeviceStatusView({device,performance:pagePerformance,language:()=>language});
const flasherView=new FlasherView({language:()=>language,appBusy:()=>isBusy()||vrxBusy()||deviceBusy||boardSync?.busy||signalArchiveJobs>0,getPort:()=>device.connected?device.port:null,disconnectApp:()=>device.disconnect(),notify:toast,onBusy:busy=>{flashing=busy;renderDevice();renderRace();},onReconnect:port=>toggleDevice(port)});
$('#recover-device').addEventListener('click',async()=>{
 if(isBusy()||deviceBusy||device.status?.running)return;deviceBusy=true;renderDevice();
 try{
  recoveringDevice=true;nativeRecords.clear();await device.journal();recoveringDevice=false;
  const groups=new Map();for(const e of nativeRecords.values()){const key=`${e.boot}:${e.session}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e);}
  for(const [key,records]of groups){const binding=deviceBinding&&key===`${deviceBinding.boot}:${deviceBinding.session}`?deviceBinding:null,id=binding?.webId??`esp32-${key}`;if(history.some(h=>h.id===id)&&!binding||binding&&!shouldRecoverDeviceSession(records,binding,history,{heatResult:savedBindingResult()}))continue;const recovered=deviceRace(records,binding?.pilots);if(recovered.reason==='cancelled')continue;if(binding){history=history.filter(h=>h.id!==id);const event=eventStore.events.find(e=>e.id===binding.linkedHeat?.eventId),heat=event&&findHeat(event,binding.linkedHeat?.heatId);if(heat)saveHeatResult(event,heat.id,{...recovered.snapshot(),sessionId:id},recovered.reason==='interrupted'?'interrupted':'complete');}
   history.unshift({...recovered.snapshot(),id,sessionId:id,savedAt:new Date().toISOString(),startedAt:binding?.startedAt??null});}
  history=history.slice(0,30);save();renderHistory();eventView.render();toast('Resultados de la placa recuperados en Historial.');
 }catch(error){toast(error.message);}finally{recoveringDevice=false;deviceBusy=false;renderDevice();}
});
const freePilotView=new FreePilotView({getPilots:()=>race.pilots,getRoster:()=>scopedPilots(pilots,eventStore),language:()=>language,blocked:quickEditReason,notify:toast,onApply:async(mode,id,value)=>{
 if(quickEditBlocked())throw Error(quickEditReason());
 const next=mode==='pilot'?replaceFreePilot(scopedPilots(pilots,eventStore),id,value):changeFreeChannel(scopedPilots(pilots,eventStore),id,value),prepared=new Race(next.map(p=>withCalibration(p,calibrationProfiles)),settings);
 if(hardwareMode&&prepared.pilots.some(p=>p.frequency<5345||p.frequency>5945))throw Error('El C5 admite de 5345 a 5945 MHz.');
 deviceBusy=true;renderDevice();
 try{
  if(device.connected)await device.configure(prepared.pilots,{spectrum:rfView.running});
  if(race.status==='finished'&&!archived)finish();
  pilots=setScopedPilots(pilots,eventStore,'free',next);race=prepared;raceSessionId=crypto.randomUUID();raceStartedWall=null;countdownAt=null;archived=false;deviceBinding=null;readyThresholds.clear();flashUntil.clear();nativeLevels.clear();
  save();renderPilots();renderRace();toast('Sesión libre preparada con los cambios.');
 }finally{deviceBusy=false;renderDevice();renderRace();}
}});
$('#pilot-cards').addEventListener('click',e=>{const button=e.target.closest('[data-free-edit]');if(button)freePilotView.open(button.dataset.freeEdit,button.dataset.freePilot);});
$('#pilot-cards').addEventListener('click',e=>{const target=e.target.closest('[data-live-pilot]');if(target)liveThresholdView.open(target.dataset.livePilot);});
$('#start-race').addEventListener('click',begin);
$('#new-race').addEventListener('click',newRace);
$('#repeat-heat').addEventListener('click',repeatCurrentHeat);
$('#select-thresholds').addEventListener('click',()=>{const linked=currentHeat();if(linked?.heat?.result)openReview({eventId:linked.event.id,heatId:linked.heat.id,back:'#carrera'});else if(race.status==='finished')openReview({historyId:raceSessionId,back:'#carrera'});});
$('#race-context-mode').addEventListener('change',e=>{
  if(isBusy()){renderRaceContext();return;}
  if(e.target.value==='event'){timerMode='event';syncTimerContext(true);}
  else{eventCursor=linkedHeat??eventCursor;timerMode='free';linkedHeat=null;race=new Race(scopedPilots(pilots,eventStore),settings);archived=false;countdownAt=null;flashUntil.clear();}
  save();renderRace();
});
$('#race-context-event').addEventListener('change',e=>{
  if(isBusy()){renderRaceContext();return;}
  eventStore.activeId=e.target.value;lastSelectedEventId=e.target.value;eventCursor=null;linkedHeat=null;syncTimerContext(true);save();renderRace();
});
$('#edit-pilots').addEventListener('click',()=>{pilotScope=timerMode==='event'?(eventStore.activeId??'free'):'free';renderPilots();location.hash='pilotos';});
$('#usb-open').addEventListener('click',()=>vrxBusy()?(location.hash='carrera'):currentPage==='vrx'?vrxView.run(()=>vrxView.connect()):toggleDevice());
$('#usb-flash').addEventListener('click',()=>flasherView.open());
$('#hardware-info').addEventListener('click',()=>deviceStatusView.open());
function useSimulator(){if(isBusy()||vrxBusy()){toast('Termina la manga antes de volver al simulador.');return;}device.disconnect().then(()=>{hardwareMode=false;nativeLevels.clear();save();renderDevice();renderRace();});}
$('#demo-info').addEventListener('click',showInfo);
$('#use-simulator').addEventListener('click',useSimulator);
['#dialog-close','#dialog-ok'].forEach(s=>$(s).addEventListener('click',()=>$('#info-dialog').close()));
$('#export-race').addEventListener('click',()=>exportCsv(race.snapshot()));
$('#export-history').addEventListener('click',()=>download(JSON.stringify({schema:1,sessions:history},null,2),'laptimer-historial.json','application/json'));
$('#pilot-cards').addEventListener('click',e=>{
  const button=e.target.closest('[data-pass]');if(!button)return;
  const result=addPass(button.dataset.pass,now(),'manual');
  if(result.reason==='short')toast('Paso descartado: inferior al tiempo mínimo de vuelta.');
  renderRace();
});
$('#pilot-context').addEventListener('change',e=>{pilotScope=e.target.value;eventStore.pilotScope=pilotScope;save();renderPilots();});
$('#export-pilots').addEventListener('click',()=>download(pilotListFile(editorPilots(),editorEvent()?.rules.name??'Sesión libre'),'laptimer-pilotos.json','application/json'));
$('#import-pilots').addEventListener('click',()=>{if(!pilotEditBlocked())$('#pilot-import-file').click();});
$('#pilot-import-file').addEventListener('change',async e=>{
 const file=e.target.files[0],scope=pilotScope;e.target.value='';if(!file)return;
 try{if(file.size>256*1024)throw Error('El archivo de pilotos supera 256 KB.');const incoming=readPilotList(await file.text());if(scope!==pilotScope)throw Error('La selección de pilotos ha cambiado. Abre de nuevo el editor.');const current=editorPilots(),next=appendPilots(current,incoming);applyPilotList(next);toast(`${translate('Pilotos añadidos',language)}: ${next.length-current.length}`);}catch(error){toast(error.message);}
});
$('#pilot-event-channels').addEventListener('change',e=>{
 const field=e.target.dataset.seatField;if(!field)return;
 try{
  if(pilotEditBlocked())throw Error('Termina la sesión antes de cambiar pilotos o canales.');
  const event=editorEvent(),index=Number(e.target.closest('[data-event-seat]').dataset.eventSeat),p=event.slots[index],selected=selectionFor(p);
  const slot=field==='frequency'?{...p,frequency:Number(e.target.value),band:'manual',channel:null}:selectBandChannel(p,field==='band'?e.target.value:selected.band,field==='channel'?Number(e.target.value):selected.channel??1);
  const slots=event.slots.map((p,i)=>({...p,...(i===index?slot:{}),id:`seat-${i}`,name:`Seat ${i+1}`,enabled:true}));validatePilots(slots);
  event.slots[index]=slot;readyThresholds.clear();save();renderPilots();eventView.render();if(race.status==='ready'){race=new Race(timerPilots(),sessionRules());renderRace();}
 }catch(error){toast(error.message);renderPilots();}
});
$('#add-pilot').addEventListener('click',()=>{
 try{const list=editorPilots(),frequency=CHANNELS.find(f=>!list.some(p=>p.frequency===f))??5658;applyPilotList([...list,{id:crypto.randomUUID(),name:`Piloto ${list.length+1}`,frequency,enabled:false,enter:72,exit:56}]);}catch(error){toast(error.message);}
});
$('#bulk-pilot-add').addEventListener('click',()=>{
 const names=$('#bulk-pilot-names').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(!names.length)return;
 try{const list=editorPilots();applyPilotList([...list,...names.map((name,i)=>({id:crypto.randomUUID(),name,frequency:CHANNELS[(list.length+i)%CHANNELS.length],enabled:false,enter:72,exit:56}))]);$('#bulk-pilot-names').value='';toast('Inscritos añadidos. Las mangas seleccionan quién vuela.');}catch(error){toast(error.message);}
});
function updatePilotField(e){
 const field=e.target.dataset.field;if(!field)return;const id=e.target.closest('[data-pilot]').dataset.pilot;
 if(field==='name'&&editorPilots().find(p=>p.id===id)?.name===e.target.value.trim())return;
 const next=editorPilots().map(p=>{
  if(p.id!==id)return p;
  if(field==='band')return selectBandChannel(p,e.target.value,selectionFor(p).channel??1);
  if(field==='channel')return selectBandChannel(p,selectionFor(p).band,Number(e.target.value));
  if(field==='frequency')return {...p,band:'manual',channel:null,frequency:Number(e.target.value)};
  return {...p,[field]:field==='enabled'?e.target.checked:e.target.value.trim()};
 });
 try{applyPilotList(next);}catch(error){toast(error.message);renderPilots();}
}
$('#pilot-editor').addEventListener('change',updatePilotField);
$('#pilot-editor').addEventListener('focusout',e=>{if(e.target.dataset.field==='name')updatePilotField(e);});
$('#pilot-editor').addEventListener('click',e=>{
 const button=e.target.closest('[data-remove]');if(!button)return;
 try{applyPilotList(editorPilots().filter(p=>p.id!==button.dataset.remove));}catch(error){toast(error.message);}
});
$('#settings-form').addEventListener('submit',e=>{
  e.preventDefault();const f=e.currentTarget;
  settings={...settings,mode:f.elements.mode.value,durationMs:Number(f.elements.duration.value)*1000,minLapMs:Number(f.elements.minLap.value)*1000,startMode:f.elements.startMode.value,voice:f.elements.voice.checked};
  save();if(race.status==='ready'&&countdownAt===null){race=new Race(timerPilots(),sessionRules());renderRace();}toast(isBusy()?'Ajustes guardados para la siguiente sesión.':'Ajustes guardados.');
});
$('#history-list').addEventListener('click',e=>{
  const csv=e.target.closest('[data-history-csv]');if(csv){exportCsv(history.find(h=>h.id===csv.dataset.historyCsv));return;}
  const review=e.target.closest('[data-history-review]');if(review){const h=history.find(h=>h.id===review.dataset.historyReview);const event=eventStore.events.find(e=>e.id===h.eventId),heat=event&&findHeat(event,h.heatId);openReview(heat?.result?.sessionId===h.id?{eventId:event.id,heatId:heat.id,back:'#historial'}:{historyId:h.id,back:'#historial'});return;}
  const view=e.target.closest('[data-history-view]');if(!view)return;
  const h=history.find(h=>h.id===view.dataset.historyView),detail=document.getElementById(`detail-${h.id}`);
  if(!detail.hidden){detail.hidden=true;view.textContent='Ver vueltas';return;}
  detail.innerHTML=`<div class="table-scroll"><table><thead><tr><th>PILOTO</th><th>CANAL</th><th>VUELTAS · SEGUNDOS</th></tr></thead><tbody>${h.pilots.map(p=>`<tr><td data-user-text>${esc(p.name)}</td><td>${p.frequency} MHz</td><td>${p.laps.length?p.laps.map(t=>formatTime(t)).join(' / '):'Sin vueltas completas'}</td></tr>`).join('')}</tbody></table></div>`;
  detail.hidden=false;view.textContent='Ocultar vueltas';
});
window.addEventListener('hashchange',navigate);
window.addEventListener('resize',()=>{drawCharts();rfView.draw();eventView.drawConnections();calibrationView.draw();reviewView.draw();liveThresholdView.update();});
$('#language-toggle').addEventListener('click',()=>{language=language==='es'?'en':'es';save();renderRace();renderHistory();renderDevice();rfView.render();eventView.render();if(currentPage==='calibracion')renderCalibration();if(currentPage==='revision')reviewView.render();renderPilots();applyPreferences();});
$('#theme-toggle').addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';save();applyPreferences();renderRace();if(currentPage==='calibracion')renderCalibration();drawCharts();rfView.draw();reviewView.draw();});

function tick() {
  if(vrxBusy())return;
  const t=now();let changed=false;
  rfView.tick(t);
  if(device.connected&&!deviceBusy&&!recoveringDevice&&t-lastHeartbeat>3000){lastHeartbeat=t;device.refresh().then(async status=>{
    if(race.source==='device'&&isBusy()&&deviceBinding&&(status.boot!==deviceBinding.boot||status.session!==deviceBinding.session||!status.running)){
      recoveringDevice=true;await device.journal(deviceBinding.firstSeq);recoveringDevice=false;
      const records=[...nativeRecords.values()].filter(e=>e.boot===deviceBinding.boot&&e.session===deviceBinding.session);
      const signalHistory=race.signalHistory;race=deviceRace(records,deviceBinding.pilots);race.signalHistory=signalHistory;countdownAt=null;archived=false;history=history.filter(h=>h.id!==raceSessionId);finish();renderRace();toast('Resultados de la placa recuperados.');
    }
  }).catch(error=>{recoveringDevice=false;toast(error.message);});}

  if(countdownAt!==null){
    const count=Math.ceil((countdownAt-t)/1000);
    if(count!==lastCountdown&&count>0){if(lastCountdown!==null)tone();lastCountdown=count;}
    if(t>=countdownAt){const start=countdownAt;countdownAt=null;race.start(start);raceStartedWall=new Date(Date.now()-(t-start)).toISOString();setupSchedule();tone(true);changed=true;try{checkpointHeat();}catch(error){toast(error.message);}save();}
  }
  if(race.status==='running'&&race.source!=='device'){changed=recordRaceSignals(t)||changed;race.tick(t);}
  if(race.status==='finished'&&!archived){finish();changed=true;}
  const calibrationFrames=[];
  if(!hardwareMode){
  for(const [i,p]of race.pilots.entries()){
    const s=schedule.get(p.id),distance=s&&race.status==='running'?s.due-t:((t/1000+i*2)%17-9)*1000;
    const cycle=s&&race.status==='running'?s.cycle:Math.floor((t/1000+i*2)/17);
    const level=simulatedPilotLevel(p,distance,t,cycle);
    if(race.pilots.some(r=>r.id===p.id))calibrationFrames.push({pilot:race.pilots.find(r=>r.id===p.id),level});
  }
  calibrationView.capture(calibrationFrames);
  }
  if(changed)renderRace();
  updateClock(t);
  updateCurrentLaps(t);
  document.querySelectorAll('[data-card]').forEach(card=>card.classList.toggle('flash',(flashUntil.get(card.dataset.card)??0)>t));
  // Drawing has its own animation loop; no document-wide translation per tick.
}

function reviewSource(selection){
  if(!selection)return null;
  if(selection.eventId){const event=eventStore.events.find(e=>e.id===selection.eventId),heat=event&&findHeat(event,selection.heatId);if(!heat?.result||!['complete','interrupted'].includes(heat.status))return null;return {snapshot:heat.result,title:`${event.rules.name} · ${translate(phaseName(heat.phase),language)} · ${translate((heat.gwlCode??`Manga ${heat.number}`),language)}`,back:selection.back??'#evento',writable:heatReviewWritable(event,heat),futurePilotIds:heat.result.pilots.filter(p=>pilots.some(r=>r.id===p.id)).map(p=>p.id),event,heat};}
  const snapshot=history.find(h=>h.id===selection.historyId);return snapshot?{snapshot,title:new Date(snapshot.savedAt).toLocaleString(language==='en'?'en-GB':'es-ES'),back:selection.back??'#historial',writable:true,futurePilotIds:snapshot.pilots.filter(p=>pilots.some(r=>r.id===p.id)).map(p=>p.id)}:null;
}
function openReview(selection){if(!reviewSource(selection))return;reviewSelection=selection;reviewView.open(selection);save();location.hash='revision';}
function storeReviewed(source,result){
  if(source.heat){source.heat.result=result;if(source.heat.phase==='finals'){delete source.heat.advancers;delete source.heat.advancementMode;delete source.heat.advancementReason;delete source.event.champion;syncAutomaticAdvancers(source.event);}}
  history=history.map(h=>h.id===(result.sessionId??result.id)?{...h,...result,id:h.id}:h);
  if(currentHeat()?.heat===source.heat&&source.heat)syncTimerContext(true);
  else if(!source.heat&&race.status==='finished'&&raceSessionId===result.id){race=Race.fromCheckpoint(result);race.reason=result.reason??'manual';archived=true;}
  save();renderRace();renderHistory();eventView.render();
}
const reviewView=new ReviewView({root:$('#page-revision'),getSource:reviewSource,language:()=>language,color:pilotColor,busy:isBusy,notify:toast,onApply:(selection,draft,version,future)=>{
  const source=reviewSource(selection);if(isBusy())throw new Error('Termina la manga en pista antes de aplicar correcciones.');if(!source?.writable)throw new Error('Esta fase está cerrada. La revisión es de solo lectura.');
  const cal=future?saveCalibration(calibrationProfiles,pilots,source.snapshot.pilots,[draft]):null,result=source.heat?applyHeatReview(source.event,source.heat,draft,version,draft.id):correctedPilotSnapshot(source.snapshot,draft,draft.id,version);
  if(cal){calibrationProfiles=cal.profiles;pilots=cal.pilots;readyThresholds.delete(`${draft.id}@${draft.frequency}`);}storeReviewed(source,result);
},onRestore:(selection,pilotId,version)=>{const source=reviewSource(selection);if(isBusy()||!source?.writable)throw new Error('Esta fase está cerrada. La revisión es de solo lectura.');storeReviewed(source,originalPilotSnapshot(source.snapshot,pilotId,version));}});
const liveThresholdView=new LiveThresholdView({getSource:pilotSignalSource,language:()=>language,color:pilotColor,notify:toast,canSave:(p,draft)=>{const saved=calibrationProfiles.entries[`${p.id}@${p.frequency}`];return !saved||saved.enter!==draft.enter||saved.exit!==draft.exit;},onApply:(id,thresholds)=>{
  if(hardwareMode){const index=race.pilots.findIndex(p=>p.id===id);device.command(`LT THR ${index} ${Math.round(thresholds.enter)} ${Math.round(thresholds.exit)}`).then(()=>{const p=race.pilots[index];p.enter=thresholds.enter;p.exit=thresholds.exit;if(race.status==='ready')readyThresholds.set(`${p.id}@${p.frequency}`,{...thresholds});if(race.status==='running')checkpointHeat();save();}).catch(e=>toast(e.message));return;}
  if(race.status==='finished')return;
  if(race.status==='ready'){const p=race.pilots.find(p=>p.id===id);p.enter=thresholds.enter;p.exit=thresholds.exit;readyThresholds.set(`${p.id}@${p.frequency}`,{...thresholds});return;}
  const t=now();recordRaceSignals(t);race.tick(t);applyLiveThresholds(race,peakPasses,id,thresholds,signalSampleAt);
},onCommit:()=>{if(race.status==='running')checkpointHeat();save();},onSave:(id,thresholds)=>{
  const draft={...race.pilots.find(p=>p.id===id),...thresholds},result=saveCalibration(calibrationProfiles,pilots,race.pilots,[draft]);calibrationProfiles=result.profiles;pilots=result.pilots;readyThresholds.delete(`${draft.id}@${draft.frequency}`);save();
}});
const calibrationView=new CalibrationView({root:$('#page-calibracion'),onRendered:()=>receiverGainView.mount($('#page-calibracion [data-receiver-gain]')),getPilots:calibrationPilots,hasProfile:key=>Boolean(calibrationProfiles.entries[key]),color:pilotColor,language:()=>language,busy:isBusy,notify:toast,onSave:drafts=>{
  if(isBusy())throw new Error('Termina la manga antes de guardar umbrales.');
  const result=saveCalibration(calibrationProfiles,pilots,calibrationPilots(),drafts);calibrationProfiles=result.profiles;pilots=result.pilots;for(const p of drafts)readyThresholds.delete(`${p.id}@${p.frequency}`);
  if(race.status==='ready'){if(timerMode==='event')syncTimerContext(true);else race=new Race(timerPilots(),sessionRules());}
  save();renderRace();
}});
const rfView = new RfView({onDeviceWifiScan:async band=>{
 if(vrxBusy()||deviceBusy||isBusy())throw Error('Espera a que termine la operación actual.');deviceBusy=true;renderDevice();
 try{return await device.scanWifiNames(band);}finally{deviceBusy=false;renderDevice();}
},onDevicePause:async()=>{
 if(!device.connected)return;deviceBusy=true;renderDevice();
 try{if(device.analyzerBand)await device.configure(race.pilots,{spectrum:false});else await device.command('SPEC 0 256 40000000 MAX',l=>l==='OK');}
 finally{deviceBusy=false;renderDevice();}
},onDeviceScan:async(channels,options)=>{
 if(vrxBusy()||deviceBusy||isBusy())throw Error('Espera a que termine la operación actual.');deviceBusy=true;renderDevice();
 try{return await device.configureAnalyzer(channels,options);}finally{deviceBusy=false;renderDevice();}
},root:$('#page-analizador'),language:()=>language,getPilots:()=>timerMode==='event'&&selectedTimerEvent()?selectedTimerEvent().slots.map((p,i)=>({...p,id:`rf-seat-${i}`,name:`Puesto ${i+1}`,enabled:true})):scopedPilots(pilots,eventStore),busy:()=>isBusy()||vrxBusy()||deviceBusy,notify:toast,applyPicks:picks=>{
  if(timerMode==='event'&&selectedTimerEvent()){
    const event=selectedTimerEvent(),slots=event.slots.map((p,i)=>selectBandChannel(p,picks[i].band,picks[i].channel));
    try{validatePilots(slots.map((p,i)=>({...p,id:`rf-seat-${i}`,name:`Seat ${i+1}`,enabled:true})));}catch(error){toast(error.message);return;}
    event.slots=slots;readyThresholds.clear();save();renderPilots();eventView.render();if(race.status==='ready'){race=new Race(timerPilots(),sessionRules());renderRace();}toast('Canales sugeridos aplicados a los pilotos activos.');return;
  }
  const active=pilots.filter(p=>p.enabled);
  const next=pilots.map(p=>{const i=active.findIndex(a=>a.id===p.id);return i<0?p:selectBandChannel(p,picks[i].band,picks[i].channel);});
  try{validatePilots(next);}catch(error){toast(error.message);return;}
  pilots=next;save();renderPilots();
  if(race.status==='ready'){race=new Race(timerPilots(),sessionRules());renderRace();}
  toast('Canales sugeridos aplicados a los pilotos activos.');
}});
function getSeatChannels(capacity){
  const selected=editorEvent();if(selected?.slots.length>=capacity)return selected.slots.slice(0,capacity).map(p=>({...p}));
  const slots=scopedPilots(pilots,eventStore).filter(p=>p.enabled).slice(0,capacity).map(p=>({...p,...DEFAULT_THRESHOLDS}));
  for(const frequency of [5658,5732,5806,5880,...CHANNELS]){
    if(slots.length>=capacity)break;
    if(!slots.some(p=>p.frequency===frequency))slots.push({frequency,enter:72,exit:56});
  }
  return slots;
}
function prepareHeat(event,heat,{render=true}={}){
  if(heat.result||heat.status!=='pending')throw new Error('Esta manga ya tiene datos. Reábrela para repetirla.');
  const entries=heat.pilotIds.map((id,index)=>({...withCalibration({...event.slots[index],id,name:event.roster.find(p=>p.id===id).name,enabled:true},calibrationProfiles),...readyThresholds.get(`${id}@${event.slots[index].frequency}`)}));
  validatePilots(entries);timerMode='event';eventStore.activeId=event.id;lastSelectedEventId=event.id;linkedHeat={eventId:event.id,heatId:heat.id};eventCursor={...linkedHeat};
  race=new Race(entries,sessionRules());raceSessionId=crypto.randomUUID();archived=false;countdownAt=null;flashUntil.clear();
  if(render){renderPilots();renderRace();}
}
const eventView = new EventView({root:$('#page-evento'),getStore:()=>eventStore,getPilots:editorPilots,language:()=>language,busy:isBusy,notify:toast,onChange:()=>{
  if(lastSelectedEventId!==eventStore.activeId){lastSelectedEventId=eventStore.activeId;pilotScope=eventStore.activeId;timerMode='event';eventCursor=null;linkedHeat=null;}
  syncTimerContext();save();renderPilots();renderRace();
},getSlots:getSeatChannels,onProgramChange:event=>{
  if(timerMode==='event'&&event.id===eventStore.activeId)syncTimerContext(true);
},reviewHeat:(event,heat)=>openReview({eventId:event.id,heatId:heat.id,back:'#evento'}),loadHeat:(event,heat)=>{prepareHeat(event,heat);save();location.hash='carrera';}});
boardSync=new BoardSyncView({device,confirmed:confirmedBoardState,onSnapshot:value=>writeDurable(storageKey+'.board',value).catch(()=>{}),root:$('#board-storage'),getState:workspaceState,applyState:applyBoardState,getBaseline:()=>boardBaseline,setBaseline:value=>{boardBaseline=value;save();},language:()=>language,notify:toast,onState:()=>renderDevice(),timingActive:()=>isBusy()||Boolean(device.status?.running),beforeWrite:()=>Promise.all([signalArchiveJob,signalArchiveBatch]),preparing:()=>signalArchiveJobs>0||signalArchiveBatchBusy,archiveAvailable:()=>collectSignalSnapshots(workspaceState()).length,onArchiveExisting:async()=>{if(isBusy())throw Error(language==='en'?'Finish the active session first.':'Termina la sesión en curso primero.');await backfillSignalArchive();save();if(device.connected)await boardSync.flush();},onArchiveSessions:count=>{signalArchive=trimSignalArchive({...signalArchive,maxSessions:count});save();boardSync.render();},onArchiveChange:(archive,expected)=>{if(signalArchiveKey(signalArchive)===signalArchiveKey(expected))signalArchive=archive;},onArchiveLimit:limit=>{signalArchive=trimSignalArchive(signalArchive,limit);save();boardSync.render();}});
boardSync.onResolved=()=>{const port=device.port;if(device.connected)device.disconnect().then(()=>toggleDevice(port));};

function canEnterVrx(){return !isBusy()&&!deviceBusy&&!flashing&&!device.status?.running&&!boardSync?.busy&&!signalArchiveJobs&&!signalArchiveBatchBusy;}
async function prepareVrx(){
 if(!canEnterVrx())throw Error('Termina el cronometraje o la operación USB antes de entrar en VRX.');
 await rfView.stopScan();
 deviceBusy=true;renderDevice();
 try{
  if(device.connected){
   await boardSync.flush();
   await device.command('SCAN STOP',line=>line==='OK');
   usbReconnect.clear();await device.disconnect();boardSync.disconnect();
  }else usbReconnect.clear();
 }finally{deviceBusy=false;renderDevice();}
}
async function leaveVrx({reconnect=false}={}){
 if(vrxLeaving)return vrxLeaving;
 const port=vrxView.port;
 vrxLeaving=(async()=>{try{await vrxView.disconnect();}finally{renderDevice();renderRace();}})();
 try{await vrxLeaving;}finally{vrxLeaving=null;renderDevice();renderRace();}
 if(reconnect&&port&&currentPage!=='vrx'&&!isBusy())await toggleDevice(port);
}
vrxView=new VrxView({root:$('#page-vrx'),language:()=>language,canEnter:canEnterVrx,prepare:prepareVrx,notify:toast,onReturn:()=>{location.hash='carrera';},onState:()=>{renderDevice();renderRace();}});

const portableState=()=>({...workspaceState(),language,theme,vrxOptions:vrxView.options});
async function exportPortableBackup(){
 if(isBusy()||vrxBusy()||deviceBusy||boardSync?.busy)throw Error('Termina la sesión o la operación USB antes de descargar el respaldo.');
 await Promise.all([signalArchiveJob,signalArchiveBatch]);
 const packet=await createPortableBackup(portableState());
 download(JSON.stringify(packet),`laptimer-respaldo-completo-${packet.createdAt.slice(0,10)}.json`,'application/json');
 toast(language==='en'?'Full backup downloaded.':'Respaldo completo descargado.');
}
async function importPortableBackup(packet){
 if(isBusy()||vrxBusy()||deviceBusy||device.connected||boardSync?.busy)throw Error('Desconecta el ESP32 y termina la sesión antes de restaurar.');
 deviceBusy=true;renderDevice();
 try{
 const previous=await createPortableBackup(portableState());
 await saveBrowserBackup('laptimer-esp32.before-import',{...previous,savedAt:new Date().toISOString()});
 usbReconnect.clear();boardBaseline=null;hardwareMode=false;
 await applyBoardState(structuredClone(packet.data),{preserveLocalSignals:false});
 language=packet.data.preferences.language;theme=packet.data.preferences.theme;
 if(packet.data.preferences.vrx){vrxView.options=structuredClone(packet.data.preferences.vrx);vrxView.writeOptions();vrxView.readOptions();}
 await persistFull();await persistence?.flush();
 applyPreferences();renderDevice();navigate();
 toast(language==='en'?'Full backup restored in this browser.':'Respaldo completo restaurado en este navegador.');
 }finally{deviceBusy=false;renderDevice();renderRace();}
}
portableBackupView=new PortableBackupView({root:$('#portable-backup'),language:()=>language,busy:()=>isBusy()||vrxBusy()||deviceBusy||Boolean(boardSync?.busy),connected:()=>device.connected,onExport:exportPortableBackup,onRestore:importPortableBackup,notify:toast,onPrevious:async()=>{
 const previous=await readBrowserBackup('laptimer-esp32.before-import');if(!previous){toast(language==='en'?'No pre-restore copy is available.':'No hay una copia anterior a una restauración.');return;}
 download(JSON.stringify(previous),'laptimer-respaldo-anterior.json','application/json');
}});
let recovered=false;
if(saved.activeSession?.snapshot){
  try{
    const checkpoint=saved.activeSession.snapshot;
    const recoveredSnapshot=checkpoint.source!=='device'&&checkpoint.signalHistory?.timing==='peak'&&signalHistoryAvailable(checkpoint)?recalculateSignal(checkpoint,checkpoint.pilots,{useLiveThresholds:true}):checkpoint;
    race=Race.fromCheckpoint(recoveredSnapshot);raceSessionId=saved.activeSession.id;raceStartedWall=saved.activeSession.startedAt;archived=true;
    checkpointHeat('interrupted');
    if(!history.some(h=>h.id===raceSessionId))history.unshift({...race.snapshot(),sessionId:raceSessionId,eventId:linkedHeat?.eventId,heatId:linkedHeat?.heatId,id:raceSessionId,savedAt:new Date().toISOString(),startedAt:raceStartedWall});
    history=history.slice(0,30);recovered=true;
  }catch{ /* Keep the persisted per-heat checkpoint available for review. */ }
  if(!saved.activeSession.linkedHeat)linkedHeat=null;
}
for(const event of eventStore.events)for(const heat of [...event.practice,...event.qualifying,...event.finals.flatMap(s=>s.heats)])if(heat.status==='running'){heat.status='interrupted';recovered=true;}
let advancementMigrated=false;
for(const event of eventStore.events)advancementMigrated=syncAutomaticAdvancers(event)||advancementMigrated;
// The saved cursor restores the selection, but the initial Race still contains free-session pilots.
syncTimerContext(true,false);
if(pilotScope!=='free'&&!editorEvent())pilotScope='free';
$('#nav-count').textContent=editorPilots().length;
navigate();
applyPreferences();renderDevice();boardSync?.render();
if(signalRestore.warnings.length)toast(language==='en'?'Some archived waveforms could not be read.':'Algunas señales archivadas no se pudieron leer.');
if(advancementMigrated&&!recovered)save();
if(recovered){save();toast('Sesión recuperada como interrumpida. Revisa los tiempos en Evento.');}
window.addEventListener('pagehide',()=>{if(vrxView?.active)vrxView.disconnect().catch(()=>{});if(race.status==='running')save();if(device.connected)device.disconnect().catch(()=>{});});
pagePerformance.ready();
reconnectDeviceAfterReload();
setInterval(tick,100);
let lastDrawAt=0;
function animate(at){if(at-lastDrawAt>=(currentPage==='vrx'?16:33)){lastDrawAt=at;if(currentPage==='vrx'){vrxView?.frame(at);}else{if(currentPage==='carrera'){updateClock(now());updateCurrentLaps(now());drawCharts();}calibrationView.frame(at);liveThresholdView.update();}}requestAnimationFrame(animate);}
requestAnimationFrame(animate);

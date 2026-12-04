export {createViewerRoot} from './viewer-template.30c9fc8516922f2e.mjs';
// SPDX-License-Identifier: GPL-3.0-only
import {WebSerialTransport} from './transport.287b3c817d3cd8cc.mjs';
import {selectEspPort} from './usb-port.d717f7eea80b0b85.mjs';
import {VideoReceiver} from './receiver.cee32e34edd63b76.mjs';
import {readVideoPreferences,saveVideoPreferences,recommendedVideoOptions} from './video-preferences.f9b1f1d263e6e622.mjs';
import {VideoFrame} from './frame.b158b6f6e700ad5f.mjs';
import {CanvasVideoView} from './renderer.78ca0297fb81d8a8.mjs';
import {demoPackets,demoColorPackets} from './demo.4cbc7bd4ed6cfcff.mjs';
export function mountVideoViewer({root=document,storage=localStorage,transport=new WebSerialTransport(),receiver:providedReceiver=null,
 connectPort:openProvided,disconnect:closeProvided,diagnostics:diagnoseProvided,onState=()=>{},canConnect=()=>true,
 language:initialLanguage=storage.getItem('video-language')??'es',theme:initialTheme=storage.getItem('video-theme')??'dark',animate=true,visible=()=>true,unified=false}={}){
const $=s=>root.querySelector(s),renderer=new CanvasVideoView($('#video'));
let language=initialLanguage,theme=initialTheme,demo=false,demoFrame=null,demoSeq=0,lastDemo=-Infinity,lastPaint=-Infinity,busy=false,error='';
const en={flashVideo:'Install video firmware',frames:'FPS · Pictures',recommended:'Use recommended settings',motionMode:'Reduce image trails',captureMode:'Capture',captureBaseline:'Baseline · IQ',captureExperimental:'Experimental · C5VRX D32',brand:'ANALOG VIDEO · USB',eyebrow:'ANALOG VIDEO · EXPERIMENTAL COLOUR',colorCoverage:'Received colour',colorMode:'Picture',colorOption:'Colour',monoOption:'Black and white',fineTune:'Fine tuning · MHz',saturation:'Saturation',deinterlace:'Smooth interlacing',title:'The picture, from the radio.',intro:'An independent PAL/NTSC video experiment over USB, designed for future Laptimer integration.',notice:'First real NTSC reception achieved with the experimental firmware. Picture quality and stability are still being tested. The video-only firmware installer is included.',sync:'Sync',coverage:'Recent rows',lines:'Received lines',freshness:'Compatible firmware sends complete pictures from one field. An invalid or missing picture leaves the last valid picture on screen; the sync status indicates its age.',diagnostics:'Reception diagnostics',diagnosticsInfo:'Stopping reads capture loss, sync and calibration over the same USB port.',readDiagnostics:'Read diagnostics',controlLabel:'RECEIVER',controlTitle:'One channel at a time.',channel:'Video channel',frequency:'Frequency · MHz',gain:'Gain',standard:'Standard',resolution:'Pixels per line',connect:'Connect ESP32-C5',start:'Start video',stop:'Stop',demo:'View demo',details:'Preparing the test',prepare:'This installer loads the independent video-only firmware, temporarily replacing the lap timer. Return to the Laptimer website to reinstall its unified firmware. Saved NVS/events/lap journal are preserved. The VTX can turn on before or after video starts: if valid lines stop arriving, the viewer readjusts capture automatically. Two websites cannot open the same USB port at once.',firmwareGuide:'Firmware guide ↗',integrationLabel:'READY FOR LAPTIMER',integrationTitle:'A reusable viewer.',integrationText:'Protocol, picture assembly, USB transport and rendering are separate. A future integration can share the interface and reserve the radio before starting video.',architecture:'View architecture ↗'};
const es={};root.querySelectorAll('[data-i18n]').forEach(e=>es[e.dataset.i18n]=e.textContent);
const t=(a,b)=>language==='en'?b:a;
function preferences(){const host=root.host??document.documentElement;host.lang=language;host.dataset.theme=theme;
 if(!root.host)document.title=t('ESP32-C5 · Vídeo por USB','ESP32-C5 · USB video');
 for(const e of root.querySelectorAll('[data-i18n]'))e.textContent=(language==='en'?en:es)[e.dataset.i18n];
 if($('#language')){$('#language').textContent=language==='en'?'ES':'EN';$('#language').setAttribute('aria-label',language==='en'?'Cambiar a español':'Switch to English');}
 if($('#theme')){$('#theme').textContent=theme==='dark'?'☀':'☾';$('#theme').setAttribute('aria-label',t('Cambiar tema','Change theme'));}
 $('#video').setAttribute('aria-label',t('Imagen de vídeo analógico','Analog video image'));
 if(unified){root.querySelector('[data-i18n="notice"]').textContent=t('Vídeo experimental con el firmware unificado. El ESP32 se dedica al vídeo mientras VRX está conectado.','Experimental video with unified firmware. The ESP32 handles video exclusively while VRX is connected.');root.querySelector('[data-i18n="prepare"]').textContent=t('Instala el firmware unificado desde Flashear ESP32 en la cabecera del laptimer. No hace falta cambiarlo para alternar vídeo y cronometraje. Cierra otros visores que estén usando el mismo USB.','Install unified firmware from Flash ESP32 in the Laptimer header. No firmware change is needed between video and timing. Close other viewers using the same USB port.');}
 if($('#copy-diagnostics'))$('#copy-diagnostics').textContent=t('Copiar diagnóstico','Copy diagnostics');
 renderState();}
let receiver=providedReceiver;
if(receiver){const original=receiver.onState;receiver.onState=value=>{original(value);if(value.error)error=value.error;renderState();};}
else receiver=new VideoReceiver({transport,onState:({error:message})=>{if(message)error=message;renderState();}});
async function connectPort(port){if(!canConnect())throw Error(t('Termina el cronometraje antes de entrar en VRX.','Finish timing before entering VRX.'));if(openProvided)await openProvided(port);else {await transport.open(port);await receiver.identify();}}
async function disconnect(){if(closeProvided)await closeProvided();else {await receiver.stop();await transport.close();}}
function captureMessage(){return receiver.framed?(receiver.frame.wholePicture?t('Recibiendo fotogramas completos.','Receiving complete pictures.'):t('Captura activa · esperando un fotograma válido.','Capture active · waiting for a valid picture.')):t('Recibiendo líneas de vídeo.','Receiving video lines.');}
function renderState(){
 const active=['receiving','recovering'].includes(receiver.state),connected=transport.connected,transition=busy||['starting','stopping','recovering'].includes(receiver.state);

 $('#connect').textContent=connected?t('Desconectar ESP32-C5','Disconnect ESP32-C5'):t('Conectar ESP32-C5','Connect ESP32-C5');$('#connect').disabled=busy||['starting','stopping'].includes(receiver.state)||!connected&&!canConnect();
 $('#start').disabled=!connected||receiver.state!=='ready'||transition||demo;$('#stop').disabled=!active||busy;$('#demo').disabled=connected||transition;$('#demo').textContent=demo?t('Cerrar demostración','Close demo'):t('Ver demostración','View demo');
 for(const field of ['channel','frequency','gain','standard','pixels','color-mode','lo-offset','capture-mode'])$('#'+field).disabled=active||transition||demo;
 $('#source').dataset.mode=demo?'demo':connected?'connected':'disconnected';$('#source').textContent=demo?t('DEMOSTRACIÓN · SIN RF','DEMO · NO RF'):connected?t('USB CONECTADO','USB CONNECTED'):t('SIN CONEXIÓN','DISCONNECTED');
 $('#recommended').disabled=active||transition||demo;
 $('#read-diagnostics').disabled=!connected||receiver.state!=='ready'||transition;$('#demo-watermark').hidden=!demo;$('#demo-watermark').textContent=t('DEMOSTRACIÓN · SIN SEÑAL RF','DEMO · NO RF SIGNAL');
 const messages={disconnected:t('Sin conexión USB.','USB disconnected.'),ready:t('Firmware compatible. Listo para iniciar.','Compatible firmware. Ready to start.'),starting:t('Preparando captura de un canal…','Preparing single-channel capture…'),receiving:captureMessage(),recovering:t('Reajustando señal automáticamente…','Automatically readjusting the signal…'),stopping:t('Deteniendo captura…','Stopping capture…')};
 onState();
 $('#status').textContent=error||(demo?t('Patrón sintético. No mide ni recibe RF.','Synthetic pattern. No RF measurement or reception.'):messages[receiver.state]??'');
}
const bands=[['R',[5658,5695,5732,5769,5806,5843,5880,5917]],['A',[5865,5845,5825,5805,5785,5765,5745,5725]],['B',[5733,5752,5771,5790,5809,5828,5847,5866]],['E',[5705,5685,5665,5645,5885,5905,5925,5945]],['F',[5740,5760,5780,5800,5820,5840,5860,5880]],['L',[5362,5399,5436,5473,5510,5547,5584,5621]]];
$('#channel').innerHTML=bands.map(([band,fs])=>`<optgroup label="${band}">${fs.map((f,i)=>`<option value="${band}${i+1}" data-frequency="${f}" ${band==='R'&&i===5?'selected':''}>${band}${i+1} · ${f} MHz</option>`).join('')}</optgroup>`).join('')+'<option value="manual">Manual</option>';
$('#channel').addEventListener('change',()=>{const f=$('#channel').selectedOptions[0].dataset.frequency;if(f)$('#frequency').value=f;});$('#frequency').addEventListener('input',()=>$('#channel').value='manual');
const storedOptions=readVideoPreferences(storage);
function currentVideoOptions(){return {frequency:Number($('#frequency').value),gain:Number($('#gain').value),pixels:Number($('#pixels').value),standard:Number($('#standard').value),color:$('#color-mode').value==='color',loOffset:Number($('#lo-offset').value),capture:$('#capture-mode').value};}
function applyVideoOptions(options){
 for(const [field,value] of Object.entries({frequency:options.frequency,gain:options.gain,pixels:options.pixels,standard:options.standard,'color-mode':options.color?'color':'mono','lo-offset':options.loOffset,'capture-mode':options.capture}))$('#'+field).value=String(value);
 const matchingChannel=[...$('#channel').options].find(o=>Number(o.dataset.frequency)===options.frequency);$('#channel').value=matchingChannel?.value??'manual';
}
applyVideoOptions(storedOptions);
$('#recommended').addEventListener('click',()=>{const options=recommendedVideoOptions(receiver.identified?receiver.capabilities:null);applyVideoOptions(options);$('#saturation').value='1';$('#motion-mode').checked=true;$('#deinterlace').checked=true;saveVideoPreferences(storage,options);});
for(const field of ['channel','frequency','gain','standard','pixels','color-mode','lo-offset','capture-mode'])$('#'+field).addEventListener('change',()=>{try{saveVideoPreferences(storage,currentVideoOptions());}catch{/* incomplete input stays unsaved */}});
$('#language')?.addEventListener('click',()=>{language=language==='es'?'en':'es';storage.setItem('video-language',language);preferences();});$('#theme')?.addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';storage.setItem('video-theme',theme);preferences();});
$('#connect').addEventListener('click',async()=>{if(busy)return;if(demo){demo=false;demoFrame=null;renderer.clear();}busy=true;error='';renderState();try{
 if(transport.connected){await disconnect();}
 else{if(!navigator.serial)throw Error(t('Usa Chrome o Edge en HTTPS o localhost.','Use Chrome or Edge on HTTPS or localhost.'));const port=await selectEspPort(navigator.serial);await connectPort(port);if($('#capture-mode').value==='d32'&&!receiver.capabilities.has('VBSD32')){$('#capture-mode').value='iq';saveVideoPreferences(storage,currentVideoOptions());}}
 }catch(e){error=e.message;await disconnect().catch(()=>{});}finally{busy=false;renderState();}});
$('#start').addEventListener('click',async()=>{error='';$('#diagnostics-output').textContent='';try{const options=currentVideoOptions();saveVideoPreferences(storage,options);await receiver.start(options);}catch(e){error=e.message;}renderState();});
async function readDiagnostics(){busy=true;renderState();try{$('#diagnostics-output').textContent=await (diagnoseProvided?diagnoseProvided():receiver.diagnostics());if($('#copy-diagnostics'))$('#copy-diagnostics').disabled=false;}catch(e){error=e.message;}finally{busy=false;renderState();}}
$('#read-diagnostics').addEventListener('click',readDiagnostics);
$('#copy-diagnostics')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('#diagnostics-output').textContent);}catch(e){error=e.message;renderState();}});
$('#stop').addEventListener('click',async()=>{try{await receiver.stop();await readDiagnostics();}catch(e){error=e.message;}renderState();});
$('#demo').addEventListener('click',()=>{demo=!demo;error='';if(demo){demoFrame=new VideoFrame();demoFrame.colorEnabled=true;demoSeq=0;lastDemo=-Infinity;}else renderer.clear();renderState();});
function paint(at){if(animate)requestAnimationFrame(paint);if(document.hidden||!visible())return;
 if(demo&&at-lastDemo>=125){lastDemo=at;const seq=demoSeq++;for(const packet of demoPackets(seq))demoFrame.ingest(packet,at);for(const packet of demoColorPackets(seq))demoFrame.ingestColor(packet,at);}
 if(at-lastPaint<((demo?demoFrame:receiver.frame).wholePicture?16:40))return;lastPaint=at;const frame=demo?demoFrame:receiver.frame,state=frame.status(at),capture=!demo&&receiver.captureStats&&at-receiver.captureStats.at<1500?receiver.captureStats:null,active=demo||['receiving','recovering'].includes(receiver.state);
 frame.saturation=Number($('#saturation').value);frame.deinterlace=$('#deinterlace').checked;frame.coherent=$('#motion-mode').checked;if(active)renderer.draw(frame,at);else renderer.clear();
 $('#fps').textContent=active&&!state.whole&&capture?'0 fps · 0':active&&state.whole?`${state.fps.toFixed(1)} fps · ${state.frames}`:'—';
 $('#format').textContent=active&&!state.whole&&capture?.height&&(capture.status&1)?`${capture.status&4?'NTSC':'PAL'} · ${receiver.options?.pixels??128} × ${capture.height} · ${t('Capturando campo','Capturing field')}`:active?`${state.standard} · ${state.width} × ${state.height} · ${state.color?(state.colorCoverage>0?t('Color','Colour'):t('Buscando color','Searching for colour')):'B/N'}`:'PAL / NTSC · Color';$('#sync').textContent=active&&!state.whole&&capture?(capture.status&1?`${capture.status&4?'NTSC':'PAL'} · ${capture.status&2?t('Sincronismo detectado','Sync detected'):t('Buscando campo','Searching for field')}`:t('Buscando','Searching')):active?(state.whole&&!state.locked?t(`Último válido · hace ${(state.staleMs/1000).toFixed(1)} s`,`Last valid · ${(state.staleMs/1000).toFixed(1)} s ago`):state.locked?t('Estable','Locked'):t('Buscando','Searching')):'—';$('#coverage').textContent=active&&!state.whole&&capture&&capture.height?Math.round(capture.ny/capture.height*100)+'% · '+t('del campo','of field'):active?Math.round(state.coverage*100)+'%':'0%';$('#lines').textContent=active?(capture?capture.lines:state.lines).toLocaleString(language):'0';
 const live=$('#capture-progress');if(live){live.hidden=!capture||!active;live.textContent=capture?t(`ESP32 · ${capture.blocks} bloques · ${capture.vsyncs} sincronismos · ${capture.frames} imágenes completas · ${capture.dropped} descartadas`,`ESP32 · ${capture.blocks} blocks · ${capture.vsyncs} syncs · ${capture.frames} complete pictures · ${capture.dropped} dropped`):'';}
if(!error&&!demo&&receiver.state==='receiving')$('#status').textContent=captureMessage();
$('#lines').previousElementSibling.textContent=capture?t('Líneas detectadas · ESP32','Detected lines · ESP32'):t('Líneas recibidas','Received lines');
$('#color-coverage').textContent=active?Math.round(state.colorCoverage*100)+'%':'0%';$('#errors').textContent=String(transport.parser?.stats.crcErrors??0);
 // Sync is reported below the picture. Never dim or cover an active stream.
 $('#overlay').hidden=active;
 $('#overlay-title').textContent=t('Esperando imagen','Waiting for picture');$('#overlay-note').textContent=t('Conecta un C5 con firmware compatible o abre la demostración.','Connect a C5 with compatible firmware or open the demo.');
}
preferences();if(animate)requestAnimationFrame(paint);
return {receiver,transport,paint,renderState,connectPort,disconnect,currentVideoOptions,applyVideoOptions,
 saveOptions:()=>saveVideoPreferences(storage,currentVideoOptions()),language:()=>language,
 isBusy:()=>busy||['receiving','recovering','starting','stopping'].includes(receiver.state),
 setBusy:value=>{busy=value;renderState();},setError:value=>{error=value;renderState();},
 setPreferences:(nextLanguage,nextTheme)=>{language=nextLanguage;theme=nextTheme;preferences();}};
}

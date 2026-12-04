// SPDX-License-Identifier: GPL-3.0-only
// The standalone viewer's exact DOM, scoped CSS, controller and renderer.
import {mountVideoViewer,createViewerRoot} from './vrx/viewer.173043c0eea483ee.mjs';
import {UnifiedVrxSession} from './vrx-session.mjs?v=20261204-vrxhotpath1';
import {WebSerialTransport} from './vrx/transport.287b3c817d3cd8cc.mjs';
import {selectEspPort} from './vrx/usb-port.d717f7eea80b0b85.mjs';
export class VrxView {
 constructor({root,language,canEnter,prepare,onState,notify}){
  Object.assign(this,{root,language,canEnter,notify});
  this.storage={getItem:key=>localStorage.getItem('laptimer.vrx.'+key),setItem:(key,value)=>localStorage.setItem('laptimer.vrx.'+key,value)};
  root.innerHTML='<div class="vrx-heading"><h2>VRX</h2><button class="button secondary small" type="button" data-vrx-fullscreen></button></div><div data-vrx-viewer></div>';
  this.host=root.querySelector('[data-vrx-viewer]');const shadow=createViewerRoot(this.host);
  this.session=new UnifiedVrxSession({transport:new WebSerialTransport(),canEnter,prepare,onState:()=>onState?.()});
  this.ui=mountVideoViewer({root:shadow,storage:this.storage,transport:this.session.transport,receiver:this.session.receiver,
   connectPort:port=>this.session.connect(port),disconnect:()=>this.session.disconnect(),diagnostics:()=>this.session.diagnostics(),
   canConnect:canEnter,language:language(),theme:document.documentElement.dataset.theme??'dark',unified:true,animate:false,visible:()=>!root.hidden});
  root.querySelector('[data-vrx-fullscreen]').onclick=()=>this.run(async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await this.host.requestFullscreen();});
  this.refreshLanguage();
 }
 get active(){return this.session.active;}
 get port(){return this.session.transport.port;}
 get options(){return this.pendingOptions??this.ui.currentVideoOptions();}
 set options(value){this.pendingOptions=value;}
 writeOptions(){if(this.pendingOptions){this.ui.applyVideoOptions(this.pendingOptions);this.pendingOptions=null;}}
 readOptions(){this.ui.saveOptions();}
 async run(action){try{return await action();}catch(error){this.ui.setError(error.message);this.notify(error.message);}}
 async connect(){if(!navigator.serial)throw Error('Usa Chrome o Edge con Web Serial.');const port=await selectEspPort(navigator.serial);if(!this.root.hidden)await this.ui.connectPort(port);}
 async disconnect(){await this.session.disconnect();}
 refreshLanguage(){this.root.querySelector('[data-vrx-fullscreen]').textContent=this.language()==='en'?'Fullscreen':'Pantalla completa';this.ui?.setPreferences(this.language(),document.documentElement.dataset.theme??'dark');}
 frame(at){this.ui.paint(at);}
}

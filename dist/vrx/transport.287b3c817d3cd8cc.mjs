// SPDX-License-Identifier: GPL-3.0-only
import {VflParser} from './protocol.e2c281ec9265b92b.mjs';
export class WebSerialTransport{
 constructor(){this.connected=false;this.listeners=new Set();this.queue=Promise.resolve();this.generation=0;}
 subscribe(fn){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
 emit(message){for(const fn of this.listeners)fn(message);const p=this.pending;if(message.kind==='text'&&p){if(message.line.startsWith('ERR ')){this.finishPending(Error(message.line));}else if(p.match(message.line))this.finishPending(null,message.line);}}
 finishPending(error,value){const p=this.pending;if(!p)return;this.pending=null;clearTimeout(p.timer);error?p.reject(error):p.resolve(value);}
 async open(port){if(this.connected)throw Error('USB already open');this.port=port;this.generation++;this.parser=new VflParser(m=>this.emit(m));
  try{await port.open({baudRate:115200,bufferSize:1048576});this.writer=port.writable.getWriter();this.connected=true;this.loop=this.readLoop(this.generation);}catch(e){await this.close();throw e;}
 }
 async readLoop(generation){const reader=this.port.readable.getReader();this.reader=reader;
  try{for(;;){const {value,done}=await reader.read();if(done)break;this.parser.push(value);}}
  catch(error){if(this.connected)this.emit({kind:'fault',error:error.message});}
  finally{reader.releaseLock();if(generation===this.generation){this.connected=false;this.generation++;this.finishPending(Error('USB disconnected'));this.writer?.releaseLock();this.writer=null;await this.port.close().catch(()=>{});this.emit({kind:'closed'});}}
 }
 command(text,match=line=>line==='OK',timeout=4000,{allowTimeout=false}={}){const generation=this.generation;
  const run=()=>new Promise((resolve,reject)=>{if(!this.connected||generation!==this.generation){reject(Error('USB disconnected'));return;}
   const timer=setTimeout(()=>{if(this.pending?.timer===timer){this.finishPending(Error('USB response timeout: '+text));if(!allowTimeout)this.close().catch(()=>{});}},timeout);this.pending={resolve,reject,match,timer};
   this.writer.write(new TextEncoder().encode(text+'\n')).catch(e=>{this.finishPending(e);this.close().catch(()=>{});});
  });const next=this.queue.then(run,run);this.queue=next.catch(()=>{});return next;
 }
 async close(){this.generation++;this.connected=false;this.finishPending(Error('USB disconnected'));await this.reader?.cancel().catch(()=>{});await this.loop?.catch(()=>{});this.reader=null;try{this.writer?.releaseLock();}catch{}this.writer=null;await this.port?.close().catch(()=>{});this.port=null;this.emit({kind:'closed'});}
}

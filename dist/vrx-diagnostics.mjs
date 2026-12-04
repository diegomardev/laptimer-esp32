// SPDX-License-Identifier: GPL-3.0-only
// Bounded VRX-only command history. Never records images or event data.
export class VrxDiagnostics {
 constructor(transport,{now=()=>performance.now(),limit=80}={}){
  this.now=now;this.limit=limit;this.origin=now();this.entries=[];this.counts={pictures:0,heartbeats:0,lines:0,errors:0};
  const command=transport.command.bind(transport);
  transport.command=async (...args)=>{
   const text=String(args[0]),tracked=!/^[A-Z]+\?/.test(text);if(tracked)this.record('TX '+text);
   try{const reply=await command(...args);if(tracked)this.record('ACK '+reply);return reply;}
   catch(error){this.record('FAIL '+text+' '+error.message);throw error;}
  };
  transport.subscribe(message=>{
   if(message.kind==='picture')this.counts.pictures++;
   else if(message.kind==='lines'){if(message.header?.lines)this.counts.lines+=message.header.lines;else this.counts.heartbeats++;}
   else if(message.kind==='error'){this.counts.errors++;this.record('PARSE '+message.code);}
   else if(message.kind==='text'&&/^(END VFM |ERR )/.test(message.line))this.record('RX '+message.line);
   else if(message.kind==='fault'||message.kind==='closed')this.record(message.kind.toUpperCase()+' '+(message.error??''));
  });
 }
 record(text){this.entries.push(`${Math.round(this.now()-this.origin)}ms ${String(text).replace(/[\r\n]/g,' ').slice(0,240)}`);if(this.entries.length>this.limit)this.entries.splice(0,this.entries.length-this.limit);}
 report(){return 'WEB_RX '+JSON.stringify(this.counts)+'\nWEB_TRACE (ms since VRX page loaded; last '+this.limit+')\n'+this.entries.join('\n');}
}
export async function extendedVrxReport(receiver,transport,trace){
 // Query traffic is excluded from the bounded timeline; freeze it before
 // reading the firmware so the report describes the completed video attempt.
 const timeline=trace.report(),generation=receiver.generation;
 const report=await receiver.diagnostics(),runs=[];
 if(receiver.capabilities.has('VRXTRACE'))for(let back=0;back<4;back++){
  if(receiver.generation!==generation||receiver.state!=='ready'||!transport.connected)throw Error('Video state changed during diagnostics');
  runs.push(await transport.command(`VRUN? ${back}`,line=>line.startsWith(`VRUN ${back} `),4000));
 }
 return ['WEB laptimer-0.5.5 shared_viewer-0.5.2',report,...runs,timeline].join('\n');
}

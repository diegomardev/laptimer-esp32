// IndexedDB cloning and waveform assembly run off the rendering/USB thread.
import {writeDurable} from './durable-store.mjs?v=20261203-perf1';
import {mergeLive} from './live-persistence.mjs?v=20261203-perf1';
let queue=Promise.resolve(),live;
self.onmessage=({data:m})=>{
 queue=queue.catch(()=>{}).then(async()=>{
  if(m.kind==='full'){await writeDurable(m.key,m.value);if((live?.savedSeq??0)<=m.value.savedSeq)live=null;}
  else if(m.kind==='live'){live=mergeLive(live,m.value,m.delta);await writeDurable(m.key+'.live',live);}
 }).then(()=>self.postMessage({id:m.id}),error=>self.postMessage({id:m.id,error:error.message}));
};

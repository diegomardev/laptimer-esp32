import {validatePilots} from './race.mjs?v=20261203-perf1';
import {selectBandChannel} from './bands.mjs?v=20261202-usb';
const channelOf=p=>({frequency:p.frequency,band:p.band,channel:p.channel});
// A free-session card represents a receiver seat. Keep its channel when replacing
// its pilot; swapping two active pilots also keeps both receiver seats in place.
export function replaceFreePilot(roster,currentId,nextId){
 const current=roster.findIndex(p=>p.id===currentId&&p.enabled),chosen=roster.findIndex(p=>p.id===nextId);
 if(current<0||chosen<0)throw Error('La selección de pilotos ha cambiado. Abre de nuevo el editor.');
 const next=roster.map(p=>({...p}));if(current===chosen)return next;
 const old=roster[current],incoming=roster[chosen];
 next[current]={...incoming,...channelOf(old),enabled:true};
 next[chosen]={...old,...channelOf(incoming),enabled:incoming.enabled};
 validatePilots(next);return next;
}
export function changeFreeChannel(roster,id,{band,channel,frequency}){
 if(!roster.some(p=>p.id===id&&p.enabled))throw Error('La selección de pilotos ha cambiado. Abre de nuevo el editor.');
 const next=roster.map(p=>p.id!==id?{...p}:band==='manual'?{...p,band:'manual',channel:null,frequency:Number(frequency)}:selectBandChannel(p,band,Number(channel)));
 validatePilots(next);return next;
}

// Decoded beacon names remain in this tab only. GPL-3.0-or-later.
export function readWifiName(value){
 if(!value||typeof value.ssid_hex!=='string'||!/^([0-9a-f]{2}){0,32}$/i.test(value.ssid_hex)||!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(value.bssid)||!Number.isInteger(value.channel)||!((value.channel>=1&&value.channel<=14)||(value.channel>=36&&value.channel<=177))||!Number.isInteger(value.rssi)||value.rssi<-127||value.rssi>0)throw Error('Registro WiFi no válido.');
 const bytes=Uint8Array.from(value.ssid_hex.match(/../g)??[],s=>parseInt(s,16)),name=new TextDecoder().decode(bytes).replace(/[\x00-\x1f\x7f]/g,'').trim(),frequency=value.channel===14?2484:value.channel<=13?2407+value.channel*5:5000+value.channel*5;
 return {...value,name,hidden:!name,frequency,band:value.channel<=14?'24':'58'};
}
export function wifiNamesAt(aps,channel,frequency){return aps.filter(a=>a.channel===channel&&Math.abs(a.frequency-frequency)<1);}

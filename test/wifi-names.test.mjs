import test from 'node:test';
import assert from 'node:assert/strict';
import {readWifiName,wifiNamesAt} from '../dist/wifi-names.mjs';
import {UsbDevice} from '../dist/usb-device.mjs';
const ap={ssid_hex:'52656420c3b1',bssid:'aa:bb:cc:dd:ee:ff',channel:6,rssi:-55};
test('SSID decoding preserves UTF-8 safely and maps 2.4 and 5 GHz channels',()=>{
 const network=readWifiName(ap);assert.equal(network.name,'Red ñ');assert.equal(network.frequency,2437);assert.equal(network.band,'24');
 assert.equal(readWifiName({...ap,channel:161}).frequency,5805);assert.equal(readWifiName({...ap,ssid_hex:''}).hidden,true);
 assert.equal(readWifiName({...ap,ssid_hex:'3c7363726970743e'}).name,'<script>');
 assert.equal(wifiNamesAt([network],6,2437).length,1);assert.equal(wifiNamesAt([network],6,5805).length,0);
 for(const field of [{ssid_hex:'0'},{ssid_hex:'ff'.repeat(33)},{channel:0},{rssi:100},{bssid:'bad'}])assert.throws(()=>readWifiName({...ap,...field}));
});
test('names require firmware capability, refuse races and never write event or gain data',async()=>{
 const device=new UsbDevice(),sent=[];device.refresh=async()=>({wifi_names:1,running:false});device.command=async(c,match)=>{sent.push(c);device.text('WIFI AP '+JSON.stringify(ap));device.text('WIFI AP '+JSON.stringify(ap));const end='WIFI END {"count":1,"scanned":13,"skipped":0,"error":"ESP_OK"}';assert.ok(match(end));return end;};
 const result=await device.scanWifiNames('24');assert.equal(result.aps.length,1);assert.equal(result.aps[0].name,'Red ñ');assert.deepEqual(sent,['WIFI SCAN 24']);assert.equal(device.wifiResults,null);
 device.refresh=async()=>({wifi_names:1,running:true});await assert.rejects(device.scanWifiNames('24'),/curso/);
 device.refresh=async()=>({running:false});await assert.rejects(device.scanWifiNames('24'),/firmware/);assert.equal(sent.length,1);
});
test('corrupt or incomplete name lists are rejected and temporary results are cleaned up',async()=>{
 const device=new UsbDevice();device.refresh=async()=>({wifi_names:1,running:false});device.command=async()=>{device.text('WIFI AP '+JSON.stringify({...ap,ssid_hex:'garbage'}));return 'WIFI END {"count":1,"error":"ESP_OK"}';};
 await assert.rejects(device.scanWifiNames('24'),/válido/);assert.equal(device.wifiResults,null);
 device.command=async()=> 'WIFI END {"count":1,"error":"ESP_OK"}';await assert.rejects(device.scanWifiNames('24'),/completar/);assert.equal(device.wifiResults,null);
});

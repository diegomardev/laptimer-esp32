// Copy the pinned official library and the firmware that was built/tested locally.
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const sdk=resolve(process.argv[2]??'../../work/flasher-tooling/node_modules/esptool-js');
if(JSON.parse(readFileSync(sdk+'/package.json')).version!=='0.7.1')throw Error('Expected esptool-js 0.7.1');
copyFileSync(sdk+'/bundle.js','dist/esptool-v0.7.1.mjs');
const root=resolve(sdk,'..'),licenses=[['esptool-js 0.7.1 · Apache-2.0',sdk+'/LICENSE'],['pako',root+'/pako/LICENSE'],['atob-lite',root+'/atob-lite/LICENSE.md']];
writeFileSync('dist/FLASHER-LICENSES.txt',licenses.map(([name,file])=>name+'\n\n'+readFileSync(file,'utf8')).join('\n\n----------------------------------------\n\n'));
const parts=[['bootloader.bin',0x2000],['partitions.bin',0x8000],['firmware.bin',0x10000]].map(([name,offset])=>{
 const path='firmware-c5-'+name,data=readFileSync((process.argv[3]??'firmware/.pio/build/esp32c5')+'/'+name);writeFileSync('dist/'+path,data);
 return {path,offset,size:data.length,sha256:createHash('sha256').update(data).digest('hex')};
});
writeFileSync('dist/firmware-manifest.json',JSON.stringify({schema:1,name:'Laptimer ESP32-C5 + VRX',version:'0.3.12',chip:'ESP32-C5',flashSize:4194304,parts},null,2)+'\n');

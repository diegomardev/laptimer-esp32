// SPDX-License-Identifier: GPL-3.0-only
import {videoOptions} from './receiver.7da82390de822ea0.mjs';
const key='c5-video-options-v2',legacyKey='c5-video-options-v1';
export function recommendedVideoOptions(capabilities=null){return videoOptions({pixels:!capabilities||capabilities.has('VFRAMES')?128:256,capture:capabilities&&!capabilities.has('VBSD32')?'iq':'d32'});}
function storedObject(text){const value=JSON.parse(text);if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid stored video settings');return value;}
export function readVideoPreferences(storage){
 try{const saved=storage.getItem(key);if(saved)return videoOptions(storedObject(saved));const legacy=storage.getItem(legacyKey);return legacy?videoOptions({...storedObject(legacy),pixels:128}):recommendedVideoOptions();}
 catch{return recommendedVideoOptions();}
}
export function saveVideoPreferences(storage,value){
 const options=videoOptions(value);
 try{storage.setItem(key,JSON.stringify(options));return true;}catch{return false;}
}

// Browser persistence: synchronous localStorage checkpoint plus a transactional
// IndexedDB mirror. Neither replaces firmware-side persistence on the C5.
const database = () => new Promise((resolve,reject)=>{
  const request=indexedDB.open('laptimer-esp32',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('state');
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});
let connection;
export async function readDurable(key) {
  try{
    connection??=database();const db=await connection;
    return await new Promise((resolve,reject)=>{const tx=db.transaction('state','readonly'),request=tx.objectStore('state').get(key);request.onsuccess=()=>resolve(request.result??null);request.onerror=()=>reject(request.error);});
  }catch{return null;}
}
export async function writeDurable(key,value) {
  connection??=database();const db=await connection;
  await new Promise((resolve,reject)=>{const tx=db.transaction('state','readwrite',{durability:'strict'});tx.objectStore('state').put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}

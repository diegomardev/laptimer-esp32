// USB connection intent belongs to this tab, not the shared event or the board.
export class UsbReconnect {
 constructor(storage=()=>globalThis.sessionStorage,key='laptimer-esp32.usb-reconnect'){this.storage=storage;this.key=key;}
 read(){try{const value=JSON.parse(this.storage().getItem(this.key));return value?.schema===1&&[value.vendor,value.product].every(n=>Number.isInteger(n)&&n>=0&&n<=65535)?value:null;}catch{return null;}}
 remember(port){try{const info=port.getInfo(),value={schema:1,vendor:info.usbVendorId,product:info.usbProductId};if(![value.vendor,value.product].every(n=>Number.isInteger(n)&&n>=0&&n<=65535))return false;this.storage().setItem(this.key,JSON.stringify(value));return true;}catch{return false;}}
 clear(){try{this.storage().removeItem(this.key);}catch{}}
 async authorizedPort(serial){
  const wanted=this.read();if(!wanted||!serial?.getPorts)return null;
  try{
   const ports=(await serial.getPorts()).filter(port=>{const info=port.getInfo();return info.usbVendorId===wanted.vendor&&info.usbProductId===wanted.product;});
   // Identical USB IDs cannot identify a particular board: leave that choice to the user.
   return this.read()&&ports.length===1?ports[0]:null;
  }catch{return null;}
 }
}

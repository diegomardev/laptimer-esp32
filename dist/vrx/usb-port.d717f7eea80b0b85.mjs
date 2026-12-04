// SPDX-License-Identifier: GPL-3.0-only
// Reuse an existing grant to this origin. First use and ambiguous devices
// still use Chrome's chooser; never obtain permissions in the background.
export async function selectEspPort(serial){
 const allowed=(await serial.getPorts()).filter(port=>port.getInfo().usbVendorId===0x303a);
 return allowed.length===1?allowed[0]:serial.requestPort({filters:[{usbVendorId:0x303a}]});
}

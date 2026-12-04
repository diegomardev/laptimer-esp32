// SPDX-License-Identifier: GPL-3.0-only
export class CanvasVideoView{
 constructor(canvas){this.canvas=canvas;this.context=canvas.getContext('2d',{alpha:false});}
 draw(frame,at=performance.now()){if(frame.wholePicture&&this.picture===frame.wholePicture&&this.saturation===frame.saturation)return;this.picture=frame.wholePicture;this.saturation=frame.saturation;const {width,height}=frame;if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}this.context.putImageData(new ImageData(frame.rgba(at),width,height),0,0);}
 clear(){this.picture=null;this.context.fillStyle='#050807';this.context.fillRect(0,0,this.canvas.width,this.canvas.height);}
}

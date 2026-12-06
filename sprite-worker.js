'use strict';
importScripts('sprite-kernel.js');
self.onmessage=({data:m})=>{try{let c;if(m.kind==='grid'){c=new OffscreenCanvas(80,88);const x=c.getContext('2d');x.scale(2,2);buildWorkerGrid(...m.args).paint(x,'#1a110b');}else if(m.kind==='pixels'){const [w,h,block,data]=m.args;c=new OffscreenCanvas(w,h);processSpritePixels(data,w,h,block);c.getContext('2d').putImageData(new ImageData(data,w,h),0,0);}else throw Error('kind');const image=c.transferToImageBitmap();self.postMessage({id:m.id,image},[image]);}catch(e){self.postMessage({id:m.id,error:String(e)});}};

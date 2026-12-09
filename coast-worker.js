"use strict";
importScripts('coast-frame.js');
const names=['wetSand','waveShadow','wash','waveLight','foamBack','foamFront'];
self.onmessage=({data:{id,frame}})=>{
 const images=[];
 try{
  if(!Number.isInteger(frame)||frame<0||frame>=32)throw Error('frame inválido');
  const layers=new Map(names.map(n=>[n,new OffscreenCanvas(96,64)]));
  // Kernel draws into atlas coordinates; translate each destination to its local tile.
  for(const canvas of layers.values())canvas.getContext('2d').translate(-(frame%8)*96,-Math.floor(frame/8)*64);
  CoastFrameKernel.draw({width:96,height:64,frames:32,columns:8,names,layers,tile:new OffscreenCanvas(96,64)},frame);
  for(const n of names)images.push(layers.get(n).transferToImageBitmap());
  self.postMessage({id,frame,images},images);
 }catch(e){for(const b of images)b.close();self.postMessage({id,error:String(e)});}
};

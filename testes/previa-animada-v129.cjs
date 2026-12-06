'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),{createCanvas}=require('@napi-rs/canvas');const root=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(root,'pixel-arte.js'),'utf8'),c=vm.createContext({Math});vm.runInContext(src.slice(src.indexOf('class PixelGrid {'),src.indexOf('function pxContact(')),c);vm.runInContext(fs.readFileSync(path.join(root,'gnomos-v129.js'),'utf8')+';globalThis.api=GnomosV129;',c);const api=c.api;
const dir=path.join(root,'..','previa-gnomos-v129-frames');fs.mkdirSync(dir,{recursive:true});
for(let f=0;f<4;f++){
 const canvas=createCanvas(1040,440),p=canvas.getContext('2d');p.imageSmoothingEnabled=false;p.fillStyle='#202924';p.fillRect(0,0,1040,440);p.fillStyle='#e1e5d5';p.font='bold 21px sans-serif';p.fillText('CAMINHADA EM OITO DIREÇÕES',18,30);
 function draw(x,y,dir,action,scale){const tile=createCanvas(96,96);api.paint(tile.getContext('2d'),'gnomo',dir,action,f);p.drawImage(tile,x,y,96*scale,96*scale);}
 for(let d=0;d<8;d++){draw(20+d*126,45,d,'walk',1.1);p.font='14px sans-serif';p.fillStyle='#bfcbb4';p.fillText(api.directions[d],65+d*126,162);}
 p.font='bold 21px sans-serif';p.fillStyle='#e1e5d5';p.fillText('COLETA DE CASCA, ERVAS, PÓ DE OURO E FUNGO',18,203);
 ['casca','ervas','poOuro','fungo'].forEach((a,i)=>{draw(25+i*255,220,1,a,2);});
 fs.writeFileSync(path.join(dir,String(f)+'.png'),canvas.toBuffer('image/png'));
}
console.log(dir);

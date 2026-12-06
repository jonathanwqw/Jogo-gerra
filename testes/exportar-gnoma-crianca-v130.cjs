'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),{createCanvas}=require('@napi-rs/canvas'),{boot}=require('./interface.cjs');
const root=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(root,'pixel-arte.js'),'utf8'),context=vm.createContext({Math});
vm.runInContext(src.slice(src.indexOf('class PixelGrid {'),src.indexOf('function pxContact(')),context);vm.runInContext(fs.readFileSync(path.join(root,'gnomos-v130.js'),'utf8')+';globalThis.api=GnomosV129;',context);const api=context.api;
const out=path.join(root,'sprites/gnomos-v130');fs.mkdirSync(out,{recursive:true});
for(const variant of ['gnoma','crianca']){
 for(const action of api.actions){const c=createCanvas(384,768),p=c.getContext('2d');for(let d=0;d<8;d++)for(let f=0;f<4;f++){p.save();p.translate(f*96,d*96);api.paint(p,variant,d,action,f);p.restore();}fs.writeFileSync(path.join(out,variant+'-'+action+'.png'),c.toBuffer('image/png'));}
 const c=createCanvas(96,96);api.paint(c.getContext('2d'),variant,2,'idle',0);fs.writeFileSync(path.join(root,'..',variant+'-v130-96x96.png'),c.toBuffer('image/png'));
}
const app=boot();app.context.nativeCanvas=()=>createCanvas(1,1);app.run(`{const original=document.createElement.bind(document);document.createElement=tag=>tag==='canvas'?nativeCanvas():original(tag);globalThis.normalSprite=workerSprite('#6f9a7e','#d2ad5c','idle',0,'','',1);}`);const normal=app.context.normalSprite;
const c=createCanvas(1000,730),p=c.getContext('2d');p.imageSmoothingEnabled=false;p.fillStyle='#222b27';p.fillRect(0,0,c.width,c.height);p.fillStyle='#e1e6d6';p.font='bold 25px sans-serif';p.fillText('GNOMA E CRIANÇA · V130',24,36);p.font='15px sans-serif';p.fillStyle='#b4c1ab';p.fillText('Quadros transparentes de 96 × 96 · mesma grade dos aldeões · oito direções',24,64);
function tile(variant,d,a,f){const t=createCanvas(96,96);api.paint(t.getContext('2d'),variant,d,a,f);return t;}
// Comparação em escala do mundo, ampliada 4x igualmente para todos.
const base=292,scale=4;p.strokeStyle='#566550';p.beginPath();p.moveTo(35,base);p.lineTo(965,base);p.stroke();
p.drawImage(tile('gnoma',2,'idle',0),100-24*scale,base-46*scale,48*scale,48*scale);
p.drawImage(tile('crianca',2,'idle',0),390-24*scale,base-46*scale,48*scale,48*scale);
p.drawImage(normal.canvas,680-normal.ox*scale,base-normal.oy*scale,normal.w*scale,normal.h*scale);
p.font='bold 17px sans-serif';p.fillStyle='#e1e6d6';p.fillText('Gnoma · corpo adulto',47,324);p.fillText('Criança gnoma',325,324);p.fillText('Aldeão comum · referência',580,324);
p.font='bold 18px sans-serif';p.fillText('Gnoma — caminhada',24,367);for(let d=0;d<8;d++){p.drawImage(tile('gnoma',d,'walk',d%4),16+d*122,375,112,112);p.font='12px sans-serif';p.fillText(api.directions[d],63+d*122,504);}
p.font='bold 18px sans-serif';p.fillText('Criança — caminhada',24,549);for(let d=0;d<8;d++){p.drawImage(tile('crianca',d,'walk',d%4),16+d*122,559,112,112);p.font='12px sans-serif';p.fillText(api.directions[d],63+d*122,691);}
fs.writeFileSync(path.join(root,'..','gnoma-crianca-v130-previa.png'),c.toBuffer('image/png'));
fs.writeFileSync(path.join(out,'atlas.json'),JSON.stringify({frame:{w:96,h:96,anchorX:48,anchorY:92,displayScale:.5},rows:api.directions,frames:4,actions:api.actions,variants:['gnoma','crianca'],childBody:'altura corporal equivalente ao aldeão comum no mundo'},null,2)+'\n');
console.log('22 atlas e dois retratos 96×96 exportados; comparação com aldeão real renderizada.');

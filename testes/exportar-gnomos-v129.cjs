'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),{createCanvas}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(root,'pixel-arte.js'),'utf8');
const context=vm.createContext({Math});vm.runInContext(src.slice(src.indexOf('class PixelGrid {'),src.indexOf('function pxContact(')),context);vm.runInContext(fs.readFileSync(path.join(root,'gnomos-v129.js'),'utf8')+'\nglobalThis.api=GnomosV129;',context);const api=context.api;
const out=path.join(root,'sprites/gnomos-v129');fs.mkdirSync(out,{recursive:true});
const metadata={frame:{w:96,h:96,anchorX:48,anchorY:92,displayScale:.5},columns:'4 quadros',rows:api.directions,actions:api.actions,variants:Object.keys(api.styles),files:[]};
for(const variant of Object.keys(api.styles))for(const action of api.actions){
 const c=createCanvas(384,768),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
 for(let dir=0;dir<8;dir++)for(let frame=0;frame<4;frame++){ctx.save();ctx.translate(frame*96,dir*96);api.paint(ctx,variant,dir,action,frame);ctx.restore();}
 const file=variant+'-'+action+'.png';fs.writeFileSync(path.join(out,file),c.toBuffer('image/png'));metadata.files.push(file);
}
fs.writeFileSync(path.join(out,'atlas.json'),JSON.stringify(metadata,null,2)+'\n');
const preview=createCanvas(1060,800),p=preview.getContext('2d');p.imageSmoothingEnabled=false;p.fillStyle='#202924';p.fillRect(0,0,1060,800);p.fillStyle='#e0e6d7';p.font='bold 24px sans-serif';p.fillText('GNOMOS · MESMA GRADE DOS ALDEÕES',22,34);p.font='15px sans-serif';p.fillStyle='#a6b49e';p.fillText('96 × 96 por pose · 8 direções · 4 quadros por ciclo · sem suavização',22,60);
function pose(x,y,variant,dir,action,frame,scale=1.5){const tile=createCanvas(96,96);api.paint(tile.getContext('2d'),variant,dir,action,frame);p.drawImage(tile,x,y,96*scale,96*scale);}
Object.keys(api.styles).forEach((v,i)=>{pose(22+i*180,76,v,1,'idle',0);p.fillStyle='#e0e6d7';p.font='14px sans-serif';p.fillText(v,48+i*180,233);});
p.fillStyle='#e0e6d7';p.font='bold 18px sans-serif';p.fillText('Caminhada — frente, diagonais e costas',22,273);
for(let dir=0;dir<8;dir++){pose(18+dir*128,285,'gnomo',dir,'walk',dir%4,1.25);p.font='13px sans-serif';p.fillStyle='#becab5';p.fillText(api.directions[dir],62+dir*128,414);}
const list=['casca','ervas','poOuro','fungo','carryErvas','build'];p.font='bold 18px sans-serif';p.fillStyle='#e0e6d7';p.fillText('Coleta, transporte e construção',22,457);
list.forEach((a,i)=>{pose(12+i*172,469,'gnomo',1,a,2,1.5);p.fillStyle='#becab5';p.font='14px sans-serif';p.fillText(({casca:'Casca',ervas:'Ervas',poOuro:'Pó de ouro',fungo:'Fungo de pedras',carryErvas:'Carga',build:'Construção'})[a],30+i*172,624);});
p.font='bold 18px sans-serif';p.fillStyle='#e0e6d7';p.fillText('Ciclo de coleta de ervas — 4 quadros',22,672);
for(let f=0;f<4;f++)pose(370+f*124,645,'gnomo',1,'ervas',f,1.25);
const previewPath=path.join(root,'..','gnomos-v129-previa.png');fs.writeFileSync(previewPath,preview.toBuffer('image/png'));
console.log(metadata.files.length+' atlas transparentes 384×768; poses 96×96; prévia '+previewPath);

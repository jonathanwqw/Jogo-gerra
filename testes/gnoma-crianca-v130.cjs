'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),crypto=require('crypto'),vm=require('vm');const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {boot}=require('./interface.cjs');const app=boot();app.run(`{
 const checks=[[1,-1,0],[1,0,1],[1,1,2],[0,1,3],[-1,1,4],[-1,0,5],[-1,-1,6],[0,-1,7]];
 for(const [dx,dy,dir]of checks){const w={x:10,y:10,id:1,route:[[10+dx,10+dy]],motionMoving:true,state:'andando',walkPhase:2};assert.equal(GnomosV129.state(w,1).dir,dir);assert.equal(GnomosV129.state(w,1).action,'walk');}
 for(const [type,mat]of Object.entries({madeira:'casca',comida:'ervas',ouro:'poOuro',pedra:'fungo'})){
  const w={id:1,x:10,y:10,route:[],state:'coletando',target:{type,material:mat,x:11,y:10}};assert.equal(GnomosV129.state(w,1).action,mat);w.route=[[11,10]];w.motionMoving=true;w.cargo=3;w.cargoType=type;assert(GnomosV129.state(w,1).action.startsWith('carry'));
 }
 const w={id:1,x:10,y:10,route:[],state:'construindo',target:{x:11,y:10}};assert.equal(GnomosV129.state(w,1).action,'build');assert.deepEqual(GnomosV129.state(w,1),GnomosV129.state(w,1),'pausa não avança a pose');
 for(const variant of Object.keys(GnomosV129.styles))for(const action of GnomosV129.actions)for(let d=0;d<8;d++)for(let f=0;f<4;f++)GnomosV129.draw(view.ctx,variant,d,action,f,100,100);
 assert(GnomosV129.stats().cached<=192);assert(GnomosV129.stats().bytes<=192*96*96*4);assert.equal(GnomosV129.W,96);assert.equal(GnomosV129.AY,92);
 const g=VilaGnoma.ensure(village,null,'aliados');view.centerOn(g.hall.x+2,g.hall.y+2);view.draw({kind:'none'});assert(view.hits.some(h=>h.worker?.owner===g),'gnomos novos no desenho real do mapa');
}`);
const root=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(root,'pixel-arte.js'),'utf8'),ctx=vm.createContext({Math});
vm.runInContext(src.slice(src.indexOf('class PixelGrid {'),src.indexOf('function pxContact(')),ctx);vm.runInContext(fs.readFileSync(path.join(root,'gnomos-v130.js'),'utf8')+';globalThis.api=GnomosV129;',ctx);const api=ctx.api;
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 for(const variant of ['gnoma','crianca'])for(const action of api.actions){
  const atlas=await loadImage(path.join(root,'sprites/gnomos-v130',variant+'-'+action+'.png'));assert.equal(atlas.width,384);assert.equal(atlas.height,768);
  const actual=createCanvas(384,768),p=actual.getContext('2d');p.drawImage(atlas,0,0);const hashes=new Set();
  for(let d=0;d<8;d++)for(let f=0;f<4;f++){
   const cell=createCanvas(96,96);api.paint(cell.getContext('2d'),variant,d,action,f);const data=cell.getContext('2d').getImageData(0,0,96,96).data;const written=p.getImageData(f*96,d*96,96,96).data;assert.equal(hash(data),hash(written),'PNG e código idênticos');
   let solid=0,clear=0;for(let i=3;i<data.length;i+=4){if(data[i])solid++;else clear++;}assert(solid>300&&clear>2000,'silhueta e transparência');hashes.add(hash(data));
  }
  assert(hashes.size>=8,'direções distintas '+variant+' '+action);
 }
 console.log('GNOMA E CRIANÇA V130: 96×96 / 8 direções projetadas / 4 quadros / 4 coletas / 4 cargas / construção / personagens da Jornada / 704 poses conferidas pixel a pixel com os PNGs / transparência / cache até 6,75 MiB / mapa sem erro OK');
})().catch(e=>{console.error(e);process.exitCode=1;});

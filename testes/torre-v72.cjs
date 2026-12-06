'use strict';
// V72: torre sem base64 embutido e versão rival própria.
// V107: arte em pixel art (96 x 96 nativa, desenhada em 2x), plataforma na altura do arqueiro.
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'torre-v71.js'),'utf8');
assert(!/data:image|iVBORw0KGgo/.test(src),'sem PNG embutido no JS');
assert(src.length<20000,'torre-v71.js enxuto: '+src.length);
const a=fs.readFileSync(path.join(root,'sprites/torre/torre-v107.png')),b=fs.readFileSync(path.join(root,'sprites/torre/torre-v107-rival.png'));
assert(!a.equals(b),'torre rival diferente da do jogador');
assert(a.length<20000&&b.length<20000,'imagens leves');
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const drawn=[],humans=[],noop=()=>{};
const ctx=new Proxy({drawImage:(im,...args)=>drawn.push([im,...args])},{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>(o[k]=v,true)});
const loaded=[];
Image=class{constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;}set src(v){this._src=v;loaded.push(v);this.complete=true;this.naturalWidth=96;this.naturalHeight=96;this.onload&&this.onload();}get src(){return this._src;}};
const human=drawHuman;drawHuman=(...args)=>{humans.push(args[1]);};
TowerV71.load();{
  assert.deepEqual(loaded.sort(),['sprites/torre/torre-v107-rival.png','sprites/torre/torre-v107.png']);
  assert(TowerV71.ready('jogador')&&TowerV71.ready('rival'));
  const tower=team=>({id:5,kind:'torre',size:2,x:10,y:12,team,owner:{hall:{level:1}},done:true,progress:1,anim:9});
  for(let i=0;i<20;i++){assert(drawStructure(ctx,tower('jogador')).length>=4);assert(drawStructure(ctx,tower('rival')).length>=4);}
  assert.strictEqual(drawn.length,40,'uma imagem por torre');
  assert(drawn.every(d=>d[3]===192&&d[4]===192),'desenhada em 2x (192 px)');
  assert.strictEqual(humans.length,40,'arqueiro em cima de cada torre pronta');
  assert.strictEqual(TowerV71.arrowHeight(),86,'flecha sai da altura da plataforma');
  drawn.length=0;humans.length=0;drawStructure(ctx,{...tower('jogador'),done:false,progress:.5});
  drawHuman=human;
  console.log('TORRE V107: pixel art 2x, rival própria, arqueiro na plataforma OK');
}
}`);

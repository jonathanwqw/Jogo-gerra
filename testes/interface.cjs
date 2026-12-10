"use strict";
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
function boot(root=path.join(__dirname,'..'),htmlName='index.html',opts={}){
 const noop=()=>{},metrics={html:0,text:0,attrs:0,classes:0},ids=new Map();let doc;
 const paint=new Proxy({getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0}),measureText:t=>({width:String(t).length*7}),createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),getImageData:()=>({data:new Uint8ClampedArray(4)}),canvas:{}},{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>(o[k]=v,true)});
 const voids=new Set(['input','link','meta','br','hr','img','source']);
 const decode=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&nbsp;/g,' ');
 function matches(el,selector){if(el.tag==='#text')return false;const tag=selector.match(/^[a-z]+/i);if(tag&&el.tag!==tag[0])return false;for(const m of selector.matchAll(/\.([\w-]+)/g))if(!el.classList.contains(m[1]))return false;const id=selector.match(/^#([\w-]+)/);if(id&&el.id!==id[1])return false;for(const m of selector.matchAll(/\[([\w-]+)(?:=["']?([^\]"']+)["']?)?\]/g)){const val=el.getAttribute(m[1]);if(val===null||(m[2]!==undefined&&val!==m[2]))return false;}return true;}
 class Element{
  constructor(tag='div'){this.tag=tag;this.children=[];this.parentNode=null;this.attrs={};this.dataset={};this.listeners={};this._html='';this._text='';this.hidden=false;this.disabled=false;this.value=0;this.clientWidth=180;this.clientHeight=100;this.width=1000;this.height=700;this.style={setProperty:(k,v)=>this.style[k]=v};this.classes=new Set();this.classList={contains:k=>this.classes.has(k),add:(...keys)=>{for(const k of keys)this.classes.add(k);},remove:(...keys)=>{for(const k of keys)this.classes.delete(k);},toggle:(k,force)=>{const enable=force===undefined?!this.classes.has(k):Boolean(force);if(enable)this.classes.add(k);else this.classes.delete(k);metrics.classes++;return enable;}};}
  get isConnected(){let n=this;while(n.parentNode)n=n.parentNode;return n===doc;}
  get id(){return this.attrs.id||'';}set id(v){this.attrs.id=v;ids.set(v,this);}
  get className(){return [...this.classes].join(' ');}set className(v){this.classes=new Set(v.split(/\s+/).filter(Boolean));}
  get firstElementChild(){return this.children.find(c=>c.tag!=='#text')||null;}
  setAttribute(k,v){v=String(v);metrics.attrs++;this.attrs[k]=v;if(k==='id')this.id=v;else if(k==='class')this.className=v;else if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;else if(k==='hidden')this.hidden=true;else if(k==='disabled')this.disabled=true;else if(k==='value')this.value=v;else if(k==='style')for(const part of v.split(';')){const at=part.indexOf(':');if(at>=0)this.style[part.slice(0,at).trim()]=part.slice(at+1).trim();}}
  getAttribute(k){if(k==='class')return this.className;return this.attrs[k]??null;}
  removeAttribute(k){delete this.attrs[k];}
  append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}appendChild(n){this.append(n);return n;}
  remove(){const clear=n=>{if(n.id&&ids.get(n.id)===n)ids.delete(n.id);for(const c of n.children)clear(c);};clear(this);if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null;}
  set innerHTML(html){for(const child of [...this.children])child.remove();this._html=String(html);this._text='';parse(this._html,this);metrics.html++;}get innerHTML(){return this._html;}
  set textContent(text){for(const child of [...this.children])child.remove();this._text=String(text);this._html='';metrics.text++;}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  querySelectorAll(selector){const out=[];const walk=n=>{for(const c of n.children){if(matches(c,selector))out.push(c);walk(c);}};walk(this);return out;}querySelector(s){return this.querySelectorAll(s)[0]||null;}
  closest(s){for(let n=this;n;n=n.parentNode)if(matches(n,s))return n;return null;}contains(node){for(let n=node;n;n=n.parentNode)if(n===this)return true;return false;}
  addEventListener(k,fn){(this.listeners[k]||(this.listeners[k]=[])).push(fn);}focus(){doc.activeElement=this;}
  click(){const event={target:this,preventDefault:noop,stopPropagation(){this.stopped=true;}};for(let n=this;n&&!event.stopped;n=n.parentNode){for(const fn of n.listeners.click||[])fn(event);if(n.onclick)n.onclick(event);}}
  setPointerCapture(){}getContext(){return paint;}getBoundingClientRect(){return {x:0,y:0,left:0,top:0,width:1000,height:700};}toDataURL(){return '';}
 }
 function parse(html,parent){const stack=[parent];for(const token of html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)||[]){if(token.startsWith('<!'))continue;if(token.startsWith('</')){if(stack.length>1)stack.pop();continue;}if(token[0]==='<'){const tag=token.match(/^<([\w-]+)/)?.[1];if(!tag)continue;const el=new Element(tag);for(const m of token.slice(tag.length+1).matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))el.setAttribute(m[1],decode(m[2]??m[3]??m[4]??''));stack[stack.length-1].append(el);if(!voids.has(tag)&&!token.endsWith('/>'))stack.push(el);}else{const node=new Element('#text');node._text=decode(token);stack[stack.length-1].append(node);}}}
 doc=new Element('document');doc.createElement=tag=>new Element(tag);doc.getElementById=id=>{const el=ids.get(id);return el?.isConnected?el:null;};doc.innerHTML=fs.readFileSync(path.join(root,htmlName),'utf8');doc.body=doc.querySelector('body');
 let seed=opts.seed??42;const math=Object.create(Math);math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const context=vm.createContext({console,assert,Math:math,performance,document:doc,navigator:{},devicePixelRatio:1,localStorage:(()=>{const m=new Map(Object.entries(opts.armazenamento||{}));return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};})(),ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>{context.nextFrame=fn;},setTimeout:()=>1,clearTimeout:noop,setInterval:()=>1,clearInterval:noop,addEventListener:noop,getComputedStyle:()=>({getPropertyValue:()=>''}),matchMedia:()=>({matches:false,addEventListener:noop})});vm.runInContext('window=globalThis;',context);Object.assign(context,opts.globals||{});
 const html=fs.readFileSync(path.join(root,htmlName),'utf8');for(const m of html.matchAll(/<script[^>]*src="([^"]+)"/g))vm.runInContext(fs.readFileSync(path.join(root,m[1]),'utf8'),context,{filename:m[1]});
 return {context,doc,metrics,run:code=>vm.runInContext(code,context,{timeout:120000})};
}
function test(){const app=boot();app.run(`
setSelection({kind:"hall"});
// Repetir atualização sem mudança não deve escrever no DOM nem refazer o painel.
updateInterface();const writes=interfaceStats.writes,attrs=interfaceStats.attributeWrites,classes=interfaceStats.classWrites,html=interfaceStats.htmlWrites,updates=interfaceStats.panelUpdates;
for(let i=0;i<50;i++)updateInterface();
assert.equal(interfaceStats.writes,writes);assert.equal(interfaceStats.attributeWrites,attrs);assert.equal(interfaceStats.classWrites,classes);assert.equal(interfaceStats.htmlWrites,html);assert.equal(interfaceStats.panelUpdates,updates);
const refreshes=interfaceStats.refreshes;for(let i=0;i<20;i++)pollInterface();assert.equal(interfaceStats.refreshes,refreshes);
// Comando na pausa: valores e fila aparecem na chamada imediata do evento.
paused=true;village.stock.comida=200;panelActions.train();updateInterface();assert(byId('training-note').textContent.includes('Fila: 1'));assert.equal(byId('training-progress').hidden,false);
village.hall.training=5;updateInterface();assert.equal(byId('training-progress').value,5);
// Nenhuma conta de economia ou profissão enquanto o respectivo painel está fechado.
let economicCalls=0,roleCalls=0;const economy=village.economy.bind(village),professions=village.professionStats.bind(village);
village.economy=()=>{economicCalls++;return economy();};village.professionStats=()=>{roleCalls++;return professions();};
updateInterface();assert.equal(economicCalls,0);assert.equal(roleCalls,0);
byId('workers-toggle').click();assert.equal(byId('workers-panel').hidden,false);assert(roleCalls>0);
const minus=byId('profession-rows').querySelector('[data-profession="marceneiro"][data-delta="-1"]'),plus=byId('profession-rows').querySelector('[data-profession="marceneiro"][data-delta="1"]');
plus.click();assert.equal(byId('profession-marceneiro').textContent,'1');assert.equal(minus.disabled,false);minus.click();assert.equal(byId('profession-marceneiro').textContent,'0');
byId('workers-close').click();const roleBefore=roleCalls;updateInterface();assert.equal(roleCalls,roleBefore);
setEconomy(true);const cell=byId('eco-income-madeira'),economyHTML=interfaceStats.htmlWrites;assert(cell);village.deliveries.push({time:village.time,type:'madeira',amount:10});updateInterface();assert.strictEqual(byId('eco-income-madeira'),cell);assert.equal(interfaceStats.htmlWrites,economyHTML);assert(cell.textContent!=='0,0');
setEconomy(false);const economyBefore=economicCalls;updateInterface();assert.equal(economicCalls,economyBefore);
// V62: dano interno não expõe barra, número ou estatística de vida no painel.
const soldier=village.makeUnit('espadachim','jogador',25,25),squad={id:900,key:'espadachins',members:[soldier]};soldier.squad=squad;village.squads.push(squad);setSelection({kind:'squad',squad});updateInterface();
const lifeHTML=interfaceStats.htmlWrites;soldier.hp-=5;updateInterface();assert(!byId('sq-hp'));assert(!byId('sq-bar-'+soldier.id));assert(!byId('sq-value-'+soldier.id));assert(!byId('sq-atk'));assert.equal(interfaceStats.htmlWrites,lifeHTML);
// Trocas de layout descartam referências de campos que foram removidos.
setSelection({kind:'hall'});updateInterface();const oldHP=byId('hall-hp');village.hall.upgrading=true;village.hall.progress=.3;updateInterface();assert.notStrictEqual(byId('hall-hp'),oldHP);assert(!oldHP.isConnected);village.hall.progress=.4;updateInterface();assert.equal(byId('building-progress').value,.4);
village.hall.upgrading=false;updateInterface();assert(byId('training-note'));
// Seleção e morte invalidam corretamente o painel; trabalhador diferente pode ter mesmo id.
const first=village.workers[0],second=village.workers[1];second.id=first.id;setSelection({kind:'workers',workers:[first]});updateInterface();const walletFirst=byId('worker-wallet');setSelection({kind:'workers',workers:[second]});updateInterface();assert(byId('worker-wallet')===walletFirst,'estoque compartilhado reutilizado entre aldeões');assert(!byId('worker-cargo'));assert.equal(byId('worker-money-madeira').textContent,format(Math.floor(village.stock.madeira)));
village.workers=village.workers.filter(w=>w!==second);updateInterface();assert.equal(selection.kind,'none');
// Barco, rede, cardume e fila continuam atualizando após o cache.
const boat=village.spawnFishingBoat();setSelection({kind:'boat',boat});updateInterface();boat.state='pescando';boat.castTime=3;boat.cargo=8;updateInterface();assert.equal(byId('net-progress').value,3);assert.equal(byId('boat-cargo').textContent,'8/30');
const fish=village.fishSchools[0];setSelection({kind:'fish',fish});updateInterface();fish.amount-=8;updateInterface();assert.equal(byId('fish-remaining').textContent,String(Math.ceil(fish.amount)));
// Recursos novos na mesma coordenada não podem herdar nome ou campos do anterior.
const resource=[...village.nodes.values()].find(n=>n.type==='madeira');setSelection({kind:'node',node:resource});updateInterface();const oldAmount=byId('node-amount');
const replacement={...resource,type:'ouro',amount:100,porte:2};setSelection({kind:'node',node:replacement});updateInterface();assert.notStrictEqual(byId('node-amount'),oldAmount);assert(selectionPanel.textContent.includes('Ouro'));assert(uiElements.size<150,'DOM cache only keeps current generation');
// V120: o ganho abre o cartão lateral sem forçar leitura/reinício de animações.
setSelection({kind:'hall'});updateInterface();let pulseReads=0,pulseResets=0;
inventory[0].item.getAnimations=()=>{pulseReads++;assert.equal(byId('training-progress').value,7);return [{animationName:'pulse',set currentTime(v){assert.equal(v,0);pulseResets++;}}];};
village.hall.training=7;village.stock[TYPES[0]]+=1;updateInterface();assert.equal(pulseReads,0);assert.equal(pulseResets,0);assert.equal(inventory[0].item.hidden,false);assert.equal(byId("training-progress").value,7);assert.equal(uiBatchDepth,0);assert.equal(uiPendingPulses.size,0);
console.log('UI: 50 UNCHANGED REFRESHES WITHOUT DOM WRITES / PAUSE / IMMEDIATE COMMAND / HIDDEN PANELS / PROFESSIONS / STABLE ECONOMY CELLS / HIDDEN SQUAD HP / LAYOUT CACHE INVALIDATION / SELECTION / DEATH / BOAT AND FISH OK');
console.log(JSON.stringify(interfaceStats));
`);}
if(require.main===module)test();module.exports={boot,test};

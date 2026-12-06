'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');const {boot}=require('./interface.cjs');const a=boot();
let now=0,next=1;const timers=new Map(),saved=new Map();
a.context.setTimeout=(fn,ms)=>{const id=next++;timers.set(id,{fn,at:now+ms});return id};a.context.clearTimeout=id=>timers.delete(id);
a.context.localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
function advance(ms){const end=now+ms;for(;;){let id=null,at=Infinity;for(const [k,v]of timers)if(v.at<at){id=k;at=v.at}if(at>end)break;now=at;const t=timers.get(id);timers.delete(id);t.fn()}now=end;}
a.run(`
 assert(byId('minimap').hidden&&!LimpaTela.minimapa,'minimapa desligado por padrão');
 assert(byId('clean-carousel').hidden&&!LimpaTela.aberto&&!LimpaTela.jaTocou,'controles recolhidos');
 assert(inventory.every(r=>r.item.hidden),'estoques não ficam na tela');
 byId('clean-controls-toggle').click();assert(LimpaTela.aberto&&LimpaTela.jaTocou);assert(!byId('clean-carousel').hidden);assert(byId('clean-controls-toggle').classList.contains('touched'));assert.equal(byId('clean-controls-toggle').getAttribute('aria-expanded'),'true');
 byId('clean-controls-toggle').click();assert(!LimpaTela.aberto);
`);
advance(240);a.run(`assert(byId('clean-carousel').hidden);assert(byId('clean-controls-toggle').classList.contains('touched'),'opacidade plena após o primeiro toque');
 const antes=village.stock.madeira;village.stock.madeira+=7;updateInterface();assert(!byId('stock-madeira').hidden);assert.equal(inventory[TYPES.indexOf('madeira')].value.textContent,format(Math.floor(village.stock.madeira)));assert(byId('stock-ouro').hidden,'outros recursos não aparecem');`);
advance(1999);a.run(`assert(byId('stock-madeira').classList.contains('resource-visible'),'fica visível por 2s');`);
advance(1);a.run(`assert(!byId('stock-madeira').classList.contains('resource-visible'));assert(!byId('stock-madeira').hidden,'animação de saída antes de recolher');`);
advance(240);a.run(`assert(byId('stock-madeira').hidden);`);
a.run(`LimpaTela.receber('ouro');`);advance(1800);a.run(`LimpaTela.receber('ouro');`);advance(400);a.run(`assert(byId('stock-ouro').classList.contains('resource-visible'),'nova entrega renova o tempo');`);advance(1840);a.run(`assert(byId('stock-ouro').hidden);`);
a.run(`
 updateInterface();const original=village.stock.pedra;village.stock.pedra-=1;updateInterface();assert(byId('stock-pedra').hidden,'gasto não abre pop-up');
 architectureOf(village).bus.emit('recurso.entregue',{type:'pedra',amount:4,team:'rival'},true);assert(byId('stock-pedra').hidden,'rival não abre pop-up do jogador');
 architectureOf(village).bus.emit('recurso.entregue',{type:'pedra',amount:4,team:null},true);assert(!byId('stock-pedra').hidden,'entrega real capturada mesmo antes do refresh');
 LimpaTela.setMinimap(true);assert(!byId('minimap').hidden&&byId('clean-minimap').checked);LimpaTela.setMinimap(false);assert(byId('minimap').hidden);
 let desenhos=0;view.miniCtx.clearRect=()=>desenhos++;view.drawMinimap();assert.equal(desenhos,0,'nenhum desenho de minimapa escondido');
 assert(!byId('clean-resources'),'baú retirado');setSelection({kind:'workers',workers:[village.workers[0]]});updateInterface();assert(byId('worker-wallet'),'consulta de recursos no aldeão');
 assert(byId('workers-toggle').getAttribute('aria-label').startsWith('Trabalhadores'));assert.equal(byId('troops-toggle').getAttribute('aria-label'),'Tropas');
 assert.strictEqual(byId('workers-toggle').parentNode,document.querySelector('.shortcuts'));assert.strictEqual(byId('audit-toggle').parentNode,byId('sound-panel'));
 assert.strictEqual(byId('sound-panel').parentNode,document.body,'configurações fora do carrossel recolhido');assert(byId('clean-carousel').contains(byId('zoom-in'))&&byId('clean-carousel').contains(byId('zoom-out')),'zoom no carrossel');
`);
advance(2240);
a.run(`
 for(const [type,kind]of Object.entries(POSTO.kindOf)){
  const post={id:999,kind,done:true,stored:0,x:30,y:30,size:2};village.buildings.push(post);
  const w=village.workers[0],stock=village.stock[type];w.cargo=5;w.cargoType=type;w._dropTarget=post;w.carrying=false;
  village.deposit(w);architectureOf(village).bus.flush();
  assert.equal(post.stored,5);assert.equal(village.stock[type],stock,'não credita no tesouro antes do transporte');
  assert(!byId('stock-'+type).hidden,'entrega no posto abre o cartão: '+type);
  village.buildings.splice(village.buildings.indexOf(post),1);
 }
`);
assert.equal(JSON.parse(saved.get('aldeia-tela-limpa')).minimap,false);
const reabrir=boot();reabrir.context.localStorage={getItem:k=>k==='aldeia-tela-limpa'?'{"minimap":true}':null,setItem(){}};
reabrir.run('var resizeReload=0;view.resize=()=>resizeReload++;');
reabrir.run(fs.readFileSync(path.join(__dirname,'../limpa-tela.js'),'utf8'));
reabrir.run("assert(LimpaTela.minimapa&&!byId('minimap').hidden);assert.equal(resizeReload,1,'minimapa salvo ganha dimensões ao reabrir');");
const root=path.resolve(__dirname,'..'),css=fs.readFileSync(path.join(root,'limpa-tela.css'),'utf8'),html=fs.readFileSync(path.join(root,'index-dev.html'),'utf8');
assert(!html.includes('class="map-hint"'));assert(css.includes('opacity:.5'));assert(css.includes('prefers-reduced-motion'));assert(css.includes('grid-template-columns:repeat(3,44px)'));
console.log('LIMPA TELA: estoques ocultos / ganho e entrega real / 2s + saída / ganhos repetidos / sem pop-up em gasto ou rival / seta e carrossel / consulta / minimapa opcional sem desenho / ícones acessíveis / configurações / responsividade OK');

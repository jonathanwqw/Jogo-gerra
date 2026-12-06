"use strict";
// V151: sons gravados das poções — arquivos no catálogo e tocando no momento certo.
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
const v=village;if(v.ai)v.ai.update=()=>{};
for(const [k,n] of [['pocaoFuria',[401]],['pocaoCura',[402,403]],['pocaoCuraLoop',[404]],['pocaoGelo',[405]],['pocaoVeneno',[406]],['pocaoAreia',[407]],['raioCai',[409]],['raioTrovoada',[410]],['raioCorrente',[408]]]){
 const r=SOUND_SAMPLES[k];assert(r,'som '+k);assert.deepEqual(r.sequence||r.variants,n,k);for(const x of n)assert(ResourceCatalog.get('audio:'+x),'arquivo audio_'+x);}
const ouvidos=[];const orig=Village.prototype.sound;Village.prototype.sound=function(k,x,y,id,o){ouvidos.push([this.time,k,o]);};
let P=null;for(let r=8;r<45&&!P;r++)for(let a=0;a<16&&!P;a++){const x=Math.round(v.hall.x+2+Math.cos(a/16*6.283)*r),y=Math.round(v.hall.y+2+Math.sin(a/16*6.283)*r);let ok=true;for(let dx=-5;dx<=5;dx++)for(let dy=-3;dy<=3;dy++)if(!inside(x+dx,y+dy)||v.blocked(x+dx,y+dy))ok=false;if(ok)P=[x+.5,y+.5];}
const passo=s=>{for(let i=0;i<s*20;i++){v.hall.hp=v.hall.maxHp;v.navigationQueue?.().beginFrame();v.update(.05);}};
const vigia=v.makeUnit('arqueiro','jogador',P[0]-2.5,P[1]);vigia.hp=vigia.maxHp=99999;
const tem=k=>ouvidos.some(o=>o[1]===k);
// Fúria e Cura tocam quando a garrafa quebra no chão; a cura continua soando
assert(v.throwPotion('furia',...P));passo(POCOES.fall+.2);assert(tem('pocaoFuria'),'fúria');
assert(v.throwPotion('cura',...P));const t0=v.time;passo(POCOES.fall+.2);assert(tem('pocaoCura'),'cura');assert(!tem('pocaoCuraLoop'),'loop só depois da primeira parte');
passo(10);const loops=ouvidos.filter(o=>o[1]==='pocaoCuraLoop').length;assert(loops>=2&&loops<=3,'cura repete enquanto cura: '+loops);
v.potionZones=[];
for(const k of ['gelo','veneno','areia']){ouvidos.length=0;assert(v.throwPotion(k,...P));passo(.1);assert(tem({gelo:'pocaoGelo',veneno:'pocaoVeneno',areia:'pocaoAreia'}[k]),k);}
ouvidos.length=0;passo(6);assert(ouvidos.filter(o=>o[1]==='pocaoVeneno').length>=1,'pântano borbulha');assert(ouvidos.find(o=>o[1]==='pocaoVeneno').at(2)?.gain<1,'borbulhar mais baixo');
v.gelos=[];v.venenos=[];v.areias=[];
ouvidos.length=0;assert(v.throwPotion('raio',...P));passo(RAIO.carga-.15);assert(!tem('raioCai'),'ainda carregando');passo(.3);assert(tem('raioCai'),'raio ao cair');assert(!tem('raioTrovoada'),'trovoada depois');passo(1);assert(tem('raioTrovoada'),'trovoada');
Village.prototype.sound=orig;
console.log('SONS DAS POÇÕES: fúria, cura (2 partes + repetição), gelo, pântano (borbulha), areia, raio (estalo + trovoada) OK');
}`);

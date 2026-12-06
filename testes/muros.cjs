"use strict";
// V79: tropas contornam muro inimigo de até 10 trechos; acima disso (ou base cercada) atacam só o
// primeiro trecho que atrapalha e passam; muro em construção cai; muro próprio é contornado;
// ovelhas colidem com muro (inclusive na diagonal e quando o muro é erguido em cima delas).
const {boot}=require('./interface.cjs');const app=boot();
app.run(`{
Village.prototype.sound=()=>{};
const world=new Village();world.waterSeed=42;world.startRival();world.nodes.clear();world.water=null;world.rival.water=null;world.units.length=0;world.navigationRevision++;
world.rival.stock.madeira=world.stock.madeira=1e6;
const pump=dt=>{world.time+=dt;world.navigationQueue().beginFrame();world.navigationQueue().pump(dt);};
const wallsOf=(v,tiles,done=true)=>tiles.map(([x,y])=>{const b=v.placeBuilding('palicada',x,y,[],true);assert.equal(typeof b,'object','muro em '+x+','+y+': '+b);if(done){b.done=true;b.progress=1;b.hp=b.maxHp;}return b;});
const clearWalls=()=>{for(const v of [world,world.rival])for(const b of v.buildings.slice())if(BUILDINGS[b.kind].wall){b.dead=true;v.occupy(b,false);v.buildings.splice(v.buildings.indexOf(b),1);}};
const squadAt=(x,y)=>{world.units.length=0;const m=[0,1,2].map(i=>world.makeUnit('espadachim','jogador',x+.5,y+.5+i*.7));const s={members:m};m.forEach(u=>u.squad=s);return s;};
const run=(s,max,dest)=>{let t=0;for(;t<max;t++){pump(.05);for(const u of s.members)world.updateUnit(u,.05);world.separateUnits?.(.05);if(s.members.every(u=>Math.hypot(u.x-dest[0],u.y-dest[1])<2.2&&!u.route.length&&!u.goal&&!u.target))break;}return t;};
const line=(x,y0,y1)=>{const o=[];for(let y=y0;y<=y1;y++)o.push([x,y]);return o;};
const W=40,Y=60,dest=[W+8.5,Y+.5];
// 1. Muro inimigo curto (7 trechos): contorna, não ataca
let walls=wallsOf(world.rival,line(W,Y-3,Y+3));let s=squadAt(W-6,Y);
world.moveSquad(s,...dest);run(s,1500,dest);
assert(walls.every(b=>!b.dead&&b.hp===b.maxHp),'muro curto intacto');
assert(s.members.every(u=>Math.hypot(u.x-dest[0],u.y-dest[1])<2.2),'contornou e chegou');
// 2. Muro inimigo longo (21 trechos): ataca só o primeiro trecho e passa pela abertura
clearWalls();walls=wallsOf(world.rival,line(W,Y-10,Y+10));s=squadAt(W-6,Y);
world.moveSquad(s,...dest);pump(.05);for(const u of s.members)world.updateUnit(u,.05);
const first=s.members[0].target;assert(first&&BUILDINGS[first.kind].wall,'atacando muro');assert(s.members.every(u=>u.target===first),'o grupo ataca o mesmo trecho');
assert(Math.abs(first.y-Y)<=2,'é o trecho do caminho direto: '+first.y);
const t2=run(s,4000,dest);
assert(first.dead,'trecho derrubado');assert.equal(walls.filter(b=>b.dead).length,1,'só um trecho derrubado');
assert(s.members.every(u=>Math.hypot(u.x-dest[0],u.y-dest[1])<2.2),'passou pela abertura e chegou');
// 3. Muro longo ainda em construção: cai com um golpe
clearWalls();walls=wallsOf(world.rival,line(W,Y-10,Y+10),false);s=squadAt(W-6,Y);
world.moveSquad(s,...dest);run(s,2500,dest);
assert.equal(walls.filter(b=>b.dead).length,1,'um trecho em construção destruído');
assert(s.members.every(u=>Math.hypot(u.x-dest[0],u.y-dest[1])<2.2),'chegou');
// 4. Ataque a prédio cercado: abre o muro e ataca o alvo
clearWalls();world.units.length=0;const ring=[];for(let x=W-3;x<=W+7;x++)for(let y=Y-5;y<=Y+5;y++)if(x===W-3||x===W+7||y===Y-5||y===Y+5)ring.push([x,y]);
walls=wallsOf(world.rival,ring);const house=world.rival.placeBuilding('casa',W+2,Y-1,[],true);house.done=true;house.progress=1;house.hp=house.maxHp;
s=squadAt(W-10,Y);world.attackWith(s,house);for(let t=0;t<6000&&!house.dead;t++){pump(.05);for(const u of s.members)world.updateUnit(u,.05);}
assert(house.dead,'alvo cercado destruído');assert.equal(walls.filter(b=>b.dead).length,1,'abriu um só trecho do cerco');
world.rival.occupy(house,false);
// 5. Muro longo do próprio time: contorna, nunca ataca
clearWalls();walls=wallsOf(world,line(W,Y-10,Y+10));s=squadAt(W-6,Y);
world.moveSquad(s,...dest);run(s,3000,dest);
assert(walls.every(b=>!b.dead&&b.hp===b.maxHp),'muro próprio intacto');
assert(s.members.every(u=>Math.hypot(u.x-dest[0],u.y-dest[1])<2.2),'contornou o muro próprio');
// 6. Linha direta não passa pela fresta de muro na diagonal
clearWalls();wallsOf(world,[[10,10],[11,11]]);
assert(!world.clearLine(11.5,10.5,10.5,11.5),'fresta diagonal fechada');assert(world.clearLine(10.5,12.5,12.5,12.5));
assert(!segmentFree(world,11.2,10.8,10.8,11.2),'segmento pela quina bloqueado');
// 7. Ovelhas: cerco em losango (muro na diagonal) e muro erguido em cima de uma ovelha
clearWalls();const v=world;const sh=v.sheep[0];const cx=60,cy=90,R=4;sh.x=cx+.5;sh.y=cy+.5;sh.herd.x=cx+.5;sh.herd.y=cy+.5;sh.herd.timer=1e9;
for(const s2 of v.sheep)if(s2!==sh&&Math.abs(s2.x-cx)+Math.abs(s2.y-cy)<R+3){s2.x=5.5;s2.y=5.5;}
const P=[[cx,cy-R],[cx+R,cy],[cx,cy+R],[cx-R,cy]],tiles=[];for(let i=0;i<4;i++)tiles.push(...v.wallLine(...P[i],...P[(i+1)%4]));
for(const [x,y] of tiles){v.nodes.delete(indexOfTile(x,y));v.occ.delete(indexOfTile(x,y));}
wallsOf(v,[...new Map(tiles.map(t=>[t.join(),t])).values()].filter(([x,y])=>!v.buildingAt(x,y)));
const extra=v.sheep.find(s2=>s2!==sh);extra.x=cx+1.5;extra.y=cy+.5;extra.herd=sh.herd;wallsOf(v,[[cx+1,cy]]);
const inRing=s2=>Math.abs(Math.floor(s2.x)-cx)+Math.abs(Math.floor(s2.y)-cy)<R;
for(let t=0;t<4000;t++){if(t%200===0)for(const s2 of [sh,extra]){s2.startle=1;s2.threat={x:s2.x+.2,y:s2.y-.2};}v.updateHerds(.05);
 for(const s2 of [sh,extra])assert(!v.blocked(Math.floor(s2.x),Math.floor(s2.y))||t===0,'ovelha dentro do muro');}
assert(inRing(sh)&&inRing(extra),'ovelhas continuam no cercado: '+[sh,extra].map(s2=>s2.x.toFixed(1)+','+s2.y.toFixed(1)).join(' '));
// 8. Regras do AoE2: ninguém escolhe muro sozinho; com ordem, ataca; armadura 2/5 e 8/10
clearWalls();world.units.length=0;
const pal=wallsOf(world,[[70,70]])[0],stone=world.placeBuilding('muralha',72,70,[],true);stone.done=true;stone.progress=1;stone.hp=stone.maxHp;
const foe=world.makeUnit('espadachim','rival',70.5,71.4),bow=world.makeUnit('arqueiro','rival',72.5,73.5);
for(let i=0;i<40;i++){pump(.05);world.updateUnit(foe,.05);world.updateUnit(bow,.05);}
assert(!foe.target&&!bow.target,'não pegam muro como alvo sozinhos: '+(foe.target?.kind||'')+' '+(bow.target?.kind||''));
assert.equal(pal.hp,pal.maxHp);assert.equal(stone.hp,stone.maxHp);
const sw=militarySpec(world,foe),ar=militarySpec(world,bow);
assert.equal(world.calcDamage(sw,pal),Math.max(1,sw.attack-2),'espada x paliçada');assert.equal(world.calcDamage(sw,stone),Math.max(1,sw.attack-8),'espada x muralha');
assert.equal(world.calcDamage(ar,stone),1,'flecha em muralha faz o mínimo');assert.equal(world.calcDamage(ar,pal),Math.max(1,ar.attack-5));
world.attackWith({members:[foe]},pal);for(let i=0;i<6000&&!pal.dead;i++){pump(.05);world.updateUnit(foe,.05);}assert(pal.dead,'com ordem, derruba a paliçada');
// torre não atira em muro
const tw=world.rival.placeBuilding('torre',75,75,[],true);tw.done=true;tw.progress=1;tw.hp=tw.maxHp;const pal2=wallsOf(world,[[78,76]])[0];
for(let i=0;i<200;i++){pump(.05);world.updateTowers?.(.05);}assert.equal(pal2.hp,pal2.maxHp,'torre ignora muro');
console.log('MUROS: regras AoE (sem alvo automático, 2/5 e 8/10, torre ignora) / contorna até 10 / acima disso abre 1 trecho (em '+(t2*.05).toFixed(0)+' s) / em construção cai / cerco aberto num só ponto / muro próprio contornado / fresta diagonal fechada / ovelhas presas no cercado');
}`);

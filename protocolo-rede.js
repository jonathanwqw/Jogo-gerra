'use strict';
// Contrato compartilhado entre navegador e servidor. Valida dados; não decide propriedade.
const ProtocoloRede=(()=>{
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
 const exact=(o,keys)=>record(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
 const finite=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1e6;
 const id=n=>Number.isSafeInteger(n)&&n>=0;
 const text=s=>typeof s==='string'&&s.length>0&&s.length<=80;
 const optional=(value,test)=>value==null||test(value);
 const point=p=>exact(p,['$l'])&&Array.isArray(p.$l)&&p.$l.length===2&&p.$l.every(finite);
 const many=(value,test,min=0,max=256)=>exact(value,['$l'])&&Array.isArray(value.$l)&&value.$l.length>=min&&value.$l.length<=max&&value.$l.every(test);
 function reference(r,kinds){
  if(!record(r))return false;
  for(const key of kinds){
   if(key==='$h'&&exact(r,[key])&&['J','R','G','G2'].includes(r[key]))return true;
   if((key==='$n'||key==='$f')&&exact(r,[key])&&Array.isArray(r[key])&&r[key].length===2&&r[key].every(finite))return true;
   if(key==='$sm'&&exact(r,[key])&&Array.isArray(r[key])&&r[key].length>0&&r[key].length<=256&&r[key].every(id)&&new Set(r[key]).size===r[key].length)return true;
   if(key==='$p'&&exact(r,[key,'lado'])&&id(r[key])&&['J','R'].includes(r.lado))return true;
   if(!['$h','$n','$f','$sm','$p'].includes(key)&&exact(r,[key])&&id(r[key]))return true;
  }
  return false;
 }
 const worker=r=>reference(r,['$w','$rw']);
 const building=r=>reference(r,['$b','$rb','$h']);
 const unit=r=>reference(r,['$u']);
 const group=r=>reference(r,['$s','$sm']);
 const boat=r=>reference(r,['$bt']);
 const node=r=>reference(r,['$n']);
 const target=r=>reference(r,['$u','$w','$rw','$b','$rb','$gb','$gb2','$h','$o']);
 const workers=r=>many(r,worker), units=r=>many(r,unit,1);
 const points=r=>many(r,point,1,256);
 const key=text;
 const rules=Object.create(null);
 for(const m of ['train','cancelTrain','upgrade','cancelUpgrade','retirarAldeoes'])rules[m]=a=>a.length===0||(m==='train'&&a.length===1&&a[0]==null);
 for(const m of ['clear'])rules[m]=a=>a.length===1&&worker(a[0]);
 for(const m of ['move'])rules[m]=a=>a.length===3&&worker(a[0])&&finite(a[1])&&finite(a[2]);
 rules.walk=a=>a.length>=2&&a.length<=3&&worker(a[0])&&points(a[1])&&optional(a[2],x=>['parar','entregar','construir','coletar','pecuaria','alquimia','abater','cultivar','transporte-levar','transporte-buscar','alquimia-fonte','alquimia-entrega'].includes(x));
 const quantidade = n => Number.isSafeInteger(n) && n >= 1 && n <= 200;
 rules.coletarNoPosto = a => a.length === 2 && worker(a[0]) && building(a[1]);
 rules.capturarParaCurral = a => a.length === 2 && reference(a[0], ['$o']) && quantidade(a[1]);
 rules.abaterNoCurral = a => a.length === 2 && building(a[0]) && quantidade(a[1]);
 rules.gather=a=>a.length===2&&worker(a[0])&&node(a[1]);
 rules.hunt=a=>a.length===2&&worker(a[0])&&reference(a[1],['$o']);
 for(const m of ['sendToBuild','assignFarm'])rules[m]=a=>a.length===2&&worker(a[0])&&building(a[1]);
 rules.sendToHall=a=>a.length>=2&&a.length<=3&&worker(a[0])&&['entregar','construir','abrigar'].includes(a[1])&&optional(a[2],x=>typeof x==='boolean');
 rules.placeBuilding=a=>a.length>=3&&a.length<=6&&key(a[0])&&finite(a[1])&&finite(a[2])&&optional(a[3],workers)&&optional(a[4],x=>typeof x==='boolean')&&(a.length<6||(a[0]==='madeireira'&&a[5]===true));
 rules.placeWall=a=>a.length>=5&&a.length<=6&&key(a[0])&&a.slice(1,5).every(finite)&&optional(a[5],workers);
 for(const m of ['removeBuilding','reseedFarm','cancelSquad','removeAlchemyWorker'])rules[m]=a=>a.length===1&&building(a[0]);
 for(const m of ['addProfession','removeProfession','buyPotion'])rules[m]=a=>a.length===1&&key(a[0]);
 rules.trainSquad=a=>a.length>=2&&a.length<=3&&building(a[0])&&key(a[1])&&(a.length<3||a[2]==null); // funding é interno, nunca uma conta recebida da rede
 rules.moveSquad=a=>a.length===3&&group(a[0])&&finite(a[1])&&finite(a[2]);
 rules.attackWith=a=>a.length===2&&group(a[0])&&target(a[1]);
 rules.stopSquad=a=>a.length===1&&group(a[0]);
 rules.setStance=a=>a.length===2&&units(a[0])&&['ataque','defesa','ronda'].includes(a[1]);
 rules.orderMove=a=>a.length===3&&unit(a[0])&&finite(a[1])&&finite(a[2]);
 rules.startPatrol=a=>a.length===2&&units(a[0])&&many(a[1],point,2,3);
 rules.leavePatrol=a=>a.length===1&&unit(a[0]);
 rules.addPatrolPoint=a=>a.length===2&&reference(a[0],['$p'])&&point(a[1]);
 rules.throwPotion=a=>a.length===3&&key(a[0])&&finite(a[1])&&finite(a[2]);
 rules.assignAlchemy=a=>a.length>=2&&a.length<=3&&worker(a[0])&&building(a[1])&&optional(a[2],node);
 for(const m of ['trainFishingBoat','cancelFishingBoat'])rules[m]=a=>a.length<=1&&optional(a[0],building);
 rules.orderFishing=a=>a.length===2&&boat(a[0])&&reference(a[1],['$f']);
 for(const m of ['returnFishingBoat','stopFishingBoat','autoFish'])rules[m]=a=>a.length===1&&boat(a[0]);
 rules.routeBoat=a=>a.length===4&&boat(a[0])&&finite(a[1])&&finite(a[2])&&['indo','indo_pescar','voltando','parado','aguardando_cardume'].includes(a[3]);
 rules.definirEncontro=a=>{
  if(a.length!==2||!building(a[0]))return false;
  if(a[1]==null)return true;
  const o=a[1];if(!exact(o,['$o2'])||!record(o.$o2))return false;
  const v=o.$o2,keys=Object.keys(v);
  return keys.every(k=>['x','y','node','target'].includes(k))&&own(v,'x')&&own(v,'y')&&finite(v.x)&&finite(v.y)&&optional(v.node,node)&&optional(v.target,target);
 };
 // Compatibilidade com a UI V187: custo e tempo antigos podem chegar, mas são recalculados pelo motor.
 rules.evoluirCurral=a=>a.length>=1&&a.length<=3&&building(a[0])&&(a.length<2||a[1]==null||(exact(a[1],['$o2'])&&exact(a[1].$o2,['madeira'])&&finite(a[1].$o2.madeira)&&a[1].$o2.madeira>=0))&&(a.length<3||finite(a[2]));
 rules.comprarIngrediente=a=>a.length>=1&&a.length<=2&&key(a[0])&&(a.length<2||(Number.isSafeInteger(a[1])&&a[1]>=1&&a[1]<=1000000));
 function validar(o){
  try{return record(o)&&Object.keys(o).every(k=>['t','m','a','j'].includes(k))&&o.t==='chamar'&&own(rules,o.m)&&Array.isArray(o.a)&&rules[o.m](o.a);}
  catch{return false;}
 }
 return Object.freeze({validar,metodos:Object.freeze(Object.keys(rules)),reference});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ProtocoloRede;

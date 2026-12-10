'use strict';
// Reconstrói o pacote de produção e os hashes sem depender de arquivos de testes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const scripts=[...fs.readFileSync(path.join(root,'index-dev.html'),'utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]).filter(p=>p!=='resource-catalog.js');
const bundle='"use strict";\n// Aldeia CC — pacote gerado por ferramentas/montar-pacote.cjs a partir de index-dev.html. NÃO EDITE: edite os arquivos de origem.\n\n'+scripts.map(p=>'// ===== '+p+' =====\n'+fs.readFileSync(path.join(root,p),'utf8').trim()+'\n').join('\n');
fs.writeFileSync(path.join(root,'aldeia.js'),bundle);
const file=path.join(root,'resource-manifest.json'),rows=JSON.parse(fs.readFileSync(file,'utf8'));
for (const source of ['protocolo-rede.js','drive-jogador.js']) if(!rows.some(r=>r.path===source)) rows.push({id:'file:'+source,path:source,type:'other',group:'engine',version:'',dependencies:[]});
// O manifesto é a fonte dos áudios offline; uma nova voz não depende de editar duas listas.
const swPath=path.join(root,'sw.js'),sw=fs.readFileSync(swPath,'utf8');
const audios=rows.map(r=>r.path).filter(p=>/\.(ogg|mp3)$/i.test(p));
const audioBlock='// INICIO AUDIOS OFFLINE — gerado por ferramentas/montar-pacote.cjs.\nconst AUDIOS_OFFLINE = '+JSON.stringify(audios,null,2)+';\n// FIM AUDIOS OFFLINE';
if(!sw.includes('// INICIO AUDIOS OFFLINE'))throw Error('Bloco de áudios offline ausente em sw.js');
fs.writeFileSync(swPath,sw.replace(/\/\/ INICIO AUDIOS OFFLINE[^]*?\/\/ FIM AUDIOS OFFLINE/,()=>audioBlock));
const dev=rows.find(r=>r.path==='index-dev.html');if(dev) for(const id of ['file:protocolo-rede.js','file:drive-jogador.js']) if(!dev.dependencies.includes(id))dev.dependencies.push(id);
for(const row of rows)row.version=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,row.path))).digest('hex').slice(0,16);
fs.writeFileSync(file,JSON.stringify(rows,null,2)+'\n');
const cat=path.join(root,'resource-catalog.js'),text=fs.readFileSync(cat,'utf8'),start=text.indexOf('const rows=')+11,end=text.indexOf(';const map=',start);
if(start<11||end<0)throw Error('Formato inesperado de resource-catalog.js');
fs.writeFileSync(cat,text.slice(0,start)+JSON.stringify(rows)+text.slice(end));
console.log(scripts.length+' módulos; '+rows.length+' recursos; pacote e hashes atualizados.');

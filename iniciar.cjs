'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {lerCatalogo}=require('./servidor/catalogo.cjs');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.gitignore':'text/plain; charset=utf-8'};
function criarServidorLocal({root=__dirname,port=Number(process.env.PORT??8090),mediaDir=path.resolve(process.env.MEDIA_CACHE_DIR||root+'-midia'),log=console.log}={}){
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Porta inválida. Use PORT=8090 node iniciar.cjs.');
 const rows=lerCatalogo(root),index=new Map();let mediaHits=0,mediaBuilt=0;
 function preparedGzip(body,digest){
  const file=path.join(mediaDir,digest+'.gz');
  try{const cached=fs.readFileSync(file);if(crypto.createHash('sha256').update(zlib.gunzipSync(cached)).digest('hex')===digest){mediaHits++;return cached;}}catch{}
  const compressed=zlib.gzipSync(body);mediaBuilt++;
  try{fs.mkdirSync(mediaDir,{recursive:true});const tmp=file+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,compressed);fs.renameSync(tmp,file);}catch{}
  return compressed;
 }
 for(const name of new Set([...rows.map(r=>r.path),'resource-catalog.js','resource-manifest.json'])){
  const ext=path.extname(name),type=types[ext]||types[path.basename(name)];if(!type)continue;
  const body=fs.readFileSync(path.join(root,name)),digest=crypto.createHash('sha256').update(body).digest('hex');
  const gzip=/\.(html|js|css|json|webmanifest|svg)$/.test(ext)?preparedGzip(body,digest):null;
  index.set('/'+name,{body,gzip:gzip&&gzip.length<body.length?gzip:null,type,etag:'"'+digest+'"'});
 }
 if(!index.has('/index.html'))throw Error('index.html ausente no manifesto.');
 index.set('/',index.get('/index.html'));log('Mídia: reutilizados='+mediaHits+' preparados='+mediaBuilt);
 const server=http.createServer((req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'}).end();return;}
   const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),item=index.get(name);
   if(!item){res.writeHead(404).end();return;}
   const accept=String(req.headers['accept-encoding']||''),range=req.headers.range;
   const gzip=!range&&item.gzip&&accept.split(',').some(s=>/^\s*gzip\s*(?:;|$)/i.test(s)&&! /;\s*q=0(?:\.0*)?\s*$/i.test(s));
   const body=gzip?item.gzip:item.body,etag=gzip?item.etag.slice(0,-1)+'-gzip"':item.etag;
   const headers={'Content-Type':item.type,'Cache-Control':'no-cache','ETag':etag,'Vary':'Accept-Encoding','Accept-Ranges':'bytes'};
   if(gzip)headers['Content-Encoding']='gzip';
   if(String(req.headers['if-none-match']||'').split(',').some(v=>v.trim()===etag||v.trim()==='*')){res.writeHead(304,headers).end();return;}
   let begin=0,end=body.length-1,status=200;
   if(range&&(!req.headers['if-range']||req.headers['if-range']===etag)){
    const m=/^bytes=(\d*)-(\d*)$/.exec(String(range));
    if(m&&(m[1]||m[2])){if(m[1]){begin=Number(m[1]);end=m[2]?Math.min(Number(m[2]),end):end;}else begin=Math.max(0,body.length-Number(m[2]));}
    if(!m||!(m[1]||m[2])||!Number.isSafeInteger(begin)||!Number.isSafeInteger(end)||begin>end||begin>=body.length||(!m[1]&&Number(m[2])===0)){
     res.writeHead(416,{...headers,'Content-Range':'bytes */'+body.length,'Content-Length':0}).end();return;
    }
    status=206;headers['Content-Range']='bytes '+begin+'-'+end+'/'+body.length;
   }
   const selected=body.subarray(begin,end+1);res.writeHead(status,{...headers,'Content-Length':selected.length});res.end(req.method==='HEAD'?undefined:selected);
  }catch{if(!res.headersSent)res.writeHead(400);res.end();}
 });
 return {server,ouvir:()=>new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'0.0.0.0',()=>{server.removeListener('error',fail);ok(server.address().port);});}),fechar:()=>new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()))};
}
if(require.main===module){
 (async()=>{try{const local=criarServidorLocal();const port=await local.ouvir();console.log('Aldeia CC: http://127.0.0.1:'+port+'\nNa mesma rede: http://IP_DO_APARELHO:'+port+'\nMantenha o terminal aberto. Para parar: Ctrl + C.');}
 catch(error){console.error(error.code==='EADDRINUSE'?'Porta ocupada. Pare o servidor anterior ou use PORT=8091 node iniciar.cjs.':error.message);process.exitCode=1;}})();
}
module.exports={criarServidorLocal};

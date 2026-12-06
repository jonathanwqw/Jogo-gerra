'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const rows=require('./testes/verificar-catalogo.cjs')();
const root=__dirname,port=Number(process.env.PORT||8090);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.ogg':'audio/ogg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const index=new Map();
const mediaDir=path.resolve(process.env.MEDIA_CACHE_DIR||root+'-midia');
let mediaHits=0,mediaBuilt=0;
function preparedGzip(body,digest){
 const file=path.join(mediaDir,digest+'.gz');
 try{const cached=fs.readFileSync(file);if(crypto.createHash('sha256').update(zlib.gunzipSync(cached)).digest('hex')===digest){mediaHits++;return cached;}}catch{}
 const compressed=zlib.gzipSync(body);mediaBuilt++;
 try{fs.mkdirSync(mediaDir,{recursive:true});const tmp=file+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,compressed);fs.renameSync(tmp,file);}catch{}
 return compressed;
}
for(const name of [...rows.map(r=>r.path),'resource-catalog.js','resource-manifest.json']){const ext=path.extname(name);if(!types[ext])continue;const body=fs.readFileSync(path.join(root,name));const digest=crypto.createHash('sha256').update(body).digest('hex');const gzip=/\.(html|js|css|json|webmanifest|svg)$/.test(ext)?preparedGzip(body,digest):null;index.set('/'+name,{body,gzip:gzip&&gzip.length<body.length?gzip:null,type:types[ext],etag:'"'+crypto.createHash('sha256').update(body).digest('hex')+'"'});}
index.set('/',index.get('/index.html'));
console.log('Mídia: reutilizados='+mediaHits+' preparados='+mediaBuilt);
const server=http.createServer((req,res)=>{try{if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),item=index.get(name);if(!item){res.writeHead(404).end();return;}const accept=String(req.headers['accept-encoding']||'');const gzip=item.gzip&&accept.split(',').some(s=>/^\s*gzip\s*(?:;|$)/i.test(s)&&! /;\s*q=0(?:\.0*)?\s*$/i.test(s));const body=gzip?item.gzip:item.body,etag=gzip?item.etag.slice(0,-1)+'-gzip"':item.etag;const headers={'Content-Type':item.type,'Cache-Control':'no-cache','ETag':etag,'Vary':'Accept-Encoding'};if(gzip)headers['Content-Encoding']='gzip';if(String(req.headers['if-none-match']||'').split(',').some(v=>v.trim()===etag||v.trim()==='*')){res.writeHead(304,headers).end();return;}res.writeHead(200,{...headers,'Content-Length':body.length});res.end(req.method==='HEAD'?undefined:body);}catch{res.writeHead(400).end();}});server.listen(port,'0.0.0.0',()=>console.log('Aldeia CC: http://127.0.0.1:'+server.address().port));

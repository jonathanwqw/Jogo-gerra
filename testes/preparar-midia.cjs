'use strict';
// Build offline, outside the game tree; immutable content-addressed compressed artifacts.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'), out=path.resolve(process.argv[2]||root+'-midia');
if(out===root||out.startsWith(root+path.sep))throw Error('Use uma pasta externa ao jogo');
const rows=require('./verificar-catalogo.cjs')();fs.mkdirSync(out,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let reused=0,built=0;const entries=[];
for(const r of rows){const body=fs.readFileSync(path.join(root,r.path));const digest=hash(body);const row={id:r.id,path:r.path,sha256:digest,bytes:body.length};
if(/\.(html|js|css|json|webmanifest|svg)$/.test(r.path)){const name=digest+'.gz', dest=path.join(out,name);let valid=false;try{valid=hash(zlib.gunzipSync(fs.readFileSync(dest)))===digest;}catch{}if(valid)reused++;else{const compressed=zlib.gzipSync(body);fs.writeFileSync(dest+'.tmp',compressed);fs.renameSync(dest+'.tmp',dest);built++;}row.gzip=name;row.gzipBytes=fs.statSync(dest).size;}
if(r.path.endsWith('.png')&&body.length>=24){row.width=body.readUInt32BE(16);row.height=body.readUInt32BE(20);row.rgbaBytes=row.width*row.height*4;}entries.push(row);}
fs.writeFileSync(path.join(out,'media-index.json.tmp'),JSON.stringify({entries},null,2));fs.renameSync(path.join(out,'media-index.json.tmp'),path.join(out,'media-index.json'));console.log({built,reused,resources:entries.length});

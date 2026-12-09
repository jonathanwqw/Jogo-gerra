"use strict";
// Recursos compartilhados: uma operação por chave; cada aquisição tem sua própria concessão.
class ResourceManager {
  constructor(){this.entries=new Map();}
  value(key){const e=this.entries.get(key);return e?.state==='available'?e.value:undefined;}
  state(key){return this.entries.get(key)?.state || 'unloaded';}
  acquire(key,loader,{shared=false,dispose=()=>{}}={}){
    let e=this.entries.get(key);
    if(!e){e={state:'loading',users:0,shared,dispose,value:null};this.entries.set(key,e);
      e.promise=Promise.resolve().then(loader).then(value=>{e.value=value;e.state='available';this.collect(key,e);return value;},error=>{e.state='failed';e.error=error;this.collect(key,e);throw error;});
    }
    e.users++;let released=false;
    return {promise:e.promise,release:()=>{if(released)return;released=true;e.users--;this.collect(key,e);}};
  }
  collect(key,e){if(e.users||e.shared||e.state==='loading'||this.entries.get(key)!==e)return;this.entries.delete(key);if(e.state==='available')e.dispose(e.value);}
  evict(key){const e=this.entries.get(key);if(!e||e.users||e.state==='loading')return false;e.shared=false;this.collect(key,e);return true;}
  image(url,options){const absolute=new URL(url,document.baseURI).href;return this.acquire('image:'+absolute,()=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Imagem: '+absolute));img.src=absolute;}),options);}
}
const sharedResources=new ResourceManager();

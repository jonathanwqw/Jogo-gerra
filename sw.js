"use strict";

// Cache por versão, com instalação validada e ativação segura.
const VERSAO = "aldeia-v171-menu-e-save";
const ARQUIVOS = [
  "sprites/historia/personagens-v125.png",
  "ui-discreta.css", "sprites/ui/texturas-discretas-v124.png",
  "sprites/ui/cadeado-v138.png", "sprites/ui/bussolas-v143.png",
  "icones-paineis.css", "sprites/ui/predios-v138.png", "sprites/ui/comandos-v138.png", "sprites/ui/cubo-v162.png", "sprites/ui/magicas-v164.png", "sprites/ui/ingredientes-v164.png", "sprites/dragao/dragao-v169.png", "sprites/menu/ceu-v171.png", "sprites/menu/nuvens-v171.png", "sprites/menu/montanhas-v171.png", "sprites/menu/fortaleza-v171.png", "sprites/menu/aldeia-v171.png", "sprites/menu/frente-v171.png", "sprites/menu/logo-v171.png",
  "sprites/ui/icones-v138.png",
  "limpa-tela.css",
  "sons/jornada/etapa2-conselheiro-01.ogg",
  "sons/jornada/etapa2-conselheiro-02.ogg",
  "sons/jornada/etapa2-conselheiro-03.ogg",
  "sons/jornada/etapa2-conselheiro-04.ogg",
  "sons/jornada/etapa2-conselheiro-05.ogg",
  "sons/jornada/etapa2-conselheiro-06.ogg",
  "sons/jornada/etapa2-conselheiro-07.ogg",
  "sons/jornada/etapa2-conselheiro-08.ogg",
  "sons/jornada/etapa2-conselheiro-09.ogg",
  "sons/jornada/etapa2-aldeao-03.ogg",
  "sons/jornada/etapa2-aldeao-04.ogg",
  "sons/jornada/etapa2-aldeao-01.ogg",
  "sons/jornada/etapa2-aldeao-02.ogg",
  "sons/jornada/etapa2-aldeao-05.ogg",
  "sons/jornada/etapa2-aldeao-06.ogg",
  "sons/jornada/etapa2-aldeao-07.ogg",
  "sons/jornada/etapa2-aldeao-08.ogg",
  "sons/jornada/etapa2-artesao-01.ogg",
  "sons/jornada/etapa2-artesao-02.ogg",
  "sons/jornada/etapa2-artesao-03.ogg",
  "sons/jornada/etapa2-artesao-04.ogg",
  "sons/jornada/etapa2-artesao-05.ogg",
  "sons/jornada/etapa2-artesao-06.ogg",

  "sons/jornada/aldeao-casa.ogg",
  "sons/jornada/aldeao-mesa.ogg",
  "sons/jornada/aldeao-convite.ogg",
  "sons/jornada/aldeao-esperando.ogg",
  "sons/jornada/aldeao-marco.ogg",
  "sons/jornada/aldeao-caminho.ogg",
  "sons/jornada/aldeao-abrigo.ogg",
  "sons/jornada/aldeao-por-aqui.ogg",
  "sons/jornada/aldeao-por-aqui-senhor.ogg",
  "sons/jornada/conselheiro-mata.ogg",
  "sons/jornada/conselheiro-antes.ogg",
  "sons/jornada/conselheiro-ouro.ogg",
  "sons/jornada/conselheiro-voss.ogg",
  "sons/jornada/conselheiro-soldado.ogg",
  "sons/jornada/senhora-vila.ogg",
  "sons/jornada/senhora-bracos.ogg",
  "sons/jornada/senhora-pocoes.ogg",
  "sons/jornada/senhora-ingrediente.ogg",
  "sons/jornada/senhora-outra-parte.ogg",
  "sons/jornada/senhora-servico.ogg",
  "sons/jornada/senhora-devia.ogg",
  "sons/jornada/senhora-povoado.ogg",
  "sons/jornada/senhora-descubram.ogg",
  "sons/jornada/senhora-alguem.ogg",
  "sons/jornada/senhora-volte-ouro.ogg",
  "sons/jornada/senhora-volte-quiser.ogg",

  "sons/audio_032.ogg", "sons/audio_033.ogg", "sons/audio_034.ogg", "sons/audio_035.ogg", "sons/audio_036.ogg", "sons/audio_037.ogg", "sons/audio_038.ogg", "sons/audio_039.ogg", "sons/audio_041.ogg", "sons/audio_046.ogg", "sons/audio_051.ogg", "sons/audio_068.ogg", "sons/audio_070.ogg", "sons/audio_079.ogg",
  "sons/mao-do-rei/aldeoes-ociosos.ogg", "sons/mao-do-rei/amanhecer.ogg", "sons/mao-do-rei/arqueiro-barato.ogg", "sons/mao-do-rei/ataque-final.ogg", "sons/mao-do-rei/barcos-cheios.ogg", "sons/mao-do-rei/bruto-acougueiro.ogg", "sons/mao-do-rei/bruto-arqueiros-gralhas.ogg", "sons/mao-do-rei/bruto-botas.ogg", "sons/mao-do-rei/bruto-cavalo-chapeu.ogg", "sons/mao-do-rei/bruto-cerveja-aguada.ogg", "sons/mao-do-rei/bruto-chiqueiro.ogg", "sons/mao-do-rei/bruto-corvos.ogg", "sons/mao-do-rei/bruto-curandeiro.ogg", "sons/mao-do-rei/bruto-dois-dedos.ogg", "sons/mao-do-rei/bruto-dormindo-quartel.ogg", "sons/mao-do-rei/bruto-ensopado.ogg", "sons/mao-do-rei/bruto-fedendo-taverna.ogg", "sons/mao-do-rei/bruto-feridos-dormir.ogg", "sons/mao-do-rei/bruto-fosso.ogg", "sons/mao-do-rei/bruto-fumaca-forja.ogg", "sons/mao-do-rei/bruto-inquietos-taverna.ogg", "sons/mao-do-rei/bruto-ladrao-galinhas.ogg", "sons/mao-do-rei/bruto-latrina.ogg", "sons/mao-do-rei/bruto-mercenario.ogg", "sons/mao-do-rei/bruto-piolho.ogg", "sons/mao-do-rei/bruto-poco-velho.ogg", "sons/mao-do-rei/bruto-recrutas-treino.ogg", "sons/mao-do-rei/canhao-desprotegido.ogg", "sons/mao-do-rei/canhao-pronto.ogg", "sons/mao-do-rei/casas-cheias.ogg", "sons/mao-do-rei/cavalaria.ogg", "sons/mao-do-rei/centro-cresceu.ogg", "sons/mao-do-rei/chuva-2.ogg", "sons/mao-do-rei/chuva.ogg", "sons/mao-do-rei/comida-baixa.ogg", "sons/mao-do-rei/derrota.ogg", "sons/mao-do-rei/dica-batedor.ogg", "sons/mao-do-rei/dica-celeiro.ogg", "sons/mao-do-rei/dica-torre-pedreira.ogg", "sons/mao-do-rei/dica-tropa-espalhada.ogg", "sons/mao-do-rei/dica-tropas-mistas.ogg", "sons/mao-do-rei/fumaca-rival.ogg", "sons/mao-do-rei/humor-cachorro-pao.ogg", "sons/mao-do-rei/humor-carroceiro.ogg", "sons/mao-do-rei/humor-festa.ogg", "sons/mao-do-rei/humor-ninho-quartel.ogg", "sons/mao-do-rei/humor-ovelha-ordenhar.ogg", "sons/mao-do-rei/humor-padeiro-pescador.ogg", "sons/mao-do-rei/invasao.ogg", "sons/mao-do-rei/jazida-cheia.ogg", "sons/mao-do-rei/madeira-baixa.ogg", "sons/mao-do-rei/muitas-baixas.ogg", "sons/mao-do-rei/muro-aberto.ogg", "sons/mao-do-rei/muro-deles-aberto.ogg", "sons/mao-do-rei/muro-pronto.ogg", "sons/mao-do-rei/muros-soldados.ogg", "sons/mao-do-rei/noite-fogos.ogg", "sons/mao-do-rei/noite-lua-cheia.ogg", "sons/mao-do-rei/noite-sentinela.ogg", "sons/mao-do-rei/noite-silencio.ogg", "sons/mao-do-rei/noite-vigilia.ogg", "sons/mao-do-rei/noite-vila-dorme.ogg", "sons/mao-do-rei/orgulho-outro-rei.ogg", "sons/mao-do-rei/orgulho-suor.ogg", "sons/mao-do-rei/orgulho-vila-bonita.ogg", "sons/mao-do-rei/ouro-baixo.ogg", "sons/mao-do-rei/ovelha-fugiu-2.ogg", "sons/mao-do-rei/ovelha-fugiu.ogg", "sons/mao-do-rei/padeiro.ogg", "sons/mao-do-rei/pedra-baixa.ogg", "sons/mao-do-rei/por-do-sol.ogg", "sons/mao-do-rei/quartel-pronto.ogg", "sons/mao-do-rei/rival-mata.ogg", "sons/mao-do-rei/saqueadores.ogg", "sons/mao-do-rei/sem-quartel.ogg", "sons/mao-do-rei/sinos-tarde.ogg", "sons/mao-do-rei/tarde-dourada.ogg", "sons/mao-do-rei/tarde-rio.ogg", "sons/mao-do-rei/torre-pronta.ogg", "sons/mao-do-rei/tropa-longe.ogg", "sons/mao-do-rei/tropa-parada.ogg", "sons/mao-do-rei/vitoria-cara.ogg", "sons/mao-do-rei/vitoria.ogg",
  "sons/audio_007.ogg", "sons/audio_100.ogg", "sons/audio_131.ogg", "sons/audio_132.ogg", "sons/audio_133.ogg", "sons/audio_169.ogg", "sons/audio_170.ogg", "sons/audio_172.ogg", "sons/audio_173.ogg", "sons/audio_177.ogg", "sons/audio_183.ogg", "sons/audio_279.ogg", "sons/audio_301.ogg",
  "./",
  "index.html", "resource-catalog.js", "aldeia.js", "sprites/centro/centro-v104.png", "sprites/centro/centro-v104-rival.png", "sprites/quartel/quartel-v105.png", "sprites/quartel/quartel-v105-rival.png", "sprites/cavalarica/cavalarica-v106.png", "sprites/cavalarica/cavalarica-v106-rival.png", "sprites/fundicao/fundicao-v106.png", "sprites/fundicao/fundicao-v106-rival.png", "sprites/torre/torre-v107.png", "sprites/torre/torre-v107-rival.png", "sprites/floresta/pecas.png", "sprites/postos/madeireira-v111.png", "sprites/postos/madeireira-v111-rival.png", "sprites/postos/pedreira-v111.png", "sprites/postos/pedreira-v111-rival.png", "sprites/postos/mina-v111.png", "sprites/postos/mina-v111-rival.png", "sprites/historia/retratos.png", "sprites/casas/casa-1.png", "sprites/casas/casa-2.png", "sprites/casas/casa-3.png", "sprites/casas/casa-4.png", "resource-manifest.json",
  "estilo.css", "costa-teste.html", "costa-teste.js", "costa-cenarios.js",
  "manifest.webmanifest",
  "coast-frame.js", "coast-worker.js", "sprite-kernel.js", "sprite-worker.js",
  "fontes/fontes.css",
  "fontes/alegreya-sans-400.woff2", "fontes/alegreya-sans-500.woff2",
  "fontes/alegreya-sans-700.woff2", "fontes/alegreya-sans-800.woff2", "fontes/cinzel.woff2", "fontes/tiny5.woff2",
  "icones/icone.svg", "icones/icone-192.png", "icones/icone-512.png",
  "icones/icone-maskable-512.png", "icones/apple-touch-icon.png", "icones/favicon-32.png"
];
// Uma versão permanece ativa até todas as páginas que a utilizam fecharem.
// Não usar skipWaiting nem clients.claim: evita trocar módulos em partida.
// V85: a página pode pedir a troca quando o JOGADOR toca em "Atualizar" (a página recarrega na hora).
self.addEventListener('message',event=>{if(event.data==='atualizar')self.skipWaiting();});
const absolute = name => new URL(name,self.registration.scope).href;
const known = new Set(ARQUIVOS.map(absolute));
async function digest(response){const bytes=await response.clone().arrayBuffer();return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('').slice(0,16);}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const manifest=await fetch(absolute('resource-manifest.json'),{cache:'no-cache'});if(!manifest.ok)throw Error('Manifesto indisponível');
  const rows=await manifest.clone().json(), versions=new Map(rows.map(r=>[absolute(r.path),r.version]));
  const cache=await caches.open(VERSAO);
  try{
    // V72: seis downloads simultâneos (antes um por vez); a validação por hash é a mesma.
    const queue=ARQUIVOS.slice();
    const one=async name=>{const url=absolute(name),expected=versions.get(name==='./'?absolute('index.html'):url);let response;
      if(expected){const old=await caches.match(url);if(old&&old.ok&&await digest(old)===expected)response=old;}
      if(!response)response=name==='resource-manifest.json'?manifest.clone():await fetch(url,{cache:'no-cache'});
      if(!response.ok||(expected&&await digest(response)!==expected))throw Error('Recurso inválido: '+name);
      await cache.put(url,response);
    };
    await Promise.all(Array.from({length:6},async()=>{while(queue.length)await one(queue.shift());}));
  }catch(e){await caches.delete(VERSAO);throw e;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('aldeia-')&&name!==VERSAO)await caches.delete(name);})()));
self.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin)return;url.search='';if(!known.has(url.href))return;
  event.respondWith((async()=>{const cache=await caches.open(VERSAO);const response=await cache.match(url.href);return response||new Response('Recurso indisponível nesta versão',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});})());
});

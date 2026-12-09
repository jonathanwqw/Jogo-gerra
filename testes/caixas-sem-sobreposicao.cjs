'use strict';
// V187: abre cada caixa do jogo (painéis, listas, comércio, menu, saguão…) em 3 tamanhos de tela e garante que
// nada DENTRO dela se sobrepõe (texto por baixo de botão, sinal de + em cima de nome etc.).
const assert = require('assert');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('CAIXAS: sem Playwright — pulado'); process.exit(0); }
const fs = require('fs'), path = require('path'), RAIZ = path.join(__dirname, '..');
const tipos = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const CAIXAS = [
  ['trabalhadores', `document.getElementById('workers-toggle').click()`, '#workers-panel'],
  ['tropas', `village.stock.comida+=999;village.stock.ouro+=999;const q=village.buildings[0];document.getElementById('troops-toggle').click()`, '#troops-panel'],
  ['centro', `setSelection({kind:'hall'});selectionPanelOpen=true;syncSidebar();updateInterface()`, '.sidebar'],
  ['informacoes', `setSelection({kind:'hall'});setEconomy(true)`, '.sidebar'],
  ['bandeira', `setSelection({kind:'hall'});setSideTab('flag')`, '.sidebar'],
  ['aldeao', `setSelection({kind:'workers',workers:[village.workers[0]]});selectionPanelOpen=true;syncSidebar();updateInterface()`, '.sidebar'],
  ['aldeao-militar', `setSelection({kind:'workers',workers:[village.workers[0]]});selectionPanelOpen=true;syncSidebar();updateInterface();document.querySelector('[data-cat="mil"]').click()`, '.sidebar'],
  ['quartel', `const v=village,h=v.hall;let p=null;for(let r=7;r<20&&!p;r++)for(let a=0;a<20&&!p;a++){const x=Math.round(h.x+2+Math.cos(a)*r),y=Math.round(h.y+2+Math.sin(a)*r);if(!v.placementProblem(x,y,3))p=[x,y];}v.stock.madeira+=999;const b=v.placeBuilding('quartel',p[0],p[1],[],true);b.done=true;b.progress=1;b.hp=b.maxHp;setSelection({kind:'building',building:b});selectionPanelOpen=true;syncSidebar();updateInterface()`, '.sidebar'],
  ['pocoes', `document.getElementById('potion-shop').click()`, '#potion-fan'],
  ['missoes', `(document.querySelector('.ms-botao')||document.querySelector('[class*=ms-b]'))?.click()`, '.ms-painel'],
  ['config', `MenuInicial.abrir(true);document.querySelector('[data-mi="config"]').click()`, '#mi-painel'],
  ['santuario', `const v=village,h=v.hall;let p=null;for(let r=7;r<26&&!p;r++)for(let a=0;a<24&&!p;a++){const x=Math.round(h.x+2+Math.cos(a)*r),y=Math.round(h.y+2+Math.sin(a)*r);if(!v.placementProblem(x,y,2))p=[x,y];}for(const k in v.stock)v.stock[k]+=5000;v.hall.level=3;const b=v.placeBuilding('santuario',p[0],p[1],[],true);if(typeof b==='string')throw Error(b);b.done=true;b.progress=1;b.hp=b.maxHp;v.alquimiaPvP=true;setSelection({kind:'building',building:b});selectionPanelOpen=true;syncSidebar();updateInterface()`, '.sidebar'],
  ['cavalarica', `const v=village,h=v.hall;let p=null;for(let r=7;r<26&&!p;r++)for(let a=0;a<24&&!p;a++){const x=Math.round(h.x+2+Math.cos(a)*r),y=Math.round(h.y+2+Math.sin(a)*r);if(!v.placementProblem(x,y,3))p=[x,y];}for(const k in v.stock)v.stock[k]+=5000;v.hall.level=3;const b=v.placeBuilding('cavalarica',p[0],p[1],[],true);if(typeof b==='string')throw Error(b);b.done=true;b.progress=1;b.hp=b.maxHp;setSelection({kind:'building',building:b});selectionPanelOpen=true;syncSidebar();updateInterface()`, '.sidebar'],
  ['madeireira', `const v=village,h=v.hall;let p=null;for(let r=7;r<26&&!p;r++)for(let a=0;a<24&&!p;a++){const x=Math.round(h.x+2+Math.cos(a)*r),y=Math.round(h.y+2+Math.sin(a)*r);if(!v.placementProblem(x,y,2))p=[x,y];}for(const k in v.stock)v.stock[k]+=5000;v.hall.level=3;const b=v.placeBuilding('madeireira',p[0],p[1],[],true);if(typeof b==='string')throw Error(b);b.done=true;b.progress=1;b.hp=b.maxHp;setSelection({kind:'building',building:b});selectionPanelOpen=true;syncSidebar();updateInterface()`, '.sidebar'],
  ['quartel-fila', `const v=village,h=v.hall;let p=null;for(let r=7;r<26&&!p;r++)for(let a=0;a<24&&!p;a++){const x=Math.round(h.x+2+Math.cos(a)*r),y=Math.round(h.y+2+Math.sin(a)*r);if(!v.placementProblem(x,y,3))p=[x,y];}for(const k in v.stock)v.stock[k]+=5000;v.hall.level=3;const b=v.placeBuilding('quartel',p[0],p[1],[],true);if(typeof b==='string')throw Error(b);b.done=true;b.progress=1;b.hp=b.maxHp;v.trainSquad(b,'espadachins');v.trainSquad(b,'espadachins');setSelection({kind:'building',building:b});selectionPanelOpen=true;syncSidebar();updateInterface()`, '.sidebar'],
  ['mercado', `const v=village;if(!v.gnomes)v.gnomes=VilaGnoma.simples(v,v.hall,[v.hall.x+32,v.hall.y+12],'gnomos');MercadoGnomo.open()`, '#gnome-market'],
  ['editor-bandeira', `EditorBandeira.abrir()`, '.eb-painel, #eb-painel, [class*=editor-bandeira], [id*=bandeira]'],
  ['saguao', `MenuInicial.abrir(false);Multijogador.acao('mp',document.getElementById('mi-painel'))`, '#mi-painel'],
  ['tropas-lista', `const v=village;for(let i=0;i<8;i++)v.makeUnit(['espadachim','arqueiro','lanceiro','batedor'][i%4],'jogador',v.hall.x+6+i%3,v.hall.y+6+(i/3|0));document.getElementById('troops-toggle').click()`, '#troops-panel'],
];
(async () => { const b = await chromium.launch(); const relatorio = [];
  for (const [nome, vp, mob] of [['cel360', { width: 360, height: 760 }, true], ['cel412', { width: 412, height: 860 }, true], ['pc', { width: 1280, height: 800 }, false]]) {
    for (const [caixa, abrir, sel] of CAIXAS) {
      const p = await b.newPage({ viewport: vp, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
      await p.route('http://jogo.local/**', rt => { const u = new URL(rt.request().url()); let n = decodeURIComponent(u.pathname); if (n === '/') n = '/index.html'; const f = path.join(RAIZ, n); if (!fs.existsSync(f)) return rt.fulfill({ status: 404 }); rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: tipos[path.extname(f)] || 'application/octet-stream' }); });
      await p.goto('http://jogo.local/?modo=classico'); await p.waitForTimeout(2500);
      try { await p.evaluate(abrir); } catch (e) { relatorio.push(nome + ' ' + caixa + ': não abriu (' + e.message.slice(0, 80) + ')'); await p.close(); continue; }
      await p.waitForTimeout(700);
      const achados = await p.evaluate(sel => {
        const raiz = document.querySelector(sel); if (!raiz || raiz.hidden || !raiz.getBoundingClientRect().width) return ['(caixa não visível)'];
        const folhas = [...raiz.querySelectorAll('button, strong, small, b, span, output, dd, dt, h2, h3, p, label, kbd, input, select, li')].filter(el => {
          const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false;
          if (el.closest('[hidden]')) return false;
          // só elementos "de conteúdo": botões inteiros ou textos que não contêm botões
          if (el.tagName !== 'BUTTON' && el.closest('button')) return false;
          if (el.tagName !== 'BUTTON' && !(el.textContent || '').trim() && el.tagName !== 'INPUT' && el.tagName !== 'SELECT') return false;
          if (el.querySelector('button, strong, small, b, output, dd, dt, p, li, input, select')) return false; // contêiner
          return true; });
        // texto vazando da própria caixa (corta) ou passando por cima de outro
        const out = []; const nomeDe = el => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '') + ' "' + (el.textContent || el.value || '').trim().slice(0, 22) + '"');
        // recorte real do texto (o retângulo do texto, não da caixa)
        const ret = el => { const box = el.getBoundingClientRect(); let r; if (el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.tagName === 'SELECT') r = box; else { const rg = document.createRange(); rg.selectNodeContents(el); r = rg.getBoundingClientRect(); if (!r.width) r = box; }
          // a parte do texto que a própria caixa (ou um ancestral) corta não aparece: só conta o que é visível
          for (let n = (r === box ? el.parentElement : el); n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n); if (o.overflow !== 'visible' || o.overflowX !== 'visible') { const c = n.getBoundingClientRect(); r = { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }; } }
          return r; };
        const R = folhas.map(el => [el, ret(el)]);
        for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
          const [a, ra] = R[i], [c, rc] = R[j]; if (a.contains(c) || c.contains(a)) continue;
          const w = Math.min(ra.right, rc.right) - Math.max(ra.left, rc.left), h = Math.min(ra.bottom, rc.bottom) - Math.max(ra.top, rc.top);
          if (w > 3 && h > 3) out.push(nomeDe(a) + '  ×  ' + nomeDe(c) + '  (' + Math.round(w) + 'x' + Math.round(h) + ')');
        }
        return out.slice(0, 12);
      }, sel);
      if (achados.length) { relatorio.push('== ' + nome + ' / ' + caixa + ' (' + achados.length + ')'); for (const a of achados) relatorio.push('   ' + a); }
      await p.close();
    }
  }
  await b.close(); if (relatorio.length) console.log(relatorio.join('\n'));
  assert.equal(relatorio.length, 0, 'há coisas se sobrepondo dentro das caixas');
  console.log('CAIXAS: ' + CAIXAS.length + ' caixas × 3 telas, nada se sobrepõe por dentro OK'); })().catch(e => { console.error(e.message); process.exit(1); });

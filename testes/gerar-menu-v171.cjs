// Arte da TELA INICIAL (V171), em camadas separadas para se ajustar a qualquer tela.
// Desenha cada camada em SVG com degradês, renderiza em 4x no Chromium e depois o
// testes/gerar-menu-v171-pixel.py transforma em pixel art (paleta curta por camada).
// Saída: sprites/menu/*.png
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ALTA = process.env.ALTA || path.join(__dirname, '..', '..', 'menu-alta'); fs.mkdirSync(ALTA, { recursive: true });
const lg = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
const rg = (id, stops, cx = .5, cy = .5, r = .5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</radialGradient>`;
let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

// ---------------- 1) CÉU (480x270): crepúsculo, estrelas e lua
function ceu() {
  const estrelas = Array.from({ length: 90 }, () => { const x = rnd() * 480, y = rnd() * 150, s = rnd() < .15 ? 2 : 1; return `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${s}" height="${s}" fill="#fff4dc" opacity="${(.35 + rnd() * .65) * (1 - y / 170)}"/>`; }).join('');
  return { w: 480, h: 270, svg: `<defs>${lg('c', [[0, '#120a24'], [.35, '#2a1544'], [.58, '#5a2550'], [.75, '#a8433f'], [.88, '#e27a45'], [1, '#f6b45e']])}${rg('lua', [[0, '#fffbe8'], [.7, '#f4e2b8'], [1, '#d8b88a']], .4, .35, .7)}${rg('halo', [[0, '#ffe6b0', .45], [1, '#ffe6b0', 0]])}</defs>
    <rect width="480" height="270" fill="url(#c)"/>${estrelas}
    <circle cx="372" cy="62" r="46" fill="url(#halo)"/><circle cx="372" cy="62" r="21" fill="url(#lua)"/>
    <circle cx="364" cy="56" r="4" fill="#d9bf92" opacity=".7"/><circle cx="378" cy="70" r="3" fill="#d9bf92" opacity=".6"/><circle cx="381" cy="53" r="2" fill="#d9bf92" opacity=".6"/>` };
}
// ---------------- 2) NUVENS (480x90)
function nuvens() {
  const n = (x, y, s, c) => `<g fill="${c}" transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="8" rx="30" ry="7"/><ellipse cx="-12" cy="3" rx="12" ry="8"/><ellipse cx="6" cy="0" rx="15" ry="10"/><ellipse cx="20" cy="5" rx="10" ry="6"/></g>`;
  return { w: 480, h: 90, svg: `<defs>${lg('n1', [[0, '#e8a3a3'], [1, '#7c4d7e']])}${lg('n2', [[0, '#c98aa8'], [1, '#4d2f5e']])}</defs>
    <g opacity=".85">${n(70, 30, 1.4, 'url(#n1)')}${n(250, 55, 1.1, 'url(#n2)')}${n(420, 25, 1.2, 'url(#n1)')}${n(160, 70, .8, 'url(#n2)')}</g>` };
}
// ---------------- 3) MONTANHAS (480x150)
function montanhas() {
  const cumes = (pts) => 'M0 150 ' + pts.map(([x, y]) => `L${x} ${y}`).join(' ') + ' L480 150 Z';
  const longe = [[0, 70], [40, 52], [80, 66], [130, 34], [170, 58], [215, 42], [260, 64], [300, 30], [345, 60], [390, 46], [440, 70], [480, 56]];
  const perto = [[0, 104], [50, 86], [95, 100], [150, 70], [200, 96], [240, 84], [290, 106], [340, 78], [385, 98], [430, 82], [480, 100]];
  const neve = [[130, 34], [300, 30], [215, 42]].map(([x, y]) => `<path d="M${x - 9} ${y + 10} L${x} ${y} L${x + 10} ${y + 11} L${x + 5} ${y + 9} L${x} ${y + 13} L${x - 4} ${y + 8}z" fill="#c9b6d8"/>`).join('');
  return { w: 480, h: 150, svg: `<defs>${lg('m1', [[0, '#6a4778'], [1, '#3b2a55']])}${lg('m2', [[0, '#3e2c52'], [1, '#22192f']])}</defs>
    <path d="${cumes(longe)}" fill="url(#m1)"/>${neve}<path d="${cumes(perto)}" fill="url(#m2)"/>` };
}
// ---------------- 4) FORTALEZA do Caldrogo (480x170), no morro da direita
function fortaleza() {
  const torre = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#pedra)"/>${Array.from({ length: Math.floor(w / 4) }, (_, i) => `<rect x="${x + i * 4}" y="${y - 3}" width="2" height="3" fill="url(#pedra)"/>`).join('')}`;
  const janela = (x, y) => `<rect x="${x}" y="${y}" width="2" height="4" fill="#ffb347"/><rect x="${x - 1}" y="${y - 1}" width="4" height="6" fill="#ff8a2a" opacity=".25"/>`;
  const bandeira = (x, y) => `<rect x="${x}" y="${y}" width="1" height="12" fill="#2a2030"/><path d="M${x + 1} ${y} l10 2 l-3 3 l3 3 l-10 1z" fill="#b8302a"/>`;
  return { w: 480, h: 170, svg: `<defs>${lg('morro', [[0, '#2c2236'], [1, '#140f1c']])}${lg('pedra', [[0, '#4a3e55'], [1, '#231b2c']], 0, 0, 1, 1)}${rg('brilho', [[0, '#ff7a2a', .35], [1, '#ff7a2a', 0]])}</defs>
    <path d="M250 170 C290 120 330 98 380 94 C420 92 455 110 480 128 L480 170z" fill="url(#morro)"/>
    <ellipse cx="395" cy="70" rx="70" ry="40" fill="url(#brilho)"/>
    ${torre(352, 58, 16, 40)}${torre(400, 50, 18, 48)}${torre(370, 74, 34, 24)}${torre(340, 82, 76, 18)}${torre(428, 70, 14, 30)}
    <path d="M352 58 l8 -14 l8 14z M400 50 l9 -16 l9 16z M428 70 l7 -12 l7 12z" fill="#2a1e30"/>
    ${janela(358, 66)}${janela(406, 60)}${janela(412, 60)}${janela(384, 84)}${janela(433, 78)}${janela(350, 88)}${janela(396, 88)}
    <rect x="380" y="90" width="10" height="10" fill="#120c16"/><path d="M380 90 a5 5 0 0 1 10 0z" fill="#120c16"/>
    ${bandeira(409, 22)}${bandeira(359, 32)}${bandeira(434, 46)}
    <g opacity=".5" fill="#3a3140"><circle cx="365" cy="30" r="5"/><circle cx="370" cy="20" r="7"/><circle cx="377" cy="8" r="9"/></g>` };
}
// ---------------- 5) ALDEIA (480x130): morro da esquerda com casas e o Centro
function aldeia() {
  const casa = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
      <rect x="0" y="10" width="22" height="14" fill="url(#parede)"/><rect x="0" y="10" width="22" height="2" fill="#5a4024"/>
      <path d="M-3 11 L11 -2 L25 11z" fill="url(#palha)"/><path d="M-3 11 L11 -2" stroke="#e0b060" stroke-width="1"/>
      <rect x="4" y="15" width="4" height="4" fill="#ffc35a"/><rect x="14" y="15" width="4" height="9" fill="#3a2614"/>
      <rect x="3" y="14" width="6" height="6" fill="#ffb347" opacity=".25"/></g>`;
  const centro = `<g transform="translate(96 30)">
      <rect x="0" y="16" width="44" height="24" fill="url(#parede)"/><rect x="0" y="16" width="44" height="3" fill="#5a4024"/>
      <path d="M-5 18 L22 -6 L49 18z" fill="url(#palha)"/><rect x="30" y="-4" width="5" height="12" fill="#6b5a4a"/>
      <rect x="20" y="-22" width="1" height="18" fill="#2a2030"/><path d="M21 -22 l11 2 l-3 3 l3 3 l-11 1z" fill="#3a6fd8"/>
      <rect x="6" y="23" width="6" height="6" fill="#ffc35a"/><rect x="32" y="23" width="6" height="6" fill="#ffc35a"/><rect x="18" y="26" width="8" height="14" fill="#3a2614"/>
      <rect x="5" y="22" width="8" height="8" fill="#ffb347" opacity=".25"/><rect x="31" y="22" width="8" height="8" fill="#ffb347" opacity=".25"/></g>`;
  const cerca = Array.from({ length: 12 }, (_, i) => `<rect x="${20 + i * 7}" y="${86 - i * .6}" width="2" height="7" fill="#4a3620"/>`).join('') + `<path d="M20 89 L100 82" stroke="#5a4024" stroke-width="1.5"/>`;
  return { w: 480, h: 130, svg: `<defs>${lg('morro', [[0, '#34462a'], [.6, '#1f2c19'], [1, '#121a0f']])}${lg('parede', [[0, '#d9b980'], [1, '#8a6a42']])}${lg('palha', [[0, '#c9913c'], [1, '#6b4418']])}${rg('fogueira', [[0, '#ffd36a', .7], [1, '#ff7a2a', 0]])}</defs>
    <path d="M0 130 L0 62 C40 46 110 40 170 52 C220 62 250 88 280 130z" fill="url(#morro)"/>
    ${casa(18, 46)}${casa(56, 38, .9)}${centro}${casa(160, 56, .85)}${cerca}
    <ellipse cx="150" cy="96" rx="20" ry="10" fill="url(#fogueira)"/><path d="M146 98 l4 -8 l4 8z" fill="#ffb02a"/><path d="M148 98 l2 -5 l2 5z" fill="#fff0a0"/>` };
}
// ---------------- 6) FRENTE (480x70): mato e árvores escuras
function frente() {
  const arvore = (x, s) => `<g transform="translate(${x} 70) scale(${s})"><rect x="-2" y="-14" width="4" height="14" fill="#0b100b"/><path d="M0 -60 L14 -30 L8 -30 L18 -14 L-18 -14 L-8 -30 L-14 -30z" fill="url(#pinho)"/></g>`;
  const capim = Array.from({ length: 160 }, (_, i) => { const x = i * 3 + rnd() * 2, h = 4 + rnd() * 9; return `<path d="M${x.toFixed(1)} 70 l1 ${-h.toFixed(1)} l1 ${h.toFixed(1)}z" fill="${rnd() < .3 ? '#2a3a20' : '#141d12'}"/>`; }).join('');
  return { w: 480, h: 70, svg: `<defs>${lg('pinho', [[0, '#1f2e1c'], [1, '#0a110a']])}</defs>
    <path d="M0 70 L0 52 C60 44 120 50 200 48 C280 46 360 54 480 50 L480 70z" fill="#0f160e"/>
    ${arvore(10, 1.1)}${arvore(42, .8)}${arvore(455, 1.2)}${arvore(425, .85)}${arvore(300, .6)}${capim}` };
}
// ---------------- 7) LOGO (200x64): "ALDEIA" com a fonte do jogo, ouro e contorno escuro
function logo() {
  const fonte = 'data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, '..', 'fontes', 'tiny5.woff2')).toString('base64');
  return { w: 200, h: 64, css: `@font-face{font-family:T5;src:url(${fonte}) format('woff2');}`, svg: `<defs>${lg('ouro', [[0, '#fff3b0'], [.45, '#f2c14e'], [.75, '#c97a1e'], [1, '#7a3c10']])}</defs>
    <text x="100" y="44" text-anchor="middle" font-family="T5" font-size="40" fill="#1a0e06" transform="translate(3 3)">ALDEIA CC</text>
    <text x="100" y="44" text-anchor="middle" font-family="T5" font-size="40" fill="url(#ouro)" stroke="#2a1608" stroke-width="2.5" paint-order="stroke">ALDEIA CC</text>
    <path d="M22 54 H178" stroke="#f2c14e" stroke-width="1.5"/><path d="M22 56 H178" stroke="#7a3c10" stroke-width="1"/>
    <path d="M100 51 l4 4 l-4 4 l-4 -4z" fill="#fff3b0" stroke="#2a1608" stroke-width=".8"/>` };
}

(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const camadas = { ceu, nuvens, montanhas, fortaleza, aldeia, frente, logo };
  for (const [nome, f] of Object.entries(camadas)) {
    const { w, h, svg, css } = f(), S = 4;
    await p.setViewportSize({ width: w * S, height: h * S });
    await p.setContent(`<html><head><style>${css || ''}html,body{margin:0;background:transparent}</style></head><body><svg xmlns="http://www.w3.org/2000/svg" width="${w * S}" height="${h * S}" viewBox="0 0 ${w} ${h}" shape-rendering="${nome === 'logo' ? 'auto' : 'auto'}">${svg}</svg></body></html>`);
    if (css) await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(css ? 300 : 30);
    await p.locator('svg').screenshot({ path: path.join(ALTA, nome + '.png'), omitBackground: true });
  }
  await b.close(); console.log('ok', Object.keys(camadas).length, ALTA);
})();

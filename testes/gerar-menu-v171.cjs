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
// V172: cada casa é assentada na curva do morro (a base acompanha o chão; fundação de pedra
// desce até abaixo do terreno) e ganhou mais detalhe: enxaimel, telhado em camadas, janelas
// com moldura e luz, porta em arco, chaminé.
function aldeia() {
  // a curva do morro (as mesmas curvas do desenho), amostrada para achar o chão em cada x
  const C1 = [[0, 62], [40, 46], [110, 40], [170, 52]], C2 = [[170, 52], [220, 62], [250, 88], [280, 130]];
  const bez = (P, t) => { const u = 1 - t; return [0, 1].map(i => u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i]); };
  const pts = []; for (const C of [C1, C2]) for (let k = 0; k <= 200; k++) pts.push(bez(C, k / 200));
  const chao = x => { let best = pts[0]; for (const q of pts) if (Math.abs(q[0] - x) < Math.abs(best[0] - x)) best = q; return best[1]; };
  // uma casa: largura w, parede h; o x é o canto esquerdo; o chão é procurado sob a casa toda
  let nCasa = 0;
  const casa = (x, w, h, opts = {}) => {
    const id = 'telhado' + (nCasa++);
    const ymin = Math.min(...[0, .25, .5, .75, 1].map(f => chao(x + f * w)));
    const base = Math.round(ymin) + 1;                       // a casa senta no ponto mais alto do chão sob ela
    const top = base - h, rh = Math.round(w * .55), mx = x + w / 2;
    // aterro: terra + grama da base da casa até a curva do morro (não sobra vão nem "pilar")
    // as beiradas descem em rampa até o chão (sem parede reta)
    const rampa = lado => { let xx = lado > 0 ? x + w + 5 : x - 5; for (let k = 0; k < 40 && chao(xx) > base + 1.5; k++) xx += lado; return xx; };
    const xr = rampa(1), xl = rampa(-1);
    const aterro = [[xl, chao(xl) + 1], [x - 5, base + 1], [x + w + 5, base + 1], [xr, chao(xr) + 1], ...Array.from({ length: 12 }, (_, k) => { const xx = xr - k * (xr - xl) / 11; return [xx, chao(xx) + 2]; })];
    const jan = (jx, jy) => `<rect x="${jx - 1}" y="${jy - 1}" width="6" height="6" fill="#4a3018"/><rect x="${jx}" y="${jy}" width="4" height="4" fill="#ffd36a"/><rect x="${jx}" y="${jy}" width="4" height="1" fill="#fff3b0"/><rect x="${jx + 1.5}" y="${jy}" width="1" height="4" fill="#8a5a24"/><rect x="${jx - 2}" y="${jy - 2}" width="8" height="8" fill="#ffb347" opacity=".22"/>`;
    const nB = Math.max(2, Math.floor(w / 7)), beams = Array.from({ length: nB + 1 }, (_, i) => `<rect x="${(x + i * (w - 1.5) / nB).toFixed(1)}" y="${top}" width="1.5" height="${h}" fill="#5a3a1c"/>`).join('');
    const roof = `M${x - 4} ${top + 2} L${mx} ${top - rh} L${x + w + 4} ${top + 2}z`;
    return `<g>
      <path d="M${aterro.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L')}z" fill="#3a4a26"/>
      <path d="M${x - 5} ${base + 1} L${x + w + 5} ${base + 1}" stroke="#5e7a3c" stroke-width="1.5"/>
      <ellipse cx="${mx}" cy="${base + 1}" rx="${w * .62}" ry="2" fill="#151c10" opacity=".6"/>
      <rect x="${x - 1}" y="${base - 2}" width="${w + 2}" height="3" fill="url(#pedra)"/>
      ${Array.from({ length: Math.ceil((w + 2) / 4) }, (_, i) => `<rect x="${x - 1 + i * 4}" y="${base - 2}" width="1" height="3" fill="#3a3238"/>`).join('')}
      <rect x="${x}" y="${top}" width="${w}" height="${h - 2}" fill="url(#parede)"/>
      ${beams.replace(/height="${h}"/g, `height="${h - 2}"`)}<rect x="${x}" y="${top}" width="${w}" height="1.5" fill="#5a3a1c"/><rect x="${x}" y="${(top + (h - 2) / 2).toFixed(1)}" width="${w}" height="1.2" fill="#5a3a1c"/>
      <clipPath id="${id}"><path d="${roof}"/></clipPath>
      <path d="${roof}" fill="url(#palha)"/>
      <g clip-path="url(#${id})">${[.25, .5, .75].map(f => `<rect x="${x - 5}" y="${(top + 2 - (rh + 2) * f).toFixed(1)}" width="${w + 10}" height="1" fill="#7a4c1c" opacity=".85"/>`).join('')}
        ${Array.from({ length: Math.floor((w + 8) / 3) }, (_, i) => `<rect x="${x - 4 + i * 3}" y="${top - rh}" width="1" height="${rh + 2}" fill="#b07a34" opacity=".35"/>`).join('')}</g>
      <path d="M${x - 4} ${top + 2} L${mx} ${top - rh}" stroke="#f0c070" stroke-width="1.2"/><path d="M${x - 5} ${top + 2.5} L${x + w + 5} ${top + 2.5}" stroke="#4a2c10" stroke-width="1.5"/>
      ${opts.chamine ? `<rect x="${(x + w * .66).toFixed(1)}" y="${(top - rh * .7).toFixed(1)}" width="4" height="${(rh * .55).toFixed(1)}" fill="url(#pedra)"/><rect x="${(x + w * .66 - .5).toFixed(1)}" y="${(top - rh * .7).toFixed(1)}" width="5" height="1.5" fill="#2a2228"/>` : ''}
      ${jan(x + 3, top + 4)}${w > 26 ? jan(x + w - 7, top + 4) : ''}
      <path d="M${mx - 3} ${base - 2} L${mx - 3} ${base - 9} Q${mx} ${base - 12} ${mx + 3} ${base - 9} L${mx + 3} ${base - 2}z" fill="#3a2410"/><rect x="${mx + 1.2}" y="${base - 6}" width="1" height="1" fill="#e0b060"/>
      ${opts.bandeira ? `<rect x="${mx - .5}" y="${top - rh - 16}" width="1" height="16" fill="#2a2030"/><path d="M${mx + .5} ${top - rh - 16} l11 2 l-3 3 l3 3 l-11 1z" fill="#3a6fd8"/><path d="M${mx + .5} ${top - rh - 16} l11 2 l-11 1z" fill="#6a9af0"/>` : ''}
    </g>`;
  };
  const cerca = Array.from({ length: 11 }, (_, i) => { const x = 22 + i * 7; return `<rect x="${x}" y="${chao(x) + 8}" width="2" height="7" fill="#4a3620"/>`; }).join('') + `<path d="M22 ${chao(22) + 11} ${Array.from({ length: 11 }, (_, i) => `L${22 + i * 7} ${chao(22 + i * 7) + 11}`).join(' ')}" stroke="#5a4024" stroke-width="1.5" fill="none"/>`;
  const fx = 152, fy = chao(fx) + 22;
  return { w: 480, h: 130, svg: `<defs>${lg('morro', [[0, '#3a4e2c'], [.5, '#23331c'], [1, '#121a0f']])}${lg('parede', [[0, '#e8d09a'], [1, '#a8885a']])}${lg('palha', [[0, '#d8a048'], [.6, '#9a6424'], [1, '#5e3a14']])}${lg('pedra', [[0, '#8a8088'], [1, '#4a4248']])}${rg('fogueira', [[0, '#ffd36a', .7], [1, '#ff7a2a', 0]])}</defs>
    <path d="M0 130 L0 62 C40 46 110 40 170 52 C220 62 250 88 280 130z" fill="url(#morro)"/>
    <path d="M0 63 C40 47 110 41 170 53 C220 63 250 89 280 131" stroke="#56703a" stroke-width="1.5" fill="none"/>
    ${casa(10, 24, 13, { chamine: true })}${casa(48, 22, 12)}${casa(92, 44, 20, { chamine: true, bandeira: true })}${casa(150, 26, 13, { chamine: true })}${casa(196, 22, 11)}
    ${cerca}
    <path d="M118 ${chao(118) + 1} Q130 ${chao(130) + 14} 150 ${fy - 2}" stroke="#6b5434" stroke-width="3" fill="none" opacity=".7"/>
    <ellipse cx="${fx}" cy="${fy}" rx="20" ry="9" fill="url(#fogueira)"/><path d="M${fx - 5} ${fy + 2} l5 -9 l5 9z" fill="#ffb02a"/><path d="M${fx - 2} ${fy + 2} l2 -5 l2 5z" fill="#fff0a0"/>
    <path d="M${fx - 7} ${fy + 3} h14" stroke="#4a2c10" stroke-width="2"/>` };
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

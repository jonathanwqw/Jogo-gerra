// Dragãozinho (design original): gordinho, verde, barriga creme, chifrinhos, asinhas e cauda com ponta de pá.
// Gera cada quadro em SVG (viewBox 80x80, olhando para a direita) e renderiza em alta (640 px) com o Chromium.
// Depois o pixelar.py transforma em pixel art 80x80 com paleta única para todos os quadros.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'alta'); fs.mkdirSync(OUT, { recursive: true });

const lg = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const rg = (id, stops, cx = .35, cy = .3, r = .8) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
const DEFS = `<defs>
 ${rg('corpo', [[0, '#5e8a44'], [.35, '#33582e'], [.75, '#1a3424'], [1, '#0a1610']], .38, .3, .85)}
 ${rg('cabeca', [[0, '#6a9a4a'], [.4, '#3a6232'], [.8, '#1c3826'], [1, '#0b1812']], .4, .3, .85)}
 ${lg('barriga', [[0, '#b89a6a'], [.5, '#8a6a42'], [1, '#4e3620']])}
 ${lg('asa', [[0, '#5fbf3a'], [1, '#1f6a2a']], 0, 0, .4, 1)}
 ${lg('membrana', [[0, '#8a2a2a'], [.5, '#5a1820'], [1, '#2a0c14']], 0, 0, .3, 1)}
 ${lg('chifre', [[0, '#d8ccb0'], [.6, '#8a7a62'], [1, '#3a2e22']])}
 ${lg('espinho', [[0, '#c0301c'], [1, '#4a0c0a']])}
 ${rg('olho', [[0, '#fff7a0'], [.5, '#ffc21a'], [1, '#d0520a']], .45, .45, .6)}
 ${rg('fogoBoca', [[0, '#fffbe0'], [.35, '#ffd84a'], [.7, '#ff7a1a'], [1, 'rgba(255,60,0,0)']], .5, .5, .5)}
 ${rg('bola', [[0, '#fffbe8'], [.3, '#ffe066'], [.6, '#ff9a22'], [.85, '#e2401a'], [1, '#8a1a0a']], .42, .4, .62)}
 ${rg('rubor', [[0, 'rgba(10,20,14,.55)'], [1, 'rgba(10,20,14,0)']], .5, .5, .5)}
</defs>`;

// um quadro do dragão
// p: { asa (graus, + = para baixo), bob (y), cab (graus da cabeça, - = para trás), boca (0..1), bochecha (0..1),
//      brilho (0..1, fogo na garganta), cauda (graus), barrigaInfla (0..1), bola: {x,y,r} opcional, fumaca: 0..1 }
function dragao(p) {
  const bob = p.bob || 0, A = p.asa || 0, cab = p.cab || 0, boca = p.boca || 0, boch = p.bochecha || 0, inf = p.barrigaInfla || 0;
  const cx = 38, cy = 47 + bob;                 // centro do corpo
  const rx = 18 + inf * 1.5, ry = 16 + inf * 1.2;
  // asa (atrás e da frente), presa no ombro; desenhada em volta do ombro e girada
  const asa = (lado, escuro) => {
    const ox = cx - 2 + (lado ? -3 : 1), oy = cy - 11;
    const rot = A * (lado ? .85 : 1) + (lado ? -6 : 0);
    const mem = escuro ? '#2f6f2a' : 'url(#membrana)';
    return `<g transform="translate(${ox} ${oy}) rotate(${rot}) scale(${lado ? .82 : 1})">
      <path d="M0 0 C-4 -10 -10 -20 -20 -24 C-17 -17 -19 -12 -24 -8 C-18 -8 -16 -4 -19 1 C-13 -1 -9 1 -8 5 C-5 2 -2 2 0 0z" fill="${mem}"/>
      <path d="M0 0 C-4 -10 -10 -20 -20 -24" stroke="${escuro ? '#1d4a1c' : '#2c6a22'}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M-6 -9 L-24 -8 M-5 -5 L-19 1 M-3 -2 L-8 5" stroke="${escuro ? '#1d4a1c' : '#3c8a2e'}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <path d="M-20 -24 l-3 -3 l1 4z M-24 -8 l-3 -1 l2 3z M-19 1 l-3 1 l3 1z" fill="url(#chifre)"/>
    </g>`;
  };
  // cauda curtinha com ponta de pá
  const cauda = `<g transform="rotate(${p.cauda || 0} ${cx - 14} ${cy + 6})">
    <path d="M${cx - 12} ${cy + 2} C${cx - 22} ${cy + 6} ${cx - 26} ${cy + 14} ${cx - 33} ${cy + 12} C${cx - 28} ${cy + 18} ${cx - 18} ${cy + 16} ${cx - 10} ${cy + 10}z" fill="url(#corpo)"/>
    <path d="M${cx - 33} ${cy + 12} l-6 -5 l1 8 l-5 3 l9 1z" fill="url(#espinho)"/>
  </g>`;
  // perninhas penduradas (voando)
  const pernas = `<path d="M${cx - 6} ${cy + 12} q-1 6 1 8 q3 1 4 -1 l0 -7z" fill="url(#corpo)"/><path d="M${cx - 6} ${cy + 20} l-1 2 M${cx - 4} ${cy + 21} l0 2 M${cx - 2} ${cy + 20} l1 2" stroke="#1a1410" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M${cx + 6} ${cy + 12} q-1 6 1 8 q3 1 4 -1 l0 -7z" fill="url(#corpo)"/><path d="M${cx + 6} ${cy + 20} l-1 2 M${cx + 8} ${cy + 21} l0 2 M${cx + 10} ${cy + 20} l1 2" stroke="#1a1410" stroke-width="1.3" stroke-linecap="round"/>`;
  // espinhos das costas
  const espinhos = [[-16, -6], [-12, -10], [-6, -14], [1, -16]].map(([dx, dy]) => `<path d="M${cx + dx - 3} ${cy + dy + 2} l2 -9 l4 9z" fill="url(#espinho)"/>`).join('');
  // barriga com placas
  const barriga = `<ellipse cx="${cx + 5}" cy="${cy + 3}" rx="${11 + inf * 1.5}" ry="${12 + inf}" fill="url(#barriga)"/>
    ${[-5, 0, 5, 10].map(d => `<path d="M${cx - 4} ${cy + d} q9 2 18 0" stroke="#2e1e10" stroke-width="1.1" fill="none" opacity=".9"/>`).join('')}`;
  // cabeça: grande, redonda, presa no peito; gira em volta do pescoço
  const hx = cx + 14, hy = cy - 16;
  const cabeca = `<g transform="rotate(${cab} ${hx - 6} ${hy + 8})">
    <path d="M${hx - 4} ${hy - 9} C${hx - 9} ${hy - 13} ${hx - 13} ${hy - 13} ${hx - 17} ${hy - 19} C${hx - 12} ${hy - 17} ${hx - 7} ${hy - 15} ${hx - 1} ${hy - 11}z" fill="url(#chifre)"/><path d="M${hx + 2} ${hy - 11} C${hx - 1} ${hy - 16} ${hx - 3} ${hy - 19} ${hx - 6} ${hy - 25} C${hx} ${hy - 21} ${hx + 4} ${hy - 17} ${hx + 6} ${hy - 11}z" fill="url(#chifre)"/>
    <ellipse cx="${hx}" cy="${hy}" rx="${14 + boch * 1.5}" ry="${12 + boch}" fill="url(#cabeca)"/>
    <!-- focinho -->
    <ellipse cx="${hx + 10}" cy="${hy + 4 + boca * 1}" rx="8" ry="${6 - boca * .5}" fill="url(#cabeca)"/>
    <circle cx="${hx + 15}" cy="${hy + 1}" r="1.2" fill="#0b1610"/><circle cx="${hx + 19}" cy="${hy - 2 - (p.bob || 0)}" r="1.6" fill="#4a4440" opacity=".55"/><circle cx="${hx + 22}" cy="${hy - 5 - (p.bob || 0)}" r="2.2" fill="#3a3430" opacity=".35"/>
    ${boca > .05 ? `<path d="M${hx + 4} ${hy + 6} q8 ${2 + boca * 7} 15 ${-1 + boca * 2} q-6 ${-2 - boca} -15 1z" fill="#6a1810"/>
      <path d="M${hx + 7} ${hy + 7} l1.5 2.2 l1.5 -2 M${hx + 12} ${hy + 7.5} l1.4 2 l1.4 -2" stroke="#fffbe8" stroke-width="1" fill="none"/>
      <ellipse cx="${hx + 13}" cy="${hy + 9 + boca * 2}" rx="${3 + boca * 4}" ry="${2 + boca * 3}" fill="url(#fogoBoca)" opacity="${.4 + .6 * (p.brilho || 0)}"/>`
      : `<path d="M${hx + 3} ${hy + 6} l15 -1" stroke="#0b1610" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M${hx + 8} ${hy + 6} l1.2 3 l1.2 -3z M${hx + 14} ${hy + 5.6} l1 2.4 l1 -2.4z" fill="#e8dcc0"/>`}
    <!-- bochecha inflada e rubor -->
    <ellipse cx="${hx + 4}" cy="${hy + 5}" rx="${3.5 + boch * 2.5}" ry="${2.5 + boch * 1.5}" fill="url(#rubor)"/>
    <!-- olho grande e brilhante -->
    <path d="M${hx - 1} ${hy - 4} Q${hx + 4} ${hy - 8} ${hx + 9} ${hy - 4} Q${hx + 4} ${hy + (p.piscar ? -3 : 1)} ${hx - 1} ${hy - 4}z" fill="url(#olho)"/>
    ${p.piscar ? '' : `<path d="M${hx + 4} ${hy - 6.5} q1 2.5 0 5 q-1 -2.5 0 -5z" fill="#140806"/>`}
    <path d="M${hx - 3} ${hy - 6} L${hx + 10} ${hy - 9} L${hx + 10} ${hy - 7} L${hx - 2} ${hy - 4}z" fill="#0f1e14"/>
    <ellipse cx="${hx + 4}" cy="${hy - 3}" rx="7" ry="4" fill="#ffb020" opacity=".18"/>
  </g>`;
  // brilho do fogo na garganta (enchendo)
  const garganta = (p.brilho || 0) > .05 ? `<ellipse cx="${cx + 8}" cy="${cy - 6}" rx="${5 + 3 * p.brilho}" ry="${4 + 2 * p.brilho}" fill="url(#fogoBoca)" opacity="${p.brilho * .8}"/>` : '';
  // bola de fogo e fumaça
  const bola = p.bola ? bolaFogo(p.bola.x, p.bola.y, p.bola.r, p.bola.f || 0) : '';
  const fumaca = (p.fumaca || 0) > 0 ? [[0, 0, 4], [-4, -3, 3], [3, -5, 2.5]].map(([dx, dy, r]) => `<circle cx="${hx + 18 + dx - p.fumaca * 4}" cy="${hy + 6 + dy - p.fumaca * 6}" r="${r * (1 + p.fumaca)}" fill="#cfc6b8" opacity="${.7 * (1 - p.fumaca)}"/>`).join('') : '';
  return `${asa(true, true)}${cauda}${pernas}<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#corpo)"/>${espinhos}${barriga}${garganta}${asa(false, false)}${cabeca}${fumaca}${bola}`;
}
// bola de fogo redondinha com rabo de chamas (f = quadro, para tremular)
function bolaFogo(x, y, r, f) {
  const t = f * 1.7;
  const rabo = [0, 1, 2].map(i => `<path d="M${x - r * .3} ${y - r * .8} Q${x - r * (2.2 + i * .5 + Math.sin(t + i) * .3)} ${y - r * (.4 - i * .35)} ${x - r * (3 + i * .4)} ${y + (i - 1) * r * .5} Q${x - r * 1.6} ${y + r * .2} ${x - r * .3} ${y + r * .8}z" fill="${['#ffcf3a', '#ff8a1a', '#e2401a'][i]}" opacity="${.85 - i * .2}"/>`).join('');
  return `${rabo}<circle cx="${x}" cy="${y}" r="${r}" fill="url(#bola)"/><circle cx="${x + r * .25}" cy="${y - r * .3}" r="${r * .35}" fill="#fffbe8" opacity=".85"/>`;
}

// ---------- animações
const VOO = [-38, -14, 16, 38, 18, -12].map((asa, i) => ({ asa, bob: [0, .8, 1.6, 1, 0, -.6][i], cauda: [-4, -2, 2, 4, 2, -2][i], piscar: i === 4 }));
const CUSPIR = [
  { asa: -30, bob: 0, cab: -4, bochecha: .3, brilho: .2, barrigaInfla: .4 },
  { asa: -8, bob: .5, cab: -10, bochecha: .7, brilho: .55, barrigaInfla: .8 },
  { asa: 14, bob: 1, cab: -14, bochecha: 1, brilho: .9, barrigaInfla: 1 },
  { asa: 36, bob: .4, cab: 8, boca: 1, brilho: 1, bola: { x: 70, y: 37, r: 5, f: 0 } },
  { asa: 18, bob: 0, cab: 6, boca: .8, brilho: .6, fumaca: .2, bola: { x: 77, y: 36, r: 4.5, f: 1 } },
  { asa: -10, bob: -.4, cab: 2, boca: .4, brilho: .2, fumaca: .6 },
  { asa: -36, bob: 0, cab: 0, boca: .1, fumaca: .95 }
];
const BOLA = [0, 1, 2, 3].map(f => f);

(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 640, height: 640 } });
  const render = async (nome, inner, vb = '-12 -6 104 86', w = 832, h = 688) => {
    await pg.setViewportSize({ width: w, height: h });
    await pg.setContent(`<html><body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}">${DEFS}${inner}</svg></body></html>`);
    await pg.locator('svg').screenshot({ path: path.join(OUT, nome + '.png'), omitBackground: true });
  };
  for (const [i, q] of VOO.entries()) await render('voo-' + i, dragao(q));
  for (const [i, q] of CUSPIR.entries()) await render('cuspir-' + i, dragao({ ...q, asa: q.asa }));
  for (const f of BOLA) await render('bola-' + f, bolaFogo(17, 8, 6, f), '0 0 24 16', 480, 320);
  // explosão da bola ao acertar
  for (let f = 0; f < 4; f++) {
    const k = (f + 1) / 4;
    await render('explode-' + f, `${[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i / 8 * 6.283; return `<circle cx="${12 + Math.cos(a) * 8 * k}" cy="${12 + Math.sin(a) * 6 * k}" r="${3.4 * (1 - k * .6)}" fill="${['#fff4b0', '#ffc23a', '#ff7a1a', '#c8381a'][f]}" opacity="${1 - k * .5}"/>`; }).join('')}<circle cx="12" cy="12" r="${6 * (1 - k * .7)}" fill="url(#bola)"/>`, '0 0 24 24', 480, 480);
  }
  await b.close(); console.log('ok', fs.readdirSync(OUT).length);
})();

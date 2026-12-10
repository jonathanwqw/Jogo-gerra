"use strict";
// =========================================================
// Aldeia CC — V175: BANDEIRAS DA VILA (tudo gerado em código, SVG)
// Uma bandeira é uma RECEITA pequena (fica salva na vila e no save):
//   { recorte, padrao, paleta, simbolo, x, y, escala, espelhar, pequenos:[{tipo,x,y,escala}] }
// Partes:
//   RECORTE  (8)  máscara sobre todas as camadas: retangular, arredondada, triangular, cauda de andorinha,
//                 flâmula de duas pontas, estandarte, bandeirola de três pontas, escudo
//   PADRÃO  (14)  cor sólida, faixas, diagonais, xadrez, borda, cruzes, quartéis, divisões, chevron, ondas
//   SÍMBOLO (21)  silhuetas vetoriais (100×100): coração, estrela, lua, sol, árvore, montanha, torre,
//                 coroa, espada, machado, martelo, escudo, lobo, corvo, javali, cervo, drakkar, chama,
//                 onda, ferradura, runa
//   PALETA  (16)  [campo, segunda cor, símbolo, contorno] — o símbolo sempre contrasta com o campo
// Composição: posição e tamanho de 0 a 1 (a mesma receita serve no mastro e no editor), espelhar,
// até 2 símbolos pequenos. "Sortear" usa uma SEMENTE: a mesma semente dá sempre a mesma bandeira.
// No mapa: a bandeira tremula num mastro ao lado do Centro (a sua, a do Caldrogo e a do Comandante).
// =========================================================
const BANDEIRA = { W: 300, H: 200 };

const Bandeiras = (() => {
  const { W, H } = BANDEIRA;
  // ---------------------------------------------------------- recortes (caminhos no quadro 300×200)
  const RECORTES = {
    retangular: { nome: "Retangular", d: "M0 0H300V200H0Z" },
    arredondada: { nome: "Arredondada", d: "M0 0H250Q300 0 300 50V150Q300 200 250 200H0Z" },
    triangular: { nome: "Triangular", d: "M0 0L300 100L0 200Z", cx: .34 },
    andorinha: { nome: "Cauda de andorinha", d: "M0 0H300L215 100L300 200H0Z", cx: .4 },
    flamula: { nome: "Flâmula de duas pontas", d: "M0 0L300 60L190 100L300 140L0 200Z", cx: .32 },
    estandarte: { nome: "Estandarte", d: "M70 0H230V200L150 160L70 200Z", cx: .5, cy: .42, larg: .53 },
    bandeirola: { nome: "Bandeirola", d: "M0 0H300V200L250 160L200 200L150 160L100 200L50 160L0 200Z", cy: .42 },
    escudo: { nome: "Escudo", d: "M50 0H250V90Q250 165 150 200Q50 165 50 90Z", cx: .5, cy: .42, larg: .67 }
  };
  // ---------------------------------------------------------- padrões (c = cores [campo, segunda])
  const r = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  const PADROES = {
    solido: { nome: "Cor sólida", f: c => r(0, 0, W, H, c[0]) },
    faixasH: { nome: "Faixas", f: c => r(0, 0, W, H, c[0]) + r(0, 67, W, 66, c[1]) },
    faixasV: { nome: "Faixas em pé", f: c => r(0, 0, W, H, c[0]) + r(100, 0, 100, H, c[1]) },
    diagonal: { nome: "Diagonal", f: c => r(0, 0, W, H, c[0]) + `<path d="M300 0V200H0Z" fill="${c[1]}"/>` },
    banda: { nome: "Banda diagonal", f: c => r(0, 0, W, H, c[0]) + `<path d="M0 160L240 0H300V40L60 200H0Z" fill="${c[1]}"/>` },
    xadrez: { nome: "Xadrez", f: c => r(0, 0, W, H, c[0]) + Array.from({ length: 24 }, (_, i) => (i % 6 + Math.floor(i / 6)) % 2 ? r((i % 6) * 50, Math.floor(i / 6) * 50, 50, 50, c[1]) : "").join("") },
    borda: { nome: "Borda", f: c => r(0, 0, W, H, c[1]) + r(18, 18, W - 36, H - 36, c[0]) },
    cruz: { nome: "Cruz", f: c => r(0, 0, W, H, c[0]) + r(125, 0, 50, H, c[1]) + r(0, 75, W, 50, c[1]) },
    nordica: { nome: "Cruz nórdica", f: c => r(0, 0, W, H, c[0]) + r(80, 0, 40, H, c[1]) + r(0, 80, W, 40, c[1]) },
    aspa: { nome: "Cruz em X", f: c => r(0, 0, W, H, c[0]) + `<path d="M0 0L300 200M300 0L0 200" stroke="${c[1]}" stroke-width="40"/>` },
    quartel: { nome: "Quatro quartéis", f: c => r(0, 0, W, H, c[0]) + r(150, 0, 150, 100, c[1]) + r(0, 100, 150, 100, c[1]) },
    partido: { nome: "Dividido ao meio", f: c => r(0, 0, W, H, c[0]) + r(150, 0, 150, H, c[1]) },
    chevron: { nome: "Chevron", f: c => r(0, 0, W, H, c[0]) + `<path d="M0 200L150 90L300 200V150L150 40L0 150Z" fill="${c[1]}"/>` },
    ondas: { nome: "Ondas", f: c => r(0, 0, W, H, c[0]) + [140, 170].map(y => `<path d="M0 ${y}Q37 ${y - 22} 75 ${y}T150 ${y}T225 ${y}T300 ${y}V${y + 16}Q262 ${y - 6} 225 ${y + 16}T150 ${y + 16}T75 ${y + 16}T0 ${y + 16}Z" fill="${c[1]}"/>`).join("") }
  };
  // ---------------------------------------------------------- paletas [campo, segunda, símbolo, contorno]
  const PALETAS = [
    ["#20314D", "#C6A354", "#F5EBD8", "#121A2A"], ["#7A1F1F", "#1C1C1C", "#F2D16B", "#2A0A0A"], ["#1F4D2E", "#E9DFC4", "#F5EBD8", "#0E2416"],
    ["#2B2B2B", "#8A1C1C", "#E8E2D0", "#0F0F0F"], ["#E9DFC4", "#2F5D8C", "#1F2D44", "#F8F3E6"], ["#5B2A6E", "#E0B84A", "#F7EEDC", "#2A1236"],
    ["#C2551F", "#3A2416", "#FFF1D6", "#3A1A08"], ["#2F5D8C", "#F2F2F2", "#F2D16B", "#16304A"], ["#3B4A2A", "#B88A3A", "#EADBB4", "#1D2414"],
    ["#F2E6C8", "#7A1F1F", "#7A1F1F", "#FFF8E8"], ["#14363F", "#4FA3A5", "#E6F4F1", "#0A1C21"], ["#8C6A3E", "#3D2A18", "#F5E6C4", "#3D2A18"],
    ["#1B1B2F", "#5E5BA8", "#F2C14E", "#0C0C18"], ["#A63D40", "#E9C46A", "#FFFFFF", "#4A1416"], ["#2E4057", "#D1495B", "#EDF2F4", "#141D29"], ["#4E3B2B", "#9C2C2C", "#E3C16F", "#221811"]
  ];
  // ---------------------------------------------------------- símbolos (100×100; f = preenchido, s = traço [d, largura])
  const estrela = (n, R, rr, cx = 50, cy = 52) => "M" + Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? rr : R; return (cx + Math.cos(a) * q).toFixed(1) + " " + (cy + Math.sin(a) * q).toFixed(1); }).join("L") + "Z";
  const SIMBOLOS = {
    coracao: { nome: "Coração", f: ["M50 90C20 68 6 50 6 33C6 18 17 8 30 8C40 8 47 14 50 22C53 14 60 8 70 8C83 8 94 18 94 33C94 50 80 68 50 90Z"] },
    estrela: { nome: "Estrela", f: [estrela(5, 46, 19)] },
    lua: { nome: "Lua", f: ["M66 8A44 44 0 1 0 66 92A50 50 0 0 1 66 8Z"] },
    sol: { nome: "Sol", f: ["M50 28A22 22 0 1 1 49.9 28Z", estrela(12, 46, 30)], vazado: true },
    arvore: { nome: "Árvore", f: ["M50 4L74 34H62L82 58H66L88 82H12L34 58H18L38 34H26Z", "M44 82H56V96H44Z"] },
    montanha: { nome: "Montanhas", f: ["M2 88L34 28L48 50L64 18L98 88Z"], s: [["M26 44L34 30L42 44M56 34L64 20L72 36", 4]] },
    torre: { nome: "Torre", f: ["M24 20H32V28H40V20H48V28H52V20H60V28H68V20H76V40H70V92H30V40H24Z M44 92V72Q50 64 56 72V92Z M46 46H54V58H46Z"], par: true },
    coroa: { nome: "Coroa", f: ["M10 74L14 26L32 50L50 16L68 50L86 26L90 74Z", "M10 78H90V90H10Z"] },
    espada: { nome: "Espada", f: ["M46 4H54V66H46Z", "M28 64H72V72H28Z", "M45 72H55V88H45Z", "M42 86H58V96H42Z", "M46 4L50 -2L54 4Z"] },
    machado: { nome: "Machado", f: ["M40 4H50V96H40Z", "M50 12C62 10 76 14 86 24C92 34 92 48 88 60C82 62 74 60 68 54C62 48 56 44 50 42Z", "M40 18L32 14L32 24L40 26Z"] },
    martelo: { nome: "Martelo", f: ["M14 14H86V44H14Z", "M44 44H56V86H44Z", "M40 84H60V96H40Z"], s: [["M22 29H78", 3]] },
    escudo: { nome: "Escudo", f: ["M14 8H86V44Q86 80 50 96Q14 80 14 44Z M24 18V44Q24 72 50 85Q76 72 76 44V18Z", "M44 18H56V85H44Z", "M24 38H76V50H24Z"], par: true },
    lobo: { nome: "Lobo", f: ["M14 92L22 66L12 54L20 44L26 16L38 34L46 10L54 32L70 36L86 46L96 58L88 62L74 60L68 64L74 76L60 72L52 82L44 92Z M58 44L66 46L62 49Z"], par: true },
    corvo: { nome: "Corvo", f: ["M18 72L4 88L28 78L40 78C50 82 60 80 68 72L74 62C78 56 80 50 82 44L96 42L82 37C80 29 74 25 66 27C58 29 54 37 50 43C40 48 28 58 18 72Z M70 33A2.6 2.6 0 1 0 70.1 33Z", "M48 78L46 92H50L52 79Z", "M58 77L58 92H62L62 76Z"], par: true },
    javali: { nome: "Javali", f: ["M6 66C6 50 18 40 38 38L44 28L50 36C58 30 68 30 76 36L88 42L97 54L91 58L84 56L82 64H74L72 78H64L62 66H40L38 78H30L28 66C18 66 10 70 6 66Z M82 50L90 46L84 52Z", "M26 38L30 30L34 37L38 28L42 36Z"], par: true },
    cervo: { nome: "Cervo", f: ["M38 44C38 36 44 32 50 32C56 32 62 36 62 44L58 70L50 82L42 70Z", "M30 40L40 46L36 50Z", "M70 40L60 46L64 50Z"], s: [["M42 34L34 20L24 14M34 20L36 8M30 18L20 22M58 34L66 20L76 14M66 20L64 8M70 18L80 22", 5]] },
    drakkar: { nome: "Drakkar", f: ["M4 64H96Q90 84 70 86H30Q10 84 4 64Z", "M48 14H52V64H48Z", "M52 16Q80 28 52 56Z", "M88 64L96 40L100 46L94 64Z"], s: [["M14 72H86", 3]] },
    chama: { nome: "Chama", f: ["M50 96C26 96 14 80 16 62C18 46 30 40 32 26C42 34 44 44 42 52C50 44 52 28 48 6C66 18 84 40 84 62C84 82 72 96 50 96Z M50 92C40 92 34 84 36 74C38 66 46 62 46 54C56 62 64 70 62 80C61 88 56 92 50 92Z"], par: true },
    onda: { nome: "Onda", f: ["M4 70C14 40 40 20 66 24C84 27 94 40 92 52C90 62 80 66 72 62C80 56 78 44 68 42C52 40 40 56 38 70C50 66 60 72 60 80H4Z"] },
    ferradura: { nome: "Ferradura", f: ["M18 14H36V50C36 64 42 74 50 74C58 74 64 64 64 50V14H82V50C82 74 68 92 50 92C32 92 18 74 18 50Z M24 24A3 3 0 1 0 24.1 24Z M24 40A3 3 0 1 0 24.1 40Z M76 24A3 3 0 1 0 76.1 24Z M76 40A3 3 0 1 0 76.1 40Z"], par: true },
    runa: { nome: "Runa", s: [["M50 8L80 38L50 68L20 38Z M50 68L28 94M50 68L72 94", 10]] }
  };
  const LISTAS = { recortes: Object.keys(RECORTES), padroes: Object.keys(PADROES), simbolos: Object.keys(SIMBOLOS) };
  // ---------------------------------------------------------- desenho
  function simboloSVG(tipo, cor, contorno, x, y, escala, espelhar, larg = 1) {
    const S = SIMBOLOS[tipo]; if (!S) return "";
    const tam = escala * H * larg, px = x * W - tam / 2, py = y * H - tam / 2, k = tam / 100;
    const tr = `translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(${k.toFixed(4)})` + (espelhar ? " translate(100 0) scale(-1 1)" : "");
    const fr = S.par ? ' fill-rule="evenodd"' : "";
    const corpo = (S.f || []).map(d => `<path d="${d}"${fr}/>`).join("") + (S.s || []).map(([d, w]) => `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
    // contorno: uma cópia grossa atrás, na cor de contorno (mantém o símbolo legível em qualquer padrão)
    const borda = (S.f || []).map(d => `<path d="${d}"${fr}/>`).join("") + (S.s || []).map(([d, w]) => `<path d="${d}" fill="none" stroke="${contorno}" stroke-width="${w + 8}" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
    return `<g transform="${tr}"><g fill="${contorno}" stroke="${contorno}" stroke-width="7" stroke-linejoin="round" opacity=".9">${borda}</g><g fill="${cor}">${corpo}</g></g>`;
  }
  function svg(rc, opts = {}) {
    rc = normalizar(rc);
    const R = RECORTES[rc.recorte], P = PALETAS[rc.paleta % PALETAS.length], id = "bq" + (++seq);
    const campo = PADROES[rc.padrao].f(P);
    const simbs = simboloSVG(rc.simbolo, P[2], P[3], rc.x, rc.y, rc.escala, rc.espelhar, R.larg || 1) +
      (rc.pequenos || []).map(s => simboloSVG(s.tipo, P[2], P[3], s.x, s.y, s.escala, false, R.larg || 1)).join("");
    const w = opts.largura || W, h = opts.altura || H;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="-6 -6 ${W + 12} ${H + 12}"><defs><clipPath id="${id}"><path d="${R.d}"/></clipPath>` +
      `<linearGradient id="${id}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>` +
      `<g clip-path="url(#${id})">${campo}${simbs}<rect width="${W}" height="${H}" fill="url(#${id}l)"/></g>` +
      `<path d="${R.d}" fill="none" stroke="#1a120a" stroke-width="5" stroke-linejoin="round"/></svg>`;
  }
  let seq = 0;
  // ---------------------------------------------------------- receitas
  function normalizar(rc) {
    const o = Object.assign({ recorte: "retangular", padrao: "solido", paleta: 0, simbolo: "estrela", x: .5, y: .5, escala: .5, espelhar: false, pequenos: [] }, rc || {});
    if (!RECORTES[o.recorte]) o.recorte = "retangular"; if (!PADROES[o.padrao]) o.padrao = "solido"; if (!SIMBOLOS[o.simbolo]) o.simbolo = "estrela";
    o.paleta = ((o.paleta | 0) % PALETAS.length + PALETAS.length) % PALETAS.length;
    o.x = Math.min(.9, Math.max(.1, +o.x || .5)); o.y = Math.min(.9, Math.max(.1, +o.y || .5)); o.escala = Math.min(.85, Math.max(.15, +o.escala || .5));
    o.pequenos = (o.pequenos || []).filter(s => SIMBOLOS[s.tipo]).slice(0, 2);
    return o;
  }
  // posição "boa" do símbolo principal para cada recorte (centro visual da bandeira)
  function centro(recorte) { const R = RECORTES[recorte] || {}; return [R.cx ?? .5, R.cy ?? .5]; }
  // sorteio com semente: a mesma semente dá sempre a mesma bandeira
  function sortear(semente = (Math.random() * 1e9) | 0) {
    let a = semente >>> 0; const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const pega = l => l[Math.floor(rnd() * l.length)];
    const recorte = pega(LISTAS.recortes), [cx, cy] = centro(recorte);
    const padrao = pega(LISTAS.padroes), simbolo = pega(LISTAS.simbolos);
    const pequenos = [];
    const nPeq = rnd() < .45 ? 0 : rnd() < .6 ? 1 : 2, tipoPeq = pega(["estrela", "estrela", "lua", "coracao", "sol"]);
    const lugares = [[cx - .27, cy - .26], [cx + .27, cy - .26], [cx - .27, cy + .27], [cx + .27, cy + .27]];
    for (let i = 0; i < nPeq; i++) { const [x, y] = lugares[i === 0 ? 0 : 1]; pequenos.push({ tipo: tipoPeq, x, y, escala: .16 }); }
    return normalizar({ semente, recorte, padrao, paleta: Math.floor(rnd() * PALETAS.length), simbolo, x: cx, y: cy, escala: .48 + rnd() * .14, espelhar: rnd() < .3, pequenos });
  }
  // ---------------------------------------------------------- imagem (cache) e mastro no mapa
  const cache = new Map();
  function imagem(rc) {
    if (typeof Image !== "function") return null;
    const k = JSON.stringify(normalizar(rc)); let e = cache.get(k);
    if (!e) { e = new Image(); e.decoding = "async"; e.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg(rc, { largura: 150, altura: 100 })); cache.set(k, e); if (cache.size > 40) cache.delete(cache.keys().next().value); }
    return e.complete && e.naturalWidth ? e : null;
  }
  // bandeira de cada aldeia (a sua; o Caldrogo e o Comandante têm as deles)
  const PADRAO_RIVAL = { recorte: "andorinha", padrao: "aspa", paleta: 3, simbolo: "javali", x: .4, y: .5, escala: .52, pequenos: [] };
  const PADRAO_COMANDANTE = { recorte: "estandarte", padrao: "borda", paleta: 7, simbolo: "torre", x: .5, y: .42, escala: .5, pequenos: [{ tipo: "estrela", x: .5, y: .1, escala: .13 }] };
  function daVila(v) {
    if (!v) return null;
    if (v.isGnomeFaction) return v.bandeira || PADRAO_COMANDANTE;
    if (v.team === "rival") return v.bandeira || PADRAO_RIVAL;
    if (!v.bandeira) { let salva = null; try { salva = JSON.parse(localStorage.getItem("aldeia-bandeira") || "null"); } catch (e) { /* sem armazenamento */ } v.bandeira = normalizar(salva || sortear(7)); }
    return v.bandeira;
  }
  // mastro com a bandeira tremulando, no canto direito do Centro
  function mastro(ctx, vila, hall, tempo) {
    if (!hall || hall.dead || typeof project !== "function") return;
    const img = imagem(daVila(vila)); if (!img) return;
    const [x, y] = project(hall.x + (hall.size || 4) + .45, hall.y + (hall.size || 4) * .35);
    const alto = 104, fw = 66, fh = 44, top = y - alto;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(x + 2, y + 1, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3b2715"; ctx.fillRect(x - 1.5, top - 4, 3, alto + 4); ctx.fillStyle = "#8a6a3e"; ctx.fillRect(x - 1.5, top - 4, 1.2, alto + 4);
    ctx.fillStyle = "#e0b84a"; ctx.beginPath(); ctx.arc(x, top - 5, 3.2, 0, Math.PI * 2); ctx.fill();
    // tecido tremulando: fatias verticais deslocadas por uma onda que corre do mastro para a ponta
    const N = 18, sw = img.naturalWidth / N;
    for (let i = 0; i < N; i++) {
      const u = i / N, onda = Math.sin(tempo * 4.2 - u * 7 + (hall.x || 0)) * 3.2 * u, luz = Math.cos(tempo * 4.2 - u * 7) * .1 * u;
      ctx.drawImage(img, i * sw, 0, sw + .6, img.naturalHeight, x + 1 + u * fw, top + onda, fw / N + .6, fh);
      if (luz) { ctx.fillStyle = luz > 0 ? `rgba(255,255,255,${luz})` : `rgba(0,0,0,${-luz})`; ctx.fillRect(x + 1 + u * fw, top + onda, fw / N + .6, fh); }
    }
    ctx.restore();
  }
  // PNG transparente (para baixar ou compartilhar)
  function png(rc, largura = 600) {
    return new Promise((ok, erro) => {
      const im = new Image(), h = Math.round(largura * 2 / 3);
      im.onload = () => { const c = document.createElement("canvas"); c.width = largura; c.height = h; c.getContext("2d").drawImage(im, 0, 0, largura, h); c.toBlob(b => b ? ok(b) : erro(new Error("sem PNG")), "image/png"); };
      im.onerror = erro; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg(rc, { largura, altura: h }));
    });
  }
  return { svg, imagem, sortear, normalizar, centro, daVila, mastro, png, RECORTES, PADROES, SIMBOLOS, PALETAS, LISTAS, PADRAO_RIVAL, PADRAO_COMANDANTE };
})();

// ================================================================ editor (painel)
const EditorBandeira = (() => {
  let painel = null, rc = null, aberto = false;
  const B = Bandeiras;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const POS = [["Centro", 0, 0], ["Esquerda", -.18, 0], ["Direita", .18, 0], ["Alto", 0, -.15], ["Baixo", 0, .15]];
  function montar() {
    if (painel || typeof document === "undefined" || !document.body || typeof innerWidth !== "number") return;
    const css = document.createElement("style"); css.textContent = CSS_BANDEIRA; (document.head || document.body).appendChild(css);
    painel = document.createElement("section"); painel.id = "editor-bandeira"; painel.hidden = true; painel.setAttribute("role", "dialog"); painel.setAttribute("aria-label", "Bandeira da vila");
    document.body.appendChild(painel);
    painel.addEventListener("click", e => { const b = e.target.closest("[data-eb]"); if (!b) return; e.stopPropagation(); acao(b.dataset.eb, b); });
    painel.addEventListener("input", e => { if (e.target.dataset.ebr === "escala") { rc.escala = +e.target.value / 100; desenhar(); } });
  }
  const gira = (lista, atual, passo) => lista[(lista.indexOf(atual) + passo + lista.length) % lista.length];
  function acao(a, el) {
    const [cmd, alvo, passo] = a.split(":"), p = +passo || 0;
    if (cmd === "fechar") return fechar();
    if (cmd === "sortear") { const [ox, oy] = [rc.x, rc.y]; rc = B.sortear(); tocar("click"); return render(); }
    if (cmd === "girar") {
      if (alvo === "recorte") { rc.recorte = gira(B.LISTAS.recortes, rc.recorte, p); [rc.x, rc.y] = B.centro(rc.recorte); }
      if (alvo === "padrao") rc.padrao = gira(B.LISTAS.padroes, rc.padrao, p);
      if (alvo === "simbolo") rc.simbolo = gira(B.LISTAS.simbolos, rc.simbolo, p);
      if (alvo === "paleta") rc.paleta = (rc.paleta + p + B.PALETAS.length) % B.PALETAS.length;
      if (alvo === "pequeno") { const tipos = ["", ...B.LISTAS.simbolos]; const atual = rc.pequenos[0]?.tipo || ""; const novo = gira(tipos, atual, p); const [cx, cy] = B.centro(rc.recorte); rc.pequenos = novo ? [{ tipo: novo, x: cx - .27, y: cy - .26, escala: .16 }, ...(rc.pequenos.length > 1 ? [{ tipo: novo, x: cx + .27, y: cy - .26, escala: .16 }] : [])] : []; }
      tocar("click"); return render();
    }
    if (cmd === "dois") { if (!rc.pequenos.length) return; const [cx, cy] = B.centro(rc.recorte); rc.pequenos = rc.pequenos.length > 1 ? rc.pequenos.slice(0, 1) : [rc.pequenos[0], { ...rc.pequenos[0], x: cx + .27 }]; return render(); }
    if (cmd === "pos") { const [cx, cy] = B.centro(rc.recorte), q = POS[+alvo]; rc.x = cx + q[1]; rc.y = cy + q[2]; return render(); }
    if (cmd === "espelhar") { rc.espelhar = !rc.espelhar; return render(); }
    if (cmd === "salvar") {
      if (typeof village !== "undefined" && village) village.bandeira = B.normalizar(rc);
      try { localStorage.setItem("aldeia-bandeira", JSON.stringify(B.normalizar(rc))); } catch (e) { /* ok */ }
      globalThis.dispatchEvent?.(new Event("bandeira-atualizada"));
      tocar("complete"); if (typeof showToast === "function") showToast("Bandeira hasteada no Centro!"); return fechar();
    }
    if (cmd === "png") {
      B.png(rc).then(blob => { const u = URL.createObjectURL(blob), l = document.createElement("a"); l.href = u; l.download = "bandeira-aldeia.png"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }).catch(() => { if (typeof showToast === "function") showToast("Não foi possível gerar o PNG neste navegador."); });
    }
  }
  function tocar(k) { try { if (typeof sound !== "undefined") sound.ui(k); } catch (e) { /* sem som */ } }
  const linha = (alvo, titulo, valor) => `<div class="eb-linha"><span class="eb-rot">${titulo}</span><button type="button" class="eb-seta" data-eb="girar:${alvo}:-1" aria-label="${titulo} anterior">◀</button><b class="eb-val">${esc(valor)}</b><button type="button" class="eb-seta" data-eb="girar:${alvo}:1" aria-label="Próximo ${titulo}">▶</button></div>`;
  function desenhar() { const p = painel?.querySelector(".eb-previa"); if (p) p.innerHTML = B.svg(rc, { largura: 300, altura: 200 }); }
  function render() {
    if (!painel) return;
    rc = B.normalizar(rc);
    const pal = B.PALETAS[rc.paleta];
    painel.innerHTML = `<div class="eb-caixa">
      <header class="eb-cab"><h2>Bandeira da vila</h2><button type="button" class="icon-button" data-eb="fechar" aria-label="Fechar">✕</button></header>
      <div class="eb-previa"></div>
      <div class="eb-controles">
        ${linha("recorte", "Recorte", B.RECORTES[rc.recorte].nome)}
        ${linha("padrao", "Campo", B.PADROES[rc.padrao].nome)}
        <div class="eb-linha"><span class="eb-rot">Cores</span><button type="button" class="eb-seta" data-eb="girar:paleta:-1" aria-label="Cores anteriores">◀</button><b class="eb-val eb-cores">${pal.slice(0, 3).map(c => `<i style="background:${c}"></i>`).join("")}</b><button type="button" class="eb-seta" data-eb="girar:paleta:1" aria-label="Próximas cores">▶</button></div>
        ${linha("simbolo", "Símbolo", B.SIMBOLOS[rc.simbolo].nome)}
        <div class="eb-linha"><span class="eb-rot">Tamanho</span><input type="range" min="15" max="85" value="${Math.round(rc.escala * 100)}" data-ebr="escala" aria-label="Tamanho do símbolo"></div>
        <div class="eb-linha eb-pos"><span class="eb-rot">Posição</span>${POS.map((q, i) => `<button type="button" class="eb-chip" data-eb="pos:${i}">${q[0]}</button>`).join("")}<button type="button" class="eb-chip${rc.espelhar ? " on" : ""}" data-eb="espelhar">Espelhar</button></div>
        ${linha("pequeno", "Pequenos", rc.pequenos[0] ? B.SIMBOLOS[rc.pequenos[0].tipo].nome : "Nenhum")}
        ${rc.pequenos.length ? `<div class="eb-linha"><span class="eb-rot"></span><button type="button" class="eb-chip${rc.pequenos.length > 1 ? " on" : ""}" data-eb="dois">${rc.pequenos.length > 1 ? "Dois pequenos" : "Um pequeno"}</button></div>` : ""}
      </div>
      <footer class="eb-pe"><button type="button" class="eb-b eb-sortear" data-eb="sortear">🎲 Sortear</button><button type="button" class="eb-b" data-eb="png">Baixar PNG</button><button type="button" class="eb-b eb-ok" data-eb="salvar">Hastear bandeira</button></footer>
    </div>`;
    desenhar();
  }
  function abrir() {
    montar(); if (!painel) return;
    rc = B.normalizar(typeof village !== "undefined" ? B.daVila(village) : B.sortear());
    aberto = true; painel.hidden = false; render();
  }
  function fechar() { if (painel) painel.hidden = true; aberto = false; }
  return { abrir, fechar, get aberto() { return aberto; }, get receita() { return rc; } };
})();

const CSS_BANDEIRA = `
#editor-bandeira{position:fixed;inset:0;z-index:4500;display:grid;place-items:center;background:rgba(8,6,12,.62);padding:12px}
#editor-bandeira[hidden]{display:none}
.eb-caixa{width:min(440px,96vw);max-height:96vh;overflow:auto;background:linear-gradient(180deg,#2b241c,#1d1913);border:2px solid #6b5332;border-radius:6px;box-shadow:0 0 0 2px #120e09,0 14px 34px rgba(0,0,0,.55),inset 0 1px 0 #8a6d43;color:#efe4c8;font:15px/1.35 "Alegreya Sans",system-ui,sans-serif;padding:12px}
.eb-cab{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
.eb-cab h2{margin:0;font:20px "Tiny5",monospace;color:#ffd977;text-shadow:2px 2px 0 #3a2414}
.eb-previa{display:grid;place-items:center;background:repeating-conic-gradient(#3a3026 0 25%,#2f271f 0 50%) 0 0/20px 20px;border:1px solid #5a4630;border-radius:4px;padding:10px;margin-bottom:10px}
.eb-previa svg{width:100%;max-width:300px;height:auto;filter:drop-shadow(0 4px 4px rgba(0,0,0,.5))}
.eb-controles{display:grid;gap:7px}
.eb-linha{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.eb-rot{flex:0 0 74px;font-size:13px;color:#c9b98f}
.eb-val{flex:1;min-width:0;text-align:center;font:13px "Tiny5",monospace;color:#ffe9a8;padding:8px 4px;background:#1a1510;border:1px solid #4a3a26;border-radius:4px}
.eb-cores{display:flex;justify-content:center;gap:4px}.eb-cores i{width:22px;height:16px;border:1px solid #000;border-radius:2px}
.eb-seta,.eb-chip{min-width:40px;min-height:40px;font:16px system-ui;color:#2a1608;background:linear-gradient(180deg,#ffe08a,#e2a033);border:2px solid #2a1608;border-radius:4px;cursor:pointer}
.eb-chip{min-width:0;padding:0 9px;font:12px "Tiny5",monospace}.eb-chip.on{background:linear-gradient(180deg,#b7f07a,#5aa032)}
.eb-linha input[type=range]{flex:1;accent-color:#e2a033;min-height:36px}
.eb-pos .eb-chip{flex:1}
.eb-pe{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}
.eb-b{flex:1;min-height:44px;font:14px "Tiny5",monospace;color:#2a1608;background:linear-gradient(180deg,#e9dcc0,#b9a67e);border:2px solid #2a1608;border-radius:4px;cursor:pointer}
.eb-ok{background:linear-gradient(180deg,#ffe08a,#e2a033)}.eb-sortear{background:linear-gradient(180deg,#c9e6ff,#7fb0e0)}
.eb-seta:focus-visible,.eb-chip:focus-visible,.eb-b:focus-visible{outline:3px solid #fff;outline-offset:1px}
`;

"use strict";
// =========================================================
// Aldeia CC — V112/V113: JORNADA · Capítulo 1 "O Preço Além das Montanhas"
// V113: é o JOGO PRINCIPAL — toda partida começa na névoa, com a velha; o Caldrogo chega depois.
// (index.html?modo=classico abre a partida antiga, direto contra o Caldrogo — para testes.)
// Ordem: névoa e rotina → o aldeão e a casa da velha (poções e o pedido) → o Caldrogo chega
// (a fortaleza aparece na névoa; daí em diante ele joga de verdade) → construir um Quartel →
// o pedido da velha: o marco de pedra, a passagem, o ferido e o sino.
// - Vila pequena, um soldado só; a Mão do Rei fica calada até o Caldrogo chegar.
// - NÉVOA BRANCA sobre tudo o que ainda não foi visto; abre em volta das suas unidades e do guia.
// - Motor de cenas: objetivo na tela com marcador no mapa, diálogos com retrato (tocar para
//   avançar, escolhas), jogo pausado durante a conversa.
// - Cena 1: um aldeão volta da floresta e fala da casa entre as árvores; você o acompanha.
// - Cena 2: a senhora vende duas poções (cura e fúria) e pede um serviço.
// - Cena 3: o aldeão guia pela passagem; sinais de um povo pequeno; um morador ferido
//   (usar a poção ou guardar); o sino toca ao longe.
// - V117: o sino leva diretamente ao povoado (V142: vila do Comandante), resgate, escolta e abrigo (Etapa 2).
// =========================================================
const JORNADA = {
  retratos: ["governante", "conselheiro", "soldado", "aldeao", "senhora", "morador", "voss", "comandante", "artesao", "neta", "bruxa", "fada"],
  nomes: { governante: "Você", conselheiro: "Conselheiro", soldado: "Soldado", aldeao: "Aldeão", senhora: "Senhora", morador: "Mensageiro ferido", voss: "Caldrogo", comandante: "Comandante", artesao: "Artesão", neta: "Neta da senhora", bruxa: "Bruxa do sino", fada: "Fada" },
  preco: { ouro: 60 }, espera: 40
};

// ---------------------------------------------------------------- névoa
class NevoaJornada {
  constructor() { this.a = new Uint8Array(SIZE * SIZE).fill(255); this.dirty = true; this.canvas = null; this.clock = 0; }
  revelar(cx, cy, r) {
    const a = this.a, R = r + 1.6;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(SIZE - 1, Math.ceil(cy + R)); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(SIZE - 1, Math.ceil(cx + R)); x++) {
        const d = Math.hypot(x + .5 - cx, y + .5 - cy), i = indexOfTile(x, y);
        const t = d <= r - 1.6 ? 0 : d >= R ? 255 : Math.round(255 * (d - (r - 1.6)) / 3.2);
        if (t < a[i]) { a[i] = t; this.dirty = true; }
      }
  }
  vista(x, y) { return inside(Math.floor(x), Math.floor(y)) && this.a[indexOfTile(Math.floor(x), Math.floor(y))] < 140; }
  desenhar(ctx) {
    if (typeof document === "undefined") return;
    if (!this.canvas) {
      // A margem une a máscara explorável à névoa opaca que cobre todo o exterior.
      this.margem = 18;
      const n = SIZE + this.margem * 2;
      this.canvas = document.createElement("canvas"); this.canvas.width = n; this.canvas.height = n;
      this.ctx = this.canvas.getContext("2d"); this.img = this.ctx.createImageData(n, n);
      this.borda = new Float32Array(n * n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const wx = x + .5 - this.margem, wy = y + .5 - this.margem;
        const distancia = Math.hypot(Math.max(0, -wx, wx - SIZE), Math.max(0, -wy, wy - SIZE));
        // Ondulações fixas e cantos arredondados, sem cintilar nem recalcular por quadro.
        const largura = 10 + 1.8 * Math.sin(wx * .19 + wy * .11) + 1.2 * Math.sin(wy * .31 - wx * .13);
        const t = Math.max(0, Math.min(1, (distancia - 1.5) / largura));
        this.borda[y * n + x] = t * t * (3 - 2 * t);
      }
    }
    if (this.dirty) {
      const d = this.img.data, a = this.a;
      const n = this.canvas.width, p = this.margem;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = y * n + x, k = i * 4;
        const sx = Math.max(0, Math.min(SIZE - 1, x - p)), sy = Math.max(0, Math.min(SIZE - 1, y - p));
        d[k] = 232; d[k + 1] = 236; d[k + 2] = 238;
        const alpha = a[indexOfTile(sx, sy)] * .95;
        d[k + 3] = Math.round(alpha + (255 - alpha) * this.borda[i]);
      }
      this.ctx.putImageData(this.img, 0, 0); this.dirty = false;
    }
    // a máscara (1 pixel por tile) vira o losango do mapa com uma única transformação
    ctx.save(); ctx.imageSmoothingEnabled = true;
    ctx.transform(TILE_X, TILE_Y, -TILE_X, TILE_Y, 0, 0);
    // Preenche até o fim da tela em qualquer zoom/posição, sem criar uma textura gigante.
    // O recorte coincide com a máscara, cuja periferia já é totalmente opaca.
    const m = ctx.getTransform(), p = this.margem, n = this.canvas.width;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "rgb(232,236,238)";
    ctx.beginPath(); ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const ponto = (x, y, primeiro) => {
      const px = m.a * x + m.c * y + m.e, py = m.b * x + m.d * y + m.f;
      if (primeiro) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    };
    // V135: o recorte entra 1 pixel na máscara (opaca na beirada): sem a emenda fina entre as duas partes
    ponto(1 - p, 1 - p, true); ponto(n - p - 1, 1 - p); ponto(n - p - 1, n - p - 1); ponto(1 - p, n - p - 1);
    ctx.closePath(); ctx.fill("evenodd"); ctx.restore();
    ctx.drawImage(this.canvas, -p, -p);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- personagens e cenário
let jornadaIds = 9000;
class NpcJornada {
  constructor(J, tipo, x, y) {
    this.J = J; this.tipo = tipo; this.x = x; this.y = y; this.rota = []; this.vel = 1.35; this.esperando = false; this.hidden = false;
    this.fake = { id: jornadaIds++, x, y, route: [], state: "npc", task: null, target: null, cargo: 0, cargoType: null, team: "jogador" };
    this.face = 1; this.balao = null;
  }
  irPara(tx, ty) {
    const v = this.J.v, alvo = v.blocked(Math.floor(tx), Math.floor(ty)) ? v.around(Math.floor(tx), Math.floor(ty)) : [[Math.floor(tx), Math.floor(ty)]];
    const r = v.path(Math.floor(this.x), Math.floor(this.y), alvo);
    this.rota = r ? r.slice(1) : [[tx, ty]];
  }
  get chegou() { return !this.rota.length; }
  passo(dt, lider) {
    this.esperando = false;
    if (!this.rota.length) return;
    if (lider) {                                   // guia: espera o grupo
      const perto = this.J.grupoPerto(this.x, this.y, 8);
      if (!perto) {
        this.esperando = true; this.fake.route = [];
        // V148: chama em rodadas — 3 vezes na primeira; não resolveu, espera um tempo
        // (cerca de 1 min e 15 s) e na rodada seguinte chama mais vezes (5).
        const R = this.rodada || (this.rodada = { n: 0, feitas: 0 }), t = this.J.v.time;
        if (!this.J.dialogo && t >= (this.proximaChamada || 0)) {
          this.chamada = this.chamada === "Por aqui!" ? "Por aqui, senhor!" : "Por aqui!";
          this.J.ui?.chamar?.(this.chamada); R.feitas++;
          const limite = R.n === 0 ? NpcJornada.CHAMADAS[0] : NpcJornada.CHAMADAS[1];
          if (R.feitas >= limite) { R.n++; R.feitas = 0; this.proximaChamada = t + NpcJornada.PAUSA; }
          else this.proximaChamada = t + NpcJornada.ENTRE;
        }
        return;
      }
      this.rodada = null; // o grupo alcançou: a próxima espera começa do zero
    }
    let rest = this.vel * dt;
    while (rest > 0 && this.rota.length) {
      const [px, py] = this.rota[0], dx = px - this.x, dy = py - this.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx - dy) > .05) this.face = dx - dy > 0 ? 1 : -1;
      if (d <= rest) { this.x = px; this.y = py; this.rota.shift(); rest -= d; } else { this.x += dx / d * rest; this.y += dy / d * rest; rest = 0; }
    }
  }
  draw(ctx) {
    const f = this.fake; f.x = this.x; f.y = this.y; f.route = this.esperando ? [] : this.rota;
    if (!this.J.nevoa.vista(this.x, this.y)) return null;
    const [x, y] = project(this.x, this.y);
    if (this.tipo === "aldeao") drawWorker(ctx, f, this.J.v.time, false);
    else if (typeof PersonagensV125 !== "undefined" && PersonagensV125.draw(ctx,this.tipo,x,y,f.route.length ? Math.floor(this.J.v.time*6)%4 : 0,this.face||1)) {
      // Sprite PNG carregado; balões e área de seleção continuam abaixo.
    }
    else if (typeof workerSprite === "function" && typeof document !== "undefined") {
      const coat = this.tipo === "senhora" ? "#4a3d5e" : "#6e6a52", hat = this.tipo === "senhora" ? "#8a8a92" : "#3a2a1a";
      ctx.fillStyle = "#0a0f0770"; ctx.fillRect(x - 5, y - 1, 12, 3);
      const s = workerSprite(coat, hat, "idle", 0, "", "", this.face);
      ctx.drawImage(s.canvas, x - s.ox, y - s.oy, s.w, s.h);
      if (this.tipo === "morador") { ctx.fillStyle = "#c43a3a"; ctx.fillRect(x - 3, y - 14, 3, 2); ctx.fillRect(x + 1, y - 9, 2, 2); }
    }
    const texto = this.esperando ? (this.chamada || "Por aqui!") : this.balao;
    if (texto) {
      ctx.save(); ctx.font = "700 11px 'Alegreya Sans', system-ui"; ctx.textAlign = "center";
      const w = ctx.measureText(texto).width + 10;
      ctx.fillStyle = "#f5ecd2"; ctx.strokeStyle = "#3a2a1a"; ctx.lineWidth = 1;
      ctx.fillRect(x - w / 2, y - 52, w, 15); ctx.strokeRect(x - w / 2 + .5, y - 51.5, w - 1, 14);
      ctx.fillStyle = "#3a2a1a"; ctx.fillText(texto, x, y - 41); ctx.restore();
    }
    return [[x - 10, y + 4], [x - 10, y - 34], [x + 10, y - 34], [x + 10, y + 4]];
  }
}
NpcJornada.CHAMADAS = [3, 5]; // V148: chamadas na 1ª rodada e nas seguintes
NpcJornada.ENTRE = 16;       // segundos entre uma chamada e outra
NpcJornada.PAUSA = 75;       // espera depois de uma rodada sem resposta
// pequenos sinais de um povo baixinho (desenhados no chão, à vista só quando a névoa abre)
function propJornada(J, tipo, x, y) {
  return { x, y, depth: x + y, hidden: false, draw(ctx) {
    if (!J.nevoa.vista(x, y)) return null;
    const [u0, v0] = project(x, y), u = 0, v = 0;
    ctx.save(); ctx.translate(u0, v0); ctx.scale(1.6, 1.6);   // um pouco maiores, para chamar a atenção
    if (tipo === "cerca") {
      for (const k of [-14, -2, 10]) { line(ctx, [[u + k, v + k * .5], [u + k, v + k * .5 - 13]], "#6b4a2b", 3); }
      line(ctx, [[u - 14, v - 15], [u - 2, v - 9]], "#8a6340", 3);                  // ripa ainda presa
      line(ctx, [[u + 2, v + 6], [u + 18, v + 4]], "#8a6340", 3);                    // ripa caída
      line(ctx, [[u + 10, v + 5], [u + 12, v - 8]], "#5a3c24", 3);                   // poste tombado
    } else if (tipo === "ferramentas") {
      line(ctx, [[u - 8, v], [u - 2, v - 6]], "#6b4a2b", 2); polygon(ctx, [[u - 4, v - 8], [u, v - 7], [u - 2, v - 4]], "#9aa1a8", "#2a2a2a", 1); // martelinho
      line(ctx, [[u + 2, v + 2], [u + 10, v - 1]], "#c8ccd0", 2); line(ctx, [[u + 10, v - 1], [u + 12, v - 3]], "#6b4a2b", 3);              // serrinha
      oval(ctx, u + 4, v - 6, 2.5, 1.6, "#d9b27a", "#5e4126", 1);                     // carretel
    } else if (tipo === "carrinho") {
      polygon(ctx, [[u - 14, v - 6], [u + 8, v - 12], [u + 12, v - 4], [u - 10, v + 2]], "#8a6340", "#3a2814", 1.5);
      line(ctx, [[u - 12, v - 3], [u + 10, v - 8]], "#6b4a2b", 1);
      oval(ctx, u + 10, v - 1, 5, 5, "#5e4128", "#2a1d14", 1.5); oval(ctx, u + 10, v - 1, 1.5, 1.5, "#2a1d14");
      line(ctx, [[u - 14, v - 6], [u - 24, v - 2]], "#5e4128", 2);
      for (const [dx, dy] of [[-4, -8], [2, -10], [-8, -6]]) oval(ctx, u + dx, v + dy, 2.5, 2, "#a39a86", "#4e4a44", 1);
    } else if (tipo === "marco") {
      polygon(ctx, [[u - 6, v], [u - 5, v - 16], [u + 1, v - 20], [u + 6, v - 15], [u + 6, v]], "#8f8574", "#3a362f", 1.5);
      line(ctx, [[u - 2, v - 13], [u + 3, v - 8]], "#5a554b", 1); line(ctx, [[u + 3, v - 13], [u - 2, v - 8]], "#5a554b", 1);
    }
    ctx.restore();
    return null;
  } };
}

// ---------------------------------------------------------------- a Jornada
function criarJornada(v, opts = {}) {
  const J = { v, nevoa: new NevoaJornada(), npcs: {}, cena: null, passo: 0, fila: [], dialogo: null, objetivo: null, alvo: null, fim: false, log: [],
    etapaMax: opts.etapaMax || 3, gnomosDesbloqueados: GnomosJornada.liberados(), auto: Boolean(opts.auto), escolhaAuto: opts.escolhaAuto || ((opcoes) => 0), ui: opts.ui || null, t0: v.time };
  v.jornada = J;
  v.decos = v.decos || [];
  // ---- o mapa da partida é o mesmo da clássica (você num canto, o Caldrogo no outro): o startRival
  // monta as duas bases agora; o Caldrogo fica "dormindo" (fora do jogo) até a hora da história
  if (!v.rival && typeof v.startRival === "function") {
    v.startRival();
    J.vossDormindo = { rival: v.rival, ai: v.ai };
    v.rival = undefined; v.ai = undefined; v.opponent = undefined;
  }
  // ---- vila da história: um soldado, Mão do Rei calada
  if (typeof MAO_DO_REI !== "undefined") MAO_DO_REI.intro = false;
  v.kingsHand = { busy: () => true, acc: 0, observe: () => null, voice: () => ({}) };
  const H = [v.hall.x + 2, v.hall.y + 2], saida = v.around(v.hall.x, v.hall.y, HALL_SIZE);
  const front = saida.slice().sort((a, b) => (b[0] + b[1]) - (a[0] + a[1]))[0];
  const sold = v.makeUnit("espadachim", "jogador", front[0] + .5, front[1] + .5);
  const squad = { id: (v.squads.length ? v.squads[v.squads.length - 1].id + 1 : 1), key: "espadachins", name: "Soldado da vila", members: [sold] };
  sold.squad = squad; v.squads.push(squad); J.soldado = sold;
  J.nevoa.revelar(H[0], H[1], 14);

  // ---- lugares da história: casa na floresta e a passagem
  J.lugares = planejar(v, H, saida);
  if (!J.lugares) { J.erro = "mapa sem lugar para a história"; return J; }
  const L = J.lugares;
  v.occupy(L.casaObj);                                     // a casa bloqueia o caminho como um prédio
  v.decos.push({ x: L.casa[0] + 1, y: L.casa[1] + 1, depth: L.casa[0] + L.casa[1] + 3, cover: true, area: [L.casa[0], L.casa[1], L.casa[0] + 2, L.casa[1] + 2],
    draw: ctx => J.nevoa.vista(L.casa[0] + 1, L.casa[1] + 1) && typeof drawSanctuary === "function" ? drawSanctuary(ctx, L.casaObj) : null });
  for (const [tipo, p] of L.props) v.decos.push(propJornada(J, tipo, p[0], p[1]));
  // lobos longe do caminho da história
  v.units = v.units.filter(u => u.team !== "fera" || L.rota.every(([x, y]) => Math.hypot(u.x - x, u.y - y) > 16));

  // ---------------- motor ----------------
  J.grupoPerto = (x, y, r) => {
    for (const u of v.units) if (u.team === "jogador" && !u.dead && Math.hypot(u.x - x, u.y - y) <= r) return true;
    if (!J.soldado || J.soldado.dead) for (const w of v.workers) if (Math.hypot(w.x - x, w.y - y) <= r) return true;  // sem soldado, um aldeão serve
    return false;
  };
  J.fontes = () => {
    const out = [[H[0], H[1], 14]];
    for (const u of v.units) if (u.team === "jogador" && !u.dead) out.push([u.x, u.y, 6]);
    for (const w of v.workers) out.push([w.x, w.y, 4]);
    for (const b of v.buildings) out.push([b.x + b.size / 2, b.y + b.size / 2, 5]);
    for (const n of Object.values(J.npcs)) if (!n.hidden && n.revela) out.push([n.x, n.y, n.revela]);
    return out;
  };
  J.objetivar = (texto, alvo) => { J.objetivo = texto; J.alvo = alvo || null; J.log.push("objetivo: " + texto); J.ui?.objetivo(texto); };
  J.falar = (falas, depois) => {                // falas: [quem, texto] ou {escolha: [{texto, se?, faz}]}
    J.dialogo = { falas: falas.slice(), i: 0, depois };
    J.ui?.pausar(true);
    J.mostrar();
  };
  J.mostrar = () => {
    const D = J.dialogo; if (!D) return;
    if (D.i >= D.falas.length) { J.dialogo = null; J.ui?.fechar(); J.ui?.pausar(false); if (D.depois) D.depois(); return; }
    const f = D.falas[D.i];
    if (f.escolha) {
      const opcoes = f.escolha.filter(o => !o.se || o.se());
      if (J.auto) { const k = J.escolhaAuto(opcoes.map(o => o.texto)); D.i++; J.log.push("escolha: " + opcoes[k].texto); opcoes[k].faz(D); J.mostrar(); return; }
      J.ui.escolha(f.quem || "governante", f.texto || "", opcoes.map(o => o.texto), k => { D.i++; J.log.push("escolha: " + opcoes[k].texto); opcoes[k].faz(D); J.mostrar(); });
      return;
    }
    J.log.push(f[0] + ": " + f[1]);
    if (J.auto) { D.i++; J.mostrar(); return; }
    J.ui.fala(f[0], f[1], () => { D.i++; J.mostrar(); });
  };
  // insere falas logo depois da atual (respostas das escolhas)
  J.inserir = (D, falas) => { D.falas.splice(D.i, 0, ...falas); };

  // ---------------- cenas ----------------
  const npc = (nome, tipo, x, y, revela = 0) => { const n = new NpcJornada(J, tipo, x, y); n.revela = revela; J.npcs[nome] = n; v.decos.push(n); return n; };
  const casaFrente = L.frente;
  const cenas = {
    // rotina da vila; depois de um tempo, o aldeão volta da floresta
    inicio: {
      entrar() { J.objetivar("Cuide da aldeia: colete recursos com os aldeões"); },
      tick() {
        if (v.time - J.t0 < JORNADA.espera) return;
        const p = L.ida[Math.min(L.ida.length - 1, 15)];
        const g = npc("guia", "aldeao", p[0], p[1]); g.irPara(front[0] + .5, front[1] + 1.5);
        J.ir("volta");
      }
    },
    volta: {
      entrar() { J.objetivar("Um aldeão volta da floresta", () => [J.npcs.guia.x, J.npcs.guia.y]); },
      tick() {
        J.nevoa.revelar(J.npcs.guia.x, J.npcs.guia.y, 3);
        if (!J.npcs.guia.chegou) return;
        J.falar([
          ["aldeao", "Senhor, encontrei uma casa depois das árvores velhas. Tem uma senhora morando lá."],
          ["conselheiro", "Naquela parte da mata? Nunca vi fumaça por aquelas bandas."],
          ["aldeao", "Pois tinha fogo aceso. E comida na mesa… para duas pessoas."],
          ["aldeao", "Ela perguntou pelo senhor. Disse que gostaria de conversar."],
          ["aldeao", "Quando ofereci trazer o recado, respondeu que já estava esperando por mim."]
        ], () => J.ir("acompanhar"));
      }
    },
    acompanhar: {
      entrar() {
        const g = J.npcs.guia; g.revela = 6; g.irPara(casaFrente[0] + .5, casaFrente[1] + .5);
        J.objetivar("Acompanhe o aldeão até a casa na floresta (toque no soldado e depois no chão)", () => [g.x, g.y]);
      },
      tick() {
        const g = J.npcs.guia;
        if (g.chegou && J.grupoPerto(casaFrente[0] + .5, casaFrente[1] + .5, 5)) {
          J.nevoa.revelar(L.casa[0] + 1, L.casa[1] + 1, 6);
          if (!J.npcs.senhora) npc("senhora", "senhora", casaFrente[0] + .5, casaFrente[1] + .2);
          J.ir("casa");
        }
      }
    },
    casa: {
      entrar() {
        J.objetivar("Converse com a senhora", () => [L.casa[0] + 1, L.casa[1] + 1]);
        const pagar = () => { if (!v.canPay(JORNADA.preco)) return false; v.pay(JORNADA.preco); const s = v.potionStock(); s.cura++; s.furia++; J.compradas = true; return true; };
        J.falar([
          ["senhora", "Seu homem olha mais para a sua vila do que para a floresta."],
          ["soldado", "É minha obrigação proteger quem ficou lá."],
          ["senhora", "Com um par de braços só, deve ser difícil."],
          ["senhora", "Esta fecha feridas. A outra dá força por algum tempo. Imagino que encontre serventia para ambas."],
          { quem: "governante", texto: "As duas poções custam " + JORNADA.preco.ouro + " de ouro.", escolha: [
            { texto: "De que são feitas?", se: () => !J.perguntou, faz: D => { J.perguntou = true; J.inserir(D, [
              ["governante", "De que são feitas?"], ["senhora", "Ervas, preparo… e um ingrediente que anda difícil de conseguir."], D.falas[D.i - 1]]); } },
            { texto: "Comprar as duas (" + JORNADA.preco.ouro + " de ouro)", faz: D => {
              if (pagar()) J.inserir(D, [
                ["senhora", "Agora, a outra parte."], ["governante", "Já recebeu o que pediu."],
                ["senhora", "Recebi pelas garrafas. Preciso também de um serviço."], ["conselheiro", "A senhora devia ter dito isso antes."],
                ["senhora", "Devia. Mas vocês teriam ido embora."],
                ["senhora", "Além da passagem fica a vila de um Comandante. Há dias ninguém traz notícias de lá."],
                ["senhora", "Descubram o que aconteceu. Depois decidimos se ainda me devem alguma coisa."],
                {quem:"governante",texto:"Aceitar o pedido da senhora?",escolha:[
                  {texto:"Aceitar o pedido",faz:()=>{J.aceitouPedido=true;}},
                  {texto:"Recusar o pedido",faz:()=>{J.aceitouPedido=false;}}
                ]},
                ["governante", "E por que isso interessa tanto à senhora?"], ["senhora", "…Porque tenho alguém lá."]]);
              else J.inserir(D, [["conselheiro", "Não temos ouro suficiente, senhor. Precisamos de " + JORNADA.preco.ouro + "."], ["senhora", "Volte quando tiver. Eu não vou a lugar nenhum."]]);
            } },
            { texto: "Ainda não", faz: D => J.inserir(D, [["senhora", "Volte quando quiser. Eu não vou a lugar nenhum."]]) }
          ] }
        ], () => J.ir(J.compradas ? "voltaVila" : "voltarCasa"));
      }
    },
    voltarCasa: {
      entrar() { J.objetivar("Volte à senhora com " + JORNADA.preco.ouro + " de ouro para comprar as poções", () => [L.casa[0] + 1, L.casa[1] + 1]); J.saiu = false; },
      tick() {
        const perto = J.grupoPerto(casaFrente[0] + .5, casaFrente[1] + .5, 5);
        if (!perto) J.saiu = true;
        if (J.saiu && perto) J.ir("casa");     // saiu e voltou: a senhora conversa de novo
      }
    },
    // ---- de volta à vila; o Caldrogo chega
    voltaVila: {
      entrar() { J.objetivar("Volte para a vila", () => [H[0], H[1]]); J.desde = v.time; },
      tick() { if (J.grupoPerto(H[0], H[1], 13) || v.time - J.desde > 45) J.ir("voss"); }
    },
    voss: {
      entrar() {
        J.chegaVoss();
        const rh = v.rival?.hall, onde = rh ? [rh.x + 2, rh.y + 2] : H;
        J.objetivar("Uma fortaleza apareceu além das colinas", () => onde);
        J.ui?.olhar(onde[0], onde[1]);
        J.falar([
          ["conselheiro", "Senhor! Os batedores viram fumaça além das colinas. E estandartes vermelhos."],
          ["soldado", "Uma fortaleza inteira. Ontem não havia nada lá."],
          ["voss", "Estas terras são minhas, até a última árvore da floresta."],
          ["voss", "Pague o que eu pedir, ou eu mesmo venho buscar."],
          ["governante", "Esta vila não é dele."],
          ["conselheiro", "Então vamos precisar de mais do que um soldado, senhor."]
        ], () => { J.ui?.olhar(H[0], H[1]); J.ir("quartel"); });
      }
    },
    quartel: {
      entrar() { J.objetivar("Prepare a vila contra Caldrogo: construa um Quartel e treine tropas"); },
      tick() { if (v.buildings.some(b => b.kind === "quartel" && b.done && !b.dead)) J.ir("pedido"); }
    },
    // ---- o pedido da velha: o aldeão espera no marco de pedra
    pedido: {
      entrar() {
        const m = L.props[0][1], g = J.npcs.guia; g.revela = 4; g.irPara(m[0] + .5, m[1] + .8);
        J.objetivar("A senhora pediu notícias da vila do Comandante, além da passagem: leve o soldado ao marco de pedra", () => m);
      },
      tick() { const m = L.props[0][1]; if (J.npcs.guia.chegou && J.grupoPerto(m[0], m[1], 5)) J.ir("marco"); }
    },
    marco: {
      entrar() {
        J.falar([
          ["aldeao", "Aquele marco de pedra… Meu pai passava por aqui."],
          ["aldeao", "Eu conheço o começo do caminho, senhor. Posso mostrar."]
        ], () => J.ir("passagem"));
      }
    },
    passagem: {
      entrar() {
        const g = J.npcs.guia; g.revela = 7; g.rota = L.passagem.slice();
        J.objetivar("Siga o aldeão pela passagem das montanhas", () => [g.x, g.y]);
      },
      tick() {
        const g = J.npcs.guia, [fx, fy] = L.ferido;
        if (!J.npcs.ferido && J.nevoa.vista(fx, fy)) npc("ferido", "morador", fx, fy);
        if (g.chegou && J.grupoPerto(fx, fy, 5)) J.ir("ferido");
      }
    },
    ferido: {
      entrar() {
        J.objetivar("Ajude o morador ferido", () => L.ferido);
        J.npcs.ferido.balao = null;
        J.falar([
          ["morador", "Não entrem pela estrada… Eles estão esperando na estrada."],
          ["morador", "O Comandante me mandou buscar ajuda. Tomaram a vila dele."],
          { quem: "governante", texto: "O homem está muito ferido.", escolha: [
            { texto: "Usar a poção de cura nele", se: () => v.potionStock().cura > 0, faz: D => { v.potionStock().cura--; J.curou = true; J.inserir(D, [
              ["morador", "…Onde conseguiram isso?"], ["governante", "Com uma senhora, na floresta."]]); } },
            { texto: "Guardar a poção", faz: D => { J.curou = false; J.inserir(D, [
              ["soldado", "Apoie-se em mim. Vamos tirar você da estrada."], ["aldeao", "Eu volto para a vila e aviso que precisamos de abrigo."]]); } }
          ] }
        ], () => { J.sino(); J.falar([["morador", "Esse sino… Agora sabem que vocês chegaram."]], () => J.ir("fimEtapa")); });
      }
    },
    fimEtapa: {
      entrar() {
        J.etapa1Concluida = true;
        if (opts.etapaMax !== 1) { J.ir("povoado"); return; }
        J.fim = true;
        J.objetivar("Etapa 1 concluída.");
        try { localStorage.setItem("aldeia-jornada-cap1", "etapa1"); } catch (e) { /* ok */ }
        J.ui?.fimEtapa();
      }
    }
  };
  Object.assign(cenas, criarCenasEtapa2(J), criarCenasEtapa3(J));
  J.ir = id => { J.cena = id; J.log.push("cena: " + id); const c = cenas[id]; if (c.entrar) c.entrar(); };
  J.atualizar = dt => {
    if (J.dialogo) return;
    J.nevoa.clock -= dt;
    if (J.nevoa.clock <= 0) { J.nevoa.clock = .25; for (const [x, y, r] of J.fontes()) J.nevoa.revelar(x, y, r); }
    for (const n of Object.values(J.npcs)) if (!J.npcGerenciado?.(n) && !n.hidden) n.passo(dt, n === J.npcs.guia && (J.cena === "acompanhar" || J.cena === "passagem"));
    const c = cenas[J.cena]; if (c && c.tick) c.tick(dt);
  };
  // o Caldrogo começa a jogar agora; a fortaleza aparece na névoa e a Mão do Rei volta a aconselhar
  J.chegaVoss = () => {
    const d = J.vossDormindo;
    if (d && !v.rival) { v.rival = d.rival; v.ai = d.ai; v.opponent = d.rival; J.vossDormindo = null; }
    const rh = v.rival?.hall; if (rh) J.nevoa.revelar(rh.x + 2, rh.y + 2, 9);
    delete v.kingsHand; J.vossEm = v.time; J.log.push("voss chegou");
  };
  J.sino = () => {
    J.log.push("sino");
    try {
      const ctx = typeof sound !== "undefined" ? sound.ctx : null; if (!ctx || sound.settings?.muted) return;
      for (let k = 0; k < 3; k++) for (const f of [523, 784, 1046]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + k * .9;
        o.type = "sine"; o.frequency.value = f * .98; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(f === 523 ? .08 : .04, t + .01);
        g.gain.exponentialRampToValueAtTime(.0001, t + 2.4); o.connect(g); g.connect(sound.bus?.sfx || ctx.destination); o.start(t); o.stop(t + 2.5);
      }
    } catch (e) { /* som é extra */ }
  };
  J.ir("inicio");
  return J;
}

// escolhe a casa (na borda de uma mata, longe o bastante para estar na névoa) e a passagem
function planejar(v, H, saida) {
  const water = v.water?.wet, landAt = (x, y) => inside(x, y) && !(water && water[indexOfTile(x, y)]);
  const trees = (x, y, r) => { let n = 0; for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) { const nd = inside(xx, yy) && v.nodes.get(indexOfTile(xx, yy)); if (nd && nd.type === "madeira") n++; } return n; };
  const cands = [];
  for (let k = 0; k < 24; k++) for (const dist of [22, 26, 30]) {
    const a = k / 24 * Math.PI * 2, hx = Math.round(H[0] + Math.cos(a) * dist), hy = Math.round(H[1] + Math.sin(a) * dist);
    if (hx < 8 || hy < 8 || hx > SIZE - 10 || hy > SIZE - 10) continue;
    let ok = true; for (let yy = hy - 1; yy <= hy + 3 && ok; yy++) for (let xx = hx - 1; xx <= hx + 2 && ok; xx++) if (!landAt(xx, yy) || v.occ?.has(indexOfTile(xx, yy))) ok = false;
    if (!ok) continue;
    const fx = Math.round(hx + Math.cos(a) * 22), fy = Math.round(hy + Math.sin(a) * 22);
    if (fx < 6 || fy < 6 || fx > SIZE - 7 || fy > SIZE - 7 || !landAt(fx, fy)) continue;
    cands.push({ a, hx, hy, fx, fy, score: trees(hx, hy, 5) });
  }
  cands.sort((p, q) => q.score - p.score);
  const cut = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x, y)) { const i = indexOfTile(x, y), nd = v.nodes.get(i); if (nd && nd.type === "madeira") v.nodes.delete(i); } };
  for (const c of cands.slice(0, 12)) {
    const frente = [c.hx + 1, c.hy + 2];
    if (!landAt(frente[0], frente[1]) || !landAt(c.fx, c.fy)) continue;
    // abre a clareira da casa e o lugar do ferido (sem mexer em nada se o caminho não existir)
    const keep = [];
    const save = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x, y)) { const i = indexOfTile(x, y), nd = v.nodes.get(i); if (nd && nd.type === "madeira") keep.push([i, nd]); } };
    save(c.hx - 1, c.hy - 1, c.hx + 2, c.hy + 3); save(c.fx - 1, c.fy - 1, c.fx + 1, c.fy + 1);
    cut(c.hx - 1, c.hy - 1, c.hx + 2, c.hy + 3); cut(c.fx - 1, c.fy - 1, c.fx + 1, c.fy + 1);
    const casaObj = { x: c.hx, y: c.hy, size: 2, kind: "santuario", done: true, progress: 1, hp: 1, maxHp: 1, team: "npc", npc: true };
    const ida = v.path(saida[0][0], saida[0][1], [frente]);
    v.occupy(casaObj);
    const pass = ida && v.path(frente[0], frente[1], [[c.fx, c.fy]]);
    v.occupy(casaObj, false);
    if (!ida || !pass || pass.length < 12) { for (const [i, nd] of keep) v.nodes.set(i, nd); continue; }
    const rota = ida.concat(pass);
    const at = f => pass[Math.min(pass.length - 1, Math.floor(pass.length * f))];
    const off = (p, d) => [p[0] + d, p[1] - d];
    return { casa: [c.hx, c.hy], casaObj, frente, ferido: [c.fx + .5, c.fy + .5], passagem: pass.slice(1), rota, ida,
      props: [["marco", off(at(.08), .8)], ["cerca", off(at(.4), 1.1)], ["ferramentas", off(at(.62), -1)], ["carrinho", off(at(.82), 1.2)]] };
  }
  return null;
}

// ---------------------------------------------------------------- interface (navegador)
function jornadaUI() {
  const css = document.createElement("style");
  css.textContent = `
  #jornada-objetivo{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 138px);z-index:40;max-width:min(92vw,520px);
    background:#2a1d14ee;color:#f5ecd2;border:2px solid #c9a46a;border-radius:6px;padding:6px 12px;font:600 13px 'Alegreya Sans',system-ui;text-align:center;box-shadow:0 2px 0 #0006;pointer-events:none}
  #jornada-objetivo b{color:#e9c44a;font-weight:800;margin-right:6px}
  #jornada-dialogo{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 14px);z-index:200;width:min(94vw,620px);
    display:flex;gap:10px;align-items:flex-start;background:#21170fee;border:3px solid #8a6340;border-radius:8px;padding:10px;color:#f5ecd2;box-shadow:0 4px 0 #0008;cursor:pointer}
  #jornada-dialogo[hidden]{display:none}
  #jornada-dialogo .retrato{flex:0 0 auto;width:72px;height:72px;image-rendering:pixelated;background-image:url(sprites/historia/retratos.png);background-size:${JORNADA.retratos.length * 72}px 72px;border:2px solid #c9a46a;border-radius:4px}
  #jornada-dialogo .corpo{flex:1;min-width:0}
  #jornada-dialogo .nome{font:800 14px 'Alegreya Sans',system-ui;color:#e9c44a;margin-bottom:2px}
  #jornada-dialogo .texto{font:500 15px/1.32 'Alegreya Sans',system-ui}
  #jornada-dialogo .dica{font:600 11px system-ui;color:#c9b48a;text-align:left;margin-top:4px}
  #jornada-dialogo .escolhas{display:flex;flex-direction:column;gap:6px;margin-top:8px}
  #jornada-dialogo .escolhas button{font:700 14px 'Alegreya Sans',system-ui;text-align:left;background:#5a3f28;color:#f5ecd2;border:2px solid #c9a46a;border-radius:5px;padding:7px 10px}
  #jornada-dialogo .escolhas button:active{background:#7a5332}
  #jornada-fim{position:fixed;inset:0;z-index:210;display:flex;align-items:center;justify-content:center;background:#0009}
  #jornada-fim div{background:#21170f;border:3px solid #c9a46a;border-radius:8px;padding:18px 22px;color:#f5ecd2;max-width:min(90vw,440px);text-align:center;font:500 15px/1.4 'Alegreya Sans',system-ui}
  #jornada-fim h2{margin:0 0 8px;color:#e9c44a;font-size:20px}
  #jornada-fim button{margin:12px 6px 0;font:700 14px 'Alegreya Sans',system-ui;background:#5a3f28;color:#f5ecd2;border:2px solid #c9a46a;border-radius:5px;padding:7px 12px}`;
  document.head.append(css);
  const obj = document.createElement("div"); obj.id = "jornada-objetivo"; obj.hidden = true; document.body.append(obj);
  const box = document.createElement("div"); box.id = "jornada-dialogo"; box.hidden = true; box.setAttribute("role", "dialog");
  box.innerHTML = '<div class="retrato" aria-hidden="true"></div><div class="corpo"><div class="nome"></div><div class="texto"></div><div class="escolhas"></div><div class="dica">toque para continuar ▸</div></div>';
  document.body.append(box);
  const el = s => box.querySelector(s);
  let avancar = null, pausouAqui = false;
  const retrato = quem => { el(".retrato").style.backgroundPosition = -(Math.max(0, JORNADA.retratos.indexOf(JORNADA.alias?.[quem] || quem)) * 72) + "px 0"; el(".nome").textContent = JORNADA.nomes[quem] || quem; };
  box.addEventListener("click", e => { if (e.target.closest("button")) return; if (avancar) { const f = avancar; avancar = null; f(); } });
  addEventListener("keydown", e => { if (!box.hidden && avancar && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); const f = avancar; avancar = null; f(); } }, true);
  box.addEventListener("pointerdown", e => e.stopPropagation());
  return {
    objetivo(t) { obj.hidden = !t; obj.innerHTML = t ? "<b>Objetivo</b>" + t.replace(/</g, "&lt;") : ""; },
    fala(quem, texto, next) { void JornadaVoice.say(quem, texto); box.hidden = false; retrato(quem); el(".texto").textContent = texto; el(".escolhas").innerHTML = ""; el(".dica").hidden = false; avancar = next; },
    escolha(quem, texto, opcoes, next) {
      void JornadaVoice.say(quem, texto);
      box.hidden = false; retrato(quem); el(".texto").textContent = texto; el(".dica").hidden = true; avancar = null;
      const c = el(".escolhas"); c.innerHTML = "";
      opcoes.forEach((t, k) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; b.onclick = () => { c.innerHTML = ""; next(k); }; c.append(b); });
    },
    chamar(texto) { if (!JornadaVoice.speaking && !KingsVoice.speaking) void JornadaVoice.say("aldeao", texto); },
    fechar() { JornadaVoice.stop(); box.hidden = true; avancar = null; },
    pausar(on) {
      if (on) { if (!paused) { paused = true; pausouAqui = true; } }
      else if (pausouAqui) { pausouAqui = false; paused = false; if (typeof gameClock !== "undefined") gameClock.reset(performance.now()); }
    },
    olhar(x, y) { if (typeof view !== "undefined") view.centerOn(x, y); },
    fimEtapa(etapa = 1) {
      const d = document.createElement("div"); d.id = "jornada-fim";
      d.innerHTML = typeof etapa === "object" ? '<div><h2>' + etapa.titulo + '</h2><p>' + etapa.texto + '</p><button type="button" data-a="ficar">Continuar</button></div>' : '<div><h2>Fim da Etapa ' + etapa + '</h2><p>' + (etapa === 3 ? 'Capítulo 1 concluído! A vila do Comandante agora fica ao lado da sua: ele coleta os ingredientes e vende no Centro dele. A Floresta das Fadas espera além da névoa.' : etapa === 2 ? 'O povo do Comandante está a salvo.' : 'A passagem foi descoberta.') + '</p><p>A vila continua: resista a Caldrogo.</p>'
        + '<button type="button" data-a="ficar">Continuar</button></div>';
      d.addEventListener("click", e => { if (e.target.closest("button")) d.remove(); });
      document.body.append(d);
    }
  };
}

// ---------------------------------------------------------------- ligação com o jogo
Ganchos.camada(Village.prototype, "update", "historia:jornada", base => function (dt) {
  const r = base.call(this, dt);
  if (this.jornada && !this.world) this.jornada.atualizar(dt);
  return r;
});
// névoa e marcador do objetivo, por cima do mundo
Ganchos.camada(globalThis, "drawParticles", "historia:nevoa", base => function (ctx, view) {
  base(ctx, view);
  const J = view?.village?.jornada; if (!J) return;
  J.nevoa.desenhar(ctx);
  const alvo = typeof J.alvo === "function" ? J.alvo() : J.alvo;
  if (alvo && !J.dialogo) {
    const [x, y] = project(alvo[0], alvo[1]), b = Math.sin(view.village.time * 4) * 3;
    ctx.save(); ctx.fillStyle = "#f08a24"; ctx.strokeStyle = "#3a2a1a"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - 46 + b); ctx.lineTo(x - 8, y - 60 + b); ctx.lineTo(x + 8, y - 60 + b); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
});
// a história é o jogo principal (a partida clássica só por ?modo=classico, para testes)
if (typeof document !== "undefined" && document.getElementById && typeof MODO_JORNADA !== "undefined") {
  if (MODO_JORNADA && typeof village !== "undefined") {
    const J = criarJornada(village, { ui: jornadaUI() });
    if (J.erro) showToast("Jornada: " + J.erro);
    if (typeof view !== "undefined") view.centerOn(village.hall.x + 2, village.hall.y + 2);
  }
}

"use strict";
// =========================================================
// Aldeia CC — V170: DRAGÃOZINHO (Cria de Níðhöggr)
// Voa (desenhado no alto, com a sombra no chão), bate as asinhas sem parar e cospe BOLA DE FOGO
// que explode em área (dano cheio no centro, metade em volta; raio 1,2 casa).
// Arte: sprites/dragao/dragao-v169.png (pixel art; quadros: voo 6, cuspir 7, bola 4, explosão 4),
// gerada por testes/gerar-dragao-v169*.
// Tipo e esquadrão em combate.js (dragao / dragoes). Ainda não é treinado em prédio nenhum.
//
// PÁGINA DE TESTE: com globalThis.ALDEIA_TESTE_DRAGAO = true (antes do jogo carregar), a partida
// clássica começa com 2 dragões na frente do Centro e, 10 s depois, o Caldrogo manda tropas
// (as ondas do acampamento de guerra, cada vez maiores).
// =========================================================
const DRAGAO_ARTE = {
  arquivo: "sprites/dragao/dragao-v169.png",
  voo: [0, 1, 2, 3, 4, 5].map(i => [i * 78, 0, 78, 64]),
  cuspir: [0, 1, 2, 3, 4, 5, 6].map(i => [i * 78, 64, 78, 64]),
  bola: [0, 1, 2, 3].map(i => [i * 24, 132, 24, 16]),
  explode: [0, 1, 2, 3].map(i => [96 + i * 24, 128, 24, 24]),
  pe: [37, 56],          // ponto da folha que fica sobre o chão (os pés)
  altura: 16,            // quanto ele voa acima do chão (px do mapa)
  escala: 1.1
};

const DragaoVisual = (() => {
  let img = null;
  function imagem() {
    if (img || typeof Image !== "function") return img;
    img = new Image(); img.decoding = "async"; img.src = DRAGAO_ARTE.arquivo; return img;
  }
  const pronta = () => { const i = imagem(); return i && i.complete && i.naturalWidth > 0 ? i : null; };
  // corpo: ctx já está no pé da unidade e virado para o lado dela (drawUnit)
  function corpo(ctx, unit, time, opts) {
    const i = pronta(), A = DRAGAO_ARTE, k = A.escala;
    const bob = Math.sin(time * 5.2 + unit.id) * 1.6;
    if (!i) { oval(ctx, 0, -A.altura - 14, 12, 10, "#2f4a2a", "#0b1610", 1); return; }   // enquanto a imagem carrega
    let q;
    if (opts.attacking && unit.anim < DRAGAO_ARTE.cuspir.length / 12) q = A.cuspir[Math.min(A.cuspir.length - 1, Math.floor(unit.anim * 12))];
    else q = A.voo[Math.floor(time * 10 + unit.id * 3) % A.voo.length];
    const [sx, sy, w, h] = q;
    const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(i, sx, sy, w, h, -A.pe[0] * k, (-A.pe[1] - A.altura + bob) * k, w * k, h * k);
    ctx.imageSmoothingEnabled = sm;
  }
  // bola de fogo em voo (chamado por drawProjectile, já com a posição na tela)
  function bola(ctx, p, x, y, at, f) {
    const i = pronta(), [nx, ny] = at(Math.min(1, f + .03)), [px, py] = at(Math.max(0, f - .03)), ang = Math.atan2(ny - py, nx - px);
    ctx.globalAlpha = .28; oval(ctx, x, y, 11, 9, "#ff9a22"); ctx.globalAlpha = .45; oval(ctx, x, y, 6.5, 5.5, "#ffd84a"); ctx.globalAlpha = 1;
    if (!i) { oval(ctx, x, y, 4, 4, "#ffb43a", "#8a1a0a", 1); return; }
    const [sx, sy, w, h] = DRAGAO_ARTE.bola[Math.floor(p.t * 12) % 4];
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(i, sx, sy, w, h, -17, -8, w, h); ctx.imageSmoothingEnabled = sm; ctx.restore();
    // brasas que ficam para trás
    for (let j = 1; j <= 3; j++) { const [bx, by] = at(Math.max(0, f - j * .05)); ctx.globalAlpha = .5 - j * .13; oval(ctx, bx + Math.sin(p.t * 30 + j) * 1.5, by, 1.6, 1.6, j % 2 ? "#ffcf3a" : "#ff7a1a"); }
    ctx.globalAlpha = 1;
  }
  // explosão de fogo no chão (desenhada em cima do mapa, nos 0,35 s depois do impacto)
  function explosoes(ctx, v) {
    const i = pronta(); if (!i || !v.explosoesDragao?.length) return;
    v.explosoesDragao = v.explosoesDragao.filter(e => v.time - e.t < .4);
    const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    for (const e of v.explosoesDragao) {
      const q = Math.min(3, Math.floor((v.time - e.t) / .1)), [sx, sy, w, h] = DRAGAO_ARTE.explode[q], [x, y] = project(e.x, e.y);
      ctx.drawImage(i, sx, sy, w, h, x - w, y - h * 1.6, w * 2, h * 2);
    }
    ctx.imageSmoothingEnabled = sm;
  }
  return { corpo, bola, explosoes, imagem };
})();

// (a explosão é desenhada pelo mapa.js logo depois das bolas em voo)

// ---------------------------------------------------------------- página de teste
const DragaoTeste = (() => {
  function preparar(v) {
    if (!v?.hall || v.world) return;
    DragaoVisual.imagem();
    // 2 dragões na frente do Centro
    TropasMagicas.tropa(v, "dragoes", 2, 0, 0);   // um grupo com os 2 (lutam juntos)
    // o Caldrogo manda tropas: a primeira onda sai 10 s depois do começo; as próximas crescem
    if (typeof ONDAS_ATAQUE !== "undefined" && typeof OndasAtaque !== "undefined") {
      Object.assign(ONDAS_ATAQUE, { ativo: true, inicio: 10, aviso: 6, depoisDerrota: 12, maxEntre: 60, distancia: [20, 26],
        ondas: [{ n: 6, tipos: { espadachim: 3, lanceiro: 2, arqueiro: 1 } }, { n: 10, tipos: { espadachim: 4, lanceiro: 3, arqueiro: 2, cavaleiro: 1 } },
                { n: 16, tipos: { espadachim: 6, lanceiro: 4, arqueiro: 3, dardeiro: 1, cavaleiro: 2 } }, { n: 24, tipos: { espadachim: 8, lanceiro: 6, arqueiro: 4, dardeiro: 2, batedor: 2, cavaleiro: 2 } },
                { n: 32, tipos: { espadachim: 10, lanceiro: 8, arqueiro: 6, dardeiro: 3, batedor: 2, cavaleiro: 3 } }] });
      OndasAtaque.preparar(v);
    }
    v.onMessage?.("🐉 Teste do dragão: 2 Crias de Níðhöggr estão na frente do Centro. O Caldrogo ataca em 10 segundos!");
  }
  return { preparar };
})();
if (typeof location !== "undefined" && globalThis.ALDEIA_TESTE_DRAGAO && typeof village !== "undefined" && village?.hall && !village.world) {
  try { DragaoTeste.preparar(village); } catch (e) { console.error(e); }
}

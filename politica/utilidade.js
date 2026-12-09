"use strict";
// =========================================================
// V25 — Motor político de Caldrogo · 3/5 · UTILIDADE (Utility AI)
// Cada decisão é pontuada por "considerações" normalizadas (0–1), cada uma
// com uma curva de resposta. A nota final é o produto das considerações,
// com o fator de compensação de Dave Mark (para que muitas considerações
// não derrubem a nota injustamente). A melhor opção vence; empates ganham
// um pouco de variação para Caldrogo não ser previsível.
// =========================================================
const CURVES = {
  linear: (x, m = 1, b = 0) => clamp(m * x + b, 0, 1),
  quad: (x, k = 2) => clamp(x, 0, 1) ** k,
  inverse: x => clamp(1 - x, 0, 1),
  logistic: (x, mid = .5, steep = 10) => 1 / (1 + Math.exp(-steep * (x - mid))),
  bell: (x, mid = .5, width = .25) => Math.exp(-((x - mid) ** 2) / (2 * width * width))
};

function utilityScore(considerations, weight = 1) {
  if (!considerations.length) return 0;
  let score = 1;
  for (const v of considerations) { score *= clamp(v, 0, 1); if (score === 0) return 0; }
  const mod = 1 - 1 / considerations.length;
  score = score + (1 - score) * mod * score; // compensação
  return score * weight;
}

// Escolhe a melhor opção: [{ id, considerations: [...], weight, act }]
function utilityPick(options, jitter = .04) {
  let best = null, bestScore = 0;
  for (const o of options) {
    const s = utilityScore(o.considerations, o.weight ?? 1) * (1 + (Math.random() - .5) * jitter);
    o.score = s;
    if (s > bestScore) { bestScore = s; best = o; }
  }
  return best;
}

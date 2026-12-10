"use strict";

const fases = {
  12: [{ vitorias: 5, casas: 2 }, { vitorias: 7, casas: 3 }, { vitorias: 10, casas: 4 }],
  16: [{ vitorias: 7, casas: 2 }, { vitorias: 9, casas: 3 }, { vitorias: 12, casas: 4 }],
  18: [{ vitorias: 15, casas: 2 }]
};
const fasesDaRodada = id => typeof id === "string" && /^\d{4}-\d{2}-\d{2}:(12|16|18)$/.test(id)
  ? fases[id.slice(-2)] : null;

module.exports = { fases, fasesDaRodada };

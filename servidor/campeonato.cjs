"use strict";

const nomeCampeonato = "Copa da Coroa de Aço";
const kits = {
  suprimentos: { nome: "Suprimentos", texto: "120 madeira + 80 comida", recursos: { madeira: 120, comida: 80 } },
  lanceiros: { nome: "Lanceiros", texto: "5 lanceiros", tropa: "lanceiros" },
  arqueiros: { nome: "Arqueiros", texto: "2 arqueiros", tropa: "arqueiros" },
  tesouro: { nome: "Tesouro", texto: "100 ouro + 80 pedra", recursos: { ouro: 100, pedra: 80 } }
};
const fases = {
  12: [{ vitorias: 5, casas: 2 }, { vitorias: 7, casas: 3, kit: "suprimentos" }, { vitorias: 10, casas: 4, kit: "lanceiros" }],
  16: [{ vitorias: 7, casas: 2, kit: "suprimentos" }, { vitorias: 9, casas: 3, kit: "arqueiros" }, { vitorias: 12, casas: 4, kit: "tesouro" }],
  18: [{ vitorias: 15, casas: 2, kit: "arqueiros" }]
};
const fasesDaRodada = id => typeof id === "string" && /^\d{4}-\d{2}-\d{2}:(12|16|18)$/.test(id)
  ? fases[id.slice(-2)] : null;

module.exports = { nomeCampeonato, kits, fases, fasesDaRodada };

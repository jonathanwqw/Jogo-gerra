"use strict";

const nomeCampeonato = "Coroa de Aço";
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

const HORA_MS = 3600_000;
const DIA_MS = 24 * HORA_MS;
const DURACAO_DIAS = 7;

function agendaCampeonato(data, agora) {
  const primeiroDia = Date.parse(data + "T00:00:00-03:00");
  if (!Number.isFinite(primeiroDia)) return { edicao: null, rodadas: [] };
  const ultimoDia = primeiroDia + (DURACAO_DIAS - 1) * DIA_MS;
  const indice = Math.max(0, Math.min(DURACAO_DIAS - 1, Math.floor((agora - primeiroDia) / DIA_MS)));
  const rodadas = Object.entries(fases).map(([horario, metas]) => {
    const hora = Number(horario);
    let inicio = primeiroDia + indice * DIA_MS + hora * HORA_MS;
    if (agora >= inicio + HORA_MS && indice < DURACAO_DIAS - 1) inicio += DIA_MS;
    return { id: data + ":" + hora, hora, inicio, fim: inicio + HORA_MS, metas };
  });
  return { edicao: { inicio: primeiroDia, ultimoDia, fim: ultimoDia + 19 * HORA_MS, dias: DURACAO_DIAS }, rodadas };
}

module.exports = { nomeCampeonato, kits, fasesDaRodada, agendaCampeonato };

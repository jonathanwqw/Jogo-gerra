"use strict";
// =========================================================
// Aldeia CC — V90: SANTUÁRIO ARCANO (magos e curandeiros) — definições
// Carrega antes do menu de construção. Regras, loja e efeitos em pocoes.js.
// =========================================================
BUILDINGS.santuario = {
  name: "Santuário Arcano", cost: { madeira: 120, pedra: 80, ouro: 60 }, time: 45, hp: 1200, pop: 0, size: 2, minLevel: 2,
  message: "Santuário Arcano pronto! Compre poções de Cura, Fúria e Celeridade aqui (só com ouro)."
};
// Poções (estilo feitiços do Clash of Clans): área circular no chão, duração e efeito por cor.
const POCOES = {
  pack: 3,            // cada compra dá 3 unidades
  radius: 3.5,        // raio do círculo, em casas
  duration: 20,       // segundos de efeito (V93: dobro)
  fade: 5,            // V93: depois do efeito, o círculo some aos poucos em 5 s
  fall: 1.1,          // V93: a garrafa cai do céu girando e quebra no chão
  grow: 1.03,         // V93: Fúria e Celeridade deixam a tropa 3% maior
  tipos: {
    cura: { nome: "Cura", preco: 60, cor: "#5fe07a", claro: "#c8ffb8", escuro: "#1f7a3a", texto: "Cura 5% da vida a cada meio segundo das suas tropas e aldeões no círculo." },
    furia: { nome: "Fúria", preco: 90, cor: "#ff5a3c", claro: "#ffc0a0", escuro: "#8a1a10", texto: "+50% de dano para as suas tropas dentro do círculo." },
    celeridade: { nome: "Celeridade", preco: 75, cor: "#4fd8ff", claro: "#c8f4ff", escuro: "#16658a", texto: "+60% de velocidade para as suas tropas dentro do círculo." },
    // V144: especial (regras e animação em pocao-redemoinho.js). V145: preparada no Santuário com receita cara.
    redemoinho: { nome: "Redemoinho", especial: true, preco: 120, cor: "#b8a27a", claro: "#efe2bf", escuro: "#5e4b31", texto: "Um redemoinho que desmonta construções inimigas. Só pode cair onde suas tropas enxergam." }
  },
  healPulse: .5, healShare: .05, furia: 1.5, celeridade: 1.6
};

// V144: poções que se preparam no Santuário (as especiais vêm por outros caminhos).
const pocoesPreparaveis = () => Object.entries(POCOES.tipos).filter(([k, t]) => !t.especial || (typeof ALQUIMIA !== "undefined" && ALQUIMIA.receitas[k]));

"use strict";
// =========================================================
// Aldeia CC — V90: SANTUÁRIO ARCANO (magos e curandeiros) — definições
// Carrega antes do menu de construção. Regras, loja e efeitos em pocoes.js.
// =========================================================
BUILDINGS.santuario = {
  name: "Santuário Arcano", cost: { madeira: 120, pedra: 80, ouro: 60 }, time: 45, hp: 1200, pop: 0, size: 2, minLevel: 2,
  message: "Santuário Arcano pronto! Compre as poções Lágrima de Eir, Sangue Berserker e Galope de Sleipnir aqui (só com ouro)."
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
    cura: { nome: "Lágrima de Eir", preco: 60, cor: "#5fe07a", claro: "#c8ffb8", escuro: "#1f7a3a", texto: "Cura 5% da vida a cada meio segundo das suas tropas e aldeões no círculo." },
    furia: { nome: "Sangue Berserker", preco: 90, cor: "#ff5a3c", claro: "#ffc0a0", escuro: "#8a1a10", texto: "+50% de dano para as suas tropas dentro do círculo." },
    celeridade: { nome: "Galope de Sleipnir", preco: 75, cor: "#4fd8ff", claro: "#c8f4ff", escuro: "#16658a", texto: "+60% de velocidade para as suas tropas dentro do círculo." },
    // V144: especial (regras e animação em pocao-redemoinho.js). V145: preparada no Santuário com receita cara.
    redemoinho: { nome: "Sopro de Kári", especial: true, preco: 120, cor: "#b8a27a", claro: "#efe2bf", escuro: "#5e4b31", texto: "Um redemoinho que desmonta construções inimigas. Só pode cair onde suas tropas enxergam. Fere tropas e construções no círculo em volta." },
    // V146: especiais com regras e animação em pocoes-v146.js
    raio: { nome: "Trovão de Mjölnir", especial: true, preco: 130, cor: "#7fb8ff", claro: "#eaf4ff", escuro: "#243f74", texto: "Um raio cai do céu: fere tudo em volta e a corrente pula de inimigo em inimigo (até 6), eletrizando cada um por 3 s." },
    raizes: { nome: "Laço de Jörð", especial: true, preco: 110, cor: "#7da041", claro: "#d8eaa4", escuro: "#3d2a14", texto: "Raízes brotam do chão e prendem os inimigos no círculo: não andam nem atacam enquanto estão presos." },
    // V149: areia movediça (regras e animação em pocao-areia.js)
    areia: { nome: "Boca de Hel", especial: true, preco: 125, cor: "#d2ad6a", claro: "#f2e2b4", escuro: "#6b4e28", texto: "O chão vira areia movediça e afunda quem estiver no círculo: anda devagar, para de atacar e, se ficar, é engolido. Suas tropas desviam da areia, mas se jogar EM CIMA delas, afundam também." },
    // V150: névoa, gelo e pântano venenoso (regras e animação em pocoes-v150.js)
    nevoa: { nome: "Véu de Loki", especial: true, preco: 100, cor: "#9aa3ad", claro: "#eef1f4", escuro: "#4a525c", texto: "Uma nuvem de fumaça cobre o círculo: suas tropas e aldeões lá dentro ficam escondidos. O inimigo e as torres não os escolhem como alvo, e quem já atacava perde o alvo." },
    gelo: { nome: "Inverno de Fimbul", especial: true, preco: 115, cor: "#7fd0f0", claro: "#e8f8ff", escuro: "#2a5d80", texto: "O chão congela: inimigos no círculo andam a 30%, atacam na metade do ritmo e levam +30% de dano de tudo. Combina com o Raio." },
    veneno: { nome: "Peçonha de Jörmungandr", especial: true, preco: 105, cor: "#7fbf3a", claro: "#d6f59a", escuro: "#2f4a14", texto: "Uma poça venenosa por 15 s: fere quem pisa e deixa envenenado por mais 4 s depois de sair. Boa para fechar uma passagem." },
    // V153: rebelião (regras e animação em pocao-rebeliao.js)
    rebeliao: { nome: "Chamado de Valhalla", especial: true, preco: 160, cor: "#7fa8ff", claro: "#e0ecff", escuro: "#2a3f7a", texto: "Sobem do chão 10 espadachins fantasmas que lutam por você por 2 minutos: metade da vida de um espadachim, o mesmo dano. Dê ordens como a qualquer tropa." }
  },
  inicialTeste: MODO_TESTE ? 2 : 0,    // V147/V167: poções de cada tipo no começo (só no MODO_TESTE)
  healPulse: .5, healShare: .05, furia: 1.5, celeridade: 1.6
};

// V144: poções que se preparam no Santuário (as especiais vêm por outros caminhos).
const pocoesPreparaveis = () => Object.entries(POCOES.tipos).filter(([k, t]) => !t.especial || (typeof ALQUIMIA !== "undefined" && ALQUIMIA.receitas[k]));

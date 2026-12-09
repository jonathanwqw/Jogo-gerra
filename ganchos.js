"use strict";
// =========================================================
// Aldeia CC — V103 (item 7b): GANCHOS no lugar dos "remendos"
// Antes, cada arquivo novo guardava a função antiga e a substituía por outra que chamava
// a antiga ("remendo"): drawStructure passava por 8 camadas, o quadro do mapa por 10,
// e ninguém sabia quais, em que ordem, nem quanto cada uma custava.
// Agora cada camada se registra com nome:
//   Ganchos.camada(alvo, "metodo", "arquivo:o-que-faz", base => function (...) { ... base ... });
//   Ganchos.tipo(alvo, "metodo", "arquivo", tipos, desenho)   — despacho por b.kind (prédios)
// - A ordem é a ordem de registro (igual à dos remendos: o último fica por fora).
// - Ganchos.tipo: passe (ctx, b, ghost) => desenho(ctx, b, ghost) se a função puder ser trocada depois
//   por outro arquivo (ex.: drawSanctuary em santuario-visual.js) — assim ela é buscada na hora.
// - A fábrica recebe a camada de baixo ("base") e devolve a função — o corpo é o mesmo de antes.
// - Ganchos.listar()          → mapa de todos os pontos e camadas, de dentro para fora
// - Ganchos.desligar(nome)    → tira uma camada (para achar defeito) e recompõe; ligar(nome) volta
// - Ganchos.medir(true)       → tempo de cada camada (inclusivo e só dela); Ganchos.tempos()
// Regra: um ponto com ganchos não pode mais ser remendado à mão (testes/ganchos.cjs confere).
// =========================================================
// V167: MODO TESTE — atalhos de teste (2 de cada poção, um esquadrão de cada tropa mágica no
// começo) só valem nos testes automáticos (sem página) ou abrindo o jogo com ?teste no endereço.
// O jogo normal segue a história: tropas mágicas e poções só pelo Santuário + ingredientes do Comandante.
// V171: AJUSTES do menu (ficam no navegador): legendas das falas e dublagem (vozes gravadas)
const AJUSTES = (() => {
  const padrao = { legendas: true, dublagem: true };
  let a = { ...padrao };
  try { Object.assign(a, JSON.parse(localStorage.getItem("aldeia-ajustes") || "{}")); } catch (e) { /* sem armazenamento */ }
  a.salvar = () => { try { localStorage.setItem("aldeia-ajustes", JSON.stringify({ legendas: a.legendas, dublagem: a.dublagem })); } catch (e) { /* ok */ } };
  return a;
})();
const MODO_TESTE = typeof location === "undefined" || /[?&]teste(?:[=&]|$)/.test(location.search || "");
const Ganchos = (() => {
  const pontos = [];                 // { alvo, metodo, chave, original, camadas[], atual }
  const porNome = new Map();
  let medindo = false, pilha = 0;   // pilha: tempo das camadas de dentro (para o tempo "só dela")
  const nomeDoAlvo = alvo => alvo === globalThis ? "" : alvo && alvo.constructor && alvo === alvo.constructor.prototype ? alvo.constructor.name + "." : (alvo && alvo.name ? alvo.name + "." : "?.");

  function ponto(alvo, metodo) {
    for (const p of pontos) if (p.alvo === alvo && p.metodo === metodo) {
      if (alvo[metodo] !== p.atual) {
        // alguém trocou a função por fora (remendo à mão): vira a nova base, com aviso
        p.forasteiros = (p.forasteiros || 0) + 1;
        console.warn("[ganchos] " + p.chave + " foi trocado por fora dos ganchos");
        p.original = alvo[metodo]; p.camadas.length = 0; p.atual = p.original;
      }
      return p;
    }
    const f = alvo[metodo];
    if (typeof f !== "function") throw new Error("[ganchos] " + nomeDoAlvo(alvo) + metodo + " não é função");
    const p = { alvo, metodo, chave: nomeDoAlvo(alvo) + metodo, original: f, camadas: [], atual: f };
    pontos.push(p);
    return p;
  }

  // despacho por tipo de prédio: um só passo no lugar de uma camada por tipo
  function despacho(grupo, base) {
    const cache = new Map();
    const f0 = function (ctx, b, ghost = null) {
      const f = b ? achar(b.kind) : null;
      return f ? f(ctx, b, ghost) : base(ctx, b, ghost);
    };
    f0.grupo = grupo; f0.cache = cache;
    const achar = kind => {
      let f = cache.get(kind);
      if (f === undefined) {
        f = null;
        for (let i = grupo.length - 1; i >= 0; i--) { const c = grupo[i]; if (c.ligada && c.aceita(kind)) { f = c.desenho; break; } }
        cache.set(kind, f);
      }
      return f;
    };
    return f0;
  }

  function cronometrar(c, f) {
    const t = c.tempo || (c.tempo = { total: 0, dentro: 0, vezes: 0 });
    return function () {
      const a = performance.now(), antes = pilha; pilha = 0;
      try { return f.apply(this, arguments); }
      finally { const d = performance.now() - a; t.total += d; t.dentro += d - pilha; t.vezes++; pilha = antes + d; }
    };
  }

  // monta a cadeia inteira de novo (só ao ligar/desligar/medir — no jogo normal cada registro só embrulha a de cima)
  function compor(p) {
    let f = p.original;
    for (let i = 0; i < p.camadas.length; i++) {
      const c = p.camadas[i];
      if (c.tipos) {
        // tipos seguidos viram um despacho só
        const grupo = [];
        while (i < p.camadas.length && p.camadas[i].tipos) grupo.push(p.camadas[i++]);
        i--;
        if (grupo.some(g => g.ligada)) f = despacho(grupo, f);
        continue;
      }
      if (!c.ligada) continue;
      f = c.fabrica(f);
      if (medindo) f = cronometrar(c, f);
    }
    p.atual = f; p.alvo[p.metodo] = f;
  }

  function registrar(alvo, metodo, nome, c) {
    if (porNome.has(nome)) throw new Error("[ganchos] nome repetido: " + nome);
    const p = ponto(alvo, metodo);
    c.nome = nome; c.ligada = true; c.ponto = p;
    p.camadas.push(c); porNome.set(nome, c);
    const n = p.camadas.length;
    if (c.tipos && n > 1 && p.camadas[n - 2].tipos && p.atual.grupo) { p.atual.grupo.push(c); p.atual.cache.clear(); } // entra no despacho de cima
    else if (c.tipos) { p.atual = despacho([c], p.atual); alvo[metodo] = p.atual; }
    else { let f = c.fabrica(p.atual); if (medindo) f = cronometrar(c, f); p.atual = f; alvo[metodo] = f; }
    return p.atual;
  }

  const api = {
    camada(alvo, metodo, nome, fabrica) {
      if (typeof fabrica !== "function") throw new Error("[ganchos] " + nome + ": fábrica não é função");
      return registrar(alvo, metodo, nome, { fabrica });
    },
    tipo(alvo, metodo, nome, tipos, desenho) {
      const aceita = typeof tipos === "function" ? tipos : (lista => kind => lista.includes(kind))([].concat(tipos));
      return registrar(alvo, metodo, nome, { tipos, aceita, desenho });
    },
    listar() {
      const out = {};
      for (const p of pontos) out[p.chave] = p.camadas.map(c => (c.ligada ? "" : "(desligada) ") + c.nome + (c.tipos ? " [tipo]" : ""));
      return out;
    },
    desligar(nome) { const c = porNome.get(nome); if (!c) return false; c.ligada = false; compor(c.ponto); return true; },
    ligar(nome) { const c = porNome.get(nome); if (!c) return false; c.ligada = true; compor(c.ponto); return true; },
    medir(on = true) {
      medindo = Boolean(on);
      for (const c of porNome.values()) c.tempo = null;
      for (const p of pontos) compor(p);
    },
    tempos() {
      const out = [];
      for (const c of porNome.values()) if (c.tempo && c.tempo.vezes) out.push({ camada: c.nome, ponto: c.ponto.chave, vezes: c.tempo.vezes, ms: +c.tempo.total.toFixed(2), proprio: +c.tempo.dentro.toFixed(2) });
      return out.sort((a, b) => b.proprio - a.proprio);
    },
    pontos() { return pontos.map(p => ({ ponto: p.chave, camadas: p.camadas.length, forasteiros: p.forasteiros || 0 })); }
  };
  return Object.freeze(api);
})();

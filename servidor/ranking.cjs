"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { fasesDaRodada, kits } = require("./campeonato.cjs");

// O token do Drive também tem o escopo openid. Confira o cliente OAuth e a identidade no Google.
async function verificarContaGoogle(token, cliente) {
  const resposta = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(token),
    { signal: AbortSignal.timeout(5000) });
  if (!resposta.ok) return null;
  const dados = await resposta.json();
  if ((dados.aud || dados.audience) !== cliente || !(Number(dados.expires_in) > 0)) return null;
  const sub = dados.sub || dados.user_id;
  return typeof sub === "string" && /^\d{1,64}$/.test(sub) ? sub : null;
}

function criarRanking(arquivo, segredo, registrar, agora = Date.now) {
  const perfis = new Map();
  let revisao = 0;
  const contaValida = x => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
  const jogadorValido = x => contaValida(x) || (typeof x === "string" && /^visitante:[a-f0-9]{64}$/.test(x));
  const visitante = perfil => typeof perfil === "string" && /^[a-f0-9]{32}$/.test(perfil)
    ? "visitante:" + crypto.createHash("sha256").update("aldeia-visitante:" + perfil).digest("hex") : null;
  const totalValido = x => Number.isSafeInteger(x) && x > 0;
  const contar = x => Number.isSafeInteger(x) && x >= 0 ? x : 0;
  const rodadasValidas = xs => [...new Set(Array.isArray(xs) ? xs.filter(fasesDaRodada).slice(-45) : [])].sort();
  function normalizarVitorias(vitorias) {
    const entradas = vitorias && typeof vitorias === "object" ? Object.entries(vitorias) : [];
    return Object.fromEntries(entradas.filter(([id, n]) => fasesDaRodada(id) && totalValido(n))
      .sort(([a], [b]) => a.localeCompare(b)).slice(-45)
      .map(([id, n]) => [id, Math.min(n, fasesDaRodada(id).at(-1).vitorias)]));
  }
  const normalizarKits = dados => Object.fromEntries(Object.keys(kits)
    .filter(tipo => contar(dados?.[tipo]) > 0).map(tipo => [tipo, dados[tipo]]));
  const normalizar = p => ({ rodadas: rodadasValidas(p?.rodadas), usadas: contar(p?.usadas), estornos: contar(p?.estornos),
    vitorias: normalizarVitorias(p?.vitorias), resgatados: normalizarKits(p?.resgatados), devolvidos: normalizarKits(p?.devolvidos) });
  const saldo = p => p ? p.rodadas.length * 2 - p.usadas + p.estornos +
    Object.entries(p.vitorias).reduce((total, [id, n]) =>
      total + fasesDaRodada(id).slice(1).filter(fase => n >= fase.vitorias).reduce((bonus, fase) => bonus + fase.casas, 0), 0) : 0;
  function saldoKits(p) {
    if (!p) return {};
    const ganhos = {};
    for (const [id, vitorias] of Object.entries(p.vitorias)) {
      for (const fase of fasesDaRodada(id)) {
        if (fase.kit && vitorias >= fase.vitorias) ganhos[fase.kit] = (ganhos[fase.kit] || 0) + 1;
      }
    }
    return Object.fromEntries(Object.keys(ganhos).map(tipo => [
      tipo, Math.max(0, ganhos[tipo] - (p.resgatados[tipo] || 0) + (p.devolvidos[tipo] || 0))
    ]));
  }
  const nomePublico = x => typeof x === "string" ? x.replace(/[\p{Cc}\p{Cf}<>]/gu, "").trim().slice(0, 20) || "Rei" : "Rei";
  if (arquivo && fs.existsSync(arquivo)) {
    try {
      for (const [conta, dado] of JSON.parse(fs.readFileSync(arquivo, "utf8"))) {
        if (jogadorValido(conta) && totalValido(dado?.trofeus)) perfis.set(conta, { nome: nomePublico(dado.nome), trofeus: dado.trofeus, ...normalizar(dado) });
      }
    } catch (erro) { registrar("ranking indisponível", erro.message); }
  }
  function salvar() {
    revisao++;
    if (!arquivo) return;
    try {
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      fs.writeFileSync(arquivo + ".tmp", JSON.stringify([...perfis]), { mode: 0o600 });
      fs.renameSync(arquivo + ".tmp", arquivo);
    } catch (erro) { registrar("não foi possível gravar o ranking", erro.message); }
  }
  const assinar = (tipo, dados) => crypto.createHmac("sha256", segredo).update(tipo + ":" + dados).digest("hex");
  function conferir(tipo, dados, assinatura) {
    return Boolean(segredo && typeof assinatura === "string" && /^[a-f0-9]{64}$/.test(assinatura) &&
      crypto.timingSafeEqual(Buffer.from(assinatura, "hex"), Buffer.from(assinar(tipo, dados), "hex")));
  }
  function sessao(sub) {
    if (!segredo || !sub) return null;
    const id = crypto.createHash("sha256").update("aldeia-ranking:" + sub).digest("hex");
    const dados = id + "." + (agora() + 3600_000);
    return { id, ticket: dados + "." + assinar("sessao", dados) };
  }
  function autenticar(ticket) {
    if (typeof ticket !== "string" || ticket.length > 150) return null;
    const [id, prazo, assinatura, extra] = ticket.split(".");
    if (extra !== undefined || !contaValida(id) || !/^\d{13}$/.test(prazo || "") || Number(prazo) <= agora()) return null;
    return conferir("sessao", id + "." + prazo, assinatura) ? id : null;
  }
  function recibo(conta) {
    const perfil = perfis.get(conta);
    if (!segredo || !perfil) return null;
    const { trofeus } = perfil;
    const assinatura = assinar("trofeus", conta + ":" + trofeus);
    const premio = normalizar(perfil);
    if (!premio.rodadas.length && !Object.keys(premio.vitorias).length) return { trofeus, assinatura };
    return { trofeus, assinatura, premio: { ...premio, casas: Math.max(0, saldo(perfil)),
      kits: saldoKits(perfil), assinatura: assinar("premio-v3", conta + ":" + JSON.stringify(premio)) } };
  }
  function recuperar(conta, reciboRecebido, nome) {
    const total = reciboRecebido?.trofeus;
    if (!jogadorValido(conta) || !totalValido(total) || !conferir("trofeus", conta + ":" + total, reciboRecebido.assinatura)) return false;
    const anterior = perfis.get(conta);
    const atual = normalizar(anterior), novo = normalizar(reciboRecebido.premio);
    const { rodadas, usadas, estornos, vitorias } = novo;
    const assinatura = reciboRecebido.premio?.assinatura;
    const validaV3 = conferir("premio-v3", conta + ":" + JSON.stringify(novo), assinatura);
    const validaV2 = conferir("premio-v2", conta + ":" + JSON.stringify({ rodadas, usadas, estornos, vitorias }), assinatura);
    if (validaV3 || validaV2 || conferir("premio", conta + ":" + JSON.stringify({ rodadas, usadas, estornos }), assinatura)) {
      atual.rodadas = rodadasValidas([...atual.rodadas, ...rodadas]);
      atual.usadas = Math.max(atual.usadas, usadas);
      atual.estornos = Math.max(atual.estornos, estornos);
      if (validaV3 || validaV2) {
        for (const [id, n] of Object.entries(vitorias)) atual.vitorias[id] = Math.max(atual.vitorias[id] || 0, n);
        atual.vitorias = normalizarVitorias(atual.vitorias);
      }
      if (validaV3) {
        for (const campo of ["resgatados", "devolvidos"]) {
          for (const [tipo, n] of Object.entries(novo[campo])) atual[campo][tipo] = Math.max(atual[campo][tipo] || 0, n);
          atual[campo] = normalizarKits(atual[campo]);
        }
      }
    }
    const trofeus = Math.max(anterior?.trofeus || 0, total);
    if (trofeus === anterior?.trofeus && JSON.stringify(atual) === JSON.stringify(normalizar(anterior))) return false;
    perfis.set(conta, { nome: nomePublico(nome), trofeus, ...atual });
    salvar();
    return true;
  }
  function vitoria(conta, nome, rodada, quantidade = 1) {
    if (!segredo || !jogadorValido(conta) || (quantidade !== 1 && quantidade !== 2)) return null;
    const anterior = perfis.get(conta), premio = normalizar(anterior);
    const fases = fasesDaRodada(rodada);
    if (fases) {
      premio.vitorias = normalizarVitorias({ ...premio.vitorias, [rodada]: (premio.vitorias[rodada] || 0) + 1 });
      if (premio.vitorias[rodada] >= fases[0].vitorias) premio.rodadas = rodadasValidas([...premio.rodadas, rodada]);
    }
    perfis.set(conta, { nome: nomePublico(nome), trofeus: (anterior?.trofeus || 0) + quantidade, ...premio });
    salvar();
    return recibo(conta);
  }
  function gastarCasa(conta) {
    const p = perfis.get(conta);
    if (saldo(p) < 1) return false;
    p.usadas++; salvar(); return true;
  }
  function estornarCasa(conta) {
    const p = perfis.get(conta);
    if (p && p.estornos < p.usadas) { p.estornos++; salvar(); }
  }
  function gastarKit(conta, tipo) {
    const p = perfis.get(conta);
    if (!Object.hasOwn(kits, tipo) || !saldoKits(p)[tipo]) return false;
    p.resgatados[tipo] = (p.resgatados[tipo] || 0) + 1;
    salvar();
    return true;
  }
  function devolverKit(conta, tipo) {
    const p = perfis.get(conta);
    if (!p || (p.devolvidos[tipo] || 0) >= (p.resgatados[tipo] || 0)) return;
    p.devolvidos[tipo] = (p.devolvidos[tipo] || 0) + 1;
    salvar();
  }
  function tabela() {
    return [...perfis].filter(([id]) => contaValida(id))
      .sort(([idA, a], [idB, b]) => b.trofeus - a.trofeus || a.nome.localeCompare(b.nome, "pt-BR") || idA.localeCompare(idB));
  }
  return { sessao, autenticar, visitante, recuperar, recibo, vitoria, tabela, gastarCasa, estornarCasa, gastarKit, devolverKit, kits: conta => saldoKits(perfis.get(conta)), casas: conta => Math.max(0, saldo(perfis.get(conta))), ativo: Boolean(segredo), get revisao() { return revisao; } };
}

module.exports = { criarRanking, verificarContaGoogle };

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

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
  const totalValido = x => Number.isSafeInteger(x) && x > 0;
  const contar = x => Number.isSafeInteger(x) && x >= 0 ? x : 0;
  const rodadasValidas = xs => [...new Set(Array.isArray(xs) ? xs.filter(x => typeof x === "string" && /^\d{4}-\d{2}-\d{2}:(12|16|18)$/.test(x)).slice(-90) : [])].sort();
  const saldo = p => p ? p.rodadas.length * 2 - p.usadas + p.estornos : 0;
  const normalizar = p => ({ rodadas: rodadasValidas(p?.rodadas), usadas: contar(p?.usadas), estornos: contar(p?.estornos) });
  const nomePublico = x => typeof x === "string" ? x.replace(/[\p{Cc}\p{Cf}<>]/gu, "").trim().slice(0, 20) || "Rei" : "Rei";
  if (arquivo && fs.existsSync(arquivo)) {
    try {
      for (const [conta, dado] of JSON.parse(fs.readFileSync(arquivo, "utf8"))) {
        if (contaValida(conta) && totalValido(dado?.trofeus)) perfis.set(conta, { nome: nomePublico(dado.nome), trofeus: dado.trofeus, ...normalizar(dado) });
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
    const { trofeus, rodadas, usadas, estornos } = perfil;
    const assinatura = assinar("trofeus", conta + ":" + trofeus);
    const premio = { rodadas, usadas, estornos };
    return rodadas.length ? { trofeus, assinatura, premio: { ...premio,
      assinatura: assinar("premio", conta + ":" + JSON.stringify(premio)) } } : { trofeus, assinatura };
  }
  function recuperar(conta, reciboRecebido, nome) {
    const total = reciboRecebido?.trofeus;
    if (!contaValida(conta) || !totalValido(total) || !conferir("trofeus", conta + ":" + total, reciboRecebido.assinatura)) return false;
    const anterior = perfis.get(conta);
    const atual = normalizar(anterior), novo = normalizar(reciboRecebido.premio);
    if (conferir("premio", conta + ":" + JSON.stringify(novo), reciboRecebido.premio?.assinatura)) {
      atual.rodadas = rodadasValidas([...atual.rodadas, ...novo.rodadas]);
      atual.usadas = Math.max(atual.usadas, novo.usadas);
      atual.estornos = Math.max(atual.estornos, novo.estornos);
    }
    const trofeus = Math.max(anterior?.trofeus || 0, total);
    if (trofeus === anterior?.trofeus && JSON.stringify(atual) === JSON.stringify(normalizar(anterior))) return false;
    perfis.set(conta, { nome: nomePublico(nome), trofeus, ...atual });
    salvar();
    return true;
  }
  function vitoria(conta, nome, rodada) {
    if (!segredo || !contaValida(conta)) return null;
    const anterior = perfis.get(conta), premio = normalizar(anterior);
    if (rodada) premio.rodadas = rodadasValidas([...premio.rodadas, rodada]);
    perfis.set(conta, { nome: nomePublico(nome), trofeus: (anterior?.trofeus || 0) + 1, ...premio });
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
  function tabela() {
    return [...perfis].sort(([idA, a], [idB, b]) => b.trofeus - a.trofeus || a.nome.localeCompare(b.nome, "pt-BR") || idA.localeCompare(idB));
  }
  return { sessao, autenticar, recuperar, recibo, vitoria, tabela, gastarCasa, estornarCasa, casas: conta => Math.max(0, saldo(perfis.get(conta))), ativo: Boolean(segredo), get revisao() { return revisao; } };
}

module.exports = { criarRanking, verificarContaGoogle };

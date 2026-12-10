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
  const nomePublico = x => typeof x === "string" ? x.replace(/[\p{Cc}\p{Cf}<>]/gu, "").trim().slice(0, 20) || "Rei" : "Rei";
  if (arquivo && fs.existsSync(arquivo)) {
    try {
      for (const [conta, dado] of JSON.parse(fs.readFileSync(arquivo, "utf8"))) {
        if (contaValida(conta) && totalValido(dado?.trofeus)) perfis.set(conta, { nome: nomePublico(dado.nome), trofeus: dado.trofeus });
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
    const trofeus = perfis.get(conta)?.trofeus;
    return segredo && trofeus ? { trofeus, assinatura: assinar("trofeus", conta + ":" + trofeus) } : null;
  }
  function recuperar(conta, reciboRecebido, nome) {
    const total = reciboRecebido?.trofeus;
    if (!contaValida(conta) || !totalValido(total) || !conferir("trofeus", conta + ":" + total, reciboRecebido.assinatura)) return false;
    if (total <= (perfis.get(conta)?.trofeus || 0)) return false;
    perfis.set(conta, { nome: nomePublico(nome), trofeus: total });
    salvar();
    return true;
  }
  function vitoria(conta, nome) {
    if (!segredo || !contaValida(conta)) return null;
    perfis.set(conta, { nome: nomePublico(nome), trofeus: (perfis.get(conta)?.trofeus || 0) + 1 });
    salvar();
    return recibo(conta);
  }
  function tabela() {
    return [...perfis].sort(([idA, a], [idB, b]) => b.trofeus - a.trofeus || a.nome.localeCompare(b.nome, "pt-BR") || idA.localeCompare(idB));
  }
  return { sessao, autenticar, recuperar, recibo, vitoria, tabela, ativo: Boolean(segredo), get revisao() { return revisao; } };
}

module.exports = { criarRanking, verificarContaGoogle };

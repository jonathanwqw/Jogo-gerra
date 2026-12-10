"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DIA = 24 * 60 * 60 * 1000;
// Brasília está em UTC−3. O período fecha às 22h30 locais (01h30 UTC).
const FECHAMENTO = 90 * 60 * 1000;
const JANELA_RECUPERACAO = 20 * 60 * 60 * 1000;

function criarPresenca(arquivo, registrar, agora = Date.now, segredo = "") {
  const perfis = new Map();
  let revisao = 0, alterado = false;
  if (arquivo && fs.existsSync(arquivo)) {
    try {
      for (const perfil of JSON.parse(fs.readFileSync(arquivo, "utf8"))) {
        const ultimoOnline = perfil.acessos.reduce((ultimo, [, saida]) => Math.max(ultimo, saida), perfil.ultimoOnline || 0);
        perfis.set(perfil.id, { ...perfil, ultimoOnline, conexoes: new Set(), entrada: null, visto: 0 });
      }
    } catch (erro) { registrar("histórico de presença indisponível", erro.message); }
  }
  const mudou = () => { revisao++; alterado = true; };
  function registrarAcesso(ws, codigo, nome, bandeira, tempos) {
    const id = ws.idPresenca || (/^[a-f0-9]{32}$/.test(codigo || "")
      ? crypto.createHash("sha256").update(codigo).digest("hex").slice(0, 32)
      : crypto.randomBytes(16).toString("hex"));
    let perfil = perfis.get(id);
    if (!perfil) {
      perfil = { id, nome, bandeira: null, tempos: null, acessos: [], conexoes: new Set(), entrada: null, visto: 0, ultimoOnline: 0 };
      perfis.set(id, perfil);
    }
    const instante = agora();
    if (!perfil.conexoes.size) { perfil.entrada = instante; mudou(); }
    ws.idPresenca = id;
    perfil.conexoes.add(ws);
    perfil.visto = instante;
    if (perfil.nome !== nome || (bandeira && JSON.stringify(perfil.bandeira) !== JSON.stringify(bandeira))) {
      perfil.nome = nome;
      if (bandeira) perfil.bandeira = bandeira;
      mudou();
    }
    if (tempos) {
      const solo = Math.max(tempos.solo, perfil.tempos?.solo || 0);
      const online = Math.max(tempos.online, perfil.tempos?.online || 0);
      if (perfil.tempos?.solo !== solo || perfil.tempos?.online !== online) {
        perfil.tempos = { solo, online };
        mudou();
      }
    }
    return perfil;
  }
  function pulso(ws) {
    const perfil = perfis.get(ws.idPresenca);
    if (perfil) perfil.visto = agora();
  }
  function fecharAcesso(ws) {
    const perfil = perfis.get(ws.idPresenca);
    if (!perfil || !perfil.conexoes.delete(ws) || perfil.conexoes.size) return;
    perfil.ultimoOnline = agora();
    perfil.acessos.push([perfil.entrada, perfil.ultimoOnline]);
    perfil.entrada = null;
    mudou();
  }
  function lista() {
    return [...perfis.values()].map(p => ({ id: p.id, nome: p.nome, bandeira: p.bandeira, tempos: p.tempos,
      online: p.conexoes.size > 0, ultimoOnline: Math.max(p.ultimoOnline, p.visto) }));
  }
  function salvar() {
    const corte = agora() - 3 * DIA;
    const dados = [];
    for (const [id, p] of perfis) {
      p.acessos = p.acessos.filter(([, fim]) => fim >= corte);
      const acessos = p.entrada === null ? p.acessos : [...p.acessos, [p.entrada, p.visto]];
      dados.push({ id, nome: p.nome, bandeira: p.bandeira, tempos: p.tempos, acessos,
        ultimoOnline: Math.max(p.ultimoOnline, p.visto) });
    }
    if (!arquivo || (!alterado && ![...perfis.values()].some(p => p.conexoes.size))) return;
    try {
      fs.mkdirSync(path.dirname(arquivo), { recursive: true });
      fs.writeFileSync(arquivo + ".tmp", JSON.stringify(dados), { mode: 0o600 });
      fs.renameSync(arquivo + ".tmp", arquivo);
      alterado = false;
    } catch (erro) { registrar("não foi possível gravar a presença", erro.message); }
  }
  const assinar = dados => crypto.createHmac("sha256", segredo).update(dados).digest("hex");
  function copia(ws) {
    const p = perfis.get(ws.idPresenca);
    if (!segredo || !p) return null;
    const quando = agora();
    const acessos = p.acessos.slice(-30);
    if (p.entrada !== null) acessos.push([p.entrada, quando]);
    const dados = Buffer.from(JSON.stringify({ id: p.id, acessos, quando })).toString("base64url");
    return { dados, assinatura: assinar(dados), quando };
  }
  function recuperar(ws, recibo) {
    if (!segredo || !ws.idPresenca || typeof recibo?.dados !== "string" ||
        recibo.dados.length > 2400 || !/^[a-f0-9]{64}$/.test(recibo.assinatura || "")) return;
    const assinatura = Buffer.from(recibo.assinatura, "hex");
    if (!crypto.timingSafeEqual(assinatura, Buffer.from(assinar(recibo.dados), "hex"))) return;
    const dados = JSON.parse(Buffer.from(recibo.dados, "base64url").toString());
    if (dados.id !== ws.idPresenca || dados.quando > agora()) return;
    const p = perfis.get(ws.idPresenca);
    const corte = agora() - JANELA_RECUPERACAO;
    const recentes = dados.acessos.filter(a => a[1] > corte).map(([inicio, fim]) => [Math.max(inicio, corte), fim]);
    const acessos = [...p.acessos, ...recentes];
    const unidos = [];
    for (const [inicio, fim] of acessos.sort((a, b) => a[0] - b[0])) {
      const ultimo = unidos.at(-1);
      if (ultimo && inicio <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], fim);
      else unidos.push([inicio, fim]);
    }
    if (JSON.stringify(unidos) !== JSON.stringify(p.acessos)) { p.acessos = unidos; mudou(); }
  }
  function fechamento(instante = agora()) {
    return Math.floor((instante - FECHAMENTO) / DIA) * DIA + FECHAMENTO;
  }
  function relatorio() {
    const instante = agora(), fimAnterior = fechamento(instante);
    function periodo(inicio, fim) {
      const jogadores = [];
      for (const p of perfis.values()) {
        const acessos = [...p.acessos.map(([entrada, saida]) => ({ entrada, saida })),
          ...(p.entrada === null ? [] : [{ entrada: p.entrada, saida: null }])]
          .filter(a => (a.entrada < fim || (fim === instante && a.entrada === fim)) && ((a.saida ?? instante) > inicio || (fim === instante && a.saida === null)))
          .map(a => ({ entrada: Math.max(a.entrada, inicio), saida: a.saida === null && fim === instante ? null : Math.min(a.saida ?? instante, fim) }));
        if (!acessos.length) continue;
        const tempo = acessos.reduce((s, a) => s + (a.saida ?? instante) - a.entrada, 0);
        jogadores.push({ id: p.id, nome: p.nome, bandeira: p.bandeira, tempos: p.tempos,
          online: p.conexoes.size > 0, ultimaSaida: p.acessos.reduce((ultima, [, saida]) => Math.max(ultima ?? saida, saida), null),
          tempo: Math.floor(tempo / 1000), acessos });
      }
      return { inicio, fim, jogadores: jogadores.sort((a, b) => b.tempo - a.tempo || a.nome.localeCompare(b.nome, "pt-BR")) };
    }
    return { atual: periodo(fimAnterior, instante), anterior: periodo(fimAnterior - DIA, fimAnterior) };
  }
  return { registrarAcesso, pulso, fecharAcesso, lista, salvar, relatorio, fechamento, copia, recuperar,
    get revisao() { return revisao; } };
}

module.exports = { criarPresenca };

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const codigoValido = codigo => /^[A-Z2-9]{4}$/.test(codigo);
const VALIDADE_MS = 6 * 3600_000;
const chaveJogador = chave => typeof chave === "string" && /^[a-f0-9]{24}$/.test(chave);

function armazenamentoDeSalas(diretorio, versao, registrar) {
  const ultimaFalha = new Map(), escritasIncompletas = new Map();

  function executar(codigo, operacao) {
    if (!diretorio) return true;
    if (!codigoValido(codigo)) return false;
    try {
      operacao(path.join(diretorio, codigo));
      ultimaFalha.delete(codigo);
      return true;
    } catch (erro) {
      const agora = Date.now();
      if (agora - (ultimaFalha.get(codigo) || 0) >= 15_000) {
        ultimaFalha.set(codigo, agora);
        registrar("armazenamento da sala indisponível", codigo, erro.code || erro.message);
      }
      return false;
    }
  }

  function escreverAtomico(arquivo, dados) {
    const temporario = arquivo + ".tmp";
    const fd = fs.openSync(temporario, "w", 0o600);
    try { fs.writeFileSync(fd, dados); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(temporario, arquivo);
    const pasta = fs.openSync(path.dirname(arquivo), "r");
    try { fs.fsyncSync(pasta); } finally { fs.closeSync(pasta); }
  }

  function salvar(sala, base = sala.base, nova = false) {
    return executar(sala.codigo, pasta => {
      fs.mkdirSync(pasta, { recursive: true, mode: 0o700 });
      if (nova) {
        escreverAtomico(path.join(pasta, "turnos.ndjson"), "");
        escritasIncompletas.delete(sala.codigo);
      }
      const novaBase = base ? { turno: base.turno, passo: base.passo, numero: base.numero } : null;
      if (base && base !== sala.base) escreverAtomico(path.join(pasta, "base-" + base.passo + ".gz"), base.dados);
      const jogadores = sala.jogadores.map(({ numero, nome, chave, contaRanking, contaVisitante, idVisivel, pronto, tempos, bandeira }) =>
        ({ numero, nome, chave, contaRanking, contaVisitante, idVisivel, pronto, tempos, bandeira })).sort((a, b) => a.numero - b.numero);
      escreverAtomico(path.join(pasta, "sala.json"), JSON.stringify({
        formato: 1, versao, estado: sala.estado, criada: sala.criada, semente: sala.semente,
        jogadores, base: novaBase, resultadoConfirmado: Boolean(sala.resultadoConfirmado)
      }));
    });
  }

  function desfazer(codigo, fd, atual) {
    const anterior = escritasIncompletas.get(codigo);
    if (!anterior) return;
    if (atual.dev !== anterior.dev || atual.ino !== anterior.ino || atual.size < anterior.size) {
      throw Error("registro da sala mudou durante uma gravação incompleta");
    }
    fs.ftruncateSync(fd, anterior.size);
    fs.fsyncSync(fd);
    escritasIncompletas.delete(codigo);
  }
  function anexar(codigo, registro) {
    return executar(codigo, pasta => {
      const linha = JSON.stringify(registro) + "\n";
      const fd = fs.openSync(path.join(pasta, "turnos.ndjson"), "a", 0o600);
      let gravado = false;
      try {
        let inicio = fs.fstatSync(fd);
        if (escritasIncompletas.has(codigo)) {
          desfazer(codigo, fd, inicio);
          inicio = fs.fstatSync(fd);
        }
        try {
          fs.writeFileSync(fd, linha);
          fs.fsyncSync(fd);
          gravado = true;
        } catch (erro) {
          // Se truncar também falhar, a próxima tentativa precisa terminar o reparo antes de anexar.
          escritasIncompletas.set(codigo, inicio);
          desfazer(codigo, fd, fs.fstatSync(fd));
          throw erro;
        }
      } finally {
        try { fs.closeSync(fd); }
        catch (erro) {
          if (!gravado) throw erro;
          registrar("registro da sala gravado, erro ao fechar arquivo", codigo, erro.code || erro.message);
        }
      }
    });
  }

  function carregar(agora) {
    if (!diretorio || !fs.existsSync(diretorio)) return [];
    let codigos;
    try { codigos = fs.readdirSync(diretorio).filter(codigoValido); }
    catch (erro) { registrar("não foi possível listar salas gravadas", erro.code || erro.message); return []; }
    const salas = [];
    for (const codigo of codigos) executar(codigo, pasta => {
      const metadados = JSON.parse(fs.readFileSync(path.join(pasta, "sala.json"), "utf8"));
      if (metadados.estado !== "jogando" || agora - metadados.criada > VALIDADE_MS) {
        fs.rmSync(pasta, { recursive: true, force: true });
        return;
      }
      if (metadados.formato !== 1 || metadados.versao !== versao) return;
      const { jogadores, criada, semente, resultadoConfirmado } = metadados;
      if (!Array.isArray(jogadores) || jogadores.length !== 2 ||
          !jogadores.every((j, i) => j.numero === i + 1 && chaveJogador(j.chave)) ||
          !Number.isFinite(criada) || !Number.isSafeInteger(semente)) throw Error("metadados inválidos");

      const historico = [], premios = new Map();
      let inicio;
      const arquivo = path.join(pasta, "turnos.ndjson");
      if (fs.existsSync(arquivo)) {
        const dados = fs.readFileSync(arquivo);
        const ate = dados.lastIndexOf(10) + 1;
        if (ate < dados.length) fs.truncateSync(arquivo, ate); // descarte só o registro incompleto
        for (const linha of dados.subarray(0, ate).toString("utf8").split("\n")) {
          if (!linha) continue;
          const registro = JSON.parse(linha);
          if (registro.premio) { premios.set(registro.premio.id, registro.premio); continue; }
          const { turno } = registro;
          if (turno?.n !== historico.length || !Array.isArray(turno.ordens)) throw Error("turnos fora de sequência");
          if (turno.n === 0) inicio = registro.inicio;
          historico.push(turno);
        }
      }
      let base = null;
      if (metadados.base) {
        const { turno, passo, numero } = metadados.base;
        if (!Number.isSafeInteger(turno) || turno < -1 || turno >= historico.length || passo !== (turno + 1) * 2) throw Error("cópia inválida");
        base = { turno, passo, numero, dados: fs.readFileSync(path.join(pasta, "base-" + passo + ".gz")) };
      }
      salas.push({ codigo, jogadores, criada, semente, resultadoConfirmado, historico, inicio, base, premios });
    });
    return salas;
  }

  return { salvar, anexar, carregar,
    remover: codigo => executar(codigo, pasta => {
      fs.rmSync(pasta, { recursive: true, force: true });
      escritasIncompletas.delete(codigo);
    }) };
}

module.exports = { armazenamentoDeSalas };

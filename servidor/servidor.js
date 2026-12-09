"use strict";
// Aldeia CC — servidor de salas (multiplayer, etapa 2).
// Um único serviço no Render: entrega os arquivos do jogo (HTTP) e cuida das salas (WebSocket em /ws).
// O servidor NÃO roda o jogo. Ele é o relógio da partida: a cada TURNO_MS fecha um turno com as
// ordens que chegaram e manda para os dois jogadores. Cada navegador roda o mesmo mundo (Lockstep)
// e aplica as mesmas ordens no mesmo passo. Os jogadores mandam um resumo (hash) do estado de
// tempos em tempos; se os resumos não batem, o servidor avisa a dessincronia.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { WebSocketServer } = require("ws");

const RAIZ = path.resolve(process.env.RAIZ_JOGO || path.join(__dirname, ".."));
const TURNO_MS = 100, MAX_JOGADORES = 2, ESPERA_VOLTA_MS = 90_000, SALA_VAZIA_MS = 10 * 60_000;
const MAX_ORDENS_POR_SEGUNDO = 30, MAX_MENSAGEM = 4096;
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem O/0, I/1

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".gitignore": "text/plain; charset=utf-8", ".cjs": "text/javascript; charset=utf-8" };
const PROIBIDO = /^(servidor|testes|entregas|node_modules)(\/|$)|(^|\/)\.(?!gitignore$)/; // .gitignore está no manifesto do service worker

const tipoDe = arquivo => TIPOS[path.extname(arquivo)] || TIPOS[path.basename(arquivo)];

function criarServidor({ porta = Number(process.env.PORT) || 8080, registrar = console.log } = {}) {
  const salas = new Map();

  // ------------------------------------------------------------------ HTTP: arquivos do jogo
  const servidorHttp = http.createServer((req, res) => {
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, ""); } catch (e) { res.writeHead(400); return res.end(); }
    if (caminho === "saude") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ ok: true, salas: salas.size })); }
    if (caminho === "") caminho = "index.html";
    const arquivo = path.resolve(RAIZ, caminho);
    if (!arquivo.startsWith(RAIZ + path.sep) || PROIBIDO.test(caminho) || !tipoDe(arquivo)) { res.writeHead(404); return res.end("não encontrado"); }
    fs.stat(arquivo, (erro, info) => {
      if (erro || !info.isFile()) { res.writeHead(404); return res.end("não encontrado"); }
      res.writeHead(200, { "content-type": tipoDe(arquivo), "content-length": info.size, "cache-control": caminho === "index.html" ? "no-cache" : "public, max-age=3600" });
      fs.createReadStream(arquivo).pipe(res);
    });
  });

  // ------------------------------------------------------------------ salas
  function novoCodigo() {
    for (;;) { let c = ""; for (let i = 0; i < 4; i++) c += LETRAS[crypto.randomInt(LETRAS.length)]; if (!salas.has(c)) return c; }
  }
  function enviar(ws, msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
  function paraTodos(sala, msg) { for (const j of sala.jogadores) enviar(j.ws, msg); }
  function resumoSala(sala) { return sala.jogadores.map(j => ({ numero: j.numero, nome: j.nome, pronto: j.pronto, conectado: Boolean(j.ws) })); }

  function criarSala(ws, nome) {
    const sala = { codigo: novoCodigo(), semente: crypto.randomInt(1, 2 ** 31), jogadores: [], estado: "esperando", turno: 0, pendentes: [], historico: [],
      hashes: new Map(), relogio: null, criada: Date.now(), vaziaDesde: null };
    salas.set(sala.codigo, sala);
    registrar("sala criada", sala.codigo);
    return entrarNaSala(ws, sala, nome);
  }

  function entrarNaSala(ws, sala, nome) {
    if (sala.jogadores.length >= MAX_JOGADORES) return enviar(ws, { t: "erro", motivo: "Sala cheia." });
    if (sala.estado !== "esperando") return enviar(ws, { t: "erro", motivo: "A partida já começou." });
    const usados = new Set(sala.jogadores.map(j => j.numero));
    const jogador = { numero: [1, 2].find(n => !usados.has(n)), nome: String(nome || "Jogador").slice(0, 20), ws, pronto: false, chave: crypto.randomBytes(12).toString("hex"), saiuEm: null, ordens: [] };
    sala.jogadores.push(jogador); sala.vaziaDesde = null;
    ws.sala = sala; ws.jogador = jogador;
    enviar(ws, { t: "sala", codigo: sala.codigo, semente: sala.semente, voce: jogador.numero, chave: jogador.chave, jogadores: resumoSala(sala), turnoMs: TURNO_MS });
    paraTodos(sala, { t: "jogadores", jogadores: resumoSala(sala) });
    return sala;
  }

  function comecar(sala) {
    sala.estado = "jogando"; sala.turno = 0;
    paraTodos(sala, { t: "comecar", semente: sala.semente, turnoMs: TURNO_MS, jogadores: resumoSala(sala) });
    registrar("partida começou", sala.codigo);
    sala.relogio = setInterval(() => fecharTurno(sala), TURNO_MS);
  }

  function fecharTurno(sala) {
    if (sala.estado !== "jogando") return;
    if (sala.jogadores.some(j => !j.ws)) return; // alguém caiu: a partida espera (os dois param juntos)
    const turno = { n: sala.turno++, ordens: sala.pendentes };
    sala.pendentes = [];
    sala.historico.push(turno);
    paraTodos(sala, { t: "turno", n: turno.n, ordens: turno.ordens });
  }

  function receberHash(sala, jogador, passo, h) {
    if (!Number.isInteger(passo) || typeof h !== "string") return;
    let porPasso = sala.hashes.get(passo);
    if (!porPasso) { porPasso = new Map(); sala.hashes.set(passo, porPasso); }
    porPasso.set(jogador.numero, h);
    if (porPasso.size === sala.jogadores.length) {
      const valores = new Set(porPasso.values());
      if (valores.size > 1) { paraTodos(sala, { t: "dessincronia", passo, hashes: Object.fromEntries(porPasso) }); registrar("DESSINCRONIA", sala.codigo, passo); }
      else paraTodos(sala, { t: "conferido", passo });
      sala.hashes.delete(passo);
      for (const p of sala.hashes.keys()) if (p < passo - 2000) sala.hashes.delete(p);
    }
  }

  function receberOrdem(sala, jogador, ordem) {
    if (sala.estado !== "jogando" || !ordem || typeof ordem.t !== "string") return;
    const agora = Date.now();
    jogador.ordens = jogador.ordens.filter(t => agora - t < 1000);
    if (jogador.ordens.length >= MAX_ORDENS_POR_SEGUNDO) return enviar(jogador.ws, { t: "aviso", motivo: "Ordens demais por segundo." });
    jogador.ordens.push(agora);
    sala.pendentes.push({ ...ordem, j: jogador.numero }); // o servidor carimba quem mandou: ninguém manda pelo outro
  }

  function saiu(ws) {
    const sala = ws.sala, jogador = ws.jogador;
    if (!sala || !jogador || jogador.ws !== ws) return;
    jogador.ws = null; jogador.saiuEm = Date.now();
    if (sala.estado === "esperando") sala.jogadores = sala.jogadores.filter(j => j !== jogador);
    paraTodos(sala, { t: sala.estado === "jogando" ? "caiu" : "jogadores", numero: jogador.numero, jogadores: resumoSala(sala), esperaMs: ESPERA_VOLTA_MS });
    if (!sala.jogadores.some(j => j.ws)) sala.vaziaDesde = Date.now();
  }

  function voltar(ws, codigo, chave) {
    const sala = salas.get(String(codigo || "").toUpperCase());
    const jogador = sala && sala.jogadores.find(j => j.chave === chave);
    if (!jogador) return enviar(ws, { t: "erro", motivo: "Não foi possível voltar para essa partida." });
    if (jogador.ws && jogador.ws !== ws) { try { jogador.ws.close(); } catch (e) { /* ok */ } }
    jogador.ws = ws; jogador.saiuEm = null; ws.sala = sala; ws.jogador = jogador; sala.vaziaDesde = null;
    // quem volta recebe a partida inteira em ordens e refaz tudo até o turno atual
    enviar(ws, { t: "retomar", codigo: sala.codigo, semente: sala.semente, voce: jogador.numero, turnoMs: TURNO_MS, turnos: sala.historico, jogadores: resumoSala(sala) });
    paraTodos(sala, { t: "voltou", numero: jogador.numero, jogadores: resumoSala(sala) });
  }

  // ------------------------------------------------------------------ saguão: quem está online e convites
  const saguao = new Map(); // id -> ws (jogadores no menu, sem partida)
  const convites = new Map(); // cid -> { de, para, criado }
  const livre = ws => saguao.has(ws.idSaguao) && !ws.sala;
  function listaOnline() { return [...saguao.values()].filter(livre).map(w => ({ id: w.idSaguao, nome: w.nome })); }
  let avisoAgendado = null;
  function avisarSaguao() { // junta várias mudanças num aviso só
    if (avisoAgendado) return;
    avisoAgendado = setTimeout(() => { avisoAgendado = null; const lista = listaOnline(); for (const w of saguao.values()) if (livre(w)) enviar(w, { t: "online", jogadores: lista.filter(j => j.id !== w.idSaguao) }); }, 150);
  }
  function entrarNoSaguao(ws, nome) {
    if (!ws.idSaguao) { let id; do { id = crypto.randomBytes(4).toString("hex"); } while (saguao.has(id)); ws.idSaguao = id; }
    ws.nome = String(nome || "Rei").replace(/[<>]/g, "").trim().slice(0, 18) || "Rei";
    saguao.set(ws.idSaguao, ws);
    enviar(ws, { t: "bem-vindo", id: ws.idSaguao, nome: ws.nome });
    avisarSaguao();
  }
  function sairDoSaguao(ws) {
    if (!ws.idSaguao || !saguao.has(ws.idSaguao)) return;
    saguao.delete(ws.idSaguao);
    for (const [cid, c] of convites) if (c.de === ws || c.para === ws) { convites.delete(cid); enviar(c.de === ws ? c.para : c.de, { t: "convite-cancelado", cid }); }
    avisarSaguao();
  }
  function convidar(ws, para) {
    const alvo = saguao.get(para);
    if (!livre(ws)) return enviar(ws, { t: "erro", motivo: "Entre no saguão primeiro." });
    if (!alvo || !livre(alvo) || alvo === ws) return enviar(ws, { t: "erro", motivo: "Esse jogador não está mais disponível." });
    for (const c of convites.values()) if (c.de === ws && c.para === alvo) return;
    const cid = crypto.randomBytes(6).toString("hex");
    convites.set(cid, { de: ws, para: alvo, criado: Date.now() });
    enviar(alvo, { t: "convite", cid, de: { id: ws.idSaguao, nome: ws.nome } });
    enviar(ws, { t: "convite-enviado", cid, para: { id: alvo.idSaguao, nome: alvo.nome } });
  }
  function responder(ws, cid, aceito) {
    const c = convites.get(cid);
    if (!c || c.para !== ws) return enviar(ws, { t: "erro", motivo: "Esse convite já não vale." });
    convites.delete(cid);
    if (!aceito) return enviar(c.de, { t: "recusado", cid, por: ws.nome });
    if (!livre(c.de)) return enviar(ws, { t: "erro", motivo: "Quem convidou já saiu." });
    // quem convidou é o jogador 1 (vila de cá), quem aceitou é o 2 (vila de lá); começa direto
    for (const [outro, o] of convites) if (o.de === c.de || o.para === c.de || o.de === ws || o.para === ws) { convites.delete(outro); enviar(o.de === c.de || o.de === ws ? o.para : o.de, { t: "convite-cancelado", cid: outro }); }
    const sala = criarSala(c.de, c.de.nome);
    entrarNaSala(ws, sala, ws.nome);
    for (const j of sala.jogadores) j.pronto = true;
    avisarSaguao();
    comecar(sala);
  }

  // ------------------------------------------------------------------ WebSocket
  const wss = new WebSocketServer({ server: servidorHttp, path: "/ws", maxPayload: MAX_MENSAGEM });
  wss.on("connection", ws => {
    ws.vivo = true; ws.on("pong", () => { ws.vivo = true; });
    ws.on("message", dados => {
      let m; try { m = JSON.parse(dados); } catch (e) { return enviar(ws, { t: "erro", motivo: "Mensagem inválida." }); }
      const sala = ws.sala, jogador = ws.jogador;
      switch (m && m.t) {
        case "ola": if (!sala) entrarNoSaguao(ws, m.nome); break;
        case "convidar": convidar(ws, String(m.para || "")); break;
        case "responder": responder(ws, String(m.cid || ""), m.aceito === true); break;
        case "criar": if (!sala) { criarSala(ws, m.nome); avisarSaguao(); } break;
        case "entrar": {
          if (sala) break;
          const alvo = salas.get(String(m.codigo || "").toUpperCase().trim());
          if (!alvo) enviar(ws, { t: "erro", motivo: "Sala não encontrada. Confira o código." }); else { entrarNaSala(ws, alvo, m.nome); avisarSaguao(); }
          break;
        }
        case "voltar": if (!sala) voltar(ws, m.codigo, m.chave); break;
        case "pronto":
          if (!sala || sala.estado !== "esperando") break;
          jogador.pronto = m.pronto !== false;
          paraTodos(sala, { t: "jogadores", jogadores: resumoSala(sala) });
          if (sala.jogadores.length === MAX_JOGADORES && sala.jogadores.every(j => j.pronto)) comecar(sala);
          break;
        case "ordem": if (sala) receberOrdem(sala, jogador, m.ordem); break;
        case "hash": if (sala) receberHash(sala, jogador, m.passo, m.h); break;
        case "sair": ws.close(); break;
        case "ping": enviar(ws, { t: "pong", hora: m.hora }); break;
        default: enviar(ws, { t: "erro", motivo: "Pedido desconhecido." });
      }
    });
    ws.on("close", () => { sairDoSaguao(ws); saiu(ws); });
  });

  // conexões mortas e salas abandonadas
  const faxina = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.vivo) { ws.terminate(); continue; } ws.vivo = false; try { ws.ping(); } catch (e) { /* ok */ } }
    const agora = Date.now();
    for (const [cid, c] of convites) if (agora - c.criado > 60_000) { convites.delete(cid); enviar(c.de, { t: "convite-cancelado", cid }); enviar(c.para, { t: "convite-cancelado", cid }); }
    for (const [codigo, sala] of salas) {
      if (sala.estado === "jogando") for (const j of sala.jogadores) if (!j.ws && j.saiuEm && agora - j.saiuEm > ESPERA_VOLTA_MS && sala.estado !== "fim") {
        sala.estado = "fim"; clearInterval(sala.relogio);
        paraTodos(sala, { t: "fim", motivo: "abandono", perdedor: j.numero });
      }
      if ((sala.vaziaDesde && agora - sala.vaziaDesde > SALA_VAZIA_MS) || agora - sala.criada > 6 * 3600_000) { clearInterval(sala.relogio); salas.delete(codigo); registrar("sala removida", codigo); }
    }
  }, 15_000);

  return {
    ouvir: () => new Promise(ok => servidorHttp.listen(porta, () => ok(servidorHttp.address().port))),
    fechar: () => new Promise(ok => { clearInterval(faxina); for (const s of salas.values()) clearInterval(s.relogio); for (const ws of wss.clients) ws.terminate(); wss.close(); servidorHttp.close(() => ok()); }),
    salas, saguao
  };
}

if (require.main === module) {
  const s = criarServidor();
  s.ouvir().then(p => console.log("Aldeia CC — servidor de salas na porta " + p + " (jogo em " + RAIZ + ")"));
}
module.exports = { criarServidor, TURNO_MS };

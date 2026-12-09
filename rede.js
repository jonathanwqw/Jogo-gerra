"use strict";
// Multiplayer — etapa 2: conexão do navegador com o servidor de salas.
// Fluxo: Criar sala / Entrar com código → os dois tocam "Pronto" → o servidor manda "comecar"
// com a semente → a página recarrega com ?semente=&sala=&chave= (mundo novo, idêntico nos dois)
// → ao carregar, pede "voltar" e recebe os turnos (o mesmo caminho serve para reconectar).
const Rede = (() => {
  const CHAVE_LOCAL = "aldeia-sala";
  function urlPadrao() {
    if (typeof location === "undefined" || !location.host) return null;
    return (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws";
  }
  function conectar(url = urlPadrao(), eventos = {}) {
    const Ws = typeof WebSocket !== "undefined" ? WebSocket : null;
    if (!Ws || !url) throw new Error("Sem WebSocket neste ambiente.");
    const ws = new Ws(url), fila = [], info = { codigo: null, voce: null, semente: null, chave: null, jogadores: [], partida: null };
    const emitir = (nome, dado) => { try { eventos[nome] && eventos[nome](dado, info); } catch (e) { console.warn("evento", nome, e); } };
    const mandar = m => { const t = JSON.stringify(m); if (ws.readyState === 1) ws.send(t); else fila.push(t); };
    ws.onopen = () => { while (fila.length) ws.send(fila.shift()); emitir("aberta"); };
    ws.onclose = () => emitir("fechada");
    ws.onerror = () => emitir("falha");
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data)); } catch (e) { return; }
      switch (m.t) {
        case "sala":
          Object.assign(info, { codigo: m.codigo, voce: m.voce, semente: m.semente, chave: m.chave, jogadores: m.jogadores });
          try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ codigo: m.codigo, chave: m.chave })); } catch (e) { /* sem armazenamento */ }
          break;
        case "jogadores": case "caiu": case "voltou": info.jogadores = m.jogadores || info.jogadores; break;
        case "retomar":
          Object.assign(info, { codigo: m.codigo, voce: m.voce, semente: m.semente, jogadores: m.jogadores });
          if (info.partida) for (const t of m.turnos) info.partida.receber(t.n, t.ordens);
          break;
        case "turno": if (info.partida) info.partida.receber(m.n, m.ordens); break;
      }
      emitir(m.t, m);
    };
    return {
      info,
      ola: nome => mandar({ t: "ola", nome }),
      convidar: id => mandar({ t: "convidar", para: id }),
      responder: (cid, aceito) => mandar({ t: "responder", cid, aceito }),
      criar: nome => mandar({ t: "criar", nome }),
      entrar: (codigo, nome) => mandar({ t: "entrar", codigo, nome }),
      pronto: (sim = true) => mandar({ t: "pronto", pronto: sim }),
      voltar: (codigo, chave) => { info.chave = chave; mandar({ t: "voltar", codigo, chave }); },
      ordem: ordem => mandar({ t: "ordem", ordem }),
      hash: (passo, h) => mandar({ t: "hash", passo, h }),
      // liga a simulação local aos turnos da sala
      jogar(v) { if (typeof Multijogador !== "undefined" && Multijogador.mundo) v = Multijogador.mundo; info.partida = Lockstep.partida(v, { enviarHash: (p, h) => mandar({ t: "hash", passo: p, h }) }); Lockstep.partidaAtual = info.partida; return info.partida; },
      fechar: () => { try { ws.close(); } catch (e) { /* ok */ } },
      get aberta() { return ws.readyState === 1; }
    };
  }
  // URL para (re)carregar a página já dentro da partida
  const urlDaPartida = (semente, codigo, chave) => "?semente=" + semente + "&sala=" + encodeURIComponent(codigo) + "&chave=" + encodeURIComponent(chave);
  function salaDaURL() {
    try { const q = new URLSearchParams(location.search); return q.get("sala") && q.get("chave") ? { codigo: q.get("sala"), chave: q.get("chave"), semente: +q.get("semente"), eu: +q.get("eu") === 2 ? 2 : 1 } : null; } catch (e) { return null; }
  }
  return { conectar, urlPadrao, urlDaPartida, salaDaURL };
})();
// Página aberta com ?semente=&sala=&chave=: entra direto na partida (começo ou reconexão).
if (typeof document !== "undefined" && typeof innerWidth === "number" && typeof location !== "undefined") {
  const sala = Rede.salaDaURL();
  if (sala) {
    const ligar = () => {
      if (typeof village === "undefined") return;
      const r = Rede.conectar(undefined, {
        fechada: () => typeof showToast === "function" && showToast("Conexão com a sala perdida. Recarregue para voltar."),
        dessincronia: m => { console.error("Dessincronia no passo", m.passo, m.hashes); if (typeof Multijogador !== "undefined") Multijogador.dessinc = true; },
        fim: m => typeof showToast === "function" && showToast(m.motivo === "abandono" ? "O adversário abandonou a partida." : "Fim de partida."),
        caiu: m => typeof showToast === "function" && showToast("O outro jogador caiu. A partida espera por ele."),
        voltou: () => typeof showToast === "function" && showToast("O outro jogador voltou."),
        erro: m => typeof showToast === "function" && showToast(m.motivo)
      });
      if (typeof Multijogador !== "undefined") Multijogador.preparar(village, sala.eu); // PvP: o jogador 2 assume a vila de lá
      r.jogar(village); r.voltar(sala.codigo, sala.chave); globalThis.salaAtual = r;
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else setTimeout(ligar, 0);
  }
}

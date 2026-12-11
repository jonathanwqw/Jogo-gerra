"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

test("Drive: autoriza pasta privada, recupera a cópia e envia o progresso tipado", async () => {
  const listeners = new Map(), memoria = new Map(), pedidos = [];
  const dados = { formato: 1, perfil: "a".repeat(32), tempos: { solo: 71, online: 17 },
    trofeus: { trofeus: 7, assinatura: "a".repeat(64) },
    save: { meta: { versao: "V187", quando: 5 }, nos: [{ t: "ta", c: "Uint8Array", v: [3, 7] }] } };
  const storage = { getItem: k => memoria.get(k) || null, setItem: (k, v) => memoria.set(k, v), removeItem: k => memoria.delete(k) };
  let escopo, importado, tempos, aberturas = 0, impedirLogin = true, scripts = 0;
  const ctx = vm.createContext({
    crypto, AbortSignal, URLSearchParams, Event, console, VERSAO_SAVE: "V187",
    localStorage: storage, sessionStorage: storage, setInterval() {}, setTimeout, clearTimeout,
    addEventListener: (tipo, fn) => listeners.set(tipo, fn), dispatchEvent() {},
    document: { createElement: () => ({}), head: { append: node => { scripts++; node.onload(); } } },
    google: { accounts: { oauth2: {
      initTokenClient: op => {
        escopo = op.scope;
        return { requestAccessToken() {
          aberturas++;
          if (impedirLogin) op.error_callback({ type: "popup_closed" });
          else op.callback({ access_token: "teste", expires_in: 3600 });
        } };
      },
      hasGrantedAllScopes: () => true
    } } },
    Rede: {
      perfilDoDrive: p => p || "a".repeat(32),
      importarTempos: t => { tempos = t; },
      temposDeJogo: () => tempos
    },
    Salvar: {
      importarNuvem: s => { importado = s; return true; },
      exportarNuvem: () => Promise.resolve(importado)
    },
    fetch: async (url, options) => {
      pedidos.push({ url, options });
      if (url === "/google-config") return Response.json({ clientId: "teste.apps.googleusercontent.com" });
      if (url === "/ranking-sessao") return Response.json({ id: "a".repeat(64), ticket: "ticket de teste" });
      if (url.endsWith("/userinfo")) return Response.json({ sub: "perfil-teste" });
      if (url.includes("/files?")) return Response.json({ files: [{ id: "copia", name: "aldeia-cc-outro.json" }] });
      if (url.endsWith("?alt=media")) return Response.json(dados);
      if (url.includes("uploadType=multipart")) return Response.json({ id: "novo" });
      throw Error(url);
    }
  });
  const codigo = fs.readFileSync(path.join(__dirname, "..", "drive-jogador.js"), "utf8");
  vm.runInContext(codigo, ctx);
  assert.equal(vm.runInContext("DriveJogador.etapaEntrada", ctx), "carregando");
  await listeners.get("DOMContentLoaded")();
  assert.equal(vm.runInContext("DriveJogador.etapaEntrada", ctx), "pedir");
  assert.equal(aberturas, 0);
  vm.runInContext("DriveJogador.entrar()", ctx);
  assert.equal(vm.runInContext("DriveJogador.etapaEntrada", ctx), "erro");
  impedirLogin = false;
  vm.runInContext("DriveJogador.entrar()", ctx);
  for (let i = 0; i < 30 && !pedidos.some(p => p.url.includes("uploadType")); i++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.match(escopo, /drive\.appdata/);
  assert.deepEqual(Array.from(importado.nos[0].v), [3, 7]);
  assert.equal(importado.nos[0].v.constructor.name, "Uint8Array");
  assert.equal(tempos.solo, 71);
  const upload = pedidos.find(p => p.url.includes("uploadType"));
  assert.match(upload.options.body, /"parents":\["appDataFolder"\]/);
  assert.match(upload.options.body, /"v":\[3,7\]/);
  assert.match(upload.options.body, /"trofeus":\{"trofeus":7/);
  assert.equal(pedidos[0].options.headers, undefined);
  assert.equal(vm.runInContext("DriveJogador.ativo", ctx), true);
  assert.equal(vm.runInContext("DriveJogador.etapaEntrada", ctx), "pronto");
  assert.equal(aberturas, 2);
  assert.equal(scripts, 1);
});

test("Drive: o 403 mantém a conta e só permite envio após recuperar a leitura", async () => {
  const listeners = new Map(), memoria = new Map(), operacoes = [];
  const storage = { getItem: k => memoria.get(k) || null, setItem: (k, v) => memoria.set(k, v), removeItem: k => memoria.delete(k) };
  let agora = Date.now(), apiHabilitada = false;
  const ctx = vm.createContext({
    Date: class extends Date { static now() { return agora; } }, crypto, AbortSignal, URLSearchParams, Event,
    localStorage: storage, sessionStorage: storage, setInterval() {}, setTimeout, clearTimeout,
    addEventListener: (tipo, fn) => listeners.set(tipo, fn), dispatchEvent() {},
    document: { createElement: () => ({}), head: { append: node => node.onload() } },
    google: { accounts: { oauth2: {
      initTokenClient: op => ({ requestAccessToken() { op.callback({ access_token: "teste", expires_in: 3600 }); } }),
      hasGrantedAllScopes: () => true
    } } },
    Rede: { perfilDoDrive() {}, temposDeJogo: () => ({ solo: 0, online: 0 }) },
    Salvar: { exportarNuvem: async () => null },
    fetch: async url => {
      if (url === "/google-config") return Response.json({ clientId: "teste.apps.googleusercontent.com" });
      if (url === "/ranking-sessao") return Response.json({ id: "a".repeat(64), ticket: "sessao verificada" });
      if (url.endsWith("/userinfo")) return Response.json({ sub: "perfil-teste" });
      if (url.includes("/files?spaces=")) {
        operacoes.push("ler");
        return apiHabilitada ? Response.json({ files: [] }) : Response.json({ error: { details: [{ reason: "SERVICE_DISABLED" }] } }, { status: 403 });
      }
      if (url.includes("uploadType=multipart")) { operacoes.push("enviar"); return Response.json({ id: "novo" }); }
      throw Error(url);
    }
  });
  const executar = codigo => vm.runInContext(codigo, ctx);
  executar(fs.readFileSync(path.join(__dirname, "..", "drive-jogador.js"), "utf8"));
  await listeners.get("DOMContentLoaded")();
  executar("DriveJogador.entrar()");
  for (let i = 0; i < 20 && executar("DriveJogador.etapaEntrada") !== "pronto"; i++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(executar("DriveJogador.etapaEntrada"), "pronto");
  assert.equal(executar("DriveJogador.ticketRanking"), "sessao verificada");
  assert.equal(executar("DriveJogador.ativo"), false);
  assert.match(executar("DriveJogador.status"), /API Google Drive está desativada/);
  assert.equal(await executar("DriveJogador.sincronizar()"), false);
  assert.deepEqual(operacoes, ["ler"]);
  apiHabilitada = true;
  agora += 60_001;
  assert.equal(await executar("DriveJogador.sincronizar()"), true);
  assert.equal(executar("DriveJogador.ativo"), true);
  assert.deepEqual(operacoes, ["ler", "ler", "enviar"]);
});

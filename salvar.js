"use strict";
// =========================================================
// Aldeia CC — V171: SAVE NO NAVEGADOR (por versão)
// - Guarda a partida inteira no IndexedDB do navegador (cabe bem mais que o localStorage).
// - Cada save leva a VERSÃO do jogo. Abriu uma versão nova? Os saves de versões antigas são
//   preservados. O menu avisa que são de outra versão e não permite continuá-los.
// - Salva sozinho a cada 2 minutos de jogo, e quando você volta ao menu ("Salvar e sair").
// - "Continuar" no menu inicial carrega o último save; "Novo jogo" começa outra partida.
//
// Como funciona por dentro:
//   salvar  → percorre todos os objetos a partir da vila (unidades, prédios, IA do Caldrogo,
//             história, missões...) e grava uma lista de "nós" com referências entre eles.
//             Funções, imagens e canvases não vão (são refeitos).
//   carregar → o jogo já montou uma partida nova (com todas as funções e ligações certas);
//             o save é COPIADO por cima dela, objeto por objeto, mantendo as funções da partida
//             nova. Objetos que só existem no save nascem com a classe certa.
// =========================================================
const VERSAO_JOGO = "V187";
// Atualizar quando mudarem o protocolo ou as regras que os clientes simulam em conjunto.
const VERSAO_REDE = "V187-sincronia-2";
const VERSAO_SAVE = "V187"; // V191 mantém o formato e lê partidas locais da V187.
const SAVE = { banco: "aldeia-cc", loja: "saves", chave: "continuar", autosave: 120, manter: new Set(["decos", "listeners"]),
  // classes que são só "máquina" (filas de caminho, áreas de trabalho): ficam as da partida nova, vazias
  classesNovas: new Set(["NavigationQueue", "RouteWorkspace", "SeparationGrid", "CombatSectors", "AIProximity"]) };

const Salvar = (() => {
  const MANTER = { $x: 1 };          // "fica o que a partida nova tem" (canvas, imagem, áudio...)
  const nomeDe = o => (o && o.constructor && o.constructor !== Object ? o.constructor.name : null);
  function ehTela(o) {
    const c = o.constructor?.name || "";
    return (typeof Node !== "undefined" && o instanceof Node) || /Canvas|Context|Image|Audio|WebGL|Worker|Bitmap|Element|Path2D|Promise|Gradient|Pattern/.test(c) || o instanceof WeakMap || o instanceof WeakSet;
  }
  // tabelas fixas do jogo: salvas como nome ("UNIT_TYPES.espadachim"), não como cópia
  function global(nome) { try { return Function('return typeof ' + nome + ' !== "undefined" ? ' + nome + ' : undefined')(); } catch (e) { return undefined; } }
  let K = null;
  function constantes() {
    if (K) return K;
    K = new Map();
    const add = (o, p) => { if (o && typeof o === "object" && !K.has(o)) K.set(o, p); };
    for (const nome of ["UNIT_TYPES", "BUILDINGS", "SQUADS", "RESOURCE", "ALQUIMIA", "MISSOES"]) {
      const t = global(nome); if (!t) continue; add(t, nome);
      for (const k of Object.keys(t)) add(t[k], nome + "." + k);
    }
    const P = global("POCOES"); if (P?.tipos) for (const k of Object.keys(P.tipos)) add(P.tipos[k], "POCOES.tipos." + k);
    return K;
  }
  function constante(caminho) { const [g, ...resto] = caminho.split("."); let o = global(g); for (const k of resto) o = o?.[k]; return o; }

  // ------------------------------------------------------------ salvar
  function serializar(raiz) {
    const ids = new Map(), nos = [], fila = [], KK = constantes();
    const ref = v => {
      if (v === null || typeof v !== "object") return typeof v === "number" && !Number.isFinite(v) ? { $n: String(v) } : v;
      if (KK.has(v)) return { $k: KK.get(v) };
      if (Object.prototype.toString.call(v) === "[object Generator]") return null;   // tarefa em andamento (gerador): recomeça do zero
      if (ehTela(v)) return MANTER;
      if (SAVE.classesNovas.has(nomeDe(v))) return MANTER;
      // cache de desenho (um objeto que guarda um canvas, ex.: renderSprite): não vai; é refeito
      if (Object.getPrototypeOf(v) === Object.prototype && Object.keys(v).length <= 12) for (const k in v) { const x = v[k]; if (x && typeof x === "object" && ehTela(x)) return MANTER; }
      let id = ids.get(v); if (id === undefined) { id = nos.length; ids.set(v, id); nos.push(null); fila.push(v); }
      return { $r: id };
    };
    // propriedades próprias de um Map/Set de classe própria (ex.: TerrainNodes.revision)
    const extras = o => { const p = {}; for (const k of Object.keys(o)) { const x = o[k]; if (typeof x !== "function") p[k] = ref(x); } return p; };
    ref(raiz);
    for (let i = 0; i < fila.length; i++) {
      const o = fila[i], id = ids.get(o);
      let no;
      if (ArrayBuffer.isView(o)) no = { t: "ta", c: o.constructor.name, v: o.slice() };
      else if (Array.isArray(o)) no = { t: "a", c: nomeDe(o) === "Array" ? null : nomeDe(o), v: o.map(ref) };
      else if (o instanceof Map) no = { t: "m", c: nomeDe(o) === "Map" ? null : nomeDe(o), v: [...o].map(([k, x]) => [ref(k), ref(x)]), p: extras(o) };
      else if (o instanceof Set) no = { t: "s", c: nomeDe(o) === "Set" ? null : nomeDe(o), v: [...o].map(ref), p: extras(o) };
      else {
        const p = {};
        for (const k of Object.keys(o)) { const x = o[k]; if (typeof x === "function" || SAVE.manter.has(k)) continue; p[k] = ref(x); }
        no = { t: "o", c: nomeDe(o), p };
      }
      nos[id] = no;
    }
    return nos;
  }

  // ------------------------------------------------------------ carregar (copia por cima da partida nova)
  function restaurar(nos, vivo) {
    const alvo = new Array(nos.length), usados = new Set();
    // protótipos e objetos "com funções próprias" da partida nova, por nome de classe
    const prototipos = new Map(), comFuncoes = new Map();
    {
      const vistos = new Set(), pilha = [vivo];
      while (pilha.length) {
        const o = pilha.pop(); if (!o || typeof o !== "object" || vistos.has(o) || ehTela(o)) continue; vistos.add(o);
        const n = nomeDe(o);
        if (n && !prototipos.has(n)) prototipos.set(n, Object.getPrototypeOf(o));
        if (n && !Array.isArray(o) && Object.keys(o).some(k => typeof o[k] === "function")) { if (!comFuncoes.has(n)) comFuncoes.set(n, []); comFuncoes.get(n).push(o); }
        if (ArrayBuffer.isView(o)) continue;
        if (o instanceof Map) { for (const [k, v] of o) { pilha.push(k); pilha.push(v); } continue; }
        if (o instanceof Set) { for (const v of o) pilha.push(v); continue; }
        for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === "object") pilha.push(v); }
      }
    }
    const mesmoTipo = (n, f) => {
      if (!f || typeof f !== "object" || usados.has(f) || Object.isFrozen(f) || ehTela(f)) return false;
      if (n.t === "a") return Array.isArray(f) && (n.c || "Array") === f.constructor.name;
      if (n.t === "m") return f instanceof Map && (n.c || "Map") === f.constructor.name;
      if (n.t === "s") return f instanceof Set && (n.c || "Set") === f.constructor.name;
      if (n.t === "ta") return ArrayBuffer.isView(f) && f.constructor.name === n.c && f.length === n.v.length;
      return !Array.isArray(f) && !(f instanceof Map) && !(f instanceof Set) && !ArrayBuffer.isView(f) && nomeDe(f) === (n.c || null);
    };
    const novo = (n, dados) => {
      // Map/Set/Array de classe própria: cria com a classe certa sem rodar o construtor dela
      const sub = (Base) => { const C = n.c && (global(n.c) || prototipos.get(n.c)?.constructor); return C ? Reflect.construct(Base, [], C) : new Base(); };
      if (n.t === "a") return sub(Array); if (n.t === "m") return sub(Map); if (n.t === "s") return sub(Set);
      if (n.t === "ta") return n.v;
      if (!n.c) return {};
      // uma instância da partida nova que tem funções próprias (ex.: o Caldrogo, o comandante dele): reaproveita
      const lista = comFuncoes.get(n.c);
      if (lista) { const time = dados?.p?.team; const i = lista.findIndex(o => !usados.has(o) && (time === undefined || o.team === time)); if (i >= 0) { const o = lista[i]; usados.add(o); return o; } }
      const C = global(n.c), proto = C?.prototype || prototipos.get(n.c);
      return proto ? Object.create(proto) : {};
    };
    // fase 1: casa cada nó com um objeto (o do mesmo lugar na partida nova, ou um novo)
    // em largura (BFS): o caminho mais curto até cada objeto decide com quem ele casa
    const pilha = [[0, vivo]];
    for (let qi = 0; qi < pilha.length; qi++) {
      const [id, f] = pilha[qi];
      if (alvo[id] !== undefined) continue;
      const n = nos[id], igual = mesmoTipo(n, f);
      let t;
      if (igual) { t = f; usados.add(f); } else t = novo(n, n);
      alvo[id] = t;
      const filho = (r, ff) => { if (r && typeof r === "object" && r.$r !== undefined && alvo[r.$r] === undefined) pilha.push([r.$r, ff]); };
      if (n.t === "o") for (const k in n.p) filho(n.p[k], t[k]);
      else if (n.t === "a") n.v.forEach((r, i) => filho(r, igual ? f[i] : undefined));
      else if (n.t === "m") for (const [rk, rv] of n.v) { filho(rk); filho(rv, igual && (rk === null || typeof rk !== "object") ? f.get(rk) : undefined); }
      else if (n.t === "s") for (const r of n.v) filho(r);
    }
    for (let id = 0; id < nos.length; id++) if (alvo[id] === undefined) alvo[id] = novo(nos[id], nos[id]);
    // fase 2: copia os dados
    const val = r => {
      if (r === null || typeof r !== "object") return r;
      if (r.$r !== undefined) return alvo[r.$r];
      if (r.$k) return constante(r.$k);
      if (r.$n) return Number(r.$n);
      if (r.$x) return MANTER;
      return r;
    };
    for (let id = 0; id < nos.length; id++) {
      const n = nos[id], t = alvo[id];
      if (n.t === "ta") { if (t !== n.v) t.set(n.v); continue; }
      if (n.t === "a") { t.length = 0; for (const r of n.v) { const x = val(r); t.push(x === MANTER ? null : x); } continue; }
      if (n.t === "m") { Map.prototype.clear.call(t); for (const [rk, rv] of n.v) { const x = val(rv); Map.prototype.set.call(t, val(rk), x === MANTER ? null : x); } for (const k in n.p || {}) { const x = val(n.p[k]); if (x !== MANTER) t[k] = x; } continue; }
      if (n.t === "s") { Set.prototype.clear.call(t); for (const r of n.v) Set.prototype.add.call(t, val(r)); for (const k in n.p || {}) { const x = val(n.p[k]); if (x !== MANTER) t[k] = x; } continue; }
      for (const k of Object.keys(t)) {
        if (k in n.p || SAVE.manter.has(k)) continue;
        const x = t[k]; if (typeof x === "function" || (x && typeof x === "object" && ehTela(x))) continue;
        try { delete t[k]; } catch (e) { /* propriedade fixa */ }
      }
      for (const k in n.p) { const x = val(n.p[k]); if (x === MANTER) continue; try { t[k] = x; } catch (e) { /* só leitura */ } }
    }
    return alvo[0];
  }

  // ------------------------------------------------------------ banco (IndexedDB)
  function abrir() {
    return new Promise((ok, erro) => {
      if (typeof indexedDB === "undefined") return erro(new Error("sem IndexedDB"));
      let r; try { r = indexedDB.open(SAVE.banco, 1); } catch (e) { return erro(e); }
      r.onupgradeneeded = () => r.result.createObjectStore(SAVE.loja);
      r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    });
  }
  async function op(modo, fn) {
    const db = await abrir();
    return new Promise((ok, erro) => {
      const tx = db.transaction(SAVE.loja, modo), loja = tx.objectStore(SAVE.loja); let out;
      const r = fn(loja); if (r) r.onsuccess = () => { out = r.result; };
      tx.oncomplete = () => { db.close(); ok(out); }; tx.onerror = () => { db.close(); erro(tx.error); }; tx.onabort = () => { db.close(); erro(tx.error); };
    });
  }
  // Entrada antiga mantida por compatibilidade. A limpeza automática está desativada.
  async function limparVersoesAntigas() { return []; }
  const metadados = (s,chave) => ({...(s?.meta || {}),versao:s?.meta?.versao || "desconhecida",chave,
    compativel:chave === SAVE.chave && s?.meta?.versao === VERSAO_SAVE,versaoAtual:VERSAO_JOGO});
  async function info() {
    try {
      const atual = await op("readonly", l => l.get(SAVE.chave));
      if (atual !== undefined) return metadados(atual,SAVE.chave);
      // Alguns pacotes antigos usavam outras chaves. Mostra o aviso mesmo sem slot ativo.
      const chaves = await op("readonly", l => l.getAllKeys()) || [];
      let antigo = null;
      for (const chave of chaves) {
        const s = await op("readonly", l => l.get(chave));
        if (s !== undefined && s?.meta?.versao !== VERSAO_SAVE && (!antigo || (+s?.meta?.quando || 0) > (+antigo.quando || 0))) antigo = metadados(s,chave);
      }
      return antigo;
    } catch (e) { return null; }
  }
  // Cada novo jogo solicita um arquivo; autosaves da mesma partida só atualizam seu slot.
  let novaGeracao = 0, geracaoSalva = 0;
  function novaPartida() { novaGeracao++; }
  async function gravarSave(novo,arquivarAtual) {
    const db = await abrir();
    return new Promise((ok,erro) => {
      const tx = db.transaction(SAVE.loja,"readwrite"), loja = tx.objectStore(SAVE.loja);
      tx.oncomplete = () => { db.close(); ok(); };
      tx.onerror = tx.onabort = () => { db.close(); erro(tx.error || new Error("Não foi possível preservar e gravar a partida.")); };
      const leitura = loja.get(SAVE.chave);
      leitura.onsuccess = () => {
        const anterior = leitura.result;
        if (anterior === undefined || (!arquivarAtual && anterior?.meta?.versao === VERSAO_SAVE)) { loja.put(novo,SAVE.chave); return; }
        // Busca uma chave livre: nenhum arquivo prévio é sobrescrito, mesmo com datas iguais.
        const prefixo = "arquivo:" + encodeURIComponent(String(anterior?.meta?.versao || "desconhecida")) + ":" + String(anterior?.meta?.quando || 0) + ":";
        const tentar = n => {
          const chave = prefixo + n, consulta = loja.count(chave);
          consulta.onsuccess = () => {
            if (consulta.result) { tentar(n+1); return; }
            loja.add(anterior,chave); loja.put(novo,SAVE.chave);
          };
        };
        tentar(0);
      };
      // Arquivo anterior e slot atual são gravados na mesma transação: falha reverte ambos.
    });
  }
  // ------------------------------------------------------------ salvar / carregar a partida atual
  let salvando = false, ultimoAuto = 0;
  async function salvar(motivo = "manual") {
    if (salvando || typeof village === "undefined" || !village?.hall) return false;
    if (village.result) return false;                         // partida acabou
    salvando = true;
    try {
      const geracao = novaGeracao, t0 = performance.now(), nos = serializar(village);
      const j = village.jornada;
      const meta = { versao: VERSAO_SAVE, quando: Date.now(), tempo: village.time, motivo, modo: typeof MODO_JORNADA !== "undefined" && MODO_JORNADA ? "historia" : "classico",
        objetivo: j?.objetivo || null, populacao: village.workers.length + village.units.filter(u => u.team === "jogador" && !u.dead).length, ms: 0 };
      meta.ms = Math.round(performance.now() - t0);
      await gravarSave({meta,nos},geracao !== geracaoSalva);
      geracaoSalva = geracao;
      ultimoAuto = village.time;
      globalThis.dispatchEvent?.(new Event("save-local-atualizado"));
      return meta;
    } catch (e) { console.warn("Save falhou:", e); return false; }
    finally { salvando = false; }
  }
  const exportarNuvem = () => op("readonly", l => l.get(SAVE.chave));
  async function importarNuvem(save) {
    if (save?.meta?.versao !== VERSAO_SAVE || !Array.isArray(save.nos) || !Number.isFinite(save.meta.quando)) return false;
    const atual = await exportarNuvem();
    if (atual?.meta?.quando >= save.meta.quando) return false;
    await gravarSave(save, true);
    return true;
  }
  async function carregar() {
    const s = await op("readonly", l => l.get(SAVE.chave));
    if (!s || s.meta?.versao !== VERSAO_SAVE) return false;
    restaurar(s.nos, village);
    depoisDeCarregar();
    ultimoAuto = village.time;
    return s.meta;
  }
  // o navegador deixa salvar? (no link do Claude e em aba anônima pode não deixar)
  let podeCache = null;
  async function disponivel() { if (podeCache !== null) return podeCache; try { await op("readonly", l => l.count()); podeCache = true; } catch (e) { podeCache = false; } return podeCache; }
  async function apagar() { try { await op("readwrite", l => l.delete(SAVE.chave)); } catch (e) { /* ok */ } }
  // refaz o que é só de tela depois de carregar
  function depoisDeCarregar() {
    const v = village;
    v.decos = Array.isArray(v.decos) ? v.decos : [];
    // pedidos de caminho em andamento ficaram na fila antiga: quem esperava pede de novo
    for (const lista of [v.workers, v.units, v.rival?.workers, v.gnomes?.workers]) for (const e of lista || []) {
      const esperava = e._navigationPending;
      if (esperava) { e._navigationPending = false; if (e.goal && !e.route?.length) e._navigationFailed = false; }
      if (e.isWorker && esperava && !e.route?.length) {
        const dono = (v.rival?.workers || []).includes(e) ? v.rival : v, t = e.target;
        try {
          if (e.task === "coletar" && t?.amount > 0 && dono.gather(e, t)) continue;
          if (e.task === "construir" && t && !t.dead && dono.sendToBuild(e, t)) continue;
        } catch (err) { /* segue ocioso */ }
        if (e.state === "andando") e.state = "ocioso";
      }
    }
    if (v.nodes && typeof v.nodes.revision === "number") v.nodes.revision++;
    if (v.jornada?.nevoa) v.jornada.nevoa.dirty = true;
    if (typeof view !== "undefined" && view) {
      view.recuperarChao?.("carregar");
      view.coastLayers = undefined;
      const h = v.hall; if (h) view.centerOn?.(h.x + 2, h.y + 2);
    }
    if (typeof selection !== "undefined") try { setSelection({ kind: "none" }); } catch (e) { /* ok */ }
    if (typeof gameClock !== "undefined") gameClock.reset(performance.now());
    try { if (v.jornada?.objetivo && v.jornada.ui?.objetivo) v.jornada.ui.objetivo(v.jornada.objetivo); } catch (e) { /* ok */ }
    try { if (typeof updateInterface === "function") updateInterface(); } catch (e) { /* ok */ }
  }
  // autosave a cada 2 minutos de jogo (não no meio de uma conversa da história)
  function passo() {
    if (typeof village === "undefined" || !village?.hall || village.result || salvando) return;
    if (typeof Lockstep !== "undefined" && Lockstep.ativo) return; // multiplayer: a partida vive no servidor (turnos), não no save
    if (typeof MenuInicial !== "undefined" && MenuInicial.aberto) return;
    if (village.jornada?.dialogo) return;
    if (village.time - ultimoAuto >= SAVE.autosave) { ultimoAuto = village.time; salvar("auto").then(m => { if (m) Salvar.avisar?.("Jogo salvo"); }); }
  }
  return { exportarNuvem, importarNuvem, serializar, restaurar, salvar, carregar, apagar, info, novaPartida, disponivel, limparVersoesAntigas, passo, depoisDeCarregar, avisar: null };
})();

if (typeof globalThis.updateInterface === "function") {
  Ganchos.camada(globalThis, "updateInterface", "salvar:auto", ui => function (...args) { const out = ui(...args); Salvar.passo(); return out; });
}
if (typeof document !== "undefined" && typeof indexedDB !== "undefined") Salvar.limparVersoesAntigas();

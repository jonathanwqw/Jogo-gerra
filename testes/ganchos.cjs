// V103 (item 7b): ganchos no lugar dos remendos.
// 1) o mecanismo (ordem, despacho por tipo, desligar/ligar, medir);
// 2) o jogo montado: mapa dos ganchos na ordem certa e nenhuma troca por fora;
// 3) trava: pontos com gancho não podem ser remendados à mão, e o total de remendos não cresce.
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.resolve(__dirname, "..");

// ---------- 1. mecanismo, isolado ----------
{
  const ctx = vm.createContext({ console: { warn() {} }, performance: { now: () => 0 } });
  vm.runInContext(fs.readFileSync(path.join(root, "ganchos.js"), "utf8") + "\nthis.Ganchos = Ganchos; this.global = globalThis;", ctx);
  const G = ctx.Ganchos, glob = ctx.global; // o objeto global visto de dentro do contexto
  ctx.trace = [];
  vm.runInContext("function desenhar(ctx, b, ghost = null) { trace.push('base:' + b.kind); return 'base'; } function passo(x) { trace.push('base'); return x; }", ctx);
  // camadas: a última registrada fica por fora
  G.camada(glob, "passo", "a", base => x => { ctx.trace.push("a"); return base(x) + 1; });
  G.camada(glob, "passo", "b", base => x => { ctx.trace.push("b"); return base(x) * 10; });
  ctx.trace.length = 0;
  assert.strictEqual(ctx.passo(1), 20); assert.deepStrictEqual([...ctx.trace], ["b", "a", "base"]);
  // desligar tira só aquela camada; ligar volta
  G.desligar("a"); ctx.trace.length = 0;
  assert.strictEqual(ctx.passo(1), 10); assert.deepStrictEqual([...ctx.trace], ["b", "base"]);
  G.ligar("a"); assert.strictEqual(ctx.passo(1), 20);
  // nome repetido é erro
  assert.throws(() => G.camada(glob, "passo", "a", b => b));
  // despacho por tipo: o último registrado para o tipo vence; tipos desconhecidos caem na base
  G.tipo(glob, "desenhar", "moinho1", "moinho", () => "moinho-1");
  G.tipo(glob, "desenhar", "muros", k => k.startsWith("muro"), () => "muro");
  G.tipo(glob, "desenhar", "moinho2", ["moinho", "torre"], () => "moinho-2");
  assert.strictEqual(ctx.desenhar(null, { kind: "moinho" }), "moinho-2");
  assert.strictEqual(ctx.desenhar(null, { kind: "muro-alto" }), "muro");
  assert.strictEqual(ctx.desenhar(null, { kind: "casa" }), "base");
  G.desligar("moinho2"); assert.strictEqual(ctx.desenhar(null, { kind: "moinho" }), "moinho-1");
  G.ligar("moinho2");
  // camada por cima do despacho
  G.camada(glob, "desenhar", "cache", base => (c, b, g) => "[" + base(c, b, g) + "]");
  assert.strictEqual(ctx.desenhar(null, { kind: "torre" }), "[moinho-2]");
  // um tipo registrado depois de uma camada comum fica por fora dela
  G.tipo(glob, "desenhar", "torre-nova", "torre", () => "torre-nova");
  assert.strictEqual(ctx.desenhar(null, { kind: "torre" }), "torre-nova");
  assert.strictEqual(ctx.desenhar(null, { kind: "casa" }), "[base]");
  // remendo à mão por cima de um gancho: aviso + contado
  const hand = ctx.passo; ctx.passo = x => hand(x);
  G.camada(glob, "passo", "c", base => x => base(x));
  assert.strictEqual(G.pontos().find(p => p.ponto === "passo").forasteiros, 1);
  // medir: tempo de cada camada
  G.medir(true); ctx.desenhar(null, { kind: "casa" }); assert.ok(G.tempos().some(t => t.camada === "cache" && t.vezes === 1)); G.medir(false);
  assert.deepStrictEqual(Object.keys(G.listar()).sort(), ["desenhar", "passo"]);
}

// ---------- 2. o jogo montado ----------
const { boot } = require("./interface.cjs");
const game = boot();
const pontos = JSON.parse(game.run("JSON.stringify(Ganchos.pontos())"));
for (const p of pontos) assert.strictEqual(p.forasteiros, 0, p.ponto + " foi trocado por fora dos ganchos");
const mapa = JSON.parse(game.run("JSON.stringify(Ganchos.listar())"));
// ordem de dentro para fora (igual à ordem dos antigos remendos)
assert.deepStrictEqual(mapa["Village.update"], ["ia:rival-e-ia", "aldeia-nova:profissoes", "pescaria:pesca", "desempenho-v46:tempo-sim", "pecuaria:trabalhos", "arquitetura-v49:eventos", "postos:despacho", "pocoes:zonas", "mao-do-rei:conselhos", "historia:jornada", "gnomos:vila", "redemoinho:passo", "raio-raizes:passo", "areia:passo", "pocoes-v150:passo", "rebeliao:passo", "raiozeiro:corrente", "tropas-magicas:passo", "agua-fogo:passo", "ondas-ataque:passo", "compressao:passo"]);
assert.deepStrictEqual(mapa.useMap, ["trabalhadores-ui:ordem-manual", "pescaria-ui:barcos", "pescaria-ui:toque-vazio", "tropas-ui:ordens", "tropas-posturas:bandeiras-ronda", "pocoes:arremesso", "alquimia:designar", "gnomos:comercio", "redemoinho:toque", "bussolas:toque"]);
assert.strictEqual(mapa.drawStructure.filter(n => n.endsWith("[tipo]")).length, 19); // V134: sem as casas gnomas
assert.strictEqual(mapa["drawParticles"][0], "jazidas-visual:lascas");
// o desenho dos prédios passa pelo despacho: cada tipo novo cai no desenho certo
assert.strictEqual(game.run("typeof drawStructure"), "function");
// despacho por tipo busca o desenho NA HORA: um arquivo posterior pode trocar a função
// (santuario-visual.js troca drawSanctuary depois de pocoes.js registrar o tipo)
for (const [fn, kind] of [["drawSanctuary", "santuario"], ["drawMill", "moinho"], ["drawFarm", "fazenda"], ["drawWall", "muralha"], ["drawCamp", "madeireira"], ["drawDock", "cais"], ["drawMine", "mina"], ["drawTower", "torre"]]) {
  const r = game.run(`(() => { const keep = ${fn}; let hit = 0; ${fn} = () => { hit++; return []; };
    try { drawStructure(new Proxy({}, { get: () => () => {} }), { kind: "${kind}", x: 5, y: 5, size: 2, team: "jogador", done: true, hp: 1, maxHp: 1 }); } catch (e) {}
    ${fn} = keep; return hit; })()`);
  assert.strictEqual(r, 1, kind + ": o despacho não chamou o " + fn + " atual");
}
// o jogo anda com os ganchos
game.run("for (let i = 0; i < 120; i++) village.update(1 / 30);");
assert.ok(game.run("village.time") > 3.9);

// ---------- 3. trava contra remendos novos ----------
const files = [...fs.readFileSync(path.join(root, "index-dev.html"), "utf8").matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
const HOOKED_GLOBAL = new Set(Object.keys(mapa).filter(k => !k.includes(".")));
const HOOKED_METHOD = new Map(); for (const k of Object.keys(mapa)) if (k.includes(".")) { const [c, m] = k.split("."); if (!HOOKED_METHOD.has(c)) HOOKED_METHOD.set(c, new Set()); HOOKED_METHOD.get(c).add(m); }
const decl = new Map();
for (const f of files) for (const m of fs.readFileSync(path.join(root, f), "utf8").matchAll(/^function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) if (!decl.has(m[1])) decl.set(m[1], f);
// Pontos migrados na V126: atribuições antigas anteriores à primeira camada
// formam a base do ponto; só reatribuições posteriores quebram a cadeia.
const migrated126=new Set(["VillageMap.selectAt","Village.updateWorker","Village.buildRequirement","Village.clear","Village.walk","Village.gather","Village.arriveCustom","buildingMarkup","updateBuildingPanel","selectedUIInputs","updateInterface"]);
const raw = [], cruas = [];
function hookedAfterStart(key,f){return !(migrated126.has(key)&&files.indexOf(f)<files.indexOf(key==="VillageMap.selectAt"?"vila-gnoma.js":"alquimia.js"));}
for (const f of files) {
  if (f === "ganchos.js") continue;
  const lines = fs.readFileSync(path.join(root, f), "utf8").split("\n"); const alias = {};
  lines.forEach((l, i) => {
    for (const m of l.matchAll(/\b([A-Za-z_]\w*)\s*=\s*([A-Z]\w*)\.prototype\b(?!\.)/g)) alias[m[1]] = m[2];
    const where = f + ":" + (i + 1);
    // métodos de protótipo: Classe.prototype.m = ... ou apelido.m = ...
    for (const m of l.matchAll(/\b([A-Z]\w*)\.prototype\.([A-Za-z_]\w*)\s*=(?!=)/g)) { raw.push(m[1] + "." + m[2] + " " + where); if (HOOKED_METHOD.get(m[1])?.has(m[2])&&hookedAfterStart(m[1]+"."+m[2],f)) cruas.push(m[1] + "." + m[2] + " " + where); }
    for (const m of l.matchAll(/(?<![\w.])([A-Za-z_]\w*)\.([A-Za-z_]\w*)\s*=(?!=)/g)) {
      const cls = alias[m[1]]; if (!cls) continue;
      raw.push(cls + "." + m[2] + " " + where); if (HOOKED_METHOD.get(cls)?.has(m[2])&&hookedAfterStart(cls+"."+m[2],f)) cruas.push(cls + "." + m[2] + " " + where);
    }
    // funções globais reatribuídas (declaradas em outro arquivo)
    for (const m of l.matchAll(/(?<![\w.$])([a-z][A-Za-z_]\w*)\s*=(?![=>])/g)) {
      if (!decl.has(m[1]) || decl.get(m[1]) === f) continue;
      if (/\b(?:const|let|var)\s*$/.test(l.slice(0, m.index)) || /[,(]\s*$/.test(l.slice(0, m.index)) && !/^\s*$/.test(l.slice(0, m.index))) continue;
      raw.push(m[1] + "() " + where); if (HOOKED_GLOBAL.has(m[1])&&hookedAfterStart(m[1],f)) cruas.push(m[1] + "() " + where);
    }
  });
}
assert.deepStrictEqual(cruas, [], "ponto com gancho remendado à mão: use Ganchos.camada");
// teto: o número de remendos à mão só pode cair (V103: medido na migração dos 6 pontos mais empilhados)
const TETO = 257; // antes da V103: 306; V134: 257 (spriteFor e paintTile viraram ganchos)
assert.ok(raw.length <= TETO, "remendos à mão: " + raw.length + " (teto " + TETO + "). Use Ganchos.camada em vez de remendar.");
console.log("ganchos ok —", Object.keys(mapa).length, "pontos,", Object.values(mapa).reduce((a, l) => a + l.length, 0), "camadas; remendos à mão restantes:", raw.length, "(teto " + TETO + ")");

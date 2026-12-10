"use strict";
// =========================================================
// Aldeia CC — V73: JAZIDAS
// Árvores, pedras e ouro próximos formam uma jazida (Mata, Pedreira, Veio de ouro).
// Cada time tem até 5 aldeões por jazida (+1 por nível do Centro acima do 1).
// A coleta é a de sempre (quebra, enche o saco, entrega); a jazida só organiza
// as vagas e pode ser clicada para ver e selecionar quem trabalha nela.
// Jazida cheia: o aldeão vai para a jazida do mesmo tipo com vaga mais próxima;
// sem nenhuma, a ordem não é aceita e aparece um aviso.
// Aldeões de campanha, caravana ou província não entram nas vagas.
// =========================================================
const JAZIDA = {
  types: new Set(["madeira", "pedra", "ouro"]),
  baseSlots: 5,
  link: 2,            // distância (casas) para duas fontes serem da mesma jazida
  maxTrees: 14,       // matas grandes viram várias jazidas
  altRange: 30,       // busca de outra jazida com vaga
  name: { madeira: "Mata", pedra: "Pedreira", ouro: "Veio de ouro" }
};
function jazidaSlots(base) { return JAZIDA.baseSlots + Math.max(0, (base.hall?.level || 1) - 1); }
function jzTeamKey(base) { return base.team || "jogador"; }

// ---------- Registro das jazidas (no mundo, compartilhado pelos dois times) ----------
function jazidaIndex(root) {
  const nodes = root.nodes; if (!nodes) return null;
  const reg = root.jazidas || (root.jazidas = { byNode: new Map(), list: [], next: 1, rev: -1 });
  const rev = nodes.revision ?? ("s" + nodes.size);
  if (reg.rev === rev) return reg;
  reg.rev = rev;
  const alive = n => n && n.amount > 0 && nodes.get(indexOfTile(n.x, n.y)) === n;
  for (const dep of reg.list) {
    const keep = [];
    for (const n of dep.nodes) { if (alive(n)) keep.push(n); else reg.byNode.delete(n); }
    dep.nodes = keep;
    if (keep.length) jzCenter(dep); else dep.empty = true;
  }
  const sameNear = (n, type) => { const out = [], r = JAZIDA.link;
    for (let y = n.y - r; y <= n.y + r; y++) for (let x = n.x - r; x <= n.x + r; x++) { if (!inside(x, y)) continue; const m = nodes.get(indexOfTile(x, y)); if (m && m !== n && m.type === type && m.amount > 0 && m.kind !== "ovelha") out.push(m); }
    return out; };
  for (const n of nodes.values()) {
    if (!JAZIDA.types.has(n.type) || n.kind === "ovelha" || n.amount <= 0 || reg.byNode.has(n)) continue;
    const limit = n.type === "madeira" ? JAZIDA.maxTrees : Infinity;
    let dep = null;
    for (const m of sameNear(n, n.type)) { const d = reg.byNode.get(m); if (d && !d.empty && d.nodes.length < limit) { dep = d; break; } }
    if (dep) { dep.nodes.push(n); reg.byNode.set(n, dep); jzCenter(dep); continue; }
    dep = { id: reg.next++, type: n.type, nodes: [], teams: {}, empty: false, cx: n.x, cy: n.y };
    reg.list.push(dep);
    const queue = [n]; reg.byNode.set(n, dep); dep.nodes.push(n);
    while (queue.length && dep.nodes.length < limit) {
      const cur = queue.shift();
      for (const m of sameNear(cur, n.type)) { if (reg.byNode.has(m) || dep.nodes.length >= limit) continue; reg.byNode.set(m, dep); dep.nodes.push(m); queue.push(m); }
    }
    jzCenter(dep);
  }
  return reg;
}
function jzCenter(dep) { let x = 0, y = 0; for (const n of dep.nodes) { x += n.x + .5; y += n.y + .5; } dep.cx = x / dep.nodes.length; dep.cy = y / dep.nodes.length; }
function jazidaOf(root, node) { const reg = jazidaIndex(root); return reg ? reg.byNode.get(node) || null : null; }
function jazidaVisivel(base, node) {
  const root = base.world || base;
  if (typeof Lockstep === "undefined" || !Lockstep.ativo) return node ? jazidaOf(root, node) : null;
  return jzAlive(root, node) ? root.jazidas?.byNode.get(node) || null : null;
}
function jzRemaining(dep) { let s = 0; for (const n of dep.nodes) s += Math.max(0, n.amount); return s; }
function jzAlive(base, n) { return n && n.amount > 0 && base.nodes.get(indexOfTile(n.x, n.y)) === n; }
function jzTeam(dep, base) { const k = jzTeamKey(base); return dep.teams[k] || (dep.teams[k] = { members: [] }); }
function jzMembersVisiveis(dep, base) {
  return (dep.teams[jzTeamKey(base)]?.members || []).filter(w => !w.dead && w.jz === dep && w.task === "coletar");
}
function jzMembers(dep, base) {
  const t = jzTeam(dep, base);
  t.members = jzMembersVisiveis(dep, base);
  return t.members;
}
function jzLeave(base, w) {
  const dep = w.jz; if (!dep) return;
  const owner = w.jzBase || base; w.jz = null; w.jzBase = null;
  const t = jzTeam(dep, owner); t.members = t.members.filter(o => o !== w);
}
// Mantidos para a IA (sem papéis, ninguém é prioritário).
function jzBusyRank() { return 0; }
function jzSpareFirst(list) { return list; }

// ---------- Integração com o motor ----------
(() => {
  const P = Village.prototype, gatherPrev = P.gather, updatePrev = P.updateWorker, clearPrev = P.clear;
  P.jazidaSlots = function () { return jazidaSlots(this); };
  P.jazidaInfo = function (node) {
    const dep = jazidaVisivel(this, node); if (!dep) return null;
    return { dep, type: dep.type, name: JAZIDA.name[dep.type], sources: dep.nodes.length, remaining: jzRemaining(dep), members: jzMembersVisiveis(dep, this), slots: jazidaSlots(this) };
  };
  Ganchos.camada(P, "update", "jazidas:registro-online", update => function (dt) {
    const resultado = update.call(this, dt);
    // No multiplayer, só a simulação atualiza o índice que decide as vagas de coleta.
    if (typeof Lockstep !== "undefined" && Lockstep.dentro && !this.world) jazidaIndex(this);
    return resultado;
  });
  P.gather = function (w, node) {
    if (!node || node.amount <= 0) return gatherPrev.call(this, w, node);
    const root = this.world || this;
    const eligible = JAZIDA.types.has(node.type) && node.kind !== "ovelha" && !w.campaign && !w.caravan && !w.province && !w.prospecting && this.workers.includes(w);
    let dep = eligible ? jazidaOf(root, node) : null;
    if (!dep) { if (w.jz) jzLeave(this, w); return gatherPrev.call(this, w, node); }
    // a fonte acabou e o motor sugeriu outra do mesmo tipo: continua na sua jazida
    if (w.jz && w.jz !== dep && !this.manualWorkOrder && w.jz.type === node.type && jzMembers(w.jz, this).includes(w)) {
      const own = w.jz.nodes.filter(n => jzAlive(this, n) && this.around(n.x, n.y).length).sort((a, b) => distanceSq(w.x, w.y, a.x, a.y) - distanceSq(w.x, w.y, b.x, b.y))[0];
      if (own) { dep = w.jz; node = own; }
    }
    if (w.jz === dep && jzMembers(dep, this).includes(w)) return gatherPrev.call(this, w, node);
    if (jzMembers(dep, this).length >= jazidaSlots(this)) {
      let alt = null, ad = JAZIDA.altRange ** 2;
      for (const d of jazidaIndex(root).list) {
        if (d === dep || d.empty || d.type !== dep.type || jzMembers(d, this).length >= jazidaSlots(this)) continue;
        const dd = distanceSq(d.cx, d.cy, node.x, node.y); if (dd < ad && d.nodes.some(n => this.around(n.x, n.y).length)) { ad = dd; alt = d; }
      }
      if (!alt) { this.gatherProblem = JAZIDA.name[dep.type] + " cheia (" + jazidaSlots(this) + "/" + jazidaSlots(this) + ") e nenhuma outra com vaga por perto."; return false; }
      dep = alt; node = alt.nodes.reduce((a, b) => distanceSq(w.x, w.y, a.x, a.y) <= distanceSq(w.x, w.y, b.x, b.y) ? a : b);
    }
    const prev = w.jz, prevBase = w.jzBase;
    if (prev) jzLeave(this, w);
    if (!gatherPrev.call(this, w, node)) { if (prev) { w.jz = prev; w.jzBase = prevBase; jzTeam(prev, prevBase || this).members.push(w); } return false; }
    // a coleta base pode ter ido para a fonte vizinha (sem lado livre): a vaga segue a fonte real
    const real = jazidaOf(root, w.target);
    if (real && real !== dep && jzMembers(real, this).length < jazidaSlots(this)) dep = real;
    w.jz = dep; w.jzBase = this; jzTeam(dep, this).members.push(w);
    return true;
  };
  P.clear = function (w) { if (w.jz) jzLeave(this, w); return clearPrev.call(this, w); };
  P.updateWorker = function (w, dt) {
    if (w.jz && (w.task !== "coletar" || w.dead || w.refuge)) jzLeave(this, w);
    return updatePrev.call(this, w, dt);
  };
})();

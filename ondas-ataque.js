"use strict";
// =========================================================
// Aldeia CC — V158: ONDAS DE ATAQUE PREPARADAS
// Logo no começo o Caldrogo monta um ACAMPAMENTO DE GUERRA longe da aldeia, com as 5 ondas já
// formadas e esperando (dá para ir lá espiar). A partir do minuto 2 elas marcham, uma de cada vez:
//   onda 1:  5 espadachins
//   onda 2: 10 variados
//   onda 3: 20 variados
//   onda 4: 25 variados
//   onda 5: 30 variados
// A próxima sai 20 s depois que a anterior for derrotada (ou, no máximo, 90 s depois que ela saiu).
// Na marcha elas atacam o que encontram no caminho (tropas, aldeões, construções) e seguem para o
// Centro. Os soldados são do Caldrogo (vermelhos), mas não mexem com a IA da aldeia rival.
// =========================================================
const ONDAS_ATAQUE = {
  ativo: true,
  inicio: 120,              // minuto 2
  depoisDerrota: 20, maxEntre: 90,
  aviso: 20,                // aviso antes da primeira onda
  ondas: [
    { n: 5, tipos: { espadachim: 1 } },
    { n: 10, tipos: { espadachim: 3, lanceiro: 2, arqueiro: 3, dardeiro: 2 } },
    { n: 20, tipos: { espadachim: 6, lanceiro: 4, arqueiro: 4, dardeiro: 2, batedor: 2, cavaleiro: 2 } },
    { n: 25, tipos: { espadachim: 7, lanceiro: 5, arqueiro: 5, dardeiro: 3, batedor: 2, cavaleiro: 3 } },
    { n: 30, tipos: { espadachim: 8, lanceiro: 6, arqueiro: 6, dardeiro: 3, batedor: 3, cavaleiro: 4 } }
  ],
  distancia: [34, 46], visao: 7
};

const OndasAtaque = (() => {
  // monta a lista exata de tipos de uma onda (as proporções viram números que somam n)
  function composicao(onda) {
    const ent = Object.entries(onda.tipos), tot = ent.reduce((s, [, p]) => s + p, 0), lista = [];
    let resto = onda.n; const qt = ent.map(([k, p]) => { const q = Math.floor(onda.n * p / tot); resto -= q; return [k, q, onda.n * p / tot - q]; });
    qt.sort((a, b) => b[2] - a[2]); for (let i = 0; resto > 0; i = (i + 1) % qt.length, resto--) qt[i][1]++;
    // ordem de marcha: cavalaria na frente, infantaria, atiradores atrás
    const ordem = ["cavaleiro", "batedor", "espadachim", "lanceiro", "dardeiro", "arqueiro"];
    qt.sort((a, b) => ordem.indexOf(a[0]) - ordem.indexOf(b[0]));
    for (const [k, q] of qt) for (let i = 0; i < q; i++) lista.push(k);
    return lista;
  }
  function livre(v, x, y, r) { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (!inside(x + dx, y + dy) || v.blocked(x + dx, y + dy)) return false; return true; }
  // o acampamento: longe do Centro (de preferência na direção da aldeia do Caldrogo), num campo aberto
  function lugar(v) {
    const hx = v.hall.x + 2, hy = v.hall.y + 2, rh = v.rival?.hall, base = rh ? Math.atan2(rh.y - v.hall.y, rh.x - v.hall.x) : Math.PI * .25;
    const [d0, d1] = ONDAS_ATAQUE.distancia;
    for (const raio of [5, 4, 3]) for (let d = d0; d <= d1; d += 2) for (let k = 0; k < 24; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .26, x = Math.round(hx + Math.cos(a) * d), y = Math.round(hy + Math.sin(a) * d);
      if (livre(v, x, y, raio)) return [x + .5, y + .5];
    }
    return null;
  }
  function preparar(v) {
    if (!ONDAS_ATAQUE.ativo || v.ondasAtaque || !v.hall) return null;
    const camp = lugar(v); if (!camp) return null;
    const hx = v.hall.x + 2, hy = v.hall.y + 2; let fx = hx - camp[0], fy = hy - camp[1]; const L = Math.hypot(fx, fy) || 1; fx /= L; fy /= L;
    const px = -fy, py = fx, st = { camp, frente: [fx, fy], ondas: [], prox: 0, avisou: false };
    let recuo = 0;   // cada onda num bloco, com um corredor entre os blocos (a primeira mais perto da aldeia)
    ONDAS_ATAQUE.ondas.forEach((onda, i) => {
      const tipos = composicao(onda), cols = Math.max(5, Math.ceil(Math.sqrt(onda.n * 1.6))), membros = [], linhas = Math.ceil(onda.n / cols), base = recuo;
      recuo += linhas * .9 + 1.6;
      tipos.forEach((tp, j) => {
        const r = Math.floor(j / cols), c = j % cols, lat = (c - (cols - 1) / 2) * .9, tras = r * .9;
        const ox = camp[0] + fx * (5 - base - tras) + px * lat, oy = camp[1] + fy * (5 - base - tras) + py * lat;
        let [x, y] = [ox, oy];
        if (!inside(Math.floor(x), Math.floor(y)) || v.blocked(Math.floor(x), Math.floor(y))) { const t = v.around(Math.floor(camp[0]), Math.floor(camp[1]), 2)[j % 8]; if (t) [x, y] = [t[0] + .5, t[1] + .5]; }
        const u = v.makeUnit(tp, "inimigo", x, y);
        u.voss = true; u.ondaAtaque = i + 1; u.face = fx - fy > 0 ? 1 : -1; u.wander = 9999;
        membros.push(u);
      });
      st.ondas.push({ i: i + 1, n: onda.n, membros, saiu: null, limpaEm: null, derrotada: false });
    });
    v.ondasAtaque = st;
    return st;
  }
  const vivos = (v, o) => o.membros.filter(u => v.isAlive(u));
  function lancar(v, o) {
    o.saiu = v.time;
    for (const u of vivos(v, o)) { u.ondaMarcha = true; u.retarget = 0; }
    v.sound?.("alarm");
    v.onMessage?.("⚔ Onda " + o.i + " de " + ONDAS_ATAQUE.ondas.length + ": " + o.n + " soldados do Caldrogo marcham contra a aldeia!");
    try { if (typeof showToast === "function" && typeof document !== "undefined") showToast("Caldrogo ataca · onda " + o.i + " de " + ONDAS_ATAQUE.ondas.length + " (" + o.n + " soldados)"); } catch (e) { /* sem interface */ }
  }
  // o alvo de quem marcha: o inimigo mais perto (tropa, aldeão, construção); senão, o Centro
  function alvo(v, u) {
    const probe = { team: "inimigo" }, R = ONDAS_ATAQUE.visao;
    let melhor = null, d0 = R * R;
    for (const o of [...v.units, ...v.workers]) {
      if (!v.isAlive(o) || o.team === "inimigo" || !v.hostileTo(probe, o)) continue;
      const d = (o.x - u.x) ** 2 + (o.y - u.y) ** 2; if (d < d0) { d0 = d; melhor = o; }
    }
    if (melhor) return melhor;
    for (const b of v.buildings || []) {
      if (b.dead || !(b.hp > 0)) continue;
      const d = (b.x + (b.size || 2) / 2 - u.x) ** 2 + (b.y + (b.size || 2) / 2 - u.y) ** 2; if (d < d0) { d0 = d; melhor = b; }
    }
    return melhor || (v.isAlive(v.hall) ? v.hall : (v.buildings || []).find(b => !b.dead && b.hp > 0) || null);
  }
  function passo(v) {
    const st = v.ondasAtaque; if (!st) return;
    const t = v.time, O = ONDAS_ATAQUE;
    if (!st.avisou && st.prox === 0 && t >= O.inicio - O.aviso) { st.avisou = true; v.onMessage?.("Batedores avisam: o exército do Caldrogo está reunido e sai em " + O.aviso + " segundos!"); }
    // quando sai a próxima
    const o = st.ondas[st.prox];
    if (o) {
      const ant = st.ondas[st.prox - 1];
      let sai = false;
      if (!ant) sai = t >= O.inicio;
      else { if (ant.derrotada && ant.limpaEm != null && t >= ant.limpaEm + O.depoisDerrota) sai = true; if (ant.saiu != null && t >= ant.saiu + O.maxEntre) sai = true; }
      if (sai) { lancar(v, o); st.prox++; }
    }
    // marcha: atualiza alvos e não deixa a "coleira" de bandido puxar de volta
    for (const w of st.ondas) {
      if (w.saiu == null || w.derrotada) continue;
      const vs = vivos(v, w);
      if (!vs.length) { w.derrotada = true; w.limpaEm = t; v.onMessage?.("Onda " + w.i + " derrotada!" + (w.i < O.ondas.length ? " Prepare-se para a próxima." : " O ataque do Caldrogo acabou!")); continue; }
      for (const u of vs) {
        u.home = [u.x, u.y]; u.returning = false;
        if (t < (u.retarget || 0)) continue;
        u.retarget = t + .6 + Math.random() * .3;
        const cur = u.target, curVivo = cur && (cur.isBuilding ? !cur.dead && cur.hp > 0 : v.isAlive(cur));
        if (curVivo && !cur.isBuilding) continue;                       // já está lutando com alguém
        const novo = alvo(v, u); if (!novo || novo === cur) continue;
        u.target = novo; u.order = { kind: "attack", explicit: true }; u.route = []; u.goal = null; u.repath = 0;
      }
    }
  }
  function restam(v) { const st = v.ondasAtaque; return st ? st.ondas.map(o => vivos(v, o).length) : []; }
  return { preparar, passo, composicao, restam, lugar };
})();

Ganchos.camada(Village.prototype, "update", "ondas-ataque:passo", update => function (dt) {
  const out = update.call(this, dt);
  if (this.world) return out;
  if (this.ondasAtaque) OndasAtaque.passo(this);
  return out;
});

// o acampamento é montado assim que a partida começa (só na página do jogo)
// V167: o acampamento de ondas é de TESTE — só com ?teste. No jogo normal o inimigo é o Caldrogo
// de verdade, que entra na história depois da visita à casa da senhora.
if (MODO_TESTE && typeof location !== "undefined" && typeof village !== "undefined" && village?.hall && !village.world) {
  try { OndasAtaque.preparar(village); } catch (e) { console.error(e); }
}

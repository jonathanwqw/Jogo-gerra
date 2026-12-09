"use strict";
// =========================================================
// V21 — Funções de tropa (posturas) e seleção por toque duplo.
//  Ataque: perseguição automática até 125% do raio do ponto de guarda.
//  Defesa: persegue até o raio de visão do ponto de guarda, depois retorna.
//  Ronda: vai e volta entre as bandeiras A e B (C opcional: A→B→C→B→A),
//         atacando quem aparecer e retomando o caminho depois.
//  A regra de cada postura vive em combate.js (updateUnit); aqui ficam a ronda,
//  a interface e as bandeiras.
// =========================================================
const STANCES = {
  ataque: { name: "Ataque", symbol: "sword", hotkey: "A", text: "Ataca inimigos na visão e persegue até 125% do raio do ponto marcado. Cerco: metade do raio." },
  defesa: { name: "Defesa", symbol: "shield", hotkey: "G", text: "Defende o ponto marcado, persegue até o raio de visão e retorna. Cerco: metade do raio." },
  ronda: { name: "Ronda", symbol: "flag", hotkey: "R", text: "Toque no mapa para pôr a bandeira A e depois a B. A tropa vai e volta entre elas atacando quem aparecer. O ponto C é opcional." }
};
const PATROL = { arrive: 1.8, retry: 1.5, maxPoints: 3 };

Object.assign(Village.prototype, {
  setStance(members, stance) {
    for (const u of members) {
      if (u.dead || u.team !== (this.team || "jogador")) continue;
      if (u.patrol) this.leavePatrol(u);
      guardReset(this,u);u.guardPoint=[u.x,u.y];u.guardReturning=false;u.guardEngaged=false;u.order=null;u.target=null;
      u.stance = stance;
      if (stance === "defesa") { u.route = []; u.goal = null; u.order = null; u.target = null; u.vx = u.vy = 0; }
    }
  },

  startPatrol(members, points) {
    const alive = members.filter(u => !u.dead && u.team === (this.team || "jogador") && this.units.includes(u));
    if (!alive.length || points.length < 2) return null;
    for (const u of alive) { if (u.patrol) this.leavePatrol(u); u.stance = "ronda"; }
    const patrol = { id: (this.nextPatrolId = (this.nextPatrolId || 0) + 1), points: points.map(p => [p[0], p[1]]), index: 0, dir: 1, retry: 0, members: new Set(alive) };
    for (const u of alive) u.patrol = patrol;
    (this.patrols || (this.patrols = [])).push(patrol);
    this.issuePatrolMove(patrol);
    return patrol;
  },

  addPatrolPoint(patrol, point) {
    if (!patrol || patrol.points.length >= PATROL.maxPoints) return false;
    patrol.points.push([point[0], point[1]]);
    return true;
  },

  leavePatrol(u) {
    const p = u.patrol;
    u.patrol = null;
    if (u.stance === "ronda") u.stance = "ataque";
    if (p) { p.members.delete(u); if (!p.members.size && this.patrols) this.patrols = this.patrols.filter(x => x !== p); }
  },

  patrolMembers(p) {
    const alive = [...p.members].filter(u => !u.dead && this.units.includes(u) && u.patrol === p);
    if (alive.length !== p.members.size) p.members = new Set(alive);
    return alive;
  },

  issuePatrolMove(p) {
    const members = this.patrolMembers(p);
    if (!members.length) return false;
    const [x, y] = p.points[p.index];
    this._patrolIssuing = true;
    let ok = false;
    try { ok = this.moveSquad(selectedTroopGroup(members), x, y); } finally { this._patrolIssuing = false; }
    // a ronda anda com olhos abertos: pode atacar no caminho
    // mesma ordem de mover (a navegação reconhece), marcada como ronda
    for (const u of members) if (u.order?.kind === "move") u.order.patrol = true;
    p.retry = PATROL.retry;
    return ok;
  },

  // Bandeira seguinte: vai e volta (A→B→A ou A→B→C→B→A).
  advancePatrol(p) {
    const n = p.points.length;
    if (n < 2) return;
    let next = p.index + p.dir;
    if (next >= n || next < 0) { p.dir = -p.dir; next = p.index + p.dir; }
    p.index = next;
  },

  updatePatrols(dt) {
    if (!this.patrols || !this.patrols.length) return;
    for (const p of [...this.patrols]) {
      const members = this.patrolMembers(p);
      if (!members.length) { this.patrols = this.patrols.filter(x => x !== p); continue; }
      p.retry -= dt;
      if (members.some(u => u.target)) continue; // lutando: retoma depois
      const moving = members.some(u => u.route.length || u.goal || u._navigationPending);
      if (moving) continue;
      const cx = members.reduce((s, u) => s + u.x, 0) / members.length, cy = members.reduce((s, u) => s + u.y, 0) / members.length;
      const [px, py] = p.points[p.index];
      const spread = Math.min(2, Math.sqrt(members.length) * .45);
      if (Math.hypot(cx - px, cy - py) <= PATROL.arrive + spread) { this.advancePatrol(p); this.issuePatrolMove(p); }
      else if (p.retry <= 0) this.issuePatrolMove(p);
    }
  }
});

(() => {
  // A ronda é atualizada junto com o combate.
  const combat = Village.prototype.updateCombat;
  Village.prototype.updateCombat = function (dt) { const result = combat.call(this, dt); this.updatePatrols(dt); return result; };
  // Uma ordem manual do jogador (mover, atacar, parar) encerra a ronda daquelas tropas.
  // (Os reenvios automáticos de rota usam orderMove direto: mantêm a ronda e a marca de ronda.)
  const squadMove = Village.prototype.moveSquad, move = Village.prototype.orderMove, attack = Village.prototype.attackWith, stop = Village.prototype.stopSquad;
  Village.prototype.moveSquad = function (squad, ...args) {
    if (!this._patrolIssuing) for (const u of squad.members) if (u.patrol) this.leavePatrol(u);
    return squadMove.call(this, squad, ...args);
  };
  Village.prototype.orderMove = function (unit, ...args) {
    const result = move.call(this, unit, ...args);
    if (unit.patrol && unit.order?.kind === "move") unit.order.patrol = true;
    return result;
  };
  Village.prototype.attackWith = function (squad, ...args) { for (const u of squad.members) if (u.patrol) this.leavePatrol(u); return attack.call(this, squad, ...args); };
  Village.prototype.stopSquad = function (squad) { for (const u of squad.members) {if (u.patrol) this.leavePatrol(u);u.guardPoint=[u.x,u.y];u.guardReturning=false;u.guardEngaged=false;} return stop.call(this, squad); };
})();

// ---------- Seleção: toque duplo sem arrastar = mesmo tipo visível na tela ----------
function selectSameTypeOnScreen(unit) {
  const onScreen = village.units.filter(u => u.team === (globalThis.EQUIPE_LOCAL || "jogador") && !u.dead && u.type === unit.type && (() => {
    const [wx, wy] = project(u.x, u.y);
    const sx = view.rect.x + (wx - view.camera.x) * view.scale, sy = view.rect.y + (wy - view.camera.y) * view.scale;
    return sx >= 0 && sy >= 0 && sx <= view.width && sy <= view.height;
  })());
  const list = onScreen.length ? onScreen : [unit];
  setSelection({ kind: "squad", squad: selectedTroopGroup(list) });
  showToast(list.length + " × " + UNIT_TYPES[unit.type].name.toLowerCase() + " selecionados.");
  updateInterface();
}

// ---------- Interface: seção Posturas no painel das tropas ----------
let patrolSetup = null; // { members, points: [], patrol, addingC }

function stanceOf(members) {
  const list = members.filter(u => !u.dead);
  if (!list.length) return null;
  const first = list[0].stance || "ataque";
  return list.every(u => (u.stance || "ataque") === first) ? first : "misto";
}

function stanceSection() {
  return '<section class="panel-group stances"><h3>Posturas <small id="st-current"></small></h3><div class="command-grid" role="group" aria-label="Posturas">' +
    Object.entries(STANCES).map(([key, s]) =>
      '<button type="button" class="cmd stance" data-action="stance-' + key + '" id="stance-' + key + '" aria-pressed="false" aria-label="Postura ' + s.name + '">' +
      '<kbd>' + s.hotkey + '</kbd>' + iconIn(s.symbol) + '<span class="cmd-name">' + s.name + '</span></button>').join("") +
    '</div><p id="st-note" class="note"></p><div class="patrol-actions">' +
    action("patrol-add-c", "+ Ponto C", "flag", "action-sub") + action("patrol-cancel", "Cancelar ronda", "close", "action-sub") + '</div></section>';
}

function updateStanceSection(squad) {
  const members = squad.members.filter(u => !u.dead);
  const current = stanceOf(members);
  for (const key of Object.keys(STANCES)) {
    const button = byId("stance-" + key);
    if (!button) continue;
    uiClass(button, "active", current === key || (key === "ronda" && patrolSetup && patrolSetup.members === squad.members));
    uiAttr(button, "aria-pressed", String(current === key));
  }
  uiWrite(byId("st-current"), "textContent", current === "misto" ? "mistas" : current ? STANCES[current].name : "");
  const patrol = members.find(u => u.patrol)?.patrol;
  let note = current && current !== "misto" ? STANCES[current].text : "As tropas selecionadas estão em posturas diferentes.";
  if (patrolSetup && !patrolSetup.patrol) note = "<strong>Toque no mapa para pôr a bandeira " + "AB"[patrolSetup.points.length] + ".</strong> Esc cancela.";
  else if (patrolSetup?.addingC) note = "<strong>Toque no mapa para pôr a bandeira C.</strong> Esc cancela.";
  else if (patrol) note = "Ronda entre " + patrol.points.length + " bandeiras (" + "ABC".slice(0, patrol.points.length).split("").join("→") + (patrol.points.length > 2 ? "→B→A" : "→A") + "). Indo para " + "ABC"[patrol.index] + ".";
  uiWrite(byId("st-note"), "innerHTML", note);
  const canAddC = Boolean(patrol && patrol.points.length < PATROL.maxPoints && !patrolSetup);
  uiWrite(byId("action-patrol-add-c"), "hidden", !canAddC);
  uiWrite(byId("action-patrol-cancel"), "hidden", !(patrol || patrolSetup));
}

function cancelPatrolSetup(message) {
  if (!patrolSetup) return;
  patrolSetup = null;
  if (message) showToast(message);
}

(() => {
  // O painel só se atualiza quando algo conferido muda: inclui postura, ronda e colocação de bandeiras.
  const inputs = selectedUIInputs;
  selectedUIInputs = function (layout) {
    const list = inputs(layout);
    if (selection.kind === "squad") {
      for (const u of selection.squad.members) list.push(u.stance, u.patrol, u.patrol?.index, u.patrol?.points.length);
      list.push(patrolSetup, patrolSetup?.points.length, patrolSetup?.addingC);
    }
    return list;
  };
  const markup = squadMarkup, update = updateSquadPanel;
  squadMarkup = function (squad) { return markup(squad) + stanceSection(); };
  updateSquadPanel = function (squad) { const result = update(squad); updateStanceSection(squad); return result; };

  panelActions["stance-ataque"] = () => {
    if (selection.kind !== "squad") return;
    cancelPatrolSetup();
    village.setStance(selection.squad.members, "ataque");
    showToast("Postura de ataque: perseguem até 125% da visão e retornam.");
  };
  panelActions["stance-defesa"] = () => {
    if (selection.kind !== "squad") return;
    cancelPatrolSetup();
    village.setStance(selection.squad.members, "defesa");
    showToast("Postura de defesa: atacam e perseguem dentro do perímetro; depois retornam.");
  };
  panelActions["stance-ronda"] = () => {
    if (selection.kind !== "squad") return;
    patrolSetup = { members: selection.squad.members, points: [], patrol: null, addingC: false };
    showToast("Ronda: toque no mapa para pôr a bandeira A.");
  };
  panelActions["patrol-add-c"] = () => {
    if (selection.kind !== "squad") return;
    const patrol = selection.squad.members.find(u => u.patrol)?.patrol;
    if (!patrol || patrol.points.length >= PATROL.maxPoints) return;
    patrolSetup = { members: selection.squad.members, points: patrol.points, patrol, addingC: true };
    showToast("Toque no mapa para pôr a bandeira C.");
  };
  panelActions["patrol-cancel"] = () => {
    if (selection.kind !== "squad") return;
    cancelPatrolSetup();
    for (const u of selection.squad.members) if (u.patrol) village.leavePatrol(u);
    village.stopSquad(selection.squad);
    showToast("Ronda cancelada.");
  };

  // Enquanto escolhe as bandeiras, o toque no mapa marca o ponto (em terra firme).
  Ganchos.camada(globalThis, "useMap", "tropas-posturas:bandeiras-ronda", map => function (x, y, modifier, touch = false) {
    if (patrolSetup && !placing) {
      if (selection.kind !== "squad") { cancelPatrolSetup(); return map(x, y, modifier, touch); }
      const [wx, wy] = unproject(...view.worldAt(x, y));
      const tx = Math.floor(wx), ty = Math.floor(wy);
      if (!inside(tx, ty) || village.blocked(tx, ty)) { showToast("Escolha um ponto livre em terra firme para a bandeira."); return; }
      const point = [tx + .5, ty + .5];
      sound.ui("place");
      view.showDestination(...point);
      if (patrolSetup.addingC) {
        village.addPatrolPoint(patrolSetup.patrol, point);
        patrolSetup = null;
        showToast("Bandeira C colocada: A→B→C→B→A.");
      } else {
        patrolSetup.points.push(point);
        if (patrolSetup.points.length === 1) showToast("Bandeira A colocada. Agora toque no ponto B.");
        else {
          const patrol = village.startPatrol(patrolSetup.members, patrolSetup.points);
          patrolSetup = null;
          showToast(patrol ? "Ronda iniciada entre A e B. Use “+ Ponto C” para acrescentar um terceiro." : "Não foi possível iniciar a ronda.");
        }
      }
      updateInterface();
      return;
    }
    return map(x, y, modifier, touch);
  });

  // Atalhos com tropas selecionadas: A ataque, G defesa (guarda), R ronda.
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && patrolSetup) { cancelPatrolSetup("Colocação de bandeira cancelada."); updateInterface(); }
  });
  const press = key => { if (selection.kind !== "squad") return false; const action = { a: "stance-ataque", g: "stance-defesa", r: "stance-ronda" }[key]; if (!action) return false; panelActions[action](); updateInterface(); return true; };
  window.stanceHotkey = press;

  // Bandeiras da ronda no mapa (das tropas selecionadas e da colocação em andamento).
  Ganchos.camada(VillageMap.prototype, "draw", "tropas-posturas:bandeiras", draw => function (current) {
    draw.call(this, current);
    const lists = [];
    if (current?.kind === "squad") {
      const seen = new Set();
      for (const u of current.squad.members) if (u.patrol && !seen.has(u.patrol)) { seen.add(u.patrol); lists.push({ points: u.patrol.points, active: u.patrol.index }); }
    }
    if (patrolSetup && !patrolSetup.patrol) lists.push({ points: patrolSetup.points, active: -1 });
    if (!lists.length) return;
    const ctx = this.ctx, screen = (x, y) => { const [wx, wy] = project(x, y); return [this.rect.x + (wx - this.camera.x) * this.scale, this.rect.y + (wy - this.camera.y) * this.scale]; };
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const { points, active } of lists) {
      const pts = points.map(p => screen(...p));
      if (pts.length > 1) {
        ctx.setLineDash([7, 6]); ctx.lineDashOffset = -(this.village.time * 18) % 26;
        ctx.strokeStyle = "#fff0b8cc"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.stroke();
        ctx.setLineDash([]);
      }
      pts.forEach(([x, y], i) => {
        oval(ctx, x, y, 9, 4.5, "#00000040", i === active ? "#fff0b8" : "#d9c79a", 1.6);
        line(ctx, [[x, y], [x, y - 34]], "#4a3420", 2.4);
        polygon(ctx, [[x + 1, y - 34], [x + 21, y - 29], [x + 1, y - 22]], i === active ? "#e8c27a" : "#3f6fb5", "#1f1a14", 1.2);
        ctx.fillStyle = i === active ? "#2a1808" : "#fff6e0";
        ctx.font = "800 11px 'Alegreya Sans', system-ui";
        ctx.textAlign = "center";
        ctx.fillText("ABC"[i], x + 8, y - 25);
      });
    }
    ctx.restore();
  });
})();

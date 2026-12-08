"use strict";

// =========================================================
// Desenho de tropas, inimigos, flechas, sangue e quartel.
// =========================================================
const TEAM_COLORS = {
  rival: { tunic: "#b84536", trim: "#f6be81", dark: "#732e29" },
  jogador: { tunic: "#3f6fb5", dark: "#263f6b", trim: "#e8c27a" },
  inimigo: { tunic: "#a8372c", dark: "#62201a", trim: "#d9c08a" }
};
const ease = t => t * t * (3 - 2 * t);

function healthBar(ctx, x, y, ratio) {
  ctx.fillStyle = "#1c1f15e0";
  ctx.fillRect(x - 10, y, 20, 4);
  ctx.fillStyle = ratio > .55 ? "#7fd36b" : ratio > .28 ? "#e8c45a" : "#e2553f";
  ctx.fillRect(x - 9, y + 1, 18 * clamp(ratio, 0, 1), 2);
}

// Ângulo da espada: erguida → golpe para a frente → volta à guarda.
function swordAngle(anim) {
  if (anim < .3) return -0.7 + 2.9 * ease(anim / .3);
  if (anim < .65) return 2.2 - .55 * ease((anim - .3) / .35);
  return 1.65;
}

// Geometria vetorial fixa: nenhuma textura raster nem quantização de animação.
const humanBodyPrograms=new Map();
const humanBodyStats={builds:0,hits:0,commands:0};
class BodyPathRecorder {
  constructor(){this.commands=[];this.fillStyle="#000";this.strokeStyle="#000";this.lineWidth=1;this.stack=[];}
  save(){this.stack.push([this.fillStyle,this.strokeStyle,this.lineWidth]);this.commands.push({op:"save"});}
  restore(){const state=this.stack.pop();[this.fillStyle,this.strokeStyle,this.lineWidth]=state;this.commands.push({op:"restore"});}
  translate(x,y){this.commands.push({op:"translate",x,y});}rotate(angle){this.commands.push({op:"rotate",angle});}
  beginPath(){this.path=new Path2D();}
  moveTo(...a){this.path.moveTo(...a);}lineTo(...a){this.path.lineTo(...a);}
  quadraticCurveTo(...a){this.path.quadraticCurveTo(...a);}closePath(){this.path.closePath();}
  ellipse(...a){this.path.ellipse(...a);}arc(...a){this.path.arc(...a);}
  fill(){this.commands.push({path:this.path,fill:this.fillStyle});}
  stroke(){this.commands.push({path:this.path,stroke:this.strokeStyle,width:this.lineWidth});}
}
function paintHumanBody(ctx,unit){paintUnitBody(ctx,unit,"human",drawHumanBody);}
function paintMountedBody(ctx,unit){paintUnitBody(ctx,unit,"mounted",drawMountedBody);}
function paintUnitBody(ctx,unit,kind,draw){
  if(typeof Path2D==="undefined"){draw(ctx,unit);return;}
  const colors=TEAM_COLORS[unit.team]||TEAM_COLORS.jogador,key=[kind,unit.type,unit.team,colors.tunic,colors.trim,colors.dark].join(":");
  let program=humanBodyPrograms.get(key);
  if(!program){const recorder=new BodyPathRecorder();draw(recorder,unit);program=recorder.commands;humanBodyPrograms.set(key,program);humanBodyStats.builds++;if(humanBodyPrograms.size>64)humanBodyPrograms.delete(humanBodyPrograms.keys().next().value);}
  else humanBodyStats.hits++;
  for(const command of program){
    if(command.op==="save"){ctx.save();continue;}
    if(command.op==="restore"){ctx.restore();continue;}
    if(command.op==="translate"){ctx.translate(command.x,command.y);continue;}
    if(command.op==="rotate"){ctx.rotate(command.angle);continue;}
    if(command.fill){ctx.fillStyle=command.fill;ctx.fill(command.path);}
    else {ctx.lineWidth=command.width;ctx.strokeStyle=command.stroke;ctx.stroke(command.path);}
  }
  humanBodyStats.commands+=program.length;
}
function drawHumanBody(ctx,unit){
  const team=TEAM_COLORS[unit.team]||TEAM_COLORS.jogador,type=unit.type;
  const archer=type==="arqueiro",bandit=type==="bandido",spear=type==="lanceiro"||type==="raiozeiro",javelin=type==="dardeiro",gunner=type==="artilheiro",ranged=archer||javelin,ice=type==="geleiro",druid=type==="druida",water=type==="aguadeiro",flame=type==="lancachamas",cube=type==="compressor";
  if (cube) { // V161: manto de pedra até a canela, com barra dourada
    polygon(ctx, [[-6, -20], [6, -20], [8.5, -3], [-8, -2.5]], "#6b5a44", "#2a2016", 1);
    polygon(ctx, [[-8, -4.5], [8.4, -5], [8.5, -3], [-8, -2.5]], "#d4a63a", "#5a4416", .6);
  }
  if (flame) { // V157: dois tanques de combustível nas costas, com alças
    for (const xx of [-7.2, -4.4]) { line(ctx, [[xx, -26], [xx, -10]], "#3a2a12", 4.6); line(ctx, [[xx, -25.5], [xx, -10.5]], "#c9963a", 3); line(ctx, [[xx - .6, -25], [xx - .6, -11]], "#f2cf7a", .7); oval(ctx, xx, -26, 2.2, 1, "#8a6a2a"); }
    line(ctx, [[-8.5, -18], [-3, -18]], "#2a1a0c", 1.2);
  }
  if (druid) { // V155: túnica longa de druida (cobre as pernas até a canela)
    polygon(ctx, [[-6, -20], [6, -20], [9, -3], [-8.5, -2.5]], "#4f6a2e", "#22301a", 1);
    line(ctx, [[0.5, -19], [1, -3]], "#3c5222", 1); polygon(ctx, [[-8.5, -2.5], [9, -3], [8.5, -1.5], [-8, -1]], "#6b5a2a", "#22301a", .6);
  }
  // Costas: aljava (arqueiro) ou feixe de dardos (dardeiro)
  if (archer) {
    polygon(ctx, [[-7, -22], [-4, -23], [-3, -10], [-6, -9]], "#7a5432", "#3d2a18", .9);
    for (const fx of [-6.4, -5, -3.8]) line(ctx, [[fx, -22], [fx - .6, -26]], "#efe3c4", 1.3);
  } else if (javelin) {
    for (const k of [0, 1, 2]) line(ctx, [[-7 + k, -8], [-3 + k, -29]], "#9a7148", 1.2);
    for (const k of [0, 1, 2]) polygon(ctx, [[-3.6 + k, -29], [-2.6 + k, -32], [-2.2 + k, -28.6]], "#c7ccd0");
  }
  // Tronco
  polygon(ctx, [[-5.5, -20], [5.5, -20], [7, -8], [-6.5, -7]], team.tunic, "#1f1a14", 1.1);
  if (type === "espadachim") {
    polygon(ctx, [[-5.5, -20], [5.5, -20], [6, -16], [-6, -16]], "#8d9196", "#4a4d50", .8);
    for (let i = -4; i <= 4; i += 2) oval(ctx, i, -18, .7, .7, "#b9bcbf");
  } else if (spear) {
    // gibão acolchoado
    polygon(ctx, [[-5, -20], [5, -20], [6.2, -12], [-5.8, -12]], "#c9b58a", "#6b5a3a", .8);
    for (const yy of [-17.5, -15, -12.6]) line(ctx, [[-5.4, yy], [5.8, yy]], "#8f7c55", .7);
  } else if (ranged) {
    polygon(ctx, [[-4, -20], [4, -20], [5, -10], [-5, -10]], "#7a5a36", "#3d2a18", .8);
  } else if (cube) { // V161: peitoral de couro com um quadrado dourado no peito
    polygon(ctx, [[-5.5, -20], [5.5, -20], [6.8, -8], [-6.3, -8]], "#8a7458", "#2a2016", .9);
    polygon(ctx, [[-2.2, -17], [2.8, -17], [2.8, -12.2], [-2.2, -12.2]], null, "#ffd84a", 1); oval(ctx, .3, -14.6, .7, .7, "#fff6c8");
  } else if (water) { // V157: manto azul com barra de ondas brancas
    polygon(ctx, [[-5.5, -20], [5.5, -20], [7, -8], [-6.5, -7]], "#2d6fb0", "#163a60", .9);
    ctx.beginPath(); for (let q = 0; q < 4; q++) { const x0 = -5.8 + q * 3.2; ctx.moveTo(x0, -9); ctx.quadraticCurveTo(x0 + .8, -11.2, x0 + 1.6, -9.6); ctx.quadraticCurveTo(x0 + 2.4, -8.4, x0 + 3.2, -9.4); }
    ctx.strokeStyle = "#e4f6ff"; ctx.lineWidth = .9; ctx.stroke();
  } else if (flame) { // V157: avental de couro e alças do tanque
    polygon(ctx, [[-5.5, -20], [5.5, -20], [6.6, -8], [-6, -8]], "#5a3a22", "#24170c", .9);
    line(ctx, [[-5, -20], [3, -11]], "#2a1a0c", 1.4); line(ctx, [[5, -20], [-3, -11]], "#2a1a0c", 1.4); oval(ctx, 0, -15.5, 1.2, 1.2, "#d4a548", "#5a4a2a", .5);
  } else if (ice) { // V155: casaco de pele claro com gola de pelo
    polygon(ctx, [[-5.5, -20], [5.5, -20], [6.6, -9], [-6, -9]], "#d8ecf6", "#5a7a90", .9);
    oval(ctx, .3, -19.6, 6.2, 1.8, "#ffffff", "#9ab4c4", .6); for (const xx of [-4, -1, 2, 5]) oval(ctx, xx, -9.4, 1.6, 1.1, "#ffffff");
  } else if (druid) {
    line(ctx, [[-5, -19], [4, -11]], "#6b4a2a", 1.4); for (const [xx, yy] of [[-3.5, -17.5], [-.5, -15], [2.5, -12.5]]) oval(ctx, xx, yy, 1.4, .8, "#8db24a", "#2d3a14", .4);
  } else if (gunner) {
    polygon(ctx, [[-5, -20], [5, -20], [6, -9], [-5.5, -9]], "#4a3a2a", "#1f1a14", .8);
  }
  line(ctx, [[-6, -11], [6.5, -11.5]], "#3b2a18", 2);
  oval(ctx, .5, -11.2, 1.1, 1, team.trim);
  // Cabeça
  oval(ctx, 1, -24.5, 4.8, 5.2, "#e2b083", "#5d4c3b", 1);
  oval(ctx, 3.4, -24.8, .7, .7, "#2a1d14");
  if (archer) {
    ctx.beginPath();
    ctx.moveTo(-4.5, -22); ctx.quadraticCurveTo(-5, -31, 1.5, -31); ctx.quadraticCurveTo(6.5, -30.5, 5.8, -25.5);
    ctx.lineTo(2.5, -27.5); ctx.lineTo(-1.5, -26); ctx.lineTo(-3.5, -21); ctx.closePath();
    ctx.fillStyle = "#4f6a3a"; ctx.fill(); ctx.strokeStyle = "#26331b"; ctx.lineWidth = .9; ctx.stroke();
    polygon(ctx, [[-4.5, -22], [-8, -18], [-3.5, -20]], "#4f6a3a", "#26331b", .8);
  } else if (javelin) {
    oval(ctx, 1, -28, 4.6, 2.6, "#7a5432", "#3d2a18", .8);
    line(ctx, [[-3.8, -26.5], [5.8, -26.8]], team.tunic, 1.6);
  } else if (bandit) {
    polygon(ctx, [[-4.2, -27], [5.2, -27.5], [5.4, -25.4], [-4.5, -25]], "#7d1f17", "#3b120d", .8);
    line(ctx, [[-4.3, -26], [-8, -23]], "#7d1f17", 1.6);
    line(ctx, [[-4.3, -26], [-7.2, -21.5]], "#7d1f17", 1.4);
  } else if (spear) {
    // chapéu de ferro de aba larga
    oval(ctx, 1, -27.2, 7.6, 1.8, "#8d9196", "#454a4f", .9);
    ctx.beginPath(); ctx.ellipse(1, -27.6, 4.4, 3.8, 0, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = "#a3a9ae"; ctx.fill(); ctx.strokeStyle = "#454a4f"; ctx.lineWidth = .9; ctx.stroke();
  } else if (cube) { // V161: chapéu largo de palha cinza com a pedra quadrada na frente
    oval(ctx, 1, -27.4, 8.2, 2.2, "#9a9080", "#3a342a", .9);
    ctx.beginPath(); ctx.moveTo(-3.5, -27.8); ctx.lineTo(1, -33.5); ctx.lineTo(5.5, -27.8); ctx.closePath(); ctx.fillStyle = "#b0a690"; ctx.fill(); ctx.strokeStyle = "#3a342a"; ctx.lineWidth = .8; ctx.stroke();
    polygon(ctx, [[2.2, -29.6], [4, -29.6], [4, -27.9], [2.2, -27.9]], "#ffd84a", "#7a5a14", .5);
  } else if (water) { // capuz azul-turquesa com a ponta em forma de onda
    ctx.beginPath(); ctx.ellipse(1, -25.5, 5.8, 5.8, 0, Math.PI * 1.05, Math.PI * 2.05); ctx.closePath();
    ctx.fillStyle = "#3a8fb8"; ctx.fill(); ctx.strokeStyle = "#163a60"; ctx.lineWidth = .9; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3.5, -29.5); ctx.quadraticCurveTo(-7, -33, -3, -34.5); ctx.quadraticCurveTo(-4.5, -32, -1.5, -31); ctx.closePath(); ctx.fillStyle = "#e4f6ff"; ctx.fill();
    line(ctx, [[-4.8, -24.6], [6.8, -24.6]], "#cfeeff", 1.2);
  } else if (flame) { // gorro de couro com óculos de proteção na testa
    ctx.beginPath(); ctx.ellipse(1, -26, 5.4, 4.8, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = "#4a2e18"; ctx.fill(); ctx.strokeStyle = "#1e1208"; ctx.lineWidth = .9; ctx.stroke();
    line(ctx, [[-4.4, -26.6], [6.4, -26.6]], "#2a1a0c", 1.3); oval(ctx, 1.6, -27, 1.7, 1.5, "#9fd0e0", "#2a1a0c", .8); oval(ctx, 4.8, -27, 1.5, 1.4, "#9fd0e0", "#2a1a0c", .8); oval(ctx, 1.2, -27.5, .5, .4, "#ffffff");
  } else if (ice) { // capuz de pele branca com pompom azul
    ctx.beginPath(); ctx.ellipse(1, -25.5, 6, 6, 0, Math.PI * 1.05, Math.PI * 2.05); ctx.closePath();
    ctx.fillStyle = "#f4fbff"; ctx.fill(); ctx.strokeStyle = "#8aa6b8"; ctx.lineWidth = .9; ctx.stroke();
    line(ctx, [[-4.8, -24.6], [6.8, -24.6]], "#cfe4ef", 1.8); oval(ctx, -2.5, -31, 1.8, 1.8, "#7fc4ef", "#3d6a8a", .6);
  } else if (druid) { // capuz verde pontudo com uma folha
    polygon(ctx, [[-5, -21], [-4.5, -28], [-1, -33.5], [4, -29], [6.5, -24], [5.5, -26.8], [1, -29.5], [-2.5, -26]], "#4f6a2e", "#22301a", .9);
    polygon(ctx, [[-1, -33.5], [-4, -35], [-2.2, -32.4]], "#4f6a2e", "#22301a", .7);
    ctx.save(); ctx.translate(4.5, -29); ctx.rotate(-.6); oval(ctx, 1.8, 0, 2.2, 1, "#9fd060", "#2d3a14", .5); ctx.restore();
  } else if (gunner) {
    oval(ctx, 1, -28, 5, 2.4, "#2f2a26", "#141210", .8);
    oval(ctx, 3.5, -28.6, 2.2, 1.2, "#c8513d");
  } else {
    ctx.beginPath();
    ctx.ellipse(1, -26, 5.6, 4.8, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = "#9da3a8"; ctx.fill(); ctx.strokeStyle = "#454a4f"; ctx.lineWidth = 1; ctx.stroke();
    line(ctx, [[-4.6, -25.8], [6.6, -25.8]], "#5d6266", 1.6);
    line(ctx, [[4.2, -26], [4.4, -22.5]], "#6e7378", 1.4);
    line(ctx, [[-1.5, -30], [1.5, -30.6]], "#e6e9ea", 1);
  }

}

function drawHuman(ctx, unit, time, opts = {}) {
  const team = TEAM_COLORS[unit.team] || TEAM_COLORS.jogador;
  const type = unit.type;
  const motion = opts.moving ? Math.sin(unit.step) : 0;
  const archer = type === "arqueiro", bandit = type === "bandido", spear = type === "lanceiro";
  const javelin = type === "dardeiro", gunner = type === "artilheiro", bolt = type === "raiozeiro", ice = type === "geleiro", druid = type === "druida", water = type === "aguadeiro", flame = type === "lancachamas", cube = type === "compressor";
  const ranged = archer || javelin;
  // V145: lanceiro e dardeiro inclinam o corpo no golpe (cisalhamento a partir dos pés)
  const sp = spear ? spearPose(opts) : null, jp = javelin || bolt || ice || druid || water || flame || cube ? javelinPose(opts) : null;
  const lean = sp ? sp.lean : jp ? jp.lean : 0, stride = sp ? sp.step * 3.5 : jp && (jp.phase === "throw" || jp.phase === "follow") ? 3 : 0;
  // Pernas e botas
  line(ctx, [[-3, -9], [-3 + motion * 4.5 - stride * .6, 0]], "#3b3026", 3.4);
  line(ctx, [[3, -9], [3 - motion * 4.5 + stride, 0]], "#4a3c2e", 3.4);
  line(ctx, [[-4 + motion * 4.5 - stride * .6, 0], [-1 + motion * 4.5 - stride * .6, 0]], "#241b13", 2.4);
  line(ctx, [[2 - motion * 4.5 + stride, 0], [5 - motion * 4.5 + stride, 0]], "#241b13", 2.4);
  ctx.save(); if (lean) ctx.transform(1, 0, lean, 1, 0, 0);
  paintHumanBody(ctx, unit);

  if (archer) {
    const draw = opts.anim < .45 ? 1 - ease(opts.anim / .45) : opts.anim < 1.5 ? 0 : Math.min(1, (opts.anim - 1.5) / .5);
    const hx = 7.5, hy = -16;
    ctx.beginPath();
    ctx.arc(hx - 2, hy, 9, -1.15, 1.15);
    ctx.strokeStyle = "#8a6238"; ctx.lineWidth = 2; ctx.stroke();
    const top = [hx - 2 + Math.cos(-1.15) * 9, hy + Math.sin(-1.15) * 9];
    const bottom = [hx - 2 + Math.cos(1.15) * 9, hy + Math.sin(1.15) * 9];
    const pull = [top[0] - 5.5 * draw, hy];
    line(ctx, [top, pull, bottom], "#efe3c4", .8);
    if (draw > .15) {
      line(ctx, [[pull[0], hy], [hx + 6, hy]], "#c9a46b", 1.2);
      polygon(ctx, [[hx + 6, hy - 1.6], [hx + 9, hy], [hx + 6, hy + 1.6]], "#c7ccd0");
    }
    line(ctx, [[4, -18], [hx - .5, hy]], "#e2b083", 2.2);
    line(ctx, [[-2, -18], [pull[0], hy]], "#e2b083", 2.2);
  } else if (javelin) {
    drawJavelinThrower(ctx, jp, team);
  } else if (bolt) {
    if (typeof drawBoltCaster === "function") drawBoltCaster(ctx, jp, team, time); // V154: raiozinho na mão
  } else if (ice) {
    if (typeof drawIceCaster === "function") drawIceCaster(ctx, jp, team, time); // V155: bolinha de gelo na mão
  } else if (druid) {
    if (typeof drawDruidStaff === "function") drawDruidStaff(ctx, jp, team, time); // V155: cajado de galho
  } else if (cube) {
    if (typeof drawCubeCaster === "function") drawCubeCaster(ctx, jp, team, time); // V161: cubinho dourado entre as mãos
  } else if (water) {
    if (typeof drawWaterCaster === "function") drawWaterCaster(ctx, jp, team, time); // V157: bola d'água entre as mãos
  } else if (flame) {
    if (typeof drawFlamer === "function") drawFlamer(ctx, jp, team, time); // V157: lança de latão com chama-piloto
  } else if (spear) {
    drawSpearThrust(ctx, sp, team);
  } else if (gunner) {
    line(ctx, [[3, -17], [7, -12]], "#e2b083", 2.2);
    line(ctx, [[2, -4], [12, -26]], "#7a5432", 1.4);
    oval(ctx, 12, -26, 1.6, 1.2, "#3b2a18");
  } else {
    const r = bandit ? 3.6 : 5.6;
    oval(ctx, -2.5, -14, r * .8, r, team.tunic, "#1f1a14", 1.1);
    oval(ctx, -2.5, -14, r * .8 - 1.2, r - 1.2, null, team.trim, 1.2);
    oval(ctx, -2.5, -14, 1.3, 1.5, team.trim, "#3a2a18", .6);
    drawSword(ctx, opts, time, unit, [5.5, -15], 13);
  }
  ctx.restore();
}

// ---------- V145: lanceiro e dardeiro ----------
// Golpe em quatro tempos (anim 0..0,7 s): embalo → golpe → segura → volta.
// O dano do lanceiro entra em 0,3 s e o dardo sai da mão em 0,22 s (combate.js).
function spearPose(opts) {
  if (!opts.attacking) return { push: 0, ang: -.32, lean: 0, step: 0, streak: 0, flash: 0 };
  const a = opts.anim; let push, lean, ang, step = 0;
  if (a < .14) { const k = ease(a / .14); push = -6 * k; lean = .07 * k; ang = -.32 - .08 * k; }
  else if (a < .3) { const k = 1 - (1 - (a - .14) / .16) ** 3; push = -6 + 21 * k; lean = .07 - .22 * k; ang = -.4 + .32 * k; step = k; }
  else if (a < .42) { push = 15; lean = -.15; ang = -.08; step = 1; }
  else { const k = ease((a - .42) / .28); push = 15 * (1 - k); lean = -.15 * (1 - k); ang = -.08 - .24 * k; step = 1 - k; }
  const streak = a > .15 && a < .4 ? Math.sin((a - .15) / .25 * Math.PI) : 0;
  const flash = a > .24 && a < .42 ? 1 - Math.abs(a - .31) / .11 : 0;
  return { push, ang, lean, step, streak, flash: Math.max(0, flash) };
}
function drawSpearThrust(ctx, sp, team) {
  // Escudo pequeno no braço de trás; a lança corre pelas duas mãos.
  oval(ctx, -2.5 - sp.push * .15, -14, 3.6, 4.6, team.tunic, "#1f1a14", 1);
  oval(ctx, -2.5 - sp.push * .15, -14, 1, 1.2, team.trim);
  const ang = sp.ang, n = [Math.cos(ang), Math.sin(ang)], L = 27;
  const base = [-7 + sp.push, -11.5 + sp.push * n[1] * .5];
  const tip = [base[0] + n[0] * L, base[1] + n[1] * L];
  const at = d => [base[0] + n[0] * d, base[1] + n[1] * d];
  // rastro da estocada: fios de vento paralelos à haste, atrás da ponta
  if (sp.streak > .05) {
    for (const [off, w, al] of [[-2.6, .8, .45], [0, 2.4, .5], [2.6, .8, .45]]) {
      const back = 10 + 12 * sp.streak, from = [tip[0] - n[0] * back - n[1] * off, tip[1] - n[1] * back + n[0] * off], to = [tip[0] - n[0] * 3 - n[1] * off, tip[1] - n[1] * 3 + n[0] * off];
      ctx.globalAlpha = al * sp.streak; line(ctx, [from, to], "#ffffff", w);
    }
    ctx.globalAlpha = 1;
  }
  line(ctx, [base, tip], "#2b1d12", 2.8);
  line(ctx, [base, tip], "#9a6d3e", 1.7);
  line(ctx, [at(2), at(L - 4)], "#d2a46b", .6);
  // braços: mão de trás no fim da haste, mão da frente no meio
  const rear = at(5), front = at(12.5);
  line(ctx, [[-1, -18], rear], "#c79670", 2.3);
  line(ctx, [[4, -17.5], front], "#e2b083", 2.4);
  oval(ctx, rear[0], rear[1], 1.3, 1.3, "#e2b083"); oval(ctx, front[0], front[1], 1.4, 1.4, "#e2b083");
  // flâmula do time logo atrás da ponta
  const r = at(L - 6), wave = sp.streak * 2.5;
  polygon(ctx, [r, [r[0] - n[0] * 4 + n[1] * (4 + wave), r[1] - n[1] * 4 - n[0] * (4 + wave) + 3], at(L - 9)], team.tunic, "#1f1a14", .6);
  // ponta em folha de aço
  polygon(ctx, [[tip[0] - n[1] * 2.2, tip[1] + n[0] * 2.2], [tip[0] + n[0] * 6.5, tip[1] + n[1] * 6.5], [tip[0] + n[1] * 2.2, tip[1] - n[0] * 2.2], [tip[0] - n[0] * 1.2, tip[1] - n[1] * 1.2]], "#dfe3e6", "#41464a", .8);
  line(ctx, [tip, [tip[0] + n[0] * 5, tip[1] + n[1] * 5]], "#ffffff", .6);
  if (sp.flash > 0) {
    const e = [tip[0] + n[0] * 7, tip[1] + n[1] * 7], f = sp.flash;
    ctx.globalAlpha = f * .55; oval(ctx, e[0], e[1], 4 + 5 * f, 3 + 3 * f, "#fff1b8");
    ctx.globalAlpha = f; polygon(ctx, [[e[0] - 6 * f, e[1]], [e[0], e[1] - 1.6], [e[0] + 7 * f, e[1]], [e[0], e[1] + 1.6]], "#ffffff");
    polygon(ctx, [[e[0], e[1] - 4.5 * f], [e[0] + 1.2, e[1]], [e[0], e[1] + 4.5 * f], [e[0] - 1.2, e[1]]], "#fffbe6");
    ctx.globalAlpha = 1;
  }
}
function javelinPose(opts) {
  if (!opts.attacking) return { phase: "rest", k: 0, lean: 0 };
  const a = opts.anim;
  if (a < .2) { const k = ease(a / .2); return { phase: "wind", k, lean: .1 * k }; }
  if (a < .3) { const k = (a - .2) / .1; return { phase: "throw", k, lean: .1 - .24 * k }; }
  if (a < .5) { const k = ease((a - .3) / .2); return { phase: "follow", k, lean: -.14 + .05 * k }; }
  const k = ease((a - .5) / .2); return { phase: "reload", k, lean: -.09 * (1 - k) };
}
// dardo desenhado na mão e no voo: contorno escuro, haste clara, ponta de aço, fita do time
function drawJavelinShape(ctx, x, y, ang, team, len = 1, flutter = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(len, len);
  const ribbon = team?.tunic || "#c2483a";
  polygon(ctx, [[-13, 0], [-19, -2.6 - flutter], [-16.5, .2], [-19.5, 2.4 + flutter * .6]], ribbon, "#1f1a14", .6);
  line(ctx, [[-14, 0], [8, 0]], "#2b1d12", 3.2);
  line(ctx, [[-14, 0], [8, 0]], "#b98a52", 1.8);
  line(ctx, [[-12, -.6], [6, -.6]], "#efd59c", .6);
  line(ctx, [[5.5, -1.5], [5.5, 1.5]], "#5b3a1f", 1.3);
  polygon(ctx, [[7, -2.5], [14, 0], [7, 2.5], [8.6, 0]], "#e3e8eb", "#3d4246", .8);
  line(ctx, [[8.4, -.9], [12.6, -.1]], "#ffffff", .6);
  ctx.restore();
}
function drawJavelinThrower(ctx, jp, team) {
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const REST = [3, -21], BACK = [-5, -30], FRONT = [10, -19], LOW = [8, -13], QUIVER = [-5, -27];
  let hand = REST, ang = -.33, show = true, aim = null, whip = 0;
  if (jp.phase === "wind") { hand = mix(REST, BACK, jp.k); ang = -.33 - .2 * jp.k; aim = mix([4, -17], [10, -22], jp.k); }
  else if (jp.phase === "throw") {
    const k = jp.k; hand = [BACK[0] + (FRONT[0] - BACK[0]) * k, BACK[1] + (FRONT[1] - BACK[1]) * k - 5 * Math.sin(Math.PI * k)];
    ang = -.53 + .45 * k; show = k < .25; aim = mix([10, -22], [1, -14], k); whip = 1;
  } else if (jp.phase === "follow") { hand = mix(FRONT, LOW, jp.k); show = false; aim = [1, -14]; whip = 1 - jp.k; }
  else if (jp.phase === "reload") {
    const k = jp.k; hand = k < .5 ? mix(LOW, QUIVER, k * 2) : mix(QUIVER, REST, (k - .5) * 2);
    show = k > .45; ang = k < .75 ? -1.35 + (k - .45) / .3 * .6 : -.75 + (k - .75) / .25 * .42;
  }
  // braço de mira (o de trás aponta para o alvo no embalo)
  if (aim) { line(ctx, [[-1, -18.5], aim], "#c79670", 2.2); oval(ctx, aim[0], aim[1], 1.2, 1.2, "#c79670"); }
  // chicote do braço: rastro branco pelo caminho que a mão fez (de trás da cabeça para a frente)
  if (whip > .05) {
    const path = k => [BACK[0] + (FRONT[0] - BACK[0]) * k, BACK[1] + (FRONT[1] - BACK[1]) * k - 5 * Math.sin(Math.PI * k)];
    const end = jp.phase === "throw" ? jp.k : 1, start = Math.max(0, end - .85), pts = [];
    for (let i = 0; i <= 8; i++) { const q = path(start + (end - start) * i / 8); pts.push([q[0], q[1] - 3]); }
    ctx.globalAlpha = .3 * whip; line(ctx, pts, "#ffffff", 6);
    ctx.globalAlpha = .7 * whip; line(ctx, pts.slice(3), "#ffffff", 1.8);
    ctx.globalAlpha = 1;
  }
  line(ctx, [[3, -18.5], hand], "#e2b083", 2.3);
  if (show) drawJavelinShape(ctx, hand[0] + Math.cos(ang) * 1.5, hand[1] + Math.sin(ang) * 1.5, ang, team, .78);
  oval(ctx, hand[0], hand[1], 1.4, 1.4, "#e2b083");
}

function drawSword(ctx, opts, time, unit, hand, length) {
  const a = opts.attacking ? swordAngle(opts.anim) : 1.65 + Math.sin(time * 1.3 + unit.id) * .04;
  const dir = [Math.sin(a), -Math.cos(a)];
  const tip = [hand[0] + dir[0] * length, hand[1] + dir[1] * length];
  if (opts.attacking && opts.anim > .08 && opts.anim < .38) {
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], length - 1, -Math.PI / 2 - .7, -Math.PI / 2 + a, false);
    ctx.strokeStyle = "#ffffff55"; ctx.lineWidth = 3; ctx.stroke();
  }
  line(ctx, [[hand[0] - 2.5, hand[1] - 2], hand], "#e2b083", 2.4);
  line(ctx, [hand, tip], "#dfe3e6", 2.2);
  line(ctx, [[hand[0] + dir[0] * 3, hand[1] + dir[1] * 3], tip], "#ffffff", .7);
  const cross = [-dir[1] * 2.6, dir[0] * 2.6];
  line(ctx, [[hand[0] + cross[0], hand[1] + cross[1]], [hand[0] - cross[0], hand[1] - cross[1]]], "#c99a45", 1.8);
}

// Cavalo com cavaleiro (batedor, cavaleiro de ferro e saqueador).
function drawMounted(ctx, unit, time, opts = {}) {
  const team = TEAM_COLORS[unit.team] || TEAM_COLORS.jogador;
  const heavy = unit.type === "cavaleiro";
  const g = opts.moving ? unit.step * .8 : 0;
  const run = opts.moving ? 1 : 0;
  const bob = run ? Math.abs(Math.sin(g)) * 1.6 : 0;
  const coat = heavy ? "#5b4636" : unit.team === "inimigo" ? "#3f3027" : "#8a5a34";
  // Pernas (galope: pares alternados)
  const legs = [[-8, Math.sin(g)], [-5.5, Math.sin(g + .9)], [6, Math.sin(g + 2.6)], [8.5, Math.sin(g + 3.4)]];
  for (const [lx, sw] of legs) {
    const knee = [lx + sw * 2.6 * run, -5];
    line(ctx, [[lx, -11 - bob], knee, [knee[0] + sw * 1.8 * run, 0]], "#3a2a1e", 2.2);
  }
  ctx.translate(0, -bob);
  // Cauda
  ctx.beginPath();
  ctx.moveTo(-11, -16); ctx.quadraticCurveTo(-16, -14 + Math.sin(time * 4 + unit.id) * run, -15, -6);
  ctx.strokeStyle = "#2a1d14"; ctx.lineWidth = 2.6; ctx.stroke();
  paintMountedBody(ctx,unit);
  drawSword(ctx, opts, time, unit, [4.5, -6], heavy ? 14 : 11);
}

function drawMountedBody(ctx,unit){
  const team=TEAM_COLORS[unit.team]||TEAM_COLORS.jogador,heavy=unit.type==="cavaleiro";
  const coat=heavy?"#5b4636":unit.team==="inimigo"?"#3f3027":"#8a5a34";
  // Corpo, pescoço e cabeça
  oval(ctx, 0, -14, 11.5, 5.6, coat, "#24180f", 1);
  oval(ctx, -2, -16.5, 8, 2, "#ffffff22");
  polygon(ctx, [[6, -18], [10, -27], [14, -26], [11, -15]], coat, "#24180f", 1);
  ctx.save(); ctx.translate(15, -25.5); ctx.rotate(.55);
  oval(ctx, 0, 0, 5, 2.5, coat, "#24180f", .9);
  ctx.restore();
  polygon(ctx, [[10.5, -28], [11.5, -31], [12.6, -27.6]], coat, "#24180f", .7);
  line(ctx, [[7, -19], [10.3, -27.5]], "#2a1d14", 2.2);
  oval(ctx, 13.6, -26.4, .7, .7, "#111");
  if (heavy || unit.team === "jogador") {
    // Xairel (manta) com as cores do time
    polygon(ctx, [[-9, -17], [7, -17], [8.5, -9], [-10, -9]], heavy ? team.tunic : team.dark, "#1f1a14", .9);
    line(ctx, [[-10, -9.6], [8.5, -9.6]], team.trim, 1.2);
  }
  polygon(ctx, [[-3, -19.5], [3, -19.5], [2.5, -17], [-2.5, -17]], "#5a3a22", "#241810", .7);
  // Cavaleiro
  ctx.translate(-.5, -19);
  line(ctx, [[-1, 0], [1.5, 6]], "#3b3026", 3);
  polygon(ctx, [[-4.5, -11], [4.5, -11], [5, 0], [-5, 0]], heavy ? "#9da3a8" : team.tunic, "#1f1a14", 1);
  if (heavy) line(ctx, [[-4.8, -5], [5, -5]], team.tunic, 2.4);
  oval(ctx, .8, -15, 4.2, 4.6, "#e2b083", "#5d4c3b", .9);
  if (heavy) {
    // elmo fechado
    polygon(ctx, [[-3.6, -20], [5.2, -20], [5.6, -11.6], [-3.8, -11.6]], "#a3a9ae", "#454a4f", .9);
    line(ctx, [[0, -16], [5.4, -16]], "#2a2d30", 1.2);
    polygon(ctx, [[-1, -20], [1.5, -24], [3, -20]], team.tunic);
  } else if (unit.team === "inimigo") {
    polygon(ctx, [[-3.6, -17.5], [5, -18], [5.2, -16], [-3.8, -15.6]], "#7d1f17");
  } else {
    oval(ctx, .8, -18.4, 4.4, 2.2, "#6b4f2a", "#3a2810", .8);
  }
  oval(ctx, -3.2, -5, 3, 3.8, team.tunic, "#1f1a14", .9);
  oval(ctx, -3.2, -5, .8, 1, team.trim);
}

// Bombarda: carreta de madeira, cano de bronze e um artilheiro.
function drawCannon(ctx, unit, time, opts = {}) {
  const fired = unit.anim;
  const recoil = fired < .5 ? Math.sin(Math.min(1, fired / .5) * Math.PI) * 4 : 0;
  const spin = unit.step * .6;
  // artilheiro atrás
  ctx.save(); ctx.translate(-12, 1); ctx.scale(.85, .85);
  drawHuman(ctx, { ...unit, type: "artilheiro" }, time, { moving: opts.moving, anim: 9 });
  ctx.restore();
  polygon(ctx, [[-10, -2], [6, -9], [8, -6], [-9, 1]], "#6e4a2a", "#2e1d10", 1);
  ctx.save(); ctx.translate(-recoil, 0); ctx.rotate(-.18);
  polygon(ctx, [[-4, -14], [14, -14.5], [15, -9.5], [-4, -8]], "#b07a3a", "#4a2e10", 1);
  polygon(ctx, [[-4, -14], [14, -14.5], [14.4, -13], [-4, -12.4]], "#e0a95a");
  oval(ctx, 15, -12, 1.6, 2.8, "#8a5a24", "#3a2508", .9);
  oval(ctx, 15.4, -12, .9, 1.6, "#1a120b");
  line(ctx, [[2, -14.2], [2, -8.3]], "#6e4a1a", 1.6);
  line(ctx, [[9, -14.3], [9, -8.8]], "#6e4a1a", 1.6);
  oval(ctx, -5, -11, 2.4, 2.6, "#8a5a24", "#3a2508", .8);
  ctx.restore();
  // roda com raios girando
  oval(ctx, 3, -6, 6.4, 6.4, "#7a5432", "#2e1d10", 1.4);
  oval(ctx, 3, -6, 4.8, 4.8, null, "#4a3018", 1);
  for (let k = 0; k < 6; k++) {
    const a = spin + k * Math.PI / 3;
    line(ctx, [[3, -6], [3 + Math.cos(a) * 5, -6 + Math.sin(a) * 5]], "#4a3018", 1.1);
  }
  oval(ctx, 3, -6, 1.3, 1.3, "#8d9196", "#3a3d40", .6);
}

function drawWolfShape(ctx, unit, time, opts = {}) {
  const motion = opts.moving ? Math.sin(unit.step * 1.2) : 0;
  const lunge = opts.attacking && opts.anim < .3 ? Math.sin(opts.anim / .3 * Math.PI) * 4 : 0;
  ctx.translate(lunge, 0);
  const legs = [[-6, motion], [-3.5, -motion], [4, -motion], [6.5, motion]];
  for (const [lx, sw] of legs) line(ctx, [[lx, -6], [lx + sw * 3, 0]], "#4c4d4e", 2);
  // cauda
  ctx.beginPath();
  ctx.moveTo(-8, -9); ctx.quadraticCurveTo(-14, -9 + Math.sin(time * 3 + unit.id) * 1.2, -15, -4);
  ctx.strokeStyle = "#6c6e70"; ctx.lineWidth = 3; ctx.stroke();
  oval(ctx, 0, -8.5, 9.5, 4.6, "#7d7f80", "#3c3d3e", 1);
  oval(ctx, -1, -11, 7, 2.2, "#999b9b");
  oval(ctx, 0, -6, 7, 1.6, "#b3b4b2");
  // cabeça e focinho
  const hy = opts.attacking ? -9 : -12;
  polygon(ctx, [[6, hy - 3], [10, hy - 4], [16, hy + 1], [10, hy + 3], [6, hy + 2]], "#808283", "#3c3d3e", .9);
  polygon(ctx, [[7, hy - 3], [8, hy - 7.5], [10, hy - 3.6]], "#6c6e70", "#3c3d3e", .7);
  oval(ctx, 15.6, hy + .8, 1, .9, "#1a1a1a");
  oval(ctx, 10.8, hy - 1.4, .8, .7, "#f2c94c");
  if (opts.attacking && opts.anim < .35) line(ctx, [[12, hy + 2.2], [16, hy + 1.4]], "#f4efe6", 1);
}

// Filtros nunca atingem o canvas do mapa: o intermediário tem tamanho de unidade.
let unitFilterTile=null;
function paintLocalUnitFilter(ctx,filter,paint){
  if(!unitFilterTile){
    const raw=document.createElement('canvas'),tinted=document.createElement('canvas');
    raw.width=tinted.width=160;raw.height=tinted.height=160;
    unitFilterTile={raw,tinted};
  }
  const {raw,tinted}=unitFilterTile,source=raw.getContext('2d'),target=tinted.getContext('2d');
  source.setTransform(1,0,0,1,0,0);source.clearRect(0,0,160,160);source.save();source.translate(80,125);paint(source);source.restore();
  target.setTransform(1,0,0,1,0,0);target.clearRect(0,0,160,160);target.filter=filter;target.drawImage(raw,0,0);target.filter='none';
  ctx.drawImage(tinted,-80,-125);
}
function drawUnit(ctx, unit, time, selected) {
  const [x, y] = project(unit.x, unit.y);
  const spec = UNIT_TYPES[unit.type];
  const moving = Math.hypot(unit.vx, unit.vy) > .05 && (unit.route.length || unit.goal);
  const attacking = unit.anim < .7;
  const hurt = time - unit.hitAt < .12;
  const big = spec.mounted || unit.type === "bombarda";
  oval(ctx, x + 2, y + 1, big ? 17 : spec.beast ? 13 : 11, big ? 6 : 5, "#3a472aa8");
  if (selected) oval(ctx, x, y, big ? 19 : 14, big ? 9 : 7, unit.team === "jogador" ? "#7fb0ff22" : "#ff7a6622", unit.team === "jogador" ? "#b9d4ff" : "#ff9c88", 1.8);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit.face, 1);
  const opts = { moving, attacking, anim: unit.anim };
  const paint=target=>{
    if (spec.beast) drawWolfShape(target, unit, time, opts);
    else if (spec.mounted) drawMounted(target, unit, time, opts);
    else if (unit.type === "bombarda") drawCannon(target, unit, time, opts);
    else if (unit.type === "dragao" && typeof DragaoVisual !== "undefined") DragaoVisual.corpo(target, unit, time, opts); // V170
    else drawHuman(target, unit, time, opts);
  };
  if(hurt)paintLocalUnitFilter(ctx,'brightness(1.8) saturate(.4)',paint);else paint(ctx);
  ctx.restore();
  // V62: sem barra de vida nas unidades.
}

function drawCorpse(ctx, corpse, time) {
  const [x, y] = project(corpse.x, corpse.y);
  const age = time - corpse.time;
  const fall = ease(clamp(age / .5, 0, 1));
  const spec = UNIT_TYPES[corpse.kind] || {};
  ctx.save();
  ctx.globalAlpha = age > 30 ? clamp(1 - (age - 30) / 10, 0, 1) : 1;
  ctx.translate(x, y);
  ctx.scale(corpse.face, 1);
  const fake = { id: 0, step: 0, team: corpse.team, type: corpse.kind, x: 0, y: 0 };
  if (corpse.kind === "lobo") {
    ctx.scale(1, 1 - .45 * fall);
    ctx.rotate(-.25 * fall);
    drawWolfShape(ctx, fake, 0, {});
  } else if (spec.mounted) {
    ctx.scale(1, 1 - .5 * fall);
    ctx.rotate(-.18 * fall);
    drawMounted(ctx, fake, 0, { anim: 9 });
  } else if (corpse.kind === "bombarda") {
    ctx.rotate(.3 * fall);
    paintLocalUnitFilter(ctx,'brightness(.55)',target=>drawCannon(target, { ...fake, anim: 9 }, 0, {}));
  } else {
    ctx.rotate(-1.5 * fall);
    if (corpse.kind === "aldeao") {
      polygon(ctx, [[-5, -20], [5, -20], [7, -8], [-6, -7]], "#91c6ce", "#423c30", 1.1);
      line(ctx, [[-3, -9], [-3, 0]], "#4b402f", 3.4);
      line(ctx, [[3, -9], [3, 0]], "#63503a", 3.4);
      oval(ctx, 1, -24, 5, 5.5, "#e6b686", "#5d4c3b", 1.1);
      oval(ctx, .8, -27, 5, 3, "#d8c5a0", "#665645", .7);
    } else {
      drawHuman(ctx, fake, 0, { anim: 9 });
    }
  }
  ctx.restore();
}

// Texturas pequenas e reutilizáveis: sem filtros no canvas do mapa.
const projectileEffectsCache=new Map();
function projectileScreenAt(p,k){
  k=clamp(k,0,1);const z0=p.z0??14;
  const z=p.kind==="arrow"?z0+(14-z0)*k:z0*(1-k)+Math.sin(Math.PI*k)*p.arc;
  return project(p.x0+(p.x1-p.x0)*k,p.y0+(p.y1-p.y0)*k,z);
}
function smokePuffSprite(kind){
  const key="puff:"+kind;if(projectileEffectsCache.has(key))return projectileEffectsCache.get(key);
  const c=document.createElement("canvas");c.width=c.height=64;const ctx=c.getContext("2d");
  const rgb=kind==="dust"?"174,153,116":kind==="light"?"202,199,185":"99,96,90";
  for(const [x,y,r]of [[24,34,22],[39,28,19],[33,41,18]]){const g=ctx.createRadialGradient(x-4,y-5,1,x,y,r);g.addColorStop(0,"rgba("+rgb+",.62)");g.addColorStop(.5,"rgba("+rgb+",.35)");g.addColorStop(1,"rgba("+rgb+",0)");ctx.fillStyle=g;ctx.fillRect(0,0,64,64);}
  projectileEffectsCache.set(key,c);return c;
}
function impactSprite(kind,frame){
  const key=kind+":"+frame;if(projectileEffectsCache.has(key))return projectileEffectsCache.get(key);
  const c=document.createElement("canvas");c.width=112;c.height=112;const ctx=c.getContext("2d"),t=frame/17,fade=(1-t)**1.2;
  if(kind==="fire"){
    const r=8+Math.sin(Math.PI*t)*30,g=ctx.createRadialGradient(56,73-t*15,1,56,73-t*15,r);
    g.addColorStop(0,"rgba(255,246,181,"+fade+")");g.addColorStop(.22,"rgba(255,186,60,"+(fade*.95)+")");g.addColorStop(.6,"rgba(239,80,16,"+(fade*.7)+")");g.addColorStop(1,"#de4a1000");ctx.fillStyle=g;ctx.fillRect(0,0,112,112);
    for(let i=0;i<7;i++){
      const x=56+Math.sin(i*2.4)*(8+t*22),y=78-t*(23+hash(i,71)*32),rx=(3+hash(i,41)*5)*Math.sin(Math.PI*(.08+t*.9));
      oval(ctx,x,y,rx,rx*(1.2+t),"rgba(255,"+(130+Math.floor(hash(i,19)*90))+",40,"+(fade*.8)+")");
      if(t<.5)oval(ctx,x,y+2,rx*.35,rx*.75,"rgba(255,248,185,"+(fade*.65)+")");
    }
  }else{
    const radius=8+Math.sqrt(t)*39;ctx.globalAlpha=fade*.7;ctx.strokeStyle="#cfbd91";ctx.lineWidth=3*(1-t)+.5;ctx.beginPath();ctx.ellipse(56,82,radius,radius*.35,0,0,Math.PI*2);ctx.stroke();
    const puff=smokePuffSprite("dust");
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2,x=56+Math.cos(a)*radius*.55,y=81+Math.sin(a)*radius*.18-t*20,size=19+t*29;ctx.drawImage(puff,x-size/2,y-size/2,size,size);}
  }
  projectileEffectsCache.set(key,c);return c;
}
function drawProjectile(ctx,p){
  const f=clamp(p.t/p.dur,0,1),at=k=>projectileScreenAt(p,k),[x,y]=at(f);
  ctx.save();
  if(p.kind==="arrow"){
    const [sx,sy]=at(0),[ex,ey]=at(1),length=Math.hypot(ex-sx,ey-sy),tail=at(Math.max(0,f-21/Math.max(1,length)));
    ctx.globalAlpha=.1;line(ctx,[tail,[x,y]],"#f4e6a8",6);
    ctx.globalAlpha=.32;line(ctx,[tail,[x,y]],"#fff0ba",3);
    ctx.globalAlpha=.96;line(ctx,[tail,[x,y]],"#fff9dc",1.25);oval(ctx,x,y,1.1,.9,"#fffde5");
  }else if(p.kind==="ball"||p.kind==="rock"){
    const cannon=p.kind==="ball",count=cannon?12:10,puff=smokePuffSprite(cannon?"light":"dust");
    // O rastro é calculado da trajetória: não cria partículas por quadro.
    for(let i=count;i>=1;i--){const k=f-i*(cannon?.035:.045)/p.dur;if(k<0)continue;const [tx,ty]=at(k),size=(cannon?9:7)+(count-i)*.55;
      ctx.globalAlpha=(1-i/(count+1))*(cannon?.52:.48);ctx.drawImage(puff,tx-size/2,ty-size/2,size,size);}
    ctx.globalAlpha=1;
    if(cannon){oval(ctx,x,y,3.2,3.2,"#29241f","#131717",.7);oval(ctx,x-1,y-1,1.1,.9,"#c8ac77");}
    else {polygon(ctx,[[x-4,y-2],[x-1,y-4.2],[x+3,y-3],[x+4.5,y+.4],[x+1,y+3.2],[x-3.5,y+2.5]],"#8d806b","#453f37",.9);line(ctx,[[x-2.5,y-1],[x,y-2.5],[x+2.2,y-1.5]],"#c3b69a",1);}
  }else if(p.kind==="javelin"){
    // V145: dardo grande e legível — sombra no chão (dá a altura), rastro de vento e fita do time
    const [nx,ny]=at(Math.min(1,f+.02)),[px,py]=at(Math.max(0,f-.02)),a=Math.atan2(ny-py,nx-px);
    const gx=p.x0+(p.x1-p.x0)*f,gy=p.y0+(p.y1-p.y0)*f,[sx,sy]=project(gx,gy,0),[g0x,g0y]=project(p.x0,p.y0,0),[g1x,g1y]=project(p.x1,p.y1,0);
    ctx.save();ctx.globalAlpha=clamp(.42-(sy-y)/170,.12,.42);ctx.translate(sx,sy);ctx.rotate(Math.atan2(g1y-g0y,g1x-g0x));oval(ctx,0,0,10,1.8,"#1b2313");ctx.restore();
    const [ex,ey]=at(1),[bx,by]=at(0),len=Math.max(1,Math.hypot(ex-bx,ey-by)+p.arc);
    for(const [px2,al,w] of [[34,.14,6],[24,.26,2.8],[16,.6,1.1]]){const pts=[];for(let i=0;i<=6;i++)pts.push(at(Math.max(0,f-px2/len*i/6)));ctx.globalAlpha=al*Math.min(1,f*6);line(ctx,pts,"#fbf3d6",w);}
    ctx.globalAlpha=1;
    drawJavelinShape(ctx,x,y,a+Math.sin(p.t*38)*.035,TEAM_COLORS[p.team],1.4,Math.sin(p.t*30)*1.3);
  }else if(p.kind==="bolaFogo"&&typeof DragaoVisual!=="undefined"){
    DragaoVisual.bola(ctx,p,x,y,at,f); // V170: bola de fogo do dragão
  }else if(p.kind==="bolaGelo"){
    // V155: bolinha de gelo — halo frio, núcleo branco e cristais girando (o rastro de neve vem das partículas)
    const r=3.6;ctx.globalAlpha=.3;oval(ctx,x,y,r+5,r+5,"#bfe8ff");ctx.globalAlpha=.55;oval(ctx,x,y,r+2.2,r+2.2,"#dff4ff");ctx.globalAlpha=1;
    oval(ctx,x,y,r,r,"#cfefff","#4f8fc0",.9);oval(ctx,x-1.2,y-1.2,1.5,1.3,"#ffffff");
    for(let i=0;i<6;i++){const a=p.t*9+i*Math.PI/3;polygon(ctx,[[x+Math.cos(a)*r*.7,y+Math.sin(a)*r*.7],[x+Math.cos(a+.18)*(r+3.4),y+Math.sin(a+.18)*(r+3.4)],[x+Math.cos(a+.36)*r*.7,y+Math.sin(a+.36)*r*.7]],"#e8f8ff","#ffffff",.4);}
  }else if(p.kind==="raiozinho"&&typeof raiozinhoZigue==="function"){
    // V154: o raiozinho corre da mão até o alvo; a cauda some atrás dele
    const [tx,ty]=at(Math.max(0,f-.45));
    ctx.globalAlpha=.35;oval(ctx,x,y,7,7,"#9fd0ff");ctx.globalAlpha=1;
    raiozinhoZigue(ctx,tx,ty,x,y,Math.floor(p.t*40)+p.x0*7,.8,true);
    oval(ctx,x,y,2,2,"#ffffff");
  }else{
    const [nx,ny]=at(Math.min(1,f+.03)),[px,py]=at(Math.max(0,f-.03)),a=Math.atan2(ny-py,nx-px);
    ctx.translate(x,y);ctx.rotate(a);line(ctx,[[-12,0],[6,0]],"#9a7148",1.5);polygon(ctx,[[6,-1.8],[10,0],[6,1.8]],"#cfd4d8","#555",.5);
  }
  ctx.restore();
}

// Visão: elipse isométrica (círculo no chão) com borda tracejada animada.
function drawVision(ctx, cx, cy, radius, stroke, fill, time, dash = true) {
  const [x, y] = project(cx, cy);
  const rx = radius * TILE_X * Math.SQRT2, ry = radius * TILE_Y * Math.SQRT2;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = stroke;
  if (dash) { ctx.setLineDash([9, 7]); ctx.lineDashOffset = -time * 14; }
  ctx.stroke();
  ctx.setLineDash([]);
}

// ---------- Partículas de sangue ----------
const BLOOD = ["#8e1b14", "#b3261c", "#6e120d", "#a01e16"];
function spawnBloodFx(view, fx) {
  if (fx.kind === "muzzle" || fx.kind === "boom" || fx.kind === "dust") { spawnSmokeFx(view, fx); return; }
  if (fx.kind === "stab" || fx.kind === "javelinHit" || fx.kind === "javelinLand" || fx.kind === "stamp") { spawnStrikeFx(view, fx); return; }
  const base = isFinite(fx.angle) ? fx.angle : Math.random() * Math.PI * 2;
  const death = fx.kind === "death";
  for (let i = 0; i < fx.n; i++) {
    const a = base + (Math.random() - .5) * (death ? 2.6 : 1.5);
    const sp = (death ? .7 : .5) + Math.random() * (death ? 2.4 : 1.6);
    view.particles.push({
      x: fx.x, y: fx.y, z: (fx.beast ? 7 : 13) + Math.random() * 6,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 50 + Math.random() * (death ? 170 : 110),
      r: .9 + Math.random() * (death ? 2.1 : 1.4), color: BLOOD[Math.floor(Math.random() * BLOOD.length)]
    });
  }
  if (death) {
    for (let i = 0; i < 6; i++) {
      const a = base + (Math.random() - .5) * 1.2;
      view.particles.push({ x: fx.x, y: fx.y, z: 12, vx: Math.cos(a) * (1 + Math.random()), vy: Math.sin(a) * (1 + Math.random()),
        vz: 90 + Math.random() * 80, r: 2.4 + Math.random() * 1.2, color: "#7a150f" });
    }
    view.splats.push({ x: fx.x + Math.cos(base) * .15, y: fx.y + Math.sin(base) * .15, r: 3, grow: 11 + Math.random() * 5, born: view.simTime, pool: true });
  }
  if (view.particles.length > 900) view.particles.splice(0, view.particles.length - 900);
}

// V145: estocada (faísca + lascas + poeira do pé), dardo cravado (terra) e pisada do arremesso.
function spawnStrikeFx(view, fx) {
  const a = isFinite(fx.angle) ? fx.angle : 0, ax = Math.cos(a), ay = Math.sin(a), now = view.simTime;
  const dust = (x, y, n, push, size) => { for (let i = 0; i < n; i++) view.smoke.push({ x: x + (Math.random() - .5) * .2, y: y + (Math.random() - .5) * .2, z: 1, vx: ax * push * (.4 + Math.random()) + (Math.random() - .5) * .5, vy: ay * push * (.4 + Math.random()) + (Math.random() - .5) * .5, vz: 6 + Math.random() * 8, r: size, grow: size * 2.6 + Math.random() * 4, born: now, life: .7 + Math.random() * .5, tone: 170, soft: "dust" }); };
  if (fx.kind === "stab") {
    const hx = fx.x - ax * .18, hy = fx.y - ay * .18;
    view.flashes.push({ x: hx, y: hy, z: 13, born: now, life: .22, stab: true, angle: a });
    for (let i = 0; i < 7; i++) { const b = a + Math.PI + (Math.random() - .5) * 1.8, sp = 1.2 + Math.random() * 1.8;
      view.particles.push({ x: hx, y: hy, z: 13, vx: Math.cos(b) * sp, vy: Math.sin(b) * sp, vz: 40 + Math.random() * 90, r: .6 + Math.random() * .5, color: i < 4 ? "#fff3c2" : fx.building ? "#8a6a44" : "#d9dde0", dirt: true }); }
    if (fx.building) dust(fx.x, fx.y, 3, .6, 3);
    if (isFinite(fx.ux)) dust(fx.ux + ax * .25, fx.uy + ay * .25, 3, .9, 2.6);
  } else if (fx.kind === "javelinHit") {
    view.flashes.push({ x: fx.x, y: fx.y, z: 12, born: now, life: .16, stab: true, angle: a, small: true });
    for (let i = 0; i < 5; i++) { const b = a + (Math.random() - .5) * 2.2, sp = .8 + Math.random() * 1.4;
      view.particles.push({ x: fx.x, y: fx.y, z: 12, vx: Math.cos(b) * sp, vy: Math.sin(b) * sp, vz: 50 + Math.random() * 70, r: .7 + Math.random() * .6, color: ["#b98a52", "#7a5432", "#efd59c"][i % 3], dirt: true }); }
  } else if (fx.kind === "javelinLand") {
    dust(fx.x, fx.y, 4, .7, 3);
    for (let i = 0; i < 7; i++) { const b = a + Math.PI + (Math.random() - .5) * 2.4, sp = .6 + Math.random() * 1.3;
      view.particles.push({ x: fx.x, y: fx.y, z: 1, vx: Math.cos(b) * sp, vy: Math.sin(b) * sp, vz: 60 + Math.random() * 80, r: .8 + Math.random() * .9, color: ["#7b674a", "#514535", "#a18b67"][i % 3], dirt: true }); }
  } else if (fx.kind === "stamp") dust(fx.x + ax * .2, fx.y + ay * .2, 3, .5, 2.4);
  if (view.smoke.length > 260) view.smoke.splice(0, view.smoke.length - 260);
  if (view.particles.length > 900) view.particles.splice(0, view.particles.length - 900);
}

// Fumaça (tiro e chaminé) e explosão da bala de canhão.
function spawnSmokeFx(view, fx) {
  if (fx.kind === "muzzle") {
    const ax = Math.cos(fx.angle), ay = Math.sin(fx.angle);
    const mx = fx.x + ax * .55, my = fx.y + ay * .55;
    view.flashes.push({ x: mx, y: my, z: 12, born: view.simTime, r: 9 });
    for (let i = 0; i < 12; i++) {
      view.smoke.push({ x: mx, y: my, z: 12, vx: ax * (.4 + Math.random() * .9) + (Math.random() - .5) * .4,
        vy: ay * (.4 + Math.random() * .9) + (Math.random() - .5) * .4, vz: 6 + Math.random() * 14,
        r: 3 + Math.random() * 3, grow: 9 + Math.random() * 8, born: view.simTime, life: 1.6 + Math.random() * 1.2, tone: 220 });
    }
  } else if (fx.kind === "boom" || fx.kind === "dust") {
    const fire=fx.kind==="boom";
    view.flashes.push({x:fx.x,y:fx.y,z:0,born:view.simTime,r:42,kind:fire?"fire":"dust",life:fire?.72:.85});
    for(let i=0;i<(fire?20:16);i++){
      const a=Math.random()*Math.PI*2,sp=.5+Math.random()*2.2;
      view.particles.push({x:fx.x,y:fx.y,z:2,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,vz:70+Math.random()*150,r:1+Math.random()*1.8,color:fire&&i<5?["#ffcc65","#fa8a30"][i%2]:["#7b674a","#514535","#a18b67"][i%3],dirt:true});
    }
    for(let i=0;i<(fire?12:10);i++)view.smoke.push({x:fx.x+(Math.random()-.5)*.5,y:fx.y+(Math.random()-.5)*.5,z:3,vx:(Math.random()-.5)*.65,vy:(Math.random()-.5)*.65,vz:fire?20+Math.random()*20:10+Math.random()*16,r:5+Math.random()*3,grow:(fire?21:19)+Math.random()*12,born:view.simTime,life:fire?2.5+Math.random():1.8+Math.random(),tone:fire?110:170,soft:fire?"dark":"dust"});
    view.splats.push({x:fx.x,y:fx.y,r:4,grow:fire?15:12,born:view.simTime,pool:true,scorch:true,dust:!fire});
  } else if (fx.kind === "chimney") {
    view.smoke.push({ x: fx.x, y: fx.y, z: fx.z, vx: .15 + Math.random() * .1, vy: -.1, vz: 14 + Math.random() * 6,
      r: 2.5, grow: 10, born: view.simTime, life: 3.5, tone: 150 });
  }
  if (view.smoke.length > 260) view.smoke.splice(0, view.smoke.length - 260);
  if(view.particles.length>900)view.particles.splice(0,view.particles.length-900);
  if(view.flashes.length>48)view.flashes.splice(0,view.flashes.length-48);
}

function compactEffects(items,keep){let write=0;for(let read=0;read<items.length;read++)if(keep(items[read]))items[write++]=items[read];items.length=write;}
function updateParticles(view, dt) {
  if (!(dt > 0)) return;
  const g = 420;
  for (const p of view.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.z += p.vz * dt - .5 * g * dt * dt; p.vz -= g * dt;
    p.vx *= Math.exp(-dt * .8); p.vy *= Math.exp(-dt * .8);
    if (p.z <= 0) {
      p.dead = true;
      if (!p.dirt) view.splats.push({ x: p.x, y: p.y, r: p.r * (1.1 + Math.random() * .9), born: view.simTime });
    }
  }
  for (const m of view.smoke) {
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    m.vx *= Math.exp(-dt * 1.2); m.vy *= Math.exp(-dt * 1.2);
  }
  compactEffects(view.smoke,m=>view.simTime-m.born<m.life);
  compactEffects(view.flashes,f=>view.simTime-f.born<(f.life||.18));
  compactEffects(view.particles,p=>!p.dead);
  compactEffects(view.splats,s=>view.simTime-s.born<45);
  if (view.splats.length > 500) view.splats.splice(0, view.splats.length - 500);
  compactEffects(view.decals,d=>view.simTime-d.born<10);
}

function drawSplats(ctx, view) {
  for (const s of view.splats) {
    const age = view.simTime - s.born;
    const alpha = age > 32 ? clamp(1 - (age - 32) / 13, 0, 1) : 1;
    const r = s.pool ? s.r + (s.grow - s.r) * ease(clamp(age / 3, 0, 1)) : s.r;
    const [x, y] = project(s.x, s.y);
    if(!view.effectVisible(x,y,r+4,r*.5+4))continue;
    ctx.globalAlpha = alpha * (s.pool ? .82 : .78);
    oval(ctx, x, y, r, r * .5, s.dust ? "#8b795c" : s.scorch ? "#2b241c" : s.pool ? "#5e0f0b" : "#7a1510");
    if (s.pool && !s.scorch) { ctx.globalAlpha = alpha * .35; oval(ctx, x - r * .25, y - r * .12, r * .4, r * .16, "#c2473a"); }
  }
  ctx.globalAlpha = 1;
  for (const d of view.decals) {
    const age = view.simTime - d.born;
    const [x, y] = project(d.x, d.y);
    if(!view.effectVisible(x,y,25,25))continue;
    ctx.globalAlpha = clamp(1 - (age - 7) / 3, 0, 1);
    if (d.javelin) {
      // dardo cravado: inclinado para trás, tremendo no primeiro meio segundo
      const sway = age < .6 ? Math.sin(age * 40) * (1 - age / .6) * .08 : 0;
      const [tx, ty] = project(d.x - Math.cos(d.angle + sway) * .5, d.y - Math.sin(d.angle + sway) * .5, 17);
      oval(ctx, x + 1, y + .5, 4, 1.6, "#3e3424aa");
      drawJavelinShape(ctx, x + (tx - x) * .45, y + (ty - y) * .45, Math.atan2(y - ty, x - tx), TEAM_COLORS[d.team], 1.15, 0);
      continue;
    }
    const [ex, ey] = project(d.x - Math.cos(d.angle) * .3, d.y - Math.sin(d.angle) * .3, 9);
    line(ctx, [[x, y], [ex, ey]], "#a8875a", 1.2);
    line(ctx, [[ex, ey], [ex - 2, ey - 2]], "#f1e7cf", 1.2);
    line(ctx, [[ex, ey], [ex + 2, ey - 1]], "#f1e7cf", 1.2);
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, view) {
  for (const p of view.particles) {
    const [x, y] = project(p.x, p.y, p.z);
    if(!view.effectVisible(x,y,p.r+2,p.r+2))continue;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x, y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const m of view.smoke) {
    const k = (view.simTime - m.born) / m.life;
    const [x, y] = project(m.x, m.y, m.z);
    const r = m.r + (m.grow - m.r) * Math.sqrt(k);
    if(!view.effectVisible(x,y,r+3,r+3))continue;
    const t = m.tone;
    ctx.globalAlpha = (1 - k) * .55;
    if(m.soft)ctx.drawImage(smokePuffSprite(m.soft),x-r,y-r*.85,r*2,r*1.7);
    else oval(ctx, x, y, r, r * .85, "rgb(" + t + "," + (t - 6) + "," + (t - 14) + ")");
  }
  for (const f of view.flashes) {
    const k = clamp((view.simTime - f.born) / (f.life||.18),0,1);
    if(f.stab){const [x,y]=project(f.x,f.y,f.z);if(!view.effectVisible(x,y,30,30))continue;
      // estrela alongada na direção do golpe + anel que abre
      const [qx,qy]=project(f.x+Math.cos(f.angle),f.y+Math.sin(f.angle),f.z),sa=Math.atan2(qy-y,qx-x),s=f.small?.65:1,e=1-k;
      ctx.save();ctx.translate(x,y);ctx.globalAlpha=e*.5;oval(ctx,0,0,(5+12*k)*s,(3.5+7*k)*s,null,"#fff0b0",2*e+.5);
      ctx.rotate(sa);ctx.globalAlpha=e;polygon(ctx,[[-11*s*e-2,0],[0,-2.2*s],[13*s*e+2,0],[0,2.2*s]],"#ffffff");
      polygon(ctx,[[0,-7*s*e-1],[1.3,0],[0,7*s*e+1],[-1.3,0]],"#fff6d0");ctx.restore();ctx.globalAlpha=1;continue;}
    if(f.kind){const [x,y]=project(f.x,f.y);if(!view.effectVisible(x,y-30,65,80))continue;ctx.globalAlpha=1;ctx.drawImage(impactSprite(f.kind,Math.min(17,Math.floor(k*18))),x-56,y-82);continue;}
    const [x, y] = project(f.x, f.y, f.z);
    if(!view.effectVisible(x,y,f.r*(1+k)+3,f.r*(1+k)+3))continue;
    ctx.globalAlpha = 1 - k;
    oval(ctx, x, y, f.r * (1 + k), f.r * .7 * (1 + k), "#ffd27a");
    oval(ctx, x, y, f.r * .5, f.r * .35, "#fff6d8");
  }
  ctx.globalAlpha = 1;
}

// ---------- Quartel (3×3) ----------
function militaryVisualStage(b) {
  const owner = b?.owner || activeVisualView?.village;
  return Math.max(1, Math.min(4, owner?.hall?.level || 1));
}
function militaryStageStyle(kind, stage) {
  const variants = {
    quartel: {
      1: {
        walls:["#8b6540","#68482d","#a97a52"], wallStroke:"#3c2818", posts:"#4e341d",
        roofs:["#875740","#6d4332","#573227"], roofStroke:"#2e1b12", roofLines:"#4b2d2366", eave:"#b98c69", ridge:"#d8b48a",
        side(ctx,x,y,far){
          for(const off of [.7,1.95]){const [sx,sy]=project(x+far,y+off,14); line(ctx,[[sx-7,sy-4],[sx+7,sy-1]],"#5f3a22",1.6); line(ctx,[[sx,sy-8],[sx,sy+1]],"#5f3a22",1.2);} },
        emblem(ctx,fx,fy){ line(ctx,[[fx+6,fy-24],[fx+14,fy-20]],"#f0cf94",1.2); },
        yard(ctx,x,y){ const [tx,ty]=project(x+.55,y+3.04); polygon(ctx,[[tx-9,ty],[tx+3,ty-4],[tx+3,ty-12],[tx-9,ty-8]],"#7a5431","#342114",.8); line(ctx,[[tx-3,ty-1],[tx-3,ty-11]],"#d8cfc2",.8);} }
      ,2: {
        walls:["#9b744c","#78573a","#b68b5d"], wallStroke:"#4a3420", posts:"#5e4329",
        roofs:["#a06049","#824d39","#67392c"], roofStroke:"#3f2418", roofLines:"#60372988", eave:"#d1aa7e", ridge:"#e6c195",
        side(ctx,x,y,far){ for(const off of [.75,2.05]){const [sx,sy]=project(x+far,y+off,15); oval(ctx,sx,sy,3.6,4.4,TEAM_COLORS.jogador.tunic,"#1f1a14",1); oval(ctx,sx,sy,1,1.2,TEAM_COLORS.jogador.trim);} },
        emblem(ctx,fx,fy){ line(ctx,[[fx+5,fy-26],[fx+13,fy-19]],"#f0cf94",1.3); line(ctx,[[fx+13,fy-26],[fx+5,fy-19]],"#f0cf94",1.3); },
        yard(ctx,x,y){ const [rx,ry]=project(x+.45,y+2.95); for(let i=0;i<3;i++){ line(ctx,[[rx-4+i*4,ry-2],[rx-4+i*4,ry-16]],"#7a5a36",1.1); polygon(ctx,[[rx-6+i*4,ry-16],[rx-2+i*4,ry-19],[rx+2+i*4,ry-16]],"#c7ccd0"); } } }
      ,3: null,
      4: {
        walls:["#b0a589","#867d68","#d3c8aa"], wallStroke:"#463e31", posts:"#6d634f",
        roofs:["#516d79","#405760","#304148"], roofStroke:"#20292d", roofLines:"#3c515988", eave:"#9db5be", ridge:"#d8e4ea",
        side(ctx,x,y,far){ for(const off of [.7,1.45,2.2]){const [sx,sy]=project(x+far,y+off,16); oval(ctx,sx,sy,3.7,4.5,TEAM_COLORS.jogador.tunic,"#1f1a14",1); line(ctx,[[sx-2,sy-7],[sx+2,sy+2]],TEAM_COLORS.jogador.trim,1);} },
        emblem(ctx,fx,fy){ polygon(ctx,[[fx+8,fy-27],[fx+12,fy-23],[fx+8,fy-19],[fx+4,fy-23]],"#f4d683","#e8c27a",.8); },
        roofTop(ctx,x,y,peakZ,roofZ){ prism(ctx,x+.55,y+.42,.34,.34,roofZ+2,peakZ+8,["#9d927f","#756b5b","#c5b599"],"#473f34"); prism(ctx,x+2.1,y+.42,.34,.34,roofZ+2,peakZ+8,["#9d927f","#756b5b","#c5b599"],"#473f34"); },
        yard(ctx,x,y){ const [rx,ry]=project(x+.45,y+2.95); line(ctx,[[rx-8,ry],[rx+8,ry-4]],"#5e4329",1.8); for(let i=0;i<5;i++){ line(ctx,[[rx-7+i*3.4,ry-.4],[rx-5+i*3.4,ry-22]],"#7a5a36",1.2); polygon(ctx,[[rx-5.8+i*3.4,ry-22],[rx-5+i*3.4,ry-26],[rx-4.2+i*3.4,ry-22]],"#d7dde1"); } } }
    },
    fundicao: {
      1: {
        walls:["#8c6a49","#6c4f35","#ab8460"], wallStroke:"#3f2b1d", posts:"#5a3c28",
        roofs:["#b88b42","#946b32","#714e24"], roofStroke:"#563915", roofLines:"#7b582788", eave:"#dfc37e", ridge:"#f0dca4",
        side(ctx,x,y,far){ const a=project(x+far,y+1.1,7),b=project(x+far,y+1.9,7),c=project(x+far,y+1.9,14),d=project(x+far,y+1.1,14); polygon(ctx,[a,b,c,d],"#402818","#1d130c",.9); },
        emblem(ctx,fx,fy){ oval(ctx,fx+9,fy-23,2.5,2.5,"#352820","#e8c27a",1); },
        yard(ctx,x,y){ const [cx,cy]=project(x+2.15,y+3.08); polygon(ctx,[[cx-8,cy],[cx+8,cy-3],[cx+8,cy-7],[cx-8,cy-4]],"#6e4a24","#2c1c10",.8); } }
      ,2: {
        walls:["#8f7e68","#6f6150","#ac9980"], wallStroke:"#3f372d", posts:"#554b40",
        roofs:["#89654c","#6c4e3b","#543c2d"], roofStroke:"#2c1f18", roofLines:"#4d372b88", eave:"#b78f73", ridge:"#d8b49a",
        side(ctx,x,y,far){ const a=project(x+far,y+1,6),b=project(x+far,y+1.9,6),c=project(x+far,y+1.9,15),d=project(x+far,y+1,15); polygon(ctx,[a,b,c,d],"#2a1a10","#14100c",1); polygon(ctx,[project(x+far,y+1.18,7),project(x+far,y+1.72,7),project(x+far,y+1.72,10),project(x+far,y+1.18,10)],"#ff9a34"); },
        emblem(ctx,fx,fy){ oval(ctx,fx+10,fy-22.5,3,3,"#1c1a18","#e8c27a",1); },
        yard(ctx,x,y){ const [ax,ay]=project(x+.55,y+3.1); polygon(ctx,[[ax-5,ay-6],[ax+5,ay-6],[ax+3,ay-3],[ax+2,ay],[ax-2,ay],[ax-3,ay-3]],"#3a3d40","#16181a",.8); } }
      ,3: null,
      4: {
        walls:["#9b9588","#767064","#b8b1a3"], wallStroke:"#34302b", posts:"#504a42",
        roofs:["#4f4943","#3f3933","#2d2722"], roofStroke:"#171411", roofLines:"#26211c88", eave:"#8a8177", ridge:"#b2a79a",
        side(ctx,x,y,far){ const a=project(x+far,y+.95,6),b=project(x+far,y+1.95,6),c=project(x+far,y+1.95,16),d=project(x+far,y+.95,16); polygon(ctx,[a,b,c,d],"#24150e","#100b08",1); polygon(ctx,[project(x+far,y+1.1,7),project(x+far,y+1.8,7),project(x+far,y+1.8,11),project(x+far,y+1.1,11)],"#ffb347"); },
        roofTop(ctx,x,y,peakZ,roofZ){ prism(ctx,x+.6,y+.5,.28,.28,roofZ+6,peakZ+16,["#7a6e60","#5e554a","#958a7a"],"#2e2a24"); prism(ctx,x+2.08,y+.5,.28,.28,roofZ+6,peakZ+16,["#7a6e60","#5e554a","#958a7a"],"#2e2a24"); },
        emblem(ctx,fx,fy){ oval(ctx,fx+10,fy-22.5,3.2,3.2,"#1c1a18","#e8c27a",1); line(ctx,[[fx+14,fy-26],[fx+17,fy-29]],"#e8c27a",1); },
        yard(ctx,x,y){ const [ax,ay]=project(x+.48,y+3.08); polygon(ctx,[[ax-5,ay-6],[ax+5,ay-6],[ax+3,ay-3],[ax+2,ay],[ax-2,ay],[ax-3,ay-3]],"#3a3d40","#16181a",.8); const [cx,cy]=project(x+2.15,y+3.12); ctx.save();ctx.translate(cx,cy);ctx.rotate(-.24); polygon(ctx,[[-12,-6],[11,-7],[11.4,-1],[-12,0]],"#a66d2b","#4a2e10",.9); oval(ctx,11.4,-4,1.3,2.8,"#1a120b"); ctx.restore(); } }
    }
  };
  if (kind === 'quartel' && stage === 3) return MILITARY_STYLES.quartel;
  if (kind === 'fundicao' && stage === 3) return MILITARY_STYLES.fundicao;
  return variants[kind]?.[stage] || MILITARY_STYLES[kind] || MILITARY_STYLES.quartel;
}
function drawBarracksFence(ctx,x,y,w,d,color="#7a5a36",stroke="#3a2814") {
  const steps = Math.max(3, Math.round(w * 2));
  for (let i = 0; i <= steps; i++) {
    const px = x + (w/steps)*i;
    line(ctx,[project(px,y+d,0),project(px,y+d,11)],stroke,1);
  }
  line(ctx,[project(x,y+d,7),project(x+w,y+d,7)],color,1.4);
}
function drawMilitaryQuartelDone(ctx,x,y,stage,style){
  const s = stage;
  if (s===1){
    prism(ctx,x+.35,y+.85,1.75,1.45,0,20,style.walls,style.wallStroke);
    prism(ctx,x+1.95,y+.35,.48,1.95,0,30,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.25,y+2.45,10),project(x+2.28,y+2.45,10),project(x+2.1,y+1.35,24),project(x+.55,y+1.35,24)],style.roofs[0],style.roofStroke,1.2);
    polygon(ctx,[project(x+1.9,y+2.3,28),project(x+2.45,y+2.3,28),project(x+2.35,y+.25,34),project(x+2.02,y+.25,34)],style.roofs[1],style.roofStroke,1.2);
    line(ctx,[project(x+2.05,y+2.7,0),project(x+2.05,y+2.7,22)],"#6e5134",1.8);
    for(let i=0;i<5;i++) line(ctx,[project(x+1.95+i*.05,y+2.55-i*.1,4+i*3),project(x+2.35+i*.05,y+2.55-i*.1,4+i*3)],"#8b6942",1);
    const [fx,fy]=project(x+2.63,y+1.2,31); line(ctx,[[fx,fy],[fx,fy-22]],"#4a3420",1.6); polygon(ctx,[[fx,fy-21],[fx+12,fy-19],[fx,fy-16]],TEAM_COLORS.jogador.tunic,"#1f2a44",.8);
  } else if (s===2){
    prism(ctx,x+.32,y+.95,2.25,1.3,0,22,style.walls,style.wallStroke);
    prism(ctx,x+.95,y+.45,.95,1.35,0,34,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.25,y+2.45,11),project(x+2.55,y+2.45,11),project(x+2.3,y+1.55,24),project(x+.55,y+1.55,24)],style.roofs[0],style.roofStroke,1.2);
    polygon(ctx,[project(x+.85,y+1.7,25),project(x+2.02,y+1.7,25),project(x+1.85,y+.35,39),project(x+1.05,y+.35,39)],style.roofs[1],style.roofStroke,1.2);
    polygon(ctx,[project(x+2.15,y+2.05,13),project(x+2.75,y+2.05,13),project(x+2.7,y+1.25,22),project(x+2.25,y+1.25,22)],style.roofs[2],style.roofStroke,1.1);
    for(let i=0;i<5;i++) line(ctx,[project(x+2.05+i*.1,y+2.55-i*.14,3+i*3),project(x+2.45+i*.1,y+2.55-i*.14,3+i*3)],"#8b6942",1);
    drawBarracksFence(ctx,x+.18,y,.95,.18);
  } else if (s===3){
    prism(ctx,x+.28,y+1.0,2.4,1.35,0,24,style.walls,style.wallStroke);
    prism(ctx,x+1.08,y+.32,.96,1.62,0,36,style.walls,style.wallStroke);
    prism(ctx,x+2.2,y+.82,.38,1.1,0,20,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.2,y+2.45,12),project(x+2.72,y+2.45,12),project(x+2.5,y+1.5,28),project(x+.58,y+1.5,28)],style.roofs[0],style.roofStroke,1.2);
    polygon(ctx,[project(x+1.0,y+1.86,28),project(x+2.12,y+1.86,28),project(x+1.98,y+.22,42),project(x+1.15,y+.22,42)],style.roofs[1],style.roofStroke,1.2);
    polygon(ctx,[project(x+2.05,y+1.85,19),project(x+2.75,y+1.85,19),project(x+2.62,y+1.0,25),project(x+2.18,y+1.0,25)],style.roofs[2],style.roofStroke,1.1);
    line(ctx,[project(x+.82,y+2.68,0),project(x+1.2,y+2.32,18),project(x+1.55,y+2.05,18)],"#7a5a36",1.8);
    for(const off of [.72,1.05,1.38]) line(ctx,[project(x+off,y+2.55,0),project(x+off,y+2.55,18)],"#6b4b2c",1.2);
  } else {
    prism(ctx,x+.2,y+.98,2.5,1.42,0,26,style.walls,style.wallStroke);
    prism(ctx,x+.98,y+.3,1.05,1.7,0,40,style.walls,style.wallStroke);
    prism(ctx,x+2.18,y+.62,.44,1.24,0,26,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.12,y+2.5,14),project(x+2.72,y+2.5,14),project(x+2.46,y+1.52,30),project(x+.55,y+1.52,30)],style.roofs[0],style.roofStroke,1.2);
    polygon(ctx,[project(x+.92,y+1.95,31),project(x+2.15,y+1.95,31),project(x+1.98,y+.18,46),project(x+1.1,y+.18,46)],style.roofs[1],style.roofStroke,1.2);
    polygon(ctx,[project(x+2.03,y+1.92,24),project(x+2.8,y+1.92,24),project(x+2.6,y+1.05,31),project(x+2.15,y+1.05,31)],style.roofs[2],style.roofStroke,1.1);
    prism(ctx,x+1.28,y+.72,.4,.4,46,56,["#96775d","#705947","#bb987a"],"#4a3420");
    prism(ctx,x+1.58,y+.72,.4,.4,46,56,["#96775d","#705947","#bb987a"],"#4a3420");
    drawBarracksFence(ctx,x+.18,y,.95,.18);
    drawBarracksFence(ctx,x+1.95,y,.75,.18);
  }
}
function drawMilitaryRangeDone(ctx,x,y,stage,style){
  const palFence="#73512f", palStroke="#3c2814";
  if(stage===1){
    drawBarracksFence(ctx,x+.1,y,.95,2.7,palFence,palStroke); drawBarracksFence(ctx,x+1.95,y,.75,2.7,palFence,palStroke);
    line(ctx,[project(x+.1,y+2.7,0),project(x+2.7,y+2.7,0)],palFence,1.4);
    prism(ctx,x+1.0,y+1.0,.36,.36,0,26,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.86,y+1.36,26),project(x+1.52,y+1.36,26),project(x+1.42,y+.72,33),project(x+1.0,y+.72,33)],style.roofs[1],style.roofStroke,1.1);
    prism(ctx,x+1.42,y+1.18,.85,.95,0,15,style.walls,style.wallStroke);
    polygon(ctx,[project(x+1.35,y+2.15,15),project(x+2.36,y+2.15,15),project(x+2.22,y+1.28,22),project(x+1.52,y+1.28,22)],style.roofs[0],style.roofStroke,1.1);
    for(const ox of [.38,2.35]){ const [cx,cy]=project(x+ox,y+.55,0); oval(ctx,cx,cy,5,5,"#d9c8a1",palStroke,.8); oval(ctx,cx,cy,2.2,2.2,"#b73d39"); }
  } else if(stage===2){
    drawBarracksFence(ctx,x+.08,y,.98,2.72,palFence,palStroke); drawBarracksFence(ctx,x+1.92,y,.82,2.72,palFence,palStroke);
    line(ctx,[project(x+.08,y+2.72,0),project(x+2.74,y+2.72,0)],palFence,1.4);
    prism(ctx,x+.22,y+.6,.44,.44,0,36,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.12,y+1.08,36),project(x+.82,y+1.08,36),project(x+.75,y+.35,45),project(x+.25,y+.35,45)],style.roofs[2],style.roofStroke,1.1);
    prism(ctx,x+.78,y+1.05,1.62,.86,0,18,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.68,y+1.95,18),project(x+2.5,y+1.95,18),project(x+2.25,y+1.0,25),project(x+.92,y+1.0,25)],style.roofs[0],style.roofStroke,1.1);
    for(const ox of [.32,2.35]){ const [cx,cy]=project(x+ox,y+.52,0); oval(ctx,cx,cy,5,5,"#d9c8a1",palStroke,.8); oval(ctx,cx,cy,2.2,2.2,"#b73d39"); }
    const [sx,sy]=project(x+1.65,y+2.55,0); line(ctx,[[sx-10,sy-2],[sx+6,sy-6]],"#6c4f35",1.2);
  } else if(stage===3){
    drawBarracksFence(ctx,x+.05,y,.98,2.74,palFence,palStroke); drawBarracksFence(ctx,x+1.9,y,.86,2.74,palFence,palStroke); line(ctx,[project(x+.05,y+2.74,0),project(x+2.76,y+2.74,0)],palFence,1.4);
    prism(ctx,x+.28,y+.42,.48,.48,0,42,style.walls,style.wallStroke);
    prism(ctx,x+1.02,y+1.02,1.5,.94,0,20,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.18,y+1.0,42),project(x+.9,y+1.0,42),project(x+.82,y+.2,52),project(x+.3,y+.2,52)],style.roofs[2],style.roofStroke,1.1);
    polygon(ctx,[project(x+.92,y+2.0,20),project(x+2.58,y+2.0,20),project(x+2.4,y+.98,28),project(x+1.1,y+.98,28)],style.roofs[0],style.roofStroke,1.1);
    const [tx,ty]=project(x+2.42,y+2.24,0); line(ctx,[[tx,ty],[tx,ty-28]],palStroke,1.2); polygon(ctx,[[tx+1,ty-27],[tx+14,ty-25],[tx+1,ty-21]],TEAM_COLORS.jogador.tunic,"#1f2a44",.7);
    for(const ox of [.35,2.3]){ const [cx,cy]=project(x+ox,y+.52,0); oval(ctx,cx,cy,5,5,"#d9c8a1",palStroke,.8); oval(ctx,cx,cy,2.2,2.2,"#b73d39"); }
  } else {
    drawBarracksFence(ctx,x+.02,y,1.0,2.78,palFence,palStroke); drawBarracksFence(ctx,x+1.88,y,.9,2.78,palFence,palStroke); line(ctx,[project(x+.02,y+2.78,0),project(x+2.82,y+2.78,0)],palFence,1.4);
    prism(ctx,x+.22,y+.35,.52,.52,0,48,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.1,y+.95,48),project(x+.88,y+.95,48),project(x+.8,y+.12,59),project(x+.28,y+.12,59)],style.roofs[2],style.roofStroke,1.1);
    prism(ctx,x+1.0,y+.88,1.58,1.02,0,22,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.9,y+1.98,22),project(x+2.65,y+1.98,22),project(x+2.46,y+.84,31),project(x+1.12,y+.84,31)],style.roofs[0],style.roofStroke,1.1);
    prism(ctx,x+1.65,y+.38,.38,.38,22,35,style.walls,style.wallStroke);
    for(const ox of [.35,2.28]){ const [cx,cy]=project(x+ox,y+.52,0); oval(ctx,cx,cy,5,5,"#d9c8a1",palStroke,.8); oval(ctx,cx,cy,2.2,2.2,"#b73d39"); }
  }
}
function drawMilitaryForgeDone(ctx,x,y,stage,style){
  if(stage===1){
    prism(ctx,x+.48,y+1.18,1.7,1.0,0,16,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.36,y+2.2,16),project(x+2.3,y+2.2,16),project(x+2.12,y+1.16,24),project(x+.62,y+1.16,24)],style.roofs[0],style.roofStroke,1.1);
    const [cx,cy]=project(x+2.4,y+2.32,0); polygon(ctx,[[cx-14,cy],[cx+8,cy-6],[cx+9,cy-12],[cx-13,cy-6]],"#7a5a36","#3a2814",.8);
  } else if(stage===2){
    prism(ctx,x+.42,y+1.02,1.92,1.08,0,18,style.walls,style.wallStroke);
    prism(ctx,x+1.92,y+.82,.42,1.18,0,22,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.3,y+2.16,18),project(x+2.48,y+2.16,18),project(x+2.25,y+1.0,28),project(x+.58,y+1.0,28)],style.roofs[0],style.roofStroke,1.1);
    polygon(ctx,[project(x+1.82,y+1.92,22),project(x+2.42,y+1.92,22),project(x+2.34,y+.75,29),project(x+1.96,y+.75,29)],style.roofs[2],style.roofStroke,1.1);
    const [ax,ay]=project(x+.55,y+2.55,0); polygon(ctx,[[ax-6,ay-6],[ax+5,ay-6],[ax+3,ay-3],[ax+2,ay],[ax-2,ay],[ax-3,ay-3]],"#3a3d40","#16181a",.8);
  } else if(stage===3){
    prism(ctx,x+.35,y+.95,2.0,1.12,0,20,style.walls,style.wallStroke);
    prism(ctx,x+1.95,y+.72,.46,1.2,0,28,style.walls,style.wallStroke);
    prism(ctx,x+.5,y+1.9,.44,.44,0,14,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.22,y+2.1,20),project(x+2.45,y+2.1,20),project(x+2.18,y+.86,31),project(x+.6,y+.86,31)],style.roofs[0],style.roofStroke,1.1);
    polygon(ctx,[project(x+1.88,y+1.88,28),project(x+2.46,y+1.88,28),project(x+2.36,y+.65,37),project(x+2.0,y+.65,37)],style.roofs[2],style.roofStroke,1.1);
    const [cx,cy]=project(x+2.46,y+2.24,0); ctx.save();ctx.translate(cx,cy);ctx.rotate(-.3); polygon(ctx,[[-13,-6],[11,-7],[11,-1],[-13,0]],"#a66d2b","#4a2e10",.9); oval(ctx,11,-4,1.5,3,"#1a120b"); ctx.restore();
  } else {
    prism(ctx,x+.28,y+.82,2.12,1.18,0,22,style.walls,style.wallStroke);
    prism(ctx,x+1.96,y+.55,.48,1.28,0,34,style.walls,style.wallStroke);
    prism(ctx,x+.42,y+1.72,.66,.5,0,16,style.walls,style.wallStroke);
    polygon(ctx,[project(x+.16,y+2.05,22),project(x+2.5,y+2.05,22),project(x+2.18,y+.72,34),project(x+.62,y+.72,34)],style.roofs[0],style.roofStroke,1.1);
    polygon(ctx,[project(x+1.88,y+1.8,34),project(x+2.5,y+1.8,34),project(x+2.38,y+.46,46),project(x+2.0,y+.46,46)],style.roofs[2],style.roofStroke,1.1);
    polygon(ctx,[project(x+.35,y+2.16,16),project(x+1.15,y+2.16,16),project(x+1.05,y+1.55,22),project(x+.5,y+1.55,22)],style.roofs[1],style.roofStroke,1.0);
    const [ax,ay]=project(x+.55,y+2.55,0); polygon(ctx,[[ax-6,ay-6],[ax+5,ay-6],[ax+3,ay-3],[ax+2,ay],[ax-2,ay],[ax-3,ay-3]],"#3a3d40","#16181a",.8); const [cx,cy]=project(x+2.4,y+2.22,0); ctx.save();ctx.translate(cx,cy);ctx.rotate(-.3); polygon(ctx,[[-13,-6],[11,-7],[11,-1],[-13,0]],"#a66d2b","#4a2e10",.9); oval(ctx,11,-4,1.5,3,"#1a120b"); ctx.restore();
  }
}
function drawMilitaryDone(ctx,b,style,stage){
  if (b.kind === "quartel") return drawMilitaryQuartelDone(ctx,b.x,b.y,stage,style);
  if (b.kind === "fundicao") return drawMilitaryForgeDone(ctx,b.x,b.y,stage,style);
  return drawMilitaryQuartelDone(ctx,b.x,b.y,stage,style);
}
function drawMilitary(ctx, b, ghost, style) {
  const { x, y } = b;
  const p = ghost ? 1 : b.progress;
  const done = ghost || b.done;
  const [cx, cy] = project(x + 1.5, y + 1.5);
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 3), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2);
    ctx.globalAlpha = .62;
  } else {
    oval(ctx, cx + 10, cy + 10, 84, 31, "#41452b58");
  }
  if (!done) {
    polygon(ctx, diamond(x + .06, y + .06, 2.88), "#9b8458", "#6d5a3b", 1.5);
    for (let i = 1; i < 6; i++) line(ctx, [project(x + .06 + i * .48, y + .06), project(x + .06 + i * .48, y + 2.94)], "#7f6a4566", .8);
    for (const [sx, sy] of [[x + .1, y + .1], [x + 2.9, y + .1], [x + 2.9, y + 2.9], [x + .1, y + 2.9]]) line(ctx, [project(sx, sy), project(sx, sy, 10)], "#5e4a32", 2.4);
    line(ctx, [project(x + .1, y + 2.9, 8), project(x + 2.9, y + 2.9, 8), project(x + 2.9, y + .1, 8)], "#e8d9a888", 1);
  }
  const base = done ? 6 : 6 * Math.min(1, p / .15);
  if (p > 0) prism(ctx, x + .08, y + .08, 2.84, 2.84, 0, base, ["#8f866b", "#706a55", "#b7ab88"]);
  const fullWall = 24;
  const wallP = done ? 1 : clamp((p - .1) / .55, 0, 1);
  const wall = base + (fullWall - base) * wallP;
  const far = 2.72;
  if (wallP > 0) {
    prism(ctx, x + .28, y + .28, 2.44, 2.44, base, wall, style.walls, style.wallStroke);
    for (const off of [.3, 1.1, 1.9, 2.7]) {
      for (const [tx, ty] of [[x + off, y + far], [x + far, y + off]]) line(ctx, [project(tx, ty, base), project(tx, ty, wall)], style.posts, 2.6);
    }
    const mid = base + (wall - base) * .5;
    line(ctx, [project(x + .28, y + far, mid), project(x + far, y + far, mid), project(x + far, y + .28, mid)], style.posts, 1.8);
  }
  if (done || wallP >= 1) {
    const front = y + far;
    // portão em arco
    polygon(ctx, [project(x + 1.15, front, base), project(x + 1.85, front, base), project(x + 1.85, front, 17),
      project(x + 1.5, front, 21), project(x + 1.15, front, 17)], "#3f2c1c", "#2a1d12", 1.6);
    line(ctx, [project(x + 1.5, front, base), project(x + 1.5, front, 20.5)], "#5a4029", 1);
    if (style.side) style.side(ctx, x, y, far);
    // janelas estreitas
    for (const off of [.6, 2.3]) {
      const [wx, wy] = project(x + off, front, 14);
      ctx.fillStyle = "#2a1d12";
      ctx.fillRect(wx - 1.2, wy - 4, 2.4, 6);
    }
  }
  const roofP = done ? 1 : clamp((p - .62) / .38, 0, 1);
  const roofZ = fullWall + 2, peakZ = roofZ + 20;
  if (roofP > 0) {
    const edge = diamond(x + .14, y + .14, 2.72, 2.72, roofZ);
    const ridge = [project(x + .22, y + 1.5, peakZ), project(x + 2.78, y + 1.5, peakZ)];
    if (done) {
      const roofs = style.roofs;
      polygon(ctx, [edge[0], edge[1], ridge[1], ridge[0]], roofs[1], style.roofStroke, 1.5);
      polygon(ctx, [edge[1], edge[2], ridge[1]], roofs[2], style.roofStroke, 1.5);
      polygon(ctx, [edge[3], edge[2], ridge[1], ridge[0]], roofs[0], style.roofStroke, 1.5);
      for (let row = 1; row <= 4; row++) {
        const t = row / 5;
        const ry = y + 2.86 - t * 1.36;
        line(ctx, [project(x + .16, ry, roofZ + t * (peakZ - roofZ)), project(x + 2.84, ry, roofZ + t * (peakZ - roofZ))], style.roofLines, .9);
      }
      line(ctx, [edge[3], edge[2], edge[1]], style.eave, 1.8);
      line(ctx, ridge, style.ridge, 2.4);
      if (style.roofTop) style.roofTop(ctx, x, y, peakZ, roofZ);
      // estandarte
      const [fx, fy] = project(x + 2.55, y + 1.5, peakZ - 2);
      line(ctx, [[fx, fy], [fx, fy - 30]], "#4a3420", 2.2);
      polygon(ctx, [[fx + 1, fy - 29], [fx + 20, fy - 28], [fx + 17, fy - 22], [fx + 20, fy - 16], [fx + 1, fy - 17]], TEAM_COLORS.jogador.tunic, "#1f2a44", 1);
      style.emblem(ctx, fx, fy);
      oval(ctx, fx, fy - 31, 1.6, 1.6, "#e8c27a");
    } else {
      const count = Math.max(1, Math.round(roofP * 8));
      for (let i = 0; i <= count; i++) {
        const rx = x + .22 + i / 8 * 2.56;
        line(ctx, [project(rx, y + 2.86, roofZ), project(rx, y + 1.5, peakZ), project(rx, y + .14, roofZ)], "#8a6440", 1.6);
      }
    }
  }
  if (!done && p < 1) {
    for (const [sx, sy] of [[x - .02, y + 3.02], [x + 3.02, y + 3.02], [x + 3.02, y - .02]]) line(ctx, [project(sx, sy), project(sx, sy, 36)], "#8c6b46", 1.6);
    for (const z of [14, 28]) line(ctx, [project(x - .02, y + 3.02, z), project(x + 3.02, y + 3.02, z), project(x + 3.02, y - .02, z)], "#8c6b46", 1.4);
  }
  if (done && !ghost && style.yard) style.yard(ctx, x, y);
  ctx.globalAlpha = 1;
  const top = diamond(x, y, 3, 3, 48);
  return [project(x, y + 3), top[3], top[0], top[1], project(x + 3, y), project(x + 3, y + 3)];
}

const MILITARY_STYLES = {
  quartel: {
    walls: ["#9a7448", "#77583a", "#b48d5c"], wallStroke: "#4a3420", posts: "#5e4329",
    roofs: ["#6e7680", "#555d66", "#434a52"], roofStroke: "#2f3439", roofLines: "#3b4147aa", eave: "#9aa3ab", ridge: "#a9b2ba",
    side(ctx, x, y, far) {
      for (const off of [.75, 2.05]) {
        const [sx, sy] = project(x + far, y + off, 15);
        oval(ctx, sx, sy, 3.6, 4.4, TEAM_COLORS.jogador.tunic, "#1f1a14", 1);
        oval(ctx, sx, sy, 1, 1.2, TEAM_COLORS.jogador.trim);
      }
    },
    emblem(ctx, fx, fy) {
      line(ctx, [[fx + 5, fy - 26], [fx + 13, fy - 19]], "#e8c27a", 1.3);
      line(ctx, [[fx + 13, fy - 26], [fx + 5, fy - 19]], "#e8c27a", 1.3);
    },
    yard(ctx, x, y) {
      const [rx, ry] = project(x + .45, y + 2.95);
      line(ctx, [[rx - 6, ry], [rx + 6, ry - 3]], "#5e4329", 1.6);
      for (let i = 0; i < 4; i++) {
        line(ctx, [[rx - 5 + i * 3, ry - i * .7], [rx - 3 + i * 3, ry - 20 - i * .7]], "#7a5a36", 1.2);
        polygon(ctx, [[rx - 3.8 + i * 3, ry - 20 - i * .7], [rx - 3 + i * 3, ry - 24 - i * .7], [rx - 2.2 + i * 3, ry - 20 - i * .7]], "#c7ccd0");
      }
    }
  },
  cavalarica: {
    walls: ["#b08a5a", "#8a6a42", "#c9a36e"], wallStroke: "#5a4024", posts: "#6b4b2c",
    roofs: ["#d1ad5e", "#b08d44", "#8f6f30"], roofStroke: "#6b5222", roofLines: "#8f6f30aa", eave: "#ead08a", ridge: "#f0d896",
    side(ctx, x, y, far) {
      // baias com meia-porta
      for (const off of [.6, 1.5]) {
        const a = project(x + far, y + off, 6), b = project(x + far, y + off + .6, 6);
        const c = project(x + far, y + off + .6, 13), d = project(x + far, y + off, 13);
        polygon(ctx, [a, b, c, d], "#5a3e24", "#2e1f10", .9);
        line(ctx, [a, c], "#8a6a42", .8); line(ctx, [b, d], "#8a6a42", .8);
      }
    },
    emblem(ctx, fx, fy) {
      // ferradura
      ctx.beginPath(); ctx.arc(fx + 10, fy - 22.5, 3.6, Math.PI * .15, Math.PI * .85, true);
      ctx.strokeStyle = "#e8c27a"; ctx.lineWidth = 1.8; ctx.stroke();
    },
    yard(ctx, x, y) {
      // fardos de feno e cocho
      for (const [ox, oy] of [[.35, 3.05], [.85, 3.15]]) {
        const [hx, hy] = project(x + ox, y + oy);
        polygon(ctx, [[hx - 6, hy], [hx + 6, hy - 2], [hx + 6, hy - 8], [hx - 6, hy - 6]], "#d8b45a", "#8a6a2a", .9);
        line(ctx, [[hx - 2, hy - 1], [hx - 2, hy - 7]], "#a8853a", .9);
        line(ctx, [[hx + 2, hy - 1.6], [hx + 2, hy - 7.6]], "#a8853a", .9);
      }
      const [tx, ty] = project(x + 2.6, y + 3.15);
      polygon(ctx, [[tx - 9, ty], [tx + 9, ty - 4], [tx + 9, ty - 8], [tx - 9, ty - 4]], "#6b4b2c", "#2e1f10", .9);
      line(ctx, [[tx - 8, ty - 4.5], [tx + 8, ty - 8]], "#6fa3c0", 1.6);
    }
  },
  fundicao: {
    walls: ["#8d877a", "#6e695e", "#a8a294"], wallStroke: "#3e3a33", posts: "#4e4a42",
    roofs: ["#5a4a3e", "#46392f", "#352a22"], roofStroke: "#221a14", roofLines: "#2a201aaa", eave: "#7a6a5a", ridge: "#86766a",
    side(ctx, x, y, far) {
      // forja com brasa
      const a = project(x + far, y + 1, 6), b = project(x + far, y + 1.9, 6);
      const c = project(x + far, y + 1.9, 15), d = project(x + far, y + 1, 15);
      polygon(ctx, [a, b, c, d], "#2a1a10", "#14100c", 1);
      const g = Math.sin(performance.now() / 180) * .5 + .5;
      polygon(ctx, [project(x + far, y + 1.15, 7), project(x + far, y + 1.75, 7), project(x + far, y + 1.75, 10), project(x + far, y + 1.15, 10)],
        "rgb(255," + Math.round(120 + g * 60) + ",40)");
    },
    roofTop(ctx, x, y, peakZ, roofZ) {
      // chaminé alta
      prism(ctx, x + 2.05, y + .45, .42, .42, roofZ, peakZ + 16, ["#7a6e60", "#5e554a", "#958a7a"], "#2e2a24");
      polygon(ctx, diamond(x + 2.1, y + .5, .32, .32, peakZ + 16.2), "#1a1410");
    },
    emblem(ctx, fx, fy) {
      // bala de canhão
      oval(ctx, fx + 10, fy - 22.5, 3, 3, "#1c1a18", "#e8c27a", 1);
    },
    yard(ctx, x, y) {
      // bigorna e um cano de canhão em exposição
      const [ax, ay] = project(x + .5, y + 3.1);
      polygon(ctx, [[ax - 5, ay - 6], [ax + 5, ay - 6], [ax + 3, ay - 3], [ax + 2, ay], [ax - 2, ay], [ax - 3, ay - 3]], "#3a3d40", "#16181a", .8);
      const [cx, cy] = project(x + 2.1, y + 3.15);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.24);
      polygon(ctx, [[-11, -6], [10, -7], [10.6, -2], [-11, -1]], "#b07a3a", "#4a2e10", .9);
      oval(ctx, 10.8, -4.5, 1.2, 2.6, "#1a120b");
      ctx.restore();
    }
  }
};

function drawBarracks(ctx, b, ghost = null) { return drawMilitary(ctx, b, ghost, MILITARY_STYLES[b.kind] || MILITARY_STYLES.quartel); }

// Atalaia (2×2): torre de pedra com plataforma e arqueiro de guarda.
function drawTower(ctx, b, ghost = null) {
  const { x, y } = b;
  const p = ghost ? 1 : b.progress;
  const done = ghost || b.done;
  const [cx, cy] = project(x + 1, y + 1);
  if (ghost) {
    const ok = ghost === "ok";
    polygon(ctx, diamond(x, y, 2), ok ? "#9fe08a55" : "#ff7a6655", ok ? "#c9f7a8" : "#ff9c88", 2);
    ctx.globalAlpha = .62;
  } else {
    oval(ctx, cx + 14, cy + 6, 42, 15, "#41452b58");
  }
  if (!done) {
    polygon(ctx, diamond(x + .08, y + .08, 1.84), "#9b8458", "#6d5a3b", 1.5);
    for (const [sx, sy] of [[x + .15, y + .15], [x + 1.85, y + .15], [x + 1.85, y + 1.85], [x + .15, y + 1.85]]) line(ctx, [project(sx, sy), project(sx, sy, 10)], "#5e4a32", 2.2);
  }
  const height = 58;
  const h = done ? height : height * clamp(p / .8, 0, 1);
  if (h > 0) {
    prism(ctx, x + .3, y + .3, 1.4, 1.4, 0, h, ["#a39c88", "#7d776a", "#c2baa3"], "#4a463c");
    // fiadas de pedra
    for (let z = 7; z < h - 2; z += 7) {
      line(ctx, [project(x + .3, y + 1.7, z), project(x + 1.7, y + 1.7, z), project(x + 1.7, y + .3, z)], "#5e594c88", .8);
      const off = (z / 7) % 2 ? .65 : 1.05;
      line(ctx, [project(x + off, y + 1.7, z), project(x + off, y + 1.7, z + 7)], "#5e594c66", .7);
      line(ctx, [project(x + 1.7, y + off, z), project(x + 1.7, y + off, z + 7)], "#5e594c66", .7);
    }
    if (done || h >= 20) {
      const [wx, wy] = project(x + 1, y + 1.7, 30);
      ctx.fillStyle = "#1e1a14"; ctx.fillRect(wx - 1.2, wy - 6, 2.4, 9);
      const [vx, vy] = project(x + 1.7, y + 1, 38);
      ctx.fillRect(vx - 1.2, vy - 6, 2.4, 9);
    }
  }
  if (done) {
    // plataforma de madeira em balanço
    prism(ctx, x + .12, y + .12, 1.76, 1.76, height, height + 4, ["#7a5a36", "#5e4329", "#9a7448"], "#3a2814");
    for (const [ox, oy] of [[.12, 1.88], [.7, 1.88], [1.3, 1.88], [1.88, 1.88], [1.88, 1.3], [1.88, .7], [1.88, .12]]) {
      line(ctx, [project(x + ox, y + oy, height - 6), project(x + ox, y + oy, height)], "#5e4329", 1.4);
    }
    // arqueiro de guarda, virado para o alvo
    if (!ghost) {
      const [ax, ay] = project(x + 1, y + 1, height + 4);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.scale(b.face || 1, 1);
      drawHuman(ctx, { id: b.id, step: 0, team: b.team || "jogador", type: "arqueiro" }, 0, { anim: b.anim ?? 9, attacking: (b.anim ?? 9) < .7 });
      ctx.restore();
    }
    // ameias da frente (por cima das pernas do arqueiro)
    for (const [ox, oy] of [[.12, 1.88], [.62, 1.88], [1.12, 1.88], [1.88, 1.62], [1.88, 1.12], [1.88, .62]]) {
      const dx = oy === 1.88 ? .3 : 0, dy = ox === 1.88 ? -.3 : 0;
      prism(ctx, x + ox + (dx ? 0 : -.08), y + oy + (dy ? 0 : -.08), dx ? .3 : .08, dy ? .3 : .08, height + 4, height + 10, ["#8a6a42", "#6b4f30", "#a8845a"], "#3a2814");
    }
    // bandeirola
    const [fx, fy] = project(x + .3, y + .3, height + 4);
    line(ctx, [[fx, fy], [fx, fy - 26]], "#4a3420", 1.8);
    polygon(ctx, [[fx + 1, fy - 25], [fx + 14, fy - 22], [fx + 1, fy - 18]], TEAM_COLORS.jogador.tunic, "#1f2a44", .8);
  } else if (p > 0) {
    for (const [sx, sy] of [[x + .05, y + 1.95], [x + 1.95, y + 1.95], [x + 1.95, y + .05]]) line(ctx, [project(sx, sy), project(sx, sy, h + 8)], "#8c6b46", 1.5);
    for (let z = 14; z < h; z += 14) line(ctx, [project(x + .05, y + 1.95, z), project(x + 1.95, y + 1.95, z), project(x + 1.95, y + .05, z)], "#8c6b46", 1.2);
  }
  ctx.globalAlpha = 1;
  const top = diamond(x + .1, y + .1, 1.8, 1.8, 92);
  return [project(x, y + 2), top[3], top[0], top[1], project(x + 2, y), project(x + 2, y + 2)];
}

function drawStructure(ctx, b, ghost = null) {
  if (b.kind === "casa") return drawHouse(ctx, b, ghost);
  if (b.kind === "torre") return drawTower(ctx, b, ghost);
  return drawBarracks(ctx, b, ghost);
}

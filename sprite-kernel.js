"use strict";
function processSpritePixels(data,W,H,block) {
  const BAYER = [[-.375,.125],[.375,-.125]];
  const cols = Math.ceil(W / block), rows = Math.ceil(H / block);
  const cr = new Float32Array(cols * rows), cg = new Float32Array(cols * rows), cb = new Float32Array(cols * rows), ca = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let sr = 0, sg = 0, sb = 0, sa = 0, n = 0;
    for (let y = r * block; y < Math.min(H, (r + 1) * block); y++) for (let x = c * block; x < Math.min(W, (c + 1) * block); x++) {
      const i = (y * W + x) * 4, a = data[i + 3] / 255;
      sr += data[i] * a; sg += data[i + 1] * a; sb += data[i + 2] * a; sa += a; n++;
    }
    const k = r * cols + c;
    ca[k] = n ? sa / n : 0;
    if (sa > 0) { cr[k] = sr / sa; cg[k] = sg / sa; cb[k] = sb / sa; }
  }
  const step = 22, solid = new Uint8Array(cols * rows);
  for (let k = 0; k < cols * rows; k++) solid[k] = ca[k] >= .5 ? 1 : 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * cols + c;
    let R = 0, G = 0, B = 0, A = 0;
    if (solid[k]) {
      const d = BAYER[r & 1][c & 1] * step;
      const q = v => Math.max(0, Math.min(255, Math.round((v + d) / step) * step));
      // leve aumento de contraste e saturação
      const m = (cr[k] + cg[k] + cb[k]) / 3;
      R = q(m + (cr[k] - m) * 1.15); G = q(m + (cg[k] - m) * 1.15); B = q(m + (cb[k] - m) * 1.15); A = 255;
    } else {
      let ink = -1;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr;
        if (cc >= 0 && rr >= 0 && cc < cols && rr < rows && solid[rr * cols + cc]) { ink = rr * cols + cc; break; }
      }
      if (ink >= 0) { R = cr[ink] * .22; G = cg[ink] * .2; B = cb[ink] * .18; A = 235; }
      else if (ca[k] > .12) { R = cr[k]; G = cg[k]; B = cb[k]; A = Math.round(ca[k] * 4) / 4 * 255 * (((r + c) & 1) ? 1 : .72); }
    }
    for (let y = r * block; y < Math.min(H, (r + 1) * block); y++) for (let x = c * block; x < Math.min(W, (c + 1) * block); x++) {
      const i = (y * W + x) * 4; data[i] = R; data[i + 1] = G; data[i + 2] = B; data[i + 3] = A;
    }
  }
}
const buildWorkerGrid = (()=>{
const PX = {
  ink: "#140d08",
  leafInk: "#0c160c",
  pine: ["#10220f", "#173319", "#21462a", "#2f5c31", "#47783a", "#6c9a48", "#9cbf62"],
  oak: ["#121f0e", "#1c3415", "#2a4a1d", "#3a6226", "#4f7b2e", "#6b963b", "#94b456"],
  autumn: ["#3a170b", "#64270f", "#933a14", "#c05a1e", "#de842d", "#f1b24a", "#fbdc86"],
  trunk: ["#21140b", "#3b2414", "#5a391f", "#7a522d", "#9c6f3e", "#c09458"],
  bush: ["#13230d", "#1f3a16", "#2f5420", "#43702a", "#5f8d34", "#87ad4c"],
  berry: ["#3a0a0d", "#7c1719", "#b8302a", "#e8603f", "#ffb07a"],
  stone: ["#1f2024", "#35373c", "#4e5155", "#6b6d6c", "#8d8e86", "#b2b1a4", "#d8d5c4"],
  host: ["#1e150e", "#352517", "#4f3820", "#6c4e2d", "#8c6a3f", "#ab8853"],
  gold: ["#4d300a", "#87570e", "#bd8517", "#e5b42b", "#f8dc62", "#fff4bd"],
  moss: ["#2b4219", "#3e5d22", "#5b7f31"]
};
const BAYER = [[-.375, .125], [.375, -.125]];
function pxHex(c) {
  const v = c.length === 4 ? c.slice(1).split("").map(h => h + h).join("") : c.slice(1, 7);
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
function pxTone(c, k) { // k<0 escurece, k>0 clareia
  const [r, g, b] = pxHex(c), t = Math.abs(k), to = k < 0 ? 0 : 255;
  const f = v => Math.round(v + (to - v) * t).toString(16).padStart(2, "0");
  return "#" + f(r) + f(g) + f(b);
}
function pxRamp(base) { return [pxTone(base, -.62), pxTone(base, -.42), pxTone(base, -.2), base, pxTone(base, .22), pxTone(base, .45)]; }

class PixelGrid {
  constructor(w, h, g) {
    this.w = w; this.h = h; this.g = g;
    this.cols = Math.ceil(w / g); this.rows = Math.ceil(h / g);
    this.color = new Array(this.cols * this.rows).fill(null);
    this.solid = new Uint8Array(this.cols * this.rows);
    this.ink = new Array(this.cols * this.rows).fill(null);
  }
  at(c, r) { return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c; }
  set(c, r, color, solid = 1, ink = null) {
    const i = this.at(c, r); if (i < 0) return;
    this.color[i] = color; this.solid[i] = solid; this.ink[i] = ink;
  }
  col(x) { return Math.floor(x / this.g); }
  row(y) { return Math.floor(y / this.g); }
  mx(c) { return (c + .5) * this.g; }
  my(r) { return (r + .5) * this.g; }
  shifted(shiftOf) {
    const out = new PixelGrid(this.w, this.h, this.g);
    for (let r = 0; r < this.rows; r++) {
      const s = shiftOf(r);
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c; if (!this.color[i]) continue;
        const j = out.at(c + s, r); if (j < 0) continue;
        out.color[j] = this.color[i]; out.solid[j] = this.solid[i]; out.ink[j] = this.ink[i];
      }
    }
    return out;
  }
  // Desenha as células e um contorno de 1 célula ao redor das partes sólidas.
  paint(ctx, outline = PX.ink) {
    const g = this.g, n = this.cols;
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (!this.solid[i]) {
        let ink = null;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = this.at(c + dc, r + dr);
          if (j >= 0 && this.solid[j]) { ink = this.ink[j] || outline; break; }
        }
        if (ink) { ctx.fillStyle = ink; ctx.fillRect(c * g, r * g, g, g); continue; }
      }
      if (this.color[i]) { ctx.fillStyle = this.color[i]; ctx.fillRect(c * g, r * g, g, g); }
    }
  }
}

function pxShade(ramp, light, c, r) {
  const v = light * ramp.length + BAYER[r & 1][c & 1];
  return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v)))];
}
function pxLine(grid, c0, r0, c1, r1, color, ink) {
  const dc = Math.abs(c1 - c0), dr = -Math.abs(r1 - r0), sc = c0 < c1 ? 1 : -1, sr = r0 < r1 ? 1 : -1;
  let err = dc + dr, c = c0, r = r0;
  for (let n = 0; n < 40; n++) {
    grid.set(c, r, color, 1, ink);
    if (c === c1 && r === r1) break;
    const e2 = 2 * err;
    if (e2 >= dr) { err += dr; c += sc; }
    if (e2 <= dc) { err += dc; r += sr; }
  }
}
// pose: walk0..3 | idle | swing0..3 | hoe0..3 | reap0..3
return function(coat,hat,pose,frame,tool,cargo,face) {
  const G = 2, W = 40, H = 44, OX = 20, OY = 38; // origem nos pés
  const grid = new PixelGrid(W, H, G);
  const C = (dx) => grid.col(OX) + dx * face, R = (dy) => grid.row(OY) + dy;
  const set = (dx, dy, color) => grid.set(C(dx), R(dy), color, 1, "#1a110b");
  const coatRamp = pxRamp(coat);
  const walk = pose === "walk";
  const step = walk ? [0, 1, 0, -1][frame] : 0;
  const bob = walk && frame % 2 === 1 ? -1 : 0;
  // pernas e botas
  const legs = [[-1, step], [1, -step]];
  for (const [lx, s] of legs) {
    set(lx + s, 0, "#2b1c12");
    set(lx + s, -1, "#4d3b2a");
    set(lx, -2 + bob, "#5d4834");
  }
  // carga nas costas
  if (cargo) {
    const sack = pxRamp(cargo);
    for (let dy = -8; dy <= -5; dy++) for (let dx = -4; dx <= -3; dx++) set(dx, dy + bob, pxShade(sack, .6 - (dx + 4) * .15 - (dy + 8) * .08, C(dx), R(dy)));
    set(-3, -9 + bob, sack[1]);
  }
  // túnica
  for (let dy = -7; dy <= -3; dy++) for (let dx = -2; dx <= 2; dx++) {
    const light = .62 - dx * face * .1 - (dy + 7) * .05 - (dx === 2 ? .25 : 0) + (dx === -2 ? .12 : 0);
    set(dx, dy + bob, pxShade(coatRamp, light, C(dx), R(dy)));
  }
  set(-2, -3 + bob, coatRamp[2]); set(2, -3 + bob, coatRamp[1]);
  // cinto com fivela
  for (let dx = -2; dx <= 2; dx++) set(dx, -4 + bob, "#3d2a19");
  set(1, -4 + bob, "#e0b44f");
  // braços (balançam ao andar)
  const arm = walk ? [0, 1, 0, -1][frame] : 0;
  set(-3, -6 + bob, coatRamp[2]); set(-3, -5 + bob + Math.max(0, arm), "#e2a979");
  const busy = pose === "swing" || pose === "hoe" || pose === "reap";
  if (!busy) { set(3, -6 + bob, coatRamp[1]); set(3, -5 + bob + Math.max(0, -arm), "#c98f61"); }
  // cabeça
  for (let dy = -10; dy <= -8; dy++) for (let dx = -1; dx <= 1; dx++) set(dx, dy + bob, dx === -1 ? "#c98f61" : "#eab486");
  set(1, -9 + bob, "#2a1a10");          // olho
  set(-1, -10 + bob, "#5a3a22");        // cabelo atrás
  // chapéu
  const hatRamp = pxRamp(hat);
  for (let dx = -2; dx <= 2; dx++) set(dx, -11 + bob, dx === 2 ? hatRamp[2] : hatRamp[3]);
  for (let dx = -1; dx <= 1; dx++) set(dx, -12 + bob, dx === -1 ? hatRamp[4] : hatRamp[3]);
  set(0, -13 + bob, hatRamp[5]);
  // ferramenta
  if (busy) {
    const hand = [3, -6 + bob];
    const angles = pose === "swing" ? [-2.3, -1.5, -.6, .25] : pose === "hoe" ? [-1.9, -1.3, -.5, .2] : [-.9, -.2, .5, -.2];
    const a = angles[frame], len = 5;
    const end = [Math.round(hand[0] + Math.cos(a) * len), Math.round(hand[1] + Math.sin(a) * len)];
    set(hand[0], hand[1], "#e2a979");
    pxLine(grid, C(hand[0]), R(hand[1]), C(end[0]), R(end[1]), "#7a522d", "#1a110b");
    const head = tool === "pick" ? "#9aa2a6" : tool === "hammer" ? "#6d7275" : tool === "scythe" ? "#d7d2bd" : "#b9bec0";
    grid.set(C(end[0]), R(end[1]), head, 1, "#1a110b");
    const px = Math.round(-Math.sin(a)), py = Math.round(Math.cos(a));
    grid.set(C(end[0] + px), R(end[1] + py), head, 1, "#1a110b");
    if (tool === "pick" || tool === "scythe") grid.set(C(end[0] - px), R(end[1] - py), pxTone(head, -.25), 1, "#1a110b");
    if (tool === "axe") grid.set(C(end[0] + px * 2), R(end[1] + py * 2), "#e6ecee", 1, "#1a110b");
  }
return grid;
}
})();

"use strict";

// =========================================================
// Motor de som da Aldeia CC — tudo sintetizado com Web Audio.
// Sons do mundo são posicionados: volume pela distância do centro
// da câmera, esquerda/direita pela posição na tela e abafados ao longe.
// Cada som tem margem de tempo (intervalo mínimo), limite de vozes
// e intervalo por fonte para não se repetir em excesso.
// =========================================================

// gap: intervalo mínimo entre dois toques do mesmo som (s)
// max: vozes simultâneas desse som
// src: intervalo mínimo para a MESMA fonte (aldeão, tropa, prédio)
const SOUND_RULES = {
  click: { gap: .03, max: 3 }, ack: { gap: .14, max: 2 }, attackAck: { gap: .25, max: 1 }, error: { gap: .4, max: 1 },
  place: { gap: .08, max: 2 }, queue: { gap: .1, max: 2 }, ready: { gap: .7, max: 1 }, villager: { gap: .5, max: 1 },
  complete: { gap: .6, max: 1 }, alarm: { gap: 4, max: 1 }, defeat: { gap: 2, max: 1 }, select: { gap: .09, max: 2 },
  deposit: { gap: .08, max: 4 }, coin: { gap: .09, max: 3 },
  chop: { gap: .05, max: 6, src: .3 }, mine: { gap: .05, max: 6, src: .3 }, forage: { gap: .09, max: 4, src: .6 },
  hammer: { gap: .04, max: 6, src: .2 }, hoe: { gap: .06, max: 5, src: .45 }, scythe: { gap: .06, max: 5, src: .35 },
  swing: { gap: .04, max: 6, src: .3 }, clash: { gap: .05, max: 5 }, flesh: { gap: .05, max: 5 }, bite: { gap: .07, max: 4, src: .4 },
  bow: { gap: .05, max: 6, src: .25 }, throw: { gap: .06, max: 4, src: .3 }, arrowLand: { gap: .04, max: 4 }, arrowHit: { gap: .04, max: 5 },
  cannon: { gap: .15, max: 2 }, explode: { gap: .15, max: 3 }, catapult: { gap: .2, max: 2 }, rockHit: { gap: .12, max: 3 },
  die: { gap: .1, max: 3 }, dieVillager: { gap: .25, max: 2 }, yelp: { gap: .15, max: 2 }, whinny: { gap: .4, max: 2 }, crack: { gap: .3, max: 2 },
  growl: { gap: .4, max: 2, src: 2.6 }, bleat: { gap: .22, max: 3, src: 2.2 }, clop: { gap: .02, max: 8, src: .11 },
  step: { gap: .05, max: 4, src: .26 }, wheels: { gap: .2, max: 2, src: .55 }, creak: { gap: .5, max: 2, src: 2.2 },
  anvil: { gap: .5, max: 2, src: 2.2 }, bird: { gap: .15, max: 3 }, butcher: { gap: .2, max: 2 }
};
const MAX_VOICES = 32;
const SOUND_KEY = "aldeia-som";

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.last = new Map();
    this.sourceLast = new Map();
    this.voices = new Map();
    this.total = 0;
    this.settings = { master: .8, sfx: .9, amb: .5, muted: false };
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(SOUND_KEY) || "{}")); } catch (e) { /* sem armazenamento */ }
    this.birdTimer = 3;
  }

  save() { try { localStorage.setItem(SOUND_KEY, JSON.stringify(this.settings)); } catch (e) { /* ignora */ } }

  // O navegador só libera áudio depois de um gesto do jogador.
  unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = .004; this.comp.release.value = .2;
    this.master = ctx.createGain();
    this.master.connect(this.comp); this.comp.connect(ctx.destination);
    this.bus = { sfx: ctx.createGain(), ui: ctx.createGain(), amb: ctx.createGain() };
    for (const b of Object.values(this.bus)) b.connect(this.master);
    // ruído branco e "marrom" (mais grave) reutilizáveis
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0), br = this.brown.getChannelData(0);
    let lastB = 0;
    for (let i = 0; i < len; i++) {
      w[i] = (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 2 - 1;
      lastB = (lastB + .02 * ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 2 - 1)) / 1.02;
      br[i] = lastB * 3.5;
    }
    this.apply();
    this.startAmbient();
  }

  apply() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, .05);
    this.bus.sfx.gain.setTargetAtTime(s.sfx, t, .05);
    this.bus.ui.gain.setTargetAtTime(Math.min(1, s.sfx * .9 + .1), t, .05);
    this.bus.amb.gain.setTargetAtTime(s.amb, t, .2);
  }

  get ready() { return this.ctx && this.ctx.state === "running" && !this.settings.muted; }

  // Posição no mundo → volume, panorâmica e abafamento conforme a câmera.
  spatial(x, y) {
    const [wx, wy] = project(x, y);
    const sx = (wx - view.camera.x) * view.scale, sy = (wy - view.camera.y) * view.scale;
    const hw = view.width / 2, hh = view.height / 2;
    const dx = sx / hw, dy = sy / hh;
    const d = Math.hypot(dx, dy * 1.15);
    const near = d < .85 ? 1 : clamp(1 - (d - .85) / .75, 0, 1);
    const zoom = clamp(.35 + view.scale * .55, .3, 1);
    return { gain: near * near * zoom, pan: clamp(dx * .75, -.9, .9), muffle: clamp((d - .5) / 1.1, 0, .85) };
  }

  allowed(key, source) {
    const rule = SOUND_RULES[key] || { gap: .05, max: 4 };
    const now = this.ctx.currentTime;
    if (this.total >= MAX_VOICES) return false;
    if (now - (this.last.get(key) ?? -9) < rule.gap) return false;
    if ((this.voices.get(key) || 0) >= rule.max) return false;
    if (rule.src && source != null) {
      const k = key + ":" + source;
      if (now - (this.sourceLast.get(k) ?? -9) < rule.src) return false;
      this.sourceLast.set(k, now);
      if (this.sourceLast.size > 600) this.sourceLast.clear();
    }
    this.last.set(key, now);
    return true;
  }

  // Toca um som. x/y em quadrados do mapa (ou null para sons de interface).
  play(key, x = null, y = null, source = null, opts = {}) {
    if (!this.ready || !SOUNDS[key]) return;
    let gain = opts.gain ?? 1, pan = 0, muffle = 0;
    if (x != null) {
      const s = this.spatial(x, y);
      if (s.gain < .04) return; // longe demais: nem toca
      gain *= s.gain; pan = s.pan; muffle = s.muffle;
    }
    if (!this.allowed(key, source)) return;
    const ctx = this.ctx, t = ctx.currentTime + .005;
    const input = ctx.createGain();
    input.gain.value = gain;
    let node = input;
    const chain = [input];
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; chain.push(p); }
    if (muffle > .02) {
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 16000 * (1 - muffle) + 600 * muffle;
      node.connect(f); node = f; chain.push(f);
    }
    node.connect(x == null ? this.bus.ui : this.bus.sfx);
    const pitch = opts.pitch ?? (1 + ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) - .5) * .12);
    const dur = SOUNDS[key](this, input, t, { pitch, ...opts }) || .3;
    this.voices.set(key, (this.voices.get(key) || 0) + 1);
    this.total++;
    setTimeout(() => {
      this.voices.set(key, Math.max(0, (this.voices.get(key) || 1) - 1));
      this.total = Math.max(0, this.total - 1);
      for (const n of chain) n.disconnect();
    }, (dur + .15) * 1000);
  }

  ui(key, opts) { this.play(key, null, null, null, opts); }

  // ---------- Blocos de síntese ----------
  tone(out, t, { type = "sine", f0, f1 = f0, dur = .2, a = .005, peak = .4, delay = 0, vib = 0, vibRate = 6, pitch = 1 }) {
    const ctx = this.ctx, s = t + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0 * pitch, s);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * pitch), s + dur);
    if (vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = vibRate; lg.gain.value = vib * pitch;
      l.connect(lg); lg.connect(o.frequency); l.start(s); l.stop(s + dur + .05);
    }
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(peak, s + a);
    g.gain.exponentialRampToValueAtTime(.0001, s + a + dur);
    o.connect(g); g.connect(out);
    o.start(s); o.stop(s + a + dur + .05);
    return o;
  }

  noise(out, t, { dur = .1, filter = "bandpass", f0 = 1000, f1 = f0, Q = 1, a = .003, peak = .4, delay = 0, brown = false }) {
    const ctx = this.ctx, s = t + delay;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = brown ? this.brown : this.white;
    f.type = filter; f.Q.value = Q;
    f.frequency.setValueAtTime(f0, s);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), s + dur);
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(peak, s + a);
    g.gain.exponentialRampToValueAtTime(.0001, s + a + dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(s, (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 1.5); src.stop(s + a + dur + .05);
  }

  // Ambiente contínuo: vento leve que oscila devagar.
  startAmbient() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.brown; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 420; f.Q.value = .6;
    this.wind = ctx.createGain(); this.wind.gain.value = .05;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = .07; lg.gain.value = .03;
    lfo.connect(lg); lg.connect(this.wind.gain);
    src.connect(f); f.connect(this.wind); this.wind.connect(this.bus.amb);
    src.start(); lfo.start();
  }

  // Chamado a cada quadro: pássaros e vento conforme o zoom.
  tickAmbient(dt) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(.04 + (1 - clamp(view.scale, .12, 1)) * .07, t, 1.5);
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 2.5 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 6;
      if (view.scale > .45) {
        const ctxNode = this.ctx.createGain();
        ctxNode.gain.value = .55;
        let n = ctxNode;
        if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) - .5) * 1.6; ctxNode.connect(p); n = p; }
        n.connect(this.bus.amb);
        if (this.allowed("bird")) SOUNDS.bird(this, ctxNode, t + .01, { pitch: .85 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .35 });
        setTimeout(() => ctxNode.disconnect(), 2000);
      }
    }
  }
}

// ---------- Receitas de cada som ----------
// Cada função recebe (motor, saída, tempo, opções) e devolve a duração.
const SOUNDS = {
  // Interface
  click: (e, o, t, p) => { e.tone(o, t, { type: "square", f0: 1800, dur: .018, peak: .08, pitch: p.pitch }); e.noise(o, t, { dur: .012, filter: "highpass", f0: 3000, peak: .05 }); return .05; },
  ack: (e, o, t, p) => { e.tone(o, t, { f0: 520, dur: .06, peak: .14, pitch: p.pitch }); e.tone(o, t, { f0: 780, dur: .08, peak: .12, delay: .055, pitch: p.pitch }); return .2; },
  attackAck: (e, o, t, p) => { e.tone(o, t, { type: "sawtooth", f0: 196, dur: .16, peak: .1, pitch: p.pitch }); e.tone(o, t, { type: "sawtooth", f0: 294, dur: .2, peak: .1, delay: .1, pitch: p.pitch }); SOUNDS.clash(e, o, t + .02, { pitch: 1.2, quiet: .5 }); return .35; },
  error: (e, o, t) => { for (const d of [0, .11]) e.tone(o, t, { type: "square", f0: 196, dur: .08, peak: .1, delay: d }); return .3; },
  place: (e, o, t, p) => { e.tone(o, t, { f0: 140, f1: 60, dur: .14, peak: .4, pitch: p.pitch }); e.noise(o, t, { dur: .09, filter: "lowpass", f0: 500, peak: .35 }); return .2; },
  queue: (e, o, t, p) => { e.tone(o, t, { type: "triangle", f0: 880, dur: .25, peak: .12, pitch: p.pitch }); e.tone(o, t, { f0: 1320, dur: .2, peak: .06, pitch: p.pitch }); return .3; },
  ready: (e, o, t) => { // corneta curta
    for (const [f, d] of [[262, 0], [330, .16], [392, .32]]) e.tone(o, t, { type: "sawtooth", f0: f, dur: .22, a: .03, peak: .09, delay: d, vib: 3, vibRate: 5 });
    return .65;
  },
  villager: (e, o, t) => { e.tone(o, t, { type: "triangle", f0: 660, dur: .12, peak: .12 }); e.tone(o, t, { type: "triangle", f0: 990, dur: .18, peak: .1, delay: .09 }); return .3; },
  complete: (e, o, t) => { for (const [f, d] of [[523, 0], [659, .08], [784, .16], [1047, .24]]) e.tone(o, t, { f0: f, dur: .7, peak: .1, delay: d }); return 1.1; },
  alarm: (e, o, t) => { for (let i = 0; i < 4; i++) e.tone(o, t, { type: "sawtooth", f0: i % 2 ? 330 : 440, dur: .14, a: .01, peak: .1, delay: i * .16 }); return .8; },
  defeat: (e, o, t) => { for (const [f, d] of [[294, 0], [247, .25], [196, .5]]) e.tone(o, t, { type: "sawtooth", f0: f, dur: .35, a: .03, peak: .08, delay: d }); return 1; },
  select: (e, o, t, p) => { e.tone(o, t, { f0: 700, f1: 900, dur: .05, peak: .08, pitch: p.pitch }); return .08; },

  // Economia
  deposit: (e, o, t, p) => { e.noise(o, t, { dur: .07, filter: "lowpass", f0: 700, peak: .3 }); e.tone(o, t, { type: "triangle", f0: 330, f1: 220, dur: .08, peak: .15, pitch: p.pitch }); return .15; },
  coin: (e, o, t, p) => { e.tone(o, t, { f0: 2093, dur: .12, peak: .1, pitch: p.pitch }); e.tone(o, t, { f0: 2637, dur: .16, peak: .08, delay: .06, pitch: p.pitch }); return .25; },
  chop: (e, o, t, p) => { e.noise(o, t, { dur: .05, f0: 1500, Q: 1.4, peak: .5 }); e.tone(o, t, { type: "triangle", f0: 190, f1: 95, dur: .08, peak: .45, pitch: p.pitch }); return .15; },
  mine: (e, o, t, p) => {
    const f = p.gold ? 1250 : 880;
    e.noise(o, t, { dur: .02, filter: "highpass", f0: 2500, peak: .35 });
    e.tone(o, t, { type: "triangle", f0: f, dur: .12, peak: .2, pitch: p.pitch });
    e.tone(o, t, { f0: f * 2.71, dur: .07, peak: .08, pitch: p.pitch });
    return .18;
  },
  forage: (e, o, t) => { e.noise(o, t, { dur: .08, filter: "highpass", f0: 2800, peak: .16 }); e.noise(o, t, { dur: .06, filter: "highpass", f0: 3500, peak: .1, delay: .07 }); return .18; },
  hammer: (e, o, t, p) => { e.tone(o, t, { f0: 430, f1: 300, dur: .04, peak: .35, pitch: p.pitch }); e.noise(o, t, { dur: .025, f0: 2600, Q: 2, peak: .3 }); return .08; },
  hoe: (e, o, t, p) => { e.noise(o, t, { dur: .08, filter: "lowpass", f0: 650, peak: .4, brown: true }); e.tone(o, t, { f0: 95, f1: 70, dur: .05, peak: .25, pitch: p.pitch }); return .12; },
  scythe: (e, o, t) => { e.noise(o, t, { dur: .16, f0: 1800, f1: 5200, Q: 1.2, a: .03, peak: .18 }); return .22; },
  butcher: (e, o, t) => { e.noise(o, t, { dur: .07, filter: "lowpass", f0: 900, peak: .35 }); e.tone(o, t, { f0: 120, f1: 70, dur: .08, peak: .25 }); return .15; },

  // Combate
  swing: (e, o, t) => { e.noise(o, t, { dur: .13, f0: 500, f1: 2600, Q: 1.6, a: .04, peak: .16 }); return .2; },
  clash: (e, o, t, p) => {
    const q = p.quiet ?? 1;
    for (const f of [2150, 3230, 4420]) e.tone(o, t, { f0: f * (1 + ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) - .5) * .04), dur: .26, a: .001, peak: .07 * q, pitch: p.pitch });
    e.noise(o, t, { dur: .03, filter: "highpass", f0: 4000, peak: .25 * q });
    return .32;
  },
  flesh: (e, o, t, p) => { e.noise(o, t, { dur: .07, filter: "lowpass", f0: 850, peak: .4 }); e.tone(o, t, { f0: 115, f1: 60, dur: .09, peak: .3, pitch: p.pitch }); return .15; },
  bite: (e, o, t, p) => { e.noise(o, t, { dur: .05, f0: 900, Q: 2, peak: .3 }); e.tone(o, t, { type: "sawtooth", f0: 180, f1: 120, dur: .12, peak: .1, pitch: p.pitch }); return .18; },
  bow: (e, o, t, p) => { e.tone(o, t, { type: "triangle", f0: 280, f1: 170, dur: .13, a: .002, peak: .28, pitch: p.pitch }); e.noise(o, t, { dur: .04, filter: "highpass", f0: 2500, peak: .12 }); return .18; },
  throw: (e, o, t) => { e.noise(o, t, { dur: .17, f0: 380, f1: 1300, Q: 1.3, a: .04, peak: .2 }); return .22; },
  arrowLand: (e, o, t, p) => { e.noise(o, t, { dur: .03, filter: "lowpass", f0: 1100, peak: .25 }); e.tone(o, t, { f0: 320, f1: 260, dur: .03, peak: .12, pitch: p.pitch }); return .07; },
  arrowHit: (e, o, t, p) => { e.tone(o, t, { f0: 240, f1: 120, dur: .05, peak: .3, pitch: p.pitch }); e.noise(o, t, { dur: .05, filter: "lowpass", f0: 900, peak: .3 }); return .1; },
  cannon: (e, o, t) => {
    e.noise(o, t, { dur: .7, filter: "lowpass", f0: 900, f1: 160, a: .004, peak: .9, brown: true });
    e.tone(o, t, { f0: 85, f1: 32, dur: .55, a: .004, peak: .7 });
    e.noise(o, t, { dur: .05, filter: "highpass", f0: 1800, peak: .3 });
    return .8;
  },
  explode: (e, o, t) => {
    e.noise(o, t, { dur: 1, filter: "lowpass", f0: 1400, f1: 120, a: .005, peak: .9, brown: true });
    e.tone(o, t, { f0: 60, f1: 28, dur: .8, peak: .6 });
    e.noise(o, t, { dur: .35, filter: "highpass", f0: 2500, peak: .12, delay: .08 });
    return 1.1;
  },
  catapult: (e, o, t) => {
    e.tone(o, t, { type: "sawtooth", f0: 95, f1: 70, dur: .2, peak: .08, vib: 12, vibRate: 22 });
    e.tone(o, t, { f0: 150, f1: 70, dur: .14, peak: .45, delay: .12 });
    e.noise(o, t, { dur: .22, f0: 400, f1: 1200, Q: 1, a: .05, peak: .15, delay: .12 });
    return .45;
  },
  rockHit: (e, o, t) => {
    e.noise(o, t, { dur: .45, filter: "lowpass", f0: 2600, f1: 300, peak: .7 });
    for (let i = 0; i < 4; i++) e.noise(o, t, { dur: .02, filter: "highpass", f0: 1800, peak: .2, delay: .03 + i * .045 });
    e.tone(o, t, { f0: 90, f1: 45, dur: .3, peak: .4 });
    return .55;
  },
  die: (e, o, t, p) => { // "argh"
    e.tone(o, t, { type: "sawtooth", f0: 260, f1: 105, dur: .38, a: .02, peak: .12, vib: 6, vibRate: 9, pitch: p.pitch });
    e.noise(o, t, { dur: .25, f0: 900, Q: 2.5, peak: .08 });
    return .45;
  },
  dieVillager: (e, o, t, p) => { e.tone(o, t, { type: "sawtooth", f0: 340, f1: 150, dur: .42, a: .02, peak: .11, vib: 8, vibRate: 10, pitch: p.pitch }); return .5; },
  yelp: (e, o, t, p) => { e.tone(o, t, { type: "sawtooth", f0: 950, f1: 380, dur: .26, a: .01, peak: .1, pitch: p.pitch }); e.tone(o, t, { f0: 700, f1: 300, dur: .2, peak: .08, delay: .2, pitch: p.pitch }); return .5; },
  whinny: (e, o, t, p) => { e.tone(o, t, { type: "sawtooth", f0: 720, f1: 420, dur: .55, a: .03, peak: .08, vib: 40, vibRate: 13, pitch: p.pitch }); return .65; },
  crack: (e, o, t) => { for (let i = 0; i < 5; i++) e.noise(o, t, { dur: .04, f0: 700 + i * 300, Q: 3, peak: .3, delay: i * .05 }); e.tone(o, t, { f0: 110, f1: 55, dur: .3, peak: .3 }); return .45; },
  growl: (e, o, t, p) => { e.tone(o, t, { type: "sawtooth", f0: 88, f1: 76, dur: .55, a: .06, peak: .14, vib: 9, vibRate: 26, pitch: p.pitch }); return .65; },
  bleat: (e, o, t, p) => { // "béé"
    const g = e.ctx.createBiquadFilter(); g.type = "bandpass"; g.frequency.value = 1150; g.Q.value = 2.2; g.connect(o);
    e.tone(g, t, { type: "sawtooth", f0: 380, f1: 330, dur: .45, a: .04, peak: .55, vib: 22, vibRate: 7, pitch: p.pitch });
    setTimeout(() => g.disconnect(), 700);
    return .55;
  },
  clop: (e, o, t, p) => { e.noise(o, t, { dur: .018, f0: 1700, Q: 4, peak: .35 }); e.tone(o, t, { f0: 520, f1: 380, dur: .02, peak: .15, pitch: p.pitch }); return .05; },
  step: (e, o, t) => { e.noise(o, t, { dur: .04, filter: "lowpass", f0: 420, peak: .3, brown: true }); e.noise(o, t, { dur: .03, filter: "lowpass", f0: 380, peak: .2, delay: .14, brown: true }); return .2; },
  wheels: (e, o, t, p) => { e.tone(o, t, { type: "sawtooth", f0: 120, f1: 95, dur: .25, a: .05, peak: .05, vib: 10, vibRate: 18, pitch: p.pitch }); e.noise(o, t, { dur: .2, filter: "lowpass", f0: 500, peak: .12, brown: true }); return .3; },
  creak: (e, o, t, p) => { e.tone(o, t, { type: "sawtooth", f0: 72, f1: 88, dur: .9, a: .2, peak: .06, vib: 6, vibRate: 3, pitch: p.pitch }); return 1.2; },
  anvil: (e, o, t, p) => { for (const [f, k] of [[1760, .12], [2650, .06], [4100, .03]]) e.tone(o, t, { f0: f, dur: .5, a: .001, peak: k, pitch: p.pitch }); e.noise(o, t, { dur: .02, filter: "highpass", f0: 3000, peak: .2 }); return .6; },
  bird: (e, o, t, p) => {
    const n = 2 + Math.floor((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 3);
    for (let i = 0; i < n; i++) e.tone(o, t, { f0: 2600 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 600, f1: 3600 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 900, dur: .06, a: .01, peak: .05, delay: i * .11, pitch: p.pitch });
    return .5;
  }
};

const sound = new SoundEngine();

// ---------- Atividades contínuas (machado, picareta, cascos...) ----------
// Lidas do estado do jogo; cada fonte tem seu próprio ritmo.
const activityTimers = new WeakMap();
function rhythm(entity, key, interval, dt) {
  let t = activityTimers.get(entity);
  if (!t) { t = {}; activityTimers.set(entity, t); }
  t[key] = (t[key] ?? (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * interval) - dt;
  if (t[key] > 0) return false;
  t[key] += interval;
  if (t[key] < 0) t[key] = interval;
  return true;
}

function scanActivity(village, dt) {
  if (!sound.ready || dt <= 0) return;
  for (const w of village.workers) {
    const id = "w" + w.id;
    if (w.state === "coletando" && w.target) {
      const type = w.target.type;
      if (type === "madeira" && rhythm(w, "chop", .79, dt)) sound.play("chop", w.x, w.y, id);
      else if (type === "pedra" && rhythm(w, "mine", .79, dt)) sound.play("pickStone", w.x, w.y, id);
      else if (type === "ouro" && rhythm(w, "mine", .79, dt)) sound.play("mine", w.x, w.y, id, { gold: true });
      else if (type === "comida" && rhythm(w, "forage", 1.2, dt)) sound.play(w.target.kind === "ovelha" ? "butcher" : "forage", w.x, w.y, id);
    } else if (w.state === "construindo" && rhythm(w, "hammer", .4, dt)) {
      sound.play("hammer", w.x, w.y, id);
    } else if (w.state === "cultivando" && !w.fieldGoal && w.target) {
      if (w.target.growth < 1) { if (rhythm(w, "hoe", .83, dt)) sound.play("hoe", w.x, w.y, id); }
      else if (rhythm(w, "scythe", .63, dt)) sound.play("scythe", w.x, w.y, id);
    }
  }
  const marching = new Set();
  for (const u of village.units) {
    const spec = UNIT_TYPES[u.type];
    const moving = Math.hypot(u.vx, u.vy) > .05 && (u.route.length || u.goal);
    if (!moving) continue;
    if (spec.mounted) { if (rhythm(u, "clop", .15, dt)) sound.play("clop", u.x, u.y, "u" + u.id); }
    else if (spec.cls === "cerco") { if (rhythm(u, "wheels", .6, dt)) sound.play("wheels", u.x, u.y, "u" + u.id); }
    else if (!spec.beast && u.squad && !marching.has(u.squad)) {
      marching.add(u.squad);
      if (rhythm(u.squad, "step", .34, dt)) sound.play("step", u.x, u.y, "s" + u.squad.id);
    }
  }
  for (const u of village.units) {
    if (u.type === "lobo" && u.target && rhythm(u, "growl", 2.8, dt)) sound.play("growl", u.x, u.y, "u" + u.id);
  }
  // Ovelhas: balem ao se assustar e, de vez em quando, uma ovelha por rebanho enquanto pastam.
  for (const s of village.sheep) {
    const was = activityTimers.get(s)?.bleatWas ?? 0;
    const startled = s.bleat > 0 && was <= 0;
    let t = activityTimers.get(s); if (!t) { t = {}; activityTimers.set(s, t); }
    t.bleatWas = s.bleat;
    if (startled) sound.play("bleat", s.x, s.y, "o" + s.id);
  }
  for (const herd of village.herds || []) {
    if (!rhythm(herd, "idle", 12 + (herd.id % 5) * 3, dt)) continue;
    const grazing = village.sheep.filter(s => s.herd === herd && s.state === "pastando");
    const s = grazing[Math.floor((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * grazing.length)];
    if (s) sound.play("bleat", s.x, s.y, "o" + s.id);
  }
  for (const b of village.buildings) {
    if (!b.done) continue;
    if (b.kind === "moinho" && rhythm(b, "creak", 3.1, dt)) sound.play("creak", b.x + 1, b.y + 1, "b" + b.id);
    if (b.kind === "fundicao" && rhythm(b, "anvil", 3.6, dt)) sound.play("anvil", b.x + 1.5, b.y + 1.5, "b" + b.id);
  }
}

// ---------- Eventos discretos vindos da simulação ----------
function playEvents(village) {
  const list = village.sfx.splice(0);
  if (!sound.ready) return;
  for (const ev of list) sound.play(ev.k, ev.x, ev.y, ev.id, ev.o || {});
}

// A simulação registra eventos de som com posição; o motor decide se e como tocar.
Village.prototype.sound = function (k, x = null, y = null, id = null, o = null) {
  this.sfx.push({ k, x, y, id, o });
  if (this.sfx.length > 240) this.sfx.splice(0, 120);
};

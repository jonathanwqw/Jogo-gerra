"use strict";
// =========================================================
// V19 — Sons da natureza e do trabalho (arquivos numerados).
//  100 machado · 301 picareta na pedra · 279 pedra esgotada · 183 impacto da catapulta
//  177/007 ovelhas · 131/132/133 garças (dia) · 169 grilos (noite, com pausas)
//  170 ondas (perto do mar, com transição suave) · 172 coruja (noite)
//  173 lobo (matilha perto da câmera + uivos ocasionais à noite)
// Eventos com posição usam o mesmo motor de proximidade dos outros arquivos.
// Ambientes (grilos, ondas, coruja, garças, uivos distantes) vão para o canal
// "Ambiente" e respeitam o volume, o silenciar e o zoom.
// =========================================================

Object.assign(SOUND_SAMPLES, {
  chop: { variants: [100], fallback: "chop", gain: .55, jitter: .1 },
  pickStone: { variants: [301], fallback: "mine", gain: .62, jitter: .1 },
  stoneDepleted: { variants: [279], fallback: "crack", gain: .85 },
  rockHit: { variants: [183], fallback: "rockHit", gain: .9 },
  bleat: { variants: [177, 7], fallback: "bleat", gain: .5, jitter: .12 },
  wolfNear: { variants: [173], fallback: "growl", gain: .6 }
});
Object.assign(SOUND_RULES, {
  pickStone: { gap: .05, max: 6, src: .3 },
  stoneDepleted: { gap: .3, max: 2 },
  bleat: { gap: .7, max: 2, src: 6 },
  wolfNear: { gap: 4, max: 1 }
});

// Arquivos só de ambiente (não passam pelo SOUND_SAMPLES).
const AMBIENT_FILES = { birds: [131, 132, 133], crickets: 169, waves: 170, owl: 172, howl: 173 };
const AMBIENT_RULES = {
  crickets: { gain: .32, pause: [.8, 2.6] },
  waves: { gain: .55, radius: 16, fade: 1.6 },
  owl: { gain: .38, every: [25, 60] },
  birds: { gain: .3 },
  howl: { gain: .5, every: [35, 80] }
};

const nightLevel = () => (typeof daylightState === "function" ? daylightState(village.time).darkness : 0);
const smooth01 = v => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };

Object.assign(SoundEngine.prototype, {
  ambientReady() {
    return this.ready && this.bus && this.bus.amb && this.ctx.createBufferSource && this.sampleBuffers;
  },

  // Toca um arquivo no canal de ambiente, com panorâmica e abafamento opcionais.
  playAmbientFile(number, gain, pan = 0, muffle = 0, rate = 1) {
    const buffer = this.sampleBuffers.get(number);
    if (!buffer) { this.loadSample(number); return null; }
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain(), chain = [g];
    src.buffer = buffer;
    if (src.playbackRate) src.playbackRate.value = rate;
    g.gain.value = gain;
    src.connect(g);
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; chain.push(p); }
    if (muffle > .02 && ctx.createBiquadFilter) {
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 14000 * (1 - muffle) + 500 * muffle;
      node.connect(f); node = f; chain.push(f);
    }
    node.connect(this.bus.amb);
    src.onended = () => { src.disconnect(); for (const n of chain) n.disconnect(); };
    src.start(ctx.currentTime + .01);
    return { src, gain: g, duration: buffer.duration / rate };
  },

  // ---------- Garças (substituem os pássaros sintetizados) ----------
  playBird() {
    if (nightLevel() > .35) return;
    const list = AMBIENT_FILES.birds;
    let pick = list[Math.floor((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * list.length)];
    if (pick === this.lastBird) pick = list[(list.indexOf(pick) + 1) % list.length];
    this.lastBird = pick;
    this.playAmbientFile(pick, AMBIENT_RULES.birds.gain * (.7 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .3), ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) - .5) * 1.6, 0, .94 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .12);
  },

  // ---------- Grilos: repetem com pequenas pausas enquanto for noite ----------
  tickCrickets(dt, zoom) {
    const night = nightLevel();
    const target = smooth01((night - .3) / .5) * AMBIENT_RULES.crickets.gain * zoom;
    const now = this.ctx.currentTime;
    if (this.cricket) {
      this.cricket.gain.gain.setTargetAtTime(target, now, .8);
      if (now >= this.cricket.ends) { this.cricket = null; const [a, b] = AMBIENT_RULES.crickets.pause; this.cricketPause = a + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * (b - a); }
      return;
    }
    if (this.cricketPause > 0) { this.cricketPause -= dt; return; }
    if (target < .01) return;
    const v = this.playAmbientFile(AMBIENT_FILES.crickets, 0, ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) - .5) * .5, 0, .97 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .06);
    if (!v) return;
    v.gain.gain.setTargetAtTime(target, now, .25);
    this.cricket = { ...v, ends: now + v.duration };
  },

  // ---------- Ondas: perto do mar, com transição suave entre repetições ----------
  seaNearCamera() {
    const water = village.water;
    if (!water) return null;
    const [cx, cy] = unproject(view.camera.x, view.camera.y).map(Math.floor);
    const R = AMBIENT_RULES.waves.radius;
    let best = null, bestD = R * R;
    for (let y = cy - R; y <= cy + R; y++) {
      for (let x = cx - R; x <= cx + R; x++) {
        if (!inside(x, y)) continue;
        const i = indexOfTile(x, y);
        if (!water.wet[i] || water.lakeMask[i]) continue; // só mar: lagos e rios do interior não contam
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d < bestD) { bestD = d; best = [x + .5, y + .5]; }
      }
    }
    return best && { point: best, distance: Math.sqrt(bestD) };
  },

  tickWaves(dt, zoom) {
    const ctx = this.ctx, now = ctx.currentTime, rule = AMBIENT_RULES.waves;
    if (!this.waveBus) {
      if (!ctx.createGain().gain.linearRampToValueAtTime) return;
      this.waveBus = ctx.createGain(); this.waveBus.gain.value = 0;
      this.wavePan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (this.wavePan) { this.waveBus.connect(this.wavePan); this.wavePan.connect(this.bus.amb); } else this.waveBus.connect(this.bus.amb);
      this.waveNext = 0; this.waveScan = 0;
    }
    // procura o mar perto da câmera algumas vezes por segundo (não a cada quadro)
    this.waveScan -= dt;
    if (this.waveScan <= 0) {
      this.waveScan = .4;
      const sea = view.scale < .34 ? null : this.seaNearCamera();
      this.waveTarget = sea ? Math.pow(clamp(1 - sea.distance / rule.radius, 0, 1), 1.4) * rule.gain * zoom : 0;
      if (sea && this.wavePan) {
        const [wx, wy] = project(...sea.point);
        this.wavePan.pan.setTargetAtTime(clamp((wx - view.camera.x) * view.scale / (view.width / 2) * .7, -.8, .8), now, .5);
      }
    }
    this.waveBus.gain.setTargetAtTime(this.waveTarget || 0, now, .6);
    if ((this.waveTarget || 0) < .005) { this.waveNext = 0; return; }
    if (this.waveNext && now < this.waveNext - .05) return;
    // nova repetição: entra em fade enquanto a anterior sai
    const buffer = this.sampleBuffers.get(AMBIENT_FILES.waves);
    if (!buffer) { this.loadSample(AMBIENT_FILES.waves); return; }
    const start = Math.max(now + .02, this.waveNext || 0), rate = .95 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .1, dur = buffer.duration / rate, fade = Math.min(rule.fade, dur / 3);
    const src = ctx.createBufferSource(), env = ctx.createGain();
    src.buffer = buffer; if (src.playbackRate) src.playbackRate.value = rate;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(1, start + fade);
    env.gain.setValueAtTime(1, start + dur - fade);
    env.gain.linearRampToValueAtTime(0, start + dur);
    src.connect(env); env.connect(this.waveBus);
    src.onended = () => { src.disconnect(); env.disconnect(); };
    src.start(start); src.stop(start + dur + .05);
    this.waveNext = start + dur - fade;
  },

  // ---------- Coruja e uivos à noite ----------
  tickNightCalls(dt, zoom) {
    const night = nightLevel();
    if (night < .5) { this.owlTimer = Math.max(this.owlTimer ?? 0, 6); this.howlTimer = Math.max(this.howlTimer ?? 0, 10); return; }
    this.owlTimer = (this.owlTimer ?? 12) - dt;
    if (this.owlTimer <= 0) {
      const [a, b] = AMBIENT_RULES.owl.every; this.owlTimer = a + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * (b - a);
      this.playAmbientFile(AMBIENT_FILES.owl, AMBIENT_RULES.owl.gain * zoom * (.7 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .3), ((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) - .5) * 1.4, .15, .96 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .08);
    }
    this.howlTimer = (this.howlTimer ?? 20) - dt;
    if (this.howlTimer <= 0) {
      const [a, b] = AMBIENT_RULES.howl.every; this.howlTimer = a + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * (b - a);
      const wolves = village.units.filter(u => u.type === "lobo" && !u.dead);
      if (!wolves.length) return;
      // o uivo vem de um lobo de verdade: perto soa claro; longe, baixo e abafado, do lado em que ele está
      const wolf = wolves[Math.floor((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * wolves.length)];
      const s = this.spatial(wolf.x, wolf.y);
      const [wx] = project(wolf.x, wolf.y);
      const pan = clamp((wx - view.camera.x) * view.scale / (view.width / 2) * .7, -.85, .85);
      const gain = AMBIENT_RULES.howl.gain * Math.max(s.gain, .18) * zoom;
      this.playAmbientFile(AMBIENT_FILES.howl, gain, pan, Math.max(s.muffle, s.gain < .2 ? .55 : 0), .95 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * .1);
    }
  },

  tickNature(dt) {
    if (!this.ambientReady()) return;
    const zoom = clamp(.45 + view.scale * .5, .4, 1);
    this.tickCrickets(dt, zoom);
    this.tickWaves(dt, zoom);
    this.tickNightCalls(dt, zoom);
  }
});

(() => {
  // Pré-carrega também os ambientes, depois dos efeitos (no máximo duas decodificações por vez).
  const preload = SoundEngine.prototype.preloadSamples;
  SoundEngine.prototype.preloadSamples = function () {
    preload.call(this);
    for (const n of [...AMBIENT_FILES.birds, AMBIENT_FILES.crickets, AMBIENT_FILES.waves, AMBIENT_FILES.owl]) this.loadSample(n);
  };
  const tick = SoundEngine.prototype.tickAmbient;
  SoundEngine.prototype.tickAmbient = function (dt) {
    const result = tick.call(this, dt);
    this.tickNature(dt);
    return result;
  };
  // As garças substituem os pássaros sintetizados (só de dia; à noite ficam quietas).
  const synthBird = SOUNDS.bird;
  SOUNDS.bird = (e, o, t, p) => {
    if (e.sampleBuffers && AMBIENT_FILES.birds.some(n => e.sampleBuffers.get(n))) { e.playBird(); return .1; }
    return nightLevel() > .35 ? .1 : synthBird(e, o, t, p);
  };
})();

// ---------- Matilhas perto da câmera ----------
const packTimers = new WeakMap();
(() => {
  const base = scanActivity;
  scanActivity = function (village, dt) {
    base(village, dt);
    if (!sound.ready || dt <= 0) return;
    const packs = new Map();
    for (const u of village.units) if (u.type === "lobo" && !u.dead && u.home) { if (!packs.has(u.home)) packs.set(u.home, u); }
    for (const [home, wolf] of packs) {
      const s = sound.spatial(wolf.x, wolf.y);
      if (s.gain < .35) continue;
      let t = packTimers.get(home);
      if (t == null) t = 2 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 6;
      t -= dt;
      if (t <= 0) { t = 18 + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * 16; sound.play("wolfNear", wolf.x, wolf.y, "pack"); }
      packTimers.set(home, t);
    }
  };
})();

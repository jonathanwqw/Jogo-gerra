"use strict";
// =========================================================
// V159 — Sons gravados pelo jogador
//  413 raízes (Druida prende)          414 jato do lança-chamas (cortado no fim do jorro)
//  415 fogo pegando                    416–418 camada sobreposta ao jato (3 variações)
//  419–421 ambiente de fundo: tocam em rodízio no canal "Ambiente", com transição suave
// =========================================================

Object.assign(SOUND_SAMPLES, {
  raizesPrende: { variants: [413], fallback: "rockHit", gain: .75 },
  lancaChamas: { variants: [414], fallback: "chamas", gain: .6 },
  lancaChamasCamada: { variants: [416, 417, 418], fallback: "chamas", gain: .7 },
  fogoChama: { variants: [415], fallback: "fogoPega", gain: .5, jitter: .12 }
});
Object.assign(SOUND_RULES, {
  raizesPrende: { gap: .6, max: 2 },
  lancaChamas: { gap: .3, max: 2 },
  lancaChamasCamada: { gap: .3, max: 2 },
  fogoChama: { gap: .5, max: 2 }
});

const AMBIENTE_V159 = { arquivos: [419, 420, 421], ganho: { 419: .5, 420: .7, 421: 1.3 }, cruza: 2.5, pausa: [0, 4] };

Object.assign(SoundEngine.prototype, {
  // opts.dur: toca só esse trecho e some em fade; opts.offset: começa no meio do arquivo
  startSampleCorte(voice) {
    const ctx = this.ctx, src = ctx.createBufferSource(), buf = voice.buffers[voice.part++], c = voice.corte, t = ctx.currentTime + .005;
    voice.src = src; src.buffer = buf; src.connect(voice.fade);
    const off = Math.max(0, Math.min(c.offset || 0, buf.duration - (c.dur || buf.duration)));
    const dur = Math.min(c.dur || buf.duration, buf.duration - off), sai = Math.min(c.saida ?? .45, dur / 2);
    voice.fade.gain.setValueAtTime(0, t); voice.fade.gain.linearRampToValueAtTime(1, t + .06);
    voice.fade.gain.setValueAtTime(1, t + dur - sai); voice.fade.gain.linearRampToValueAtTime(0, t + dur);
    src.onended = () => { src.disconnect(); this.finishSample(voice); };
    src.start(t, off); src.stop(t + dur + .02);
  },
  // corta antes do fim (o lança-chamas morreu ou saiu do lugar no meio do jorro)
  pararTag(tag) {
    if (!this.sampleVoices || !tag || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const v of this.sampleVoices) if (v.tag === tag && !v.done && v.fade) {
      v.fade.gain.cancelScheduledValues(now); v.fade.gain.setValueAtTime(v.fade.gain.value, now); v.fade.gain.linearRampToValueAtTime(0, now + .35);
      if (v.src) try { v.src.stop(now + .4); } catch { }
    }
  },
  // ambiente de fundo em rodízio (sem repetir o mesmo seguido), cruzando um no outro
  tickAmbienteV159() {
    if (!this.ambientReady?.()) return;
    const now = this.ctx.currentTime, A = AMBIENTE_V159, st = this.ambV159 || (this.ambV159 = { prox: 0 });
    const zoom = typeof view !== "undefined" ? Math.max(.55, Math.min(1, .6 + view.scale * .4)) : 1;
    if (st.g) st.g.gain.setTargetAtTime(st.base * zoom, now, 1);
    if (now < st.prox) return;
    const opcoes = A.arquivos.filter(n => n !== st.n), n = opcoes[Math.floor((typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * opcoes.length)];
    if (!this.sampleBuffers.get(n)) { this.loadSample(n); st.prox = now + 1; return; }
    const v = this.playAmbientFile(n, 0, 0, 0, 1);
    if (!v) return;
    const base = A.ganho[n] ?? .6;
    v.gain.gain.setValueAtTime(0, now); v.gain.gain.linearRampToValueAtTime(base * zoom, now + A.cruza);
    const [a, b] = A.pausa;
    Object.assign(st, { n, g: v.gain, base, prox: now + v.duration - A.cruza + a + (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()) * (b - a) });
  }
});

// o "paraSom" e o tick do ambiente entram pelo play/tickAmbient de audio-arquivos.js

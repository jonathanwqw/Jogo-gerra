"use strict";
// V185: vozes e sons no formato que o aparelho toca. O iPhone (e o Safari) não tocam .ogg:
// nesses aparelhos, todo pedido de um arquivo .ogg vira o .mp3 de mesmo nome (os dois ficam no jogo).
const AudioFormato = (() => {
  let mp3 = false;
  try {
    const a = typeof document !== "undefined" ? document.createElement("audio") : null;
    const ogg = a && typeof a.canPlayType === "function" ? a.canPlayType('audio/ogg; codecs="vorbis"') : "probably";
    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    const ios = /iPad|iPhone|iPod/.test(ua) || (typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    mp3 = ios || !ogg;
  } catch (e) { mp3 = false; }
  const trocar = url => (typeof url === "string" && /\.ogg(\?|#|$)/i.test(url) ? url.replace(/\.ogg(?=(\?|#|$))/i, ".mp3") : url);
  if (mp3 && typeof window !== "undefined" && typeof window.fetch === "function") {
    const original = window.fetch.bind(window);
    window.fetch = (entrada, opcoes) => original(typeof entrada === "string" ? trocar(entrada) : entrada, opcoes);
  }
  return { get usaMp3() { return mp3; }, trocar };
})();

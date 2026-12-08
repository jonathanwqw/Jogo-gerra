"use strict";
// V116: gravações da Jornada, associadas ao texto exato de cada diálogo.
const JornadaVoice = (() => {
  const linhas = [
  {
    "quem": "aldeao",
    "texto": "Senhor, encontrei uma casa depois das árvores velhas. Tem uma senhora morando lá.",
    "arquivo": "sons/jornada/aldeao-casa.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Pois tinha fogo aceso. E comida na mesa… para duas pessoas.",
    "arquivo": "sons/jornada/aldeao-mesa.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Ela perguntou pelo senhor. Disse que gostaria de conversar.",
    "arquivo": "sons/jornada/aldeao-convite.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Quando ofereci trazer o recado, respondeu que já estava esperando por mim.",
    "arquivo": "sons/jornada/aldeao-esperando.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Aquele marco de pedra… Meu pai passava por aqui.",
    "arquivo": "sons/jornada/aldeao-marco.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Eu conheço o começo do caminho, senhor. Posso mostrar.",
    "arquivo": "sons/jornada/aldeao-caminho.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Eu volto para a vila e aviso que precisamos de abrigo.",
    "arquivo": "sons/jornada/aldeao-abrigo.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Por aqui!",
    "arquivo": "sons/jornada/aldeao-por-aqui.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Por aqui, senhor!",
    "arquivo": "sons/jornada/aldeao-por-aqui-senhor.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Naquela parte da mata? Nunca vi fumaça por aquelas bandas.",
    "arquivo": "sons/jornada/conselheiro-mata.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "A senhora devia ter dito isso antes.",
    "arquivo": "sons/jornada/conselheiro-antes.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Não temos ouro suficiente, senhor. Precisamos de 60.",
    "arquivo": "sons/jornada/conselheiro-ouro.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Senhor! Os batedores viram fumaça além das colinas. E estandartes vermelhos.",
    "arquivo": "sons/jornada/conselheiro-voss.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Então vamos precisar de mais do que um soldado, senhor.",
    "arquivo": "sons/jornada/conselheiro-soldado.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Seu homem olha mais para a sua vila do que para a floresta.",
    "arquivo": "sons/jornada/senhora-vila.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Com um par de braços só, deve ser difícil.",
    "arquivo": "sons/jornada/senhora-bracos.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Esta fecha feridas. A outra dá força por algum tempo. Imagino que encontre serventia para ambas.",
    "arquivo": "sons/jornada/senhora-pocoes.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Ervas, preparo… e um ingrediente que anda difícil de conseguir.",
    "arquivo": "sons/jornada/senhora-ingrediente.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Agora, a outra parte.",
    "arquivo": "sons/jornada/senhora-outra-parte.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Recebi pelas garrafas. Preciso também de um serviço.",
    "arquivo": "sons/jornada/senhora-servico.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Devia. Mas vocês teriam ido embora.",
    "arquivo": "sons/jornada/senhora-devia.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Existe um povoado além da passagem. Há dias ninguém traz notícias de lá.",
    "arquivo": "sons/jornada/senhora-povoado.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Descubram o que aconteceu. Depois decidimos se ainda me devem alguma coisa.",
    "arquivo": "sons/jornada/senhora-descubram.ogg"
  },
  {
    "quem": "senhora",
    "texto": "…Porque tenho alguém lá.",
    "arquivo": "sons/jornada/senhora-alguem.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Volte quando tiver. Eu não vou a lugar nenhum.",
    "arquivo": "sons/jornada/senhora-volte-ouro.ogg"
  },
  {
    "quem": "senhora",
    "texto": "Volte quando quiser. Eu não vou a lugar nenhum.",
    "arquivo": "sons/jornada/senhora-volte-quiser.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Foi você que tocou o sino?",
    "arquivo": "sons/jornada/etapa2-conselheiro-01.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Quantos homens estão aqui?",
    "arquivo": "sons/jornada/etapa2-conselheiro-02.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Podemos começar pelos da entrada. Mas precisamos tirar os moradores do caminho.",
    "arquivo": "sons/jornada/etapa2-conselheiro-03.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Senhor, posicione os soldados. Se vierem pelo depósito, vão encontrar esse homem de costas.",
    "arquivo": "sons/jornada/etapa2-conselheiro-04.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Com uma senhora que mora na floresta.",
    "arquivo": "sons/jornada/etapa2-conselheiro-05.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Ela nos pediu notícias deste lugar.",
    "arquivo": "sons/jornada/etapa2-conselheiro-06.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Primeiro cheguem vivos. O resto se conversa na vila.",
    "arquivo": "sons/jornada/etapa2-conselheiro-07.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Senhor, eles precisam de um teto. Vamos preparar moradias antes que escureça.",
    "arquivo": "sons/jornada/etapa2-conselheiro-08.ogg"
  },
  {
    "quem": "conselheiro",
    "texto": "Sobre sua avó?",
    "arquivo": "sons/jornada/etapa2-conselheiro-09.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Senhor… tem alguém naquela janela. Está fazendo sinal para a gente abaixar.",
    "arquivo": "sons/jornada/etapa2-aldeao-03.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Encontramos um homem ferido no caminho.",
    "arquivo": "sons/jornada/etapa2-aldeao-04.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Está vivo. Tratamos os ferimentos dele.",
    "arquivo": "sons/jornada/etapa2-aldeao-01.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Está vivo, mas precisa de ajuda.",
    "arquivo": "sons/jornada/etapa2-aldeao-02.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Tem gente presa lá dentro?",
    "arquivo": "sons/jornada/etapa2-aldeao-05.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Pronto. Pode abrir os olhos. Já estamos lá fora.",
    "arquivo": "sons/jornada/etapa2-aldeao-06.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Você conhece a senhora?",
    "arquivo": "sons/jornada/etapa2-aldeao-07.ogg"
  },
  {
    "quem": "aldeao",
    "texto": "Por aqui! Fiquem juntos. A passagem já está perto.",
    "arquivo": "sons/jornada/etapa2-aldeao-08.ogg"
  },
  {
    "quem": "artesao",
    "texto": "Não atirem. Eu só quero chegar àquela porta.",
    "arquivo": "sons/jornada/etapa2-artesao-01.ogg"
  },
  {
    "quem": "artesao",
    "texto": "Minha mulher. Meu menino. Quem deixou de trabalhar foi trancado junto com eles.",
    "arquivo": "sons/jornada/etapa2-artesao-02.ogg"
  },
  {
    "quem": "artesao",
    "texto": "Consigo abrir. Preciso que me deem um pouco de tempo.",
    "arquivo": "sons/jornada/etapa2-artesao-03.ogg"
  },
  {
    "quem": "artesao",
    "texto": "A trava está presa… Só mais um pouco!",
    "arquivo": "sons/jornada/etapa2-artesao-04.ogg"
  },
  {
    "quem": "artesao",
    "texto": "Nós não temos como pagar por abrigo.",
    "arquivo": "sons/jornada/etapa2-artesao-05.ogg"
  },
  {
    "quem": "artesao",
    "texto": "Deixe as ferramentas comigo. Posso ajudar a levantar o que faltar.",
    "arquivo": "sons/jornada/etapa2-artesao-06.ogg"
  }
];
  const normalizar = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const porTexto = new Map(linhas.map(l => [l.quem + ":" + normalizar(l.texto), l.arquivo]));
  const buffers = new Map(); let pedido = 0, atual = null, pendente = null, ultimoErro = null;
  const motor = () => typeof sound === "undefined" ? null : sound;
  function ambiente(on) {
    const s = motor(); if (!s?.ctx || !s.bus) return;
    const k = on ? .3 : 1, t = s.ctx.currentTime;
    s.bus.sfx?.gain.setTargetAtTime(s.settings.sfx * k, t, .12);
    s.bus.amb?.gain.setTargetAtTime(s.settings.amb * k, t, .18);
  }
  function stop() {
    pedido++; pendente = null;
    if (atual) {
      const old = atual; atual = null; old.src.onended = null;
      try { old.src.stop(); } catch (_) { /* já terminou */ }
      old.src.disconnect(); old.gain.disconnect();
    }
    ambiente(false);
  }
  async function carregar(ctx, arquivo) {
    if (!buffers.has(arquivo)) {
      // Cache pequeno; as falas são carregadas só quando aparecem.
      if (buffers.size >= 12) buffers.delete(buffers.keys().next().value);
      const promise = fetch(arquivo).then(r => { if (!r.ok) throw Error("Áudio indisponível: " + arquivo); return r.arrayBuffer(); })
        .then(bytes => new Promise((ok, no) => ctx.decodeAudioData(bytes, ok, no)));
      buffers.set(arquivo, promise);
      promise.catch(() => { if (buffers.get(arquivo) === promise) buffers.delete(arquivo); });
    }
    return buffers.get(arquivo);
  }
  async function say(quem, texto) {
    stop();
    const arquivo = porTexto.get(quem + ":" + normalizar(texto)); if (!arquivo) return false;
    const ticket = pedido, s = motor();
    pendente = { quem, texto };
    if (!s?.ctx || s.ctx.state !== "running") return false;
    if (s.settings.muted || (typeof AJUSTES !== "undefined" && !AJUSTES.dublagem)) { pendente = null; return false; }   // V171: dublagem desligada no menu
    if (typeof KingsVoice !== "undefined") KingsVoice.stop();
    try {
      const buffer = await carregar(s.ctx, arquivo);
      if (ticket !== pedido || s.settings.muted) return false;
      const src = s.ctx.createBufferSource(), gain = s.ctx.createGain();
      src.buffer = buffer; gain.gain.value = typeof KingsVoice !== "undefined" ? KingsVoice.settings.volume : .9;
      src.connect(gain); gain.connect(s.master); pendente = null;
      atual = { src, gain, arquivo }; ambiente(true);
      src.onended = () => {
        if (atual?.src !== src) return;
        atual = null; src.disconnect(); gain.disconnect(); ambiente(false);
      };
      src.start(); ultimoErro = null; return true;
    } catch (e) { if (ticket === pedido) { pendente = null; ultimoErro = String(e); } return false; }
  }
  // Se o diálogo começou antes do primeiro toque, tenta novamente após liberar o áudio.
  if (typeof addEventListener === "function") addEventListener("pointerup", () => {
    const s = motor(); if (pendente && s?.ctx?.state === "running") { const p = pendente; void say(p.quem, p.texto); }
  });
  function atualizarVolume() {
    const s = motor();
    if (s?.settings.muted) { stop(); return; }
    if (atual) atual.gain.gain.value = typeof KingsVoice !== "undefined" ? KingsVoice.settings.volume : .9;
  }
  return { say, stop, atualizarVolume, linhas, get speaking() { return Boolean(atual || pendente); }, get erro() { return ultimoErro; } };
})();

// O botão de silenciar também interrompe a narração atual, inclusive durante a pausa.
Ganchos.camada(SoundEngine.prototype, "apply", "historia:volume-vozes", base => function () {
  const r = base.call(this); JornadaVoice.atualizarVolume();
  if (JornadaVoice.speaking && this.bus && !this.settings.muted) {
    const t = this.ctx.currentTime;
    this.bus.sfx.gain.setTargetAtTime(this.settings.sfx * .3, t, .12);
    this.bus.amb.gain.setTargetAtTime(this.settings.amb * .3, t, .18);
  }
  return r;
});

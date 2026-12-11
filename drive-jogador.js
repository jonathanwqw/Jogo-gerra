"use strict";

const DriveJogador = (() => {
  const sessao = "aldeia-drive-sessao", contaLocal = "aldeia-drive-conta", prefixo = "aldeia-cc-";
  const api = "https://www.googleapis.com/drive/v3";
  const upload = "https://www.googleapis.com/upload/drive/v3";
  let idCliente = "", credencial = null, tokenClient, carregandoGoogle, fila, copias = [], recibo = null;
  const chaveRanking = "aldeia-ranking-sessao";
  let estado = "", etapaEntrada = "carregando", contaConfirmada = false, permitido = false, ranking = null, reciboRanking = null;
  let novaPermissao = false, tentarDriveEm = 0;
  // A navegação do saguão até a partida reaproveita a sessão já verificada.
  try {
    const auth = JSON.parse(sessionStorage.getItem(sessao));
    if (auth?.expira > Date.now()) ranking = JSON.parse(sessionStorage.getItem(chaveRanking));
    if (ranking?.id) reciboRanking = JSON.parse(localStorage.getItem("aldeia-trofeus-" + ranking.id));
  } catch { /* o ranking continua disponível após autenticar */ }
  function guardarTrofeus(valor) {
    if (!ranking || !Number.isSafeInteger(valor?.trofeus) || valor.trofeus < 1 || !/^[a-f0-9]{64}$/.test(valor.assinatura || "")) return;
    const mudancas = r => (r?.premio?.rodadas?.length || 0) + (r?.premio?.usadas || 0) + (r?.premio?.estornos || 0) +
      ["vitorias", "resgatados", "devolvidos"].flatMap(campo => Object.values(r?.premio?.[campo] || {}))
        .reduce((total, n) => total + (Number.isSafeInteger(n) ? n : 0), 0) + Number(Boolean(r?.premio?.kits));
    if (valor.trofeus < (reciboRanking?.trofeus || 0) ||
        valor.trofeus === reciboRanking?.trofeus && mudancas(valor) <= mudancas(reciboRanking)) return;
    reciboRanking = valor;
    try { localStorage.setItem("aldeia-trofeus-" + ranking.id, JSON.stringify(valor)); } catch { /* próxima cópia no Drive */ }
    sincronizar();
  }
  async function vincularRanking(token) {
    try {
      const resposta = await fetch("/ranking-sessao", { method: "POST", cache: "no-store",
        headers: { Authorization: "Bearer " + token }, signal: globalThis.AbortSignal?.timeout?.(7000) });
      if (!resposta.ok) return;
      const nova = await resposta.json();
      if (!nova?.ticket || !nova.id) return;
      if (ranking?.id !== nova.id) reciboRanking = null;
      ranking = nova;
      sessionStorage.setItem(chaveRanking, JSON.stringify(nova));
      guardarTrofeus(JSON.parse(localStorage.getItem("aldeia-trofeus-" + nova.id)));
    } catch { /* o login e os saves no Drive seguem disponíveis */ }
  }
  function guardarSessao() {
    try {
      if (credencial) sessionStorage.setItem(sessao, JSON.stringify(credencial));
      else sessionStorage.removeItem(sessao);
    } catch (e) { /* o acesso fica nesta página */ }
  }
  function avisar(texto, etapa = etapaEntrada) {
    estado = texto;
    etapaEntrada = etapa;
    globalThis.dispatchEvent?.(new Event("aldeia-drive-status"));
  }
  function vinculo() {
    try { return localStorage.getItem(contaLocal); } catch (e) { return null; }
  }
  function dispositivo() {
    try {
      let id = localStorage.getItem("aldeia-drive-dispositivo");
      if (!/^[a-f0-9-]{36}$/.test(id || "")) {
        id = crypto.randomUUID();
        localStorage.setItem("aldeia-drive-dispositivo", id);
      }
      return id;
    } catch (e) { throw Error("O navegador não liberou o armazenamento para este perfil."); }
  }
  async function erro403(res, url) {
    if (!url.startsWith(api + "/") && !url.startsWith(upload + "/")) {
      return Error("O Google recusou o acesso à conta (403).");
    }
    const resposta = await res.json().catch(() => null);
    const dados = resposta?.error;
    const motivos = new Set([dados?.status, ...[dados?.errors, dados?.details].flatMap(lista =>
      Array.isArray(lista) ? lista.map(item => item?.reason) : [])]);
    const tem = (...codigos) => codigos.some(codigo => motivos.has(codigo));
    let mensagem = "O Google Drive recusou o acesso à cópia (403).";
    if (tem("accessNotConfigured", "SERVICE_DISABLED")) mensagem = "A API Google Drive está desativada no projeto do jogo (403).";
    else if (tem("storageQuotaExceeded")) mensagem = "O Google Drive está sem espaço para salvar a cópia (403).";
    else if (tem("domainPolicy")) mensagem = "A organização desta conta bloqueou o acesso ao Google Drive (403).";
    else if (tem("rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded")) mensagem = "O Google Drive atingiu o limite de solicitações (403).";
    const faltaPermissao = tem("insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT");
    if (faltaPermissao) mensagem = "Reabra o jogo e autorize o acesso à pasta privada do Google Drive (403).";
    return Object.assign(Error(mensagem + " O bloqueio afeta a cópia na nuvem."), { bloqueioDrive: true, faltaPermissao });
  }
  function adiarDrive(erro) {
    tentarDriveEm = erro.faltaPermissao ? Infinity : Date.now() + 60_000;
    if (erro.faltaPermissao) {
      novaPermissao = true;
      if (credencial) {
        credencial.precisaPermissao = true;
        guardarSessao();
      }
    }
  }
  async function requisitar(url, options = {}) {
    if (!credencial || Date.now() >= credencial.expira) {
      credencial = null; permitido = false; guardarSessao();
      throw Error("O acesso ao Drive expirou. Reabra o jogo para conectar sua conta.");
    }
    const res = await fetch(url, { signal: globalThis.AbortSignal?.timeout?.(15000), ...options, headers: { ...options.headers, Authorization: "Bearer " + credencial.token } });
    if (res.status === 401) {
      credencial = null; permitido = false; guardarSessao();
      throw Error("O acesso ao Drive expirou. Reabra o jogo para conectar sua conta.");
    }
    if (res.status === 403) throw await erro403(res, url);
    if (!res.ok) throw Error("O Drive retornou " + res.status + ".");
    const texto = await res.text();
    if (texto.length > 32 * 1024 * 1024) throw Error("A cópia do Drive é maior que o limite do jogo.");
    return JSON.parse(texto, (k, v) => {
      if (["__proto__", "constructor", "prototype"].includes(k)) throw Error("A cópia contém um campo inválido.");
      if (k === "$k" && !/^(UNIT_TYPES|BUILDINGS|SQUADS|RESOURCE|ALQUIMIA|MISSOES|POCOES)(\.[\p{L}\p{N}_]+){0,2}$/u.test(v)) throw Error("Referência inválida no save.");
      return v;
    });
  }
  function transformarSave(save, decodificar) {
    if (!Array.isArray(save?.nos)) return null;
    const tipos = { Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
    return { ...save, nos: save.nos.map(n => {
      if (decodificar && n.c && !/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(n.c)) throw Error("Classe inválida no save.");
      if (n.t !== "ta") return n;
      if (!Object.hasOwn(tipos, n.c)) throw Error("Formato de save incompatível.");
      return { ...n, v: decodificar ? tipos[n.c].from(n.v) : Array.from(n.v) };
    }) };
  }
  async function baixarCopias() {
    let pagina, lista = [];
    do {
      const query = new URLSearchParams({ spaces: "appDataFolder", q: "trashed = false and name contains 'aldeia-cc-'", fields: "nextPageToken,files(id,name,modifiedTime)", pageSize: "100", orderBy: "modifiedTime desc" });
      if (pagina) query.set("pageToken", pagina);
      const resultado = await requisitar(api + "/files?" + query);
      lista = lista.concat(resultado.files || []);
      pagina = resultado.nextPageToken;
    } while (pagina);
    copias = await Promise.all(lista.map(async f => ({ ...f, dados: await requisitar(api + "/files/" + encodeURIComponent(f.id) + "?alt=media") })));
  }
  async function restaurar() {
    await baixarCopias();
    const registros = copias.filter(f => f.dados?.formato === 1).map(f => f.dados);
    for (const r of registros) guardarTrofeus(r.trofeus);
    const perfil = registros.find(r => r.perfil)?.perfil;
    Rede.perfilDoDrive(perfil);
    for (const r of registros) Rede.importarTempos(r.tempos);
    const ultima = registros.filter(r => r.save?.meta?.versao === VERSAO_SAVE)
      .sort((a, b) => b.save.meta.quando - a.save.meta.quando)[0];
    if (ultima && await Salvar.importarNuvem(transformarSave(ultima.save, true))) globalThis.dispatchEvent(new Event("aldeia-drive-restaurado"));
    const acesso = registros.filter(r => r.recibo?.dados)
      .sort((a, b) => b.recibo.quando - a.recibo.quando)[0];
    if (acesso) recibo = acesso.recibo;
    const config = registros.find(r => r.bandeira);
    if (config && !localStorage.getItem("aldeia-bandeira")) {
      localStorage.setItem("aldeia-bandeira", JSON.stringify(config.bandeira));
      if (typeof village !== "undefined" && typeof Bandeiras !== "undefined") village.bandeira = Bandeiras.normalizar(config.bandeira);
    }
  }
  async function enviarCopia() {
    const nome = prefixo + dispositivo() + ".json";
    const existente = copias.find(f => f.name === nome);
    const save = await Salvar.exportarNuvem().catch(() => null);
    const dados = { formato: 1, perfil: Rede.perfilDoDrive(), tempos: Rede.temposDeJogo(),
      save: transformarSave(save, false) || existente?.dados?.save || null, recibo,
      ...(reciboRanking ? { trofeus: reciboRanking } : {}), bandeira: JSON.parse(localStorage.getItem("aldeia-bandeira") || "null") };
    if (existente && JSON.stringify(existente.dados) === JSON.stringify(dados)) return;
    const boundary = "aldeia-" + crypto.randomUUID();
    const metadata = existente ? {} : { name: nome, parents: ["appDataFolder"] };
    const body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
      + "\r\n--" + boundary + "\r\nContent-Type: application/json\r\n\r\n" + JSON.stringify(dados) + "\r\n--" + boundary + "--";
    const result = await requisitar(upload + "/files" + (existente ? "/" + encodeURIComponent(existente.id) : "") + "?uploadType=multipart&fields=id", {
      method: existente ? "PATCH" : "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body
    });
    if (existente) existente.dados = dados;
    else copias.unshift({ id: result.id, name: nome, dados });
  }
  async function sincronizar() {
    if (!contaConfirmada || !credencial || Date.now() < tentarDriveEm) return false;
    if (fila) return fila.then(() => sincronizar());
    fila = (async () => {
      try {
        if (!permitido) {
          await restaurar();
          permitido = true;
          globalThis.dispatchEvent?.(new Event("aldeia-ranking-vinculado"));
        }
        await enviarCopia();
        avisar("Dados guardados no Google Drive.");
        return true;
      } catch (e) {
        if (e.bloqueioDrive) { permitido = false; adiarDrive(e); }
        avisar(e.message);
        return false;
      }
      finally { fila = null; }
    })();
    return fila;
  }
  async function usarToken(t) {
    contaConfirmada = permitido = false;
    tentarDriveEm = 0;
    credencial = { token: t.access_token, expira: Date.now() + Number(t.expires_in) * 1000 - 30_000 };
    try {
      const conta = await requisitar("https://openidconnect.googleapis.com/v1/userinfo");
      if (!conta.sub) throw Error("Não foi possível identificar a conta Google.");
      if (vinculo() && vinculo() !== conta.sub) throw Error("Este perfil do navegador já está vinculado a outra conta. Use outro perfil do navegador.");
      localStorage.setItem(contaLocal, conta.sub);
      await vincularRanking(t.access_token);
      let avisoDrive = "Conta Google conectada.";
      try {
        await restaurar();
        permitido = true;
      } catch (e) {
        if (!e.bloqueioDrive) throw e;
        adiarDrive(e);
        avisoDrive = e.message;
      }
      contaConfirmada = true;
      guardarSessao();
      globalThis.dispatchEvent?.(new Event("aldeia-ranking-vinculado"));
      avisar(avisoDrive, "pronto");
      if (permitido) await sincronizar();
      return true;
    } catch (e) {
      credencial = null; permitido = false; guardarSessao(); avisar(e.message, "erro");
      return false;
    }
  }
  function prepararGoogle() {
    return carregandoGoogle ||= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      const falhar = () => {
        clearTimeout(prazo);
        script.remove();
        reject(Error("Não foi possível carregar o login Google."));
      };
      const prazo = setTimeout(falhar, 8_000);
      script.onload = () => {
        clearTimeout(prazo);
        try {
          tokenClient = google.accounts.oauth2.initTokenClient({ client_id: idCliente,
            scope: "openid https://www.googleapis.com/auth/drive.appdata",
            callback: t => {
              if (t.error === "access_denied") {
                avisar("O Google recusou a autorização desta conta. Confira se ela tem acesso ao jogo.", "erro"); return;
              }
              if (t.error || !google.accounts.oauth2.hasGrantedAllScopes(t, "https://www.googleapis.com/auth/drive.appdata")) {
                novaPermissao = true;
                avisar("O acesso ao Google Drive não foi autorizado.", "erro"); return;
              }
              avisar("Recuperando seu progresso…", "entrando");
              usarToken(t);
            },
            error_callback: () => avisar("O login Google foi interrompido. Tente novamente.", "erro")
          });
          resolve();
        } catch { falhar(); }
      };
      script.onerror = falhar;
      document.head.append(script);
    }).catch(erro => {
      carregandoGoogle = null;
      throw erro;
    });
  }
  async function prepararEntrada() {
    avisar("Carregando login Google…", "carregando");
    try {
      await prepararGoogle();
      avisar("", "pedir");
    } catch (e) { avisar(e.message, "erro"); }
  }
  async function iniciar() {
    try {
      const resposta = await fetch("/google-config", { cache: "no-store", signal: globalThis.AbortSignal?.timeout?.(7_000) });
      const dados = resposta.ok ? await resposta.json() : null;
      if (!/^[a-zA-Z0-9.-]+\.apps\.googleusercontent\.com$/.test(dados?.clientId || "")) {
        avisar("", "indisponivel"); return;
      }
      idCliente = dados.clientId;
      try { credencial = JSON.parse(sessionStorage.getItem(sessao)); } catch (e) { /* pede login */ }
      novaPermissao = credencial?.precisaPermissao === true;
      if (!novaPermissao && credencial?.token && credencial.expira > Date.now()) {
        avisar("Recuperando seu progresso…", "entrando");
        if (await usarToken({ access_token: credencial.token, expires_in: (credencial.expira - Date.now() + 30_000) / 1000 })) return;
      }
      credencial = null;
      if (!novaPermissao) guardarSessao();
      await prepararEntrada();
    } catch { avisar("", "indisponivel"); }
  }
  function entrar() {
    if (etapaEntrada !== "pedir" && etapaEntrada !== "erro") return;
    if (!tokenClient) return prepararEntrada();
    avisar("Aguardando confirmação do Google…", "entrando");
    try { tokenClient.requestAccessToken({ prompt: novaPermissao || !vinculo() ? "consent" : "" }); }
    catch { avisar("Não foi possível abrir o login Google. Tente novamente.", "erro"); }
  }
  if (typeof document !== "undefined") {
    addEventListener("DOMContentLoaded", iniciar, { once: true });
    addEventListener("save-local-atualizado", sincronizar);
    setInterval(sincronizar, 60_000);
  }
  return { entrar, sincronizar, get ativo() { return permitido && Boolean(credencial); },
    get etapaEntrada() { return etapaEntrada; }, get status() { return estado; }, get recibo() { return recibo; },
    get ticketRanking() { return ranking?.ticket; }, get reciboRanking() { return reciboRanking; }, guardarTrofeus,
    receberRecibo(valor) { recibo = valor; } };
})();

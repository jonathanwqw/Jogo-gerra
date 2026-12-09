"use strict";
// =========================================================
// Aldeia CC — V82–V85: A MÃO DO REI
// O conselheiro fala com o rei (o jogador) quando a situação pede. Cada fala é um
// arquivo de voz (sons/mao-do-rei/*.ogg) com legenda e só toca quando a condição é
// verdadeira no jogo. Intervalo mínimo entre conselhos e tempo de espera por fala
// (não repete). Urgências (invasão, muro aberto, canhão, fim de partida) passam na
// frente e interrompem outro conselho. Acontecimentos (prédio pronto, Centro novo...)
// esperam na fila até 4 min pela vez. Falas com mais de uma gravação alternam.
// A voz respeita o volume geral e o "Sem som"; efeitos e ambiente abaixam enquanto
// a Mão do Rei fala. A lógica (quando falar) roda nos testes, sem página.
// =========================================================
const MAO_DO_REI = {
  // V148: mais espaço entre as falas (o jogador reclamou de fala em cima de fala)
  gap: 90,          // segundos de jogo entre dois conselhos (urgências passam na frente)
  warmup: 20,       // nada nos primeiros 20 s (só urgências)
  // V85: falas espontâneas — sem nada a dizer por este tempo (sorteado entre os
  // dois valores), a Mão do Rei comenta o dia a dia ou dá um conselho que cabe agora.
  idleMin: 150, idleMax: 240,
  queue: 240,       // acontecimento espera até 4 min pela sua vez
  // rank: menor fala primeiro quando várias cabem ao mesmo tempo
  // V148: fala fora de contexto NÃO é apagada — fica desativada. "off: true" desliga a fala
  // inteira; numa gravação, o 3º campo diz do que ela precisa para tocar ("off" = nunca;
  // "quartel", "tropa", "forja", "muro", "cavalaria", "arqueiro", "barco" = só quando existe).
  lines: {
    // ---- V91: abertura da partida (em sequência: boas-vindas, a escolha do começo, comida) — uma vez só
    "boas-vindas": { cooldown: 1e9, rank: 0, dur: 17.7, voices: [["boas-vindas", "Seja bem-vindo, senhor. Estas são as suas terras. Tudo o que encontrar aqui pode ser coletado, mas seja cauteloso. Acredito que há inimigos por perto. Reúna os recursos que puder, erga a sua aldeia, forme seu exército e prepare-se para defender o seu povo."]] },
    "inicio-escolha": { cooldown: 1e9, rank: 0, dur: 23.9, voices: [["inicio-escolha", "Como pode ver, senhor, você começa com três aldeões e alguns recursos. Pode investir sua comida em mais aldeões para aumentar a produção, ou usar sua madeira para construir um quartel e treinar soldados, garantindo uma defesa desde o início. Mas lembre-se: investir primeiro na defesa pode atrasar o crescimento da sua produção. A decisão é sua, senhor."]] },
    "comida-arbustos-ovelhas": { cooldown: 1e9, rank: 0, dur: 21.9, voices: [["comida-arbustos-ovelhas", "Senhor, eu começaria aproveitando os recursos que estas terras já oferecem antes de gastar madeira na construção de um moinho. Os arbustos frutíferos próximos são uma fonte de comida rápida, pronta para a coleta. Também temos ovelhas por perto. Podemos deixar a ordem para mais tarde, ou começar agora, se quisermos garantir alimento desde o início."]] },
    // ---- V91: conselhos do começo (uma vez só)
    "dica-um-de-cada": { cooldown: 1e9, rank: 5, voices: [["dica-um-de-cada", "Minha sugestão é manter pelo menos um aldeão coletando madeira e outro extraindo pedra. Se pudermos colocar um terceiro na extração de ouro, melhor ainda. Assim, teremos um suprimento desses materiais desde os primeiros momentos."]] },
    "torre-apos-quartel": { cooldown: 1e9, event: true, rank: 4, voices: [["torre-apos-quartel", "Senhor, talvez ainda seja cedo para pensar nisso, mas, quando construir seu quartel, vale considerar uma torre para reforçar a defesa. Sob a proteção dela, nossos soldados terão apoio para enfrentar o inimigo, e poderemos enxergar ameaças de mais longe."]] },
    "coleta-longe": { cooldown: 600, rank: 6, voices: [["coleta-longe", "Senhor, com todo respeito, vejo que nossas terras estão prosperando, mas estamos enviando aldeões para coletar cada vez mais longe, enquanto ainda há recursos próximos e suficientes para nos sustentar e formar um exército forte."]] },
    // ---- urgências
    invasao: { cooldown: 240, priority: true, rank: 0, voices: [["invasao", "Meu rei! Soldados inimigos estão vindo, marchando em fileira! Chame as tropas agora, ou perderemos tudo o que o nosso povo construiu!"]] },
    "muro-aberto": { cooldown: 240, priority: true, rank: 1, voices: [["muro-aberto", "Majestade, abriram um buraco no nosso muro. É por ali que vão entrar. Ponham soldados na passagem."]] },
    vitoria: { cooldown: 1e9, priority: true, rank: 0, off: true /* V148: fala da "ilha" (não há mais ilha) */, voices: [["vitoria", "Majestade, vencemos! A ilha é nossa! Agora podemos plantar em paz!"]] },
    derrota: { cooldown: 1e9, priority: true, rank: 0, voices: [["derrota", "Meu rei, a fumaça agora é deles. Mas enquanto o rei estiver de pé, o povo também estará."]] },
    "canhao-pronto": { cooldown: 600, priority: true, rank: 2, off: true /* V148: "outro lado da ilha" */, voices: [["canhao-pronto", "Majestade, o canhão está pronto. Que barulho! Vão ouvir isso do outro lado da ilha. Basta o rei mandar, e vamos avançar por estas terras."]] },
    // ---- acontecimentos (esperam a vez)
    "muro-deles-aberto": { cooldown: 300, event: true, rank: 3, voices: [["muro-deles-aberto", "Nossos soldados abriram o muro deles, meu rei. O caminho está livre."]] },
    "centro-cresceu": { cooldown: 120, event: true, rank: 3, voices: [["centro-cresceu", "Majestade, o Centro cresceu! O povo está nas ruas! Há pouco tempo eram três barracas e uma fogueira."]] },
    "quartel-pronto": { cooldown: 1e9, event: true, rank: 4, voices: [["quartel-pronto", "O quartel está de pé, meu rei. Agora temos onde treinar quem vai nos defender."]] },
    "torre-pronta": { cooldown: 900, event: true, rank: 4, off: true /* V148: "ver o mar inteiro" */, voices: [["torre-pronta", "Majestade, a torre está de pé. Daqui de cima dá para ver o mar inteiro."]] },
    "muro-pronto": { cooldown: 900, event: true, rank: 5, voices: [["muro-pronto", "O muro está pronto, majestade. Não sei se segura cavalo, mas faz o inimigo pensar duas vezes."]] },
    "fumaca-rival": { cooldown: 1e9, event: true, rank: 4, off: true /* V148: "do outro lado da ilha" */, voices: [["fumaca-rival", "Meu rei, vimos fumaça do outro lado da ilha. Não estamos sozinhos."]] },
    "muitas-baixas": { cooldown: 480, event: true, rank: 3, voices: [["muitas-baixas", "Majestade, perdemos muita gente hoje. As casas estão vazias, e ninguém fala nada no jantar."]] },
    "vitoria-cara": { cooldown: 480, event: true, rank: 4, voices: [["vitoria-cara", "Vencemos essa, meu rei. Mas os túmulos atrás do moinho dobraram."]] },
    "arqueiro-barato": { cooldown: 360, event: true, rank: 5, voices: [["arqueiro-barato", "Um arqueiro custa pouco ouro, majestade. Um aldeão morto custa um ano de trabalho."]] },
    "jazida-cheia": { cooldown: 420, event: true, rank: 6, voices: [["jazida-cheia", "A pedreira já tem gente demais, meu rei. Quando o Centro crescer, abre lugar para mais um."]] },
    "barcos-cheios": { cooldown: 900, event: true, rank: 8, voices: [["barcos-cheios", "Majestade, os barcos voltaram cheios. Hoje tem peixe na mesa de todo mundo."]] },
    "ovelha-fugiu": { cooldown: 1200, event: true, rank: 9, voices: [["ovelha-fugiu", "Uma ovelha fugiu do curral, e o povo inteiro correu atrás. Foi a coisa mais divertida da semana, meu rei."], ["ovelha-fugiu-2", "Uma ovelha fugiu do curral, e o povo inteiro correu atrás. Foi a coisa mais divertida desta terra ultimamente."]] },
    amanhecer: { cooldown: 600, event: true, rank: 9, voices: [["amanhecer", "O sol nasceu, majestade. Mais um dia. O povo já está de pé."], ["padeiro", "Ouvi o padeiro cantando de manhã. Faz tempo que ninguém cantava por aqui."]] },
    "noite-calma": { cooldown: 600, event: true, rank: 9, voices: [["noite-fogos", "Os fogos estão se apagando, majestade. Só a sentinela continua acordada."], ["noite-silencio", "Às vezes acho que o silêncio da noite é o que mais assusta o povo."]] },
    "noite-vigilia": { cooldown: 900, event: true, rank: 7, voices: [["noite-vigilia", "Meu rei, o povo não dorme. Todos olham para o horizonte, esperando o inimigo. Diga que vai ficar tudo bem, majestade… mesmo que não seja verdade."]] },
    chuva: { cooldown: 900, event: true, rank: 9, voices: [["chuva", "Chove sobre a vila, meu rei. Pelo menos hoje ninguém marcha."], ["chuva-2", "Chove sobre a vila, meu rei. Pelo menos hoje ninguém marcha."]] },
    // ---- situações (valem enquanto durarem)
    "ataque-final": { cooldown: 480, rank: 2, voices: [["ataque-final", "Meu rei, o Centro do Rival está desprotegido. É agora ou nunca!"]] },
    "sem-quartel": { cooldown: 900, rank: 3, voices: [["sem-quartel", "Meu rei, não temos nenhum quartel. Se eles marcharem contra nós agora, vamos lutar com a enxada. Erga o quartel enquanto há tempo."]] },
    "rival-mata": { cooldown: 600, rank: 4, voices: [["rival-mata", "Majestade, o Rival está cortando a mata perto de nós. Hoje é a mata. Amanhã é a pedreira."]] },
    "comida-baixa": { cooldown: 480, rank: 4, voices: [["comida-baixa", "Majestade, as cestas estão ficando vazias. Precisamos de mais gente colhendo, ou de uma fazenda antes que a fome chegue."]] },
    "casas-cheias": { cooldown: 600, rank: 4, voices: [["casas-cheias", "Majestade, não cabe mais ninguém nas casas. Se quisermos crescer, precisamos construir."]] },
    saqueadores: { cooldown: 900, rank: 5, voices: [["saqueadores", "Majestade, podemos ter um povo numeroso, mas sem uma tropa bem treinada para defendê-lo, vamos perdê-lo para os saqueadores."]] },
    "tropa-longe": { cooldown: 480, rank: 5, voices: [["tropa-longe", "Nunca mande a tropa inteira para longe, meu rei. Alguém precisa ficar guardando o portão."]] },
    "canhao-desprotegido": { cooldown: 480, rank: 5, voices: [["canhao-desprotegido", "Majestade, o canhão é lindo, mas sem ninguém protegendo vira presente para o inimigo."]] },
    "madeira-baixa": { cooldown: 420, rank: 6, voices: [["madeira-baixa", "Meu rei, sem madeira não há casa, nem cerca, nem muro. Mande mais braços para a mata."]] },
    "aldeoes-ociosos": { cooldown: 480, rank: 6, voices: [["aldeoes-ociosos", "Meu rei, há aldeões parados na praça. Mãos sem ordem não enchem celeiro."]] },
    cavalaria: { cooldown: 600, rank: 6, voices: [["cavalaria", "Meu rei, a cavalaria é rápida, mas não dura numa luta longa. Use-a para caçar, não para segurar a linha."]] },
    "pedra-baixa": { cooldown: 600, rank: 7, voices: [["pedra-baixa", "Majestade, a pedra acabou nos depósitos. Sem ela, nada de muralha e nada de torre."]] },
    "ouro-baixo": { cooldown: 600, rank: 7, voices: [["ouro-baixo", "O ouro está no fundo do baú, meu rei. Soldado bom não se paga com promessa."]] },
    "muros-soldados": { cooldown: 600, rank: 7, voices: [["muros-soldados", "Muros seguram o inimigo por um tempo, meu rei. Soldados seguram para sempre."]] },
    "tropa-parada": { cooldown: 600, rank: 8, voices: [["tropa-parada", "Os soldados estão parados há dias. Espada que não treina enferruja na mão."]] },
    // ---- só espontâneas (cotidiano)
    "cotidiano-dia": { cooldown: 720, rank: 20, voices: [["padeiro", "Ouvi o padeiro cantando de manhã. Faz tempo que ninguém cantava por aqui."]] },
    "cotidiano-noite": { cooldown: 480, rank: 20, voices: [["noite-fogos", "Os fogos estão se apagando, majestade. Só a sentinela continua acordada."], ["noite-silencio", "Às vezes acho que o silêncio da noite é o que mais assusta o povo."],
      ["noite-vila-dorme", "Meu rei, a vila dorme. Que os deuses nos deem mais um dia de paz."], ["noite-lua-cheia", "A lua está cheia esta noite, majestade. Boa noite para vigiar. Ruim para quem quer se esconder."],
      ["noite-sentinela", "Meu rei, a sentinela do leste dormiu no posto. Já acordei ele. Não vai acontecer de novo.", "off"]] },
    // ---- V87: cotidiano, humor, orgulho e dicas (só espontâneas; alternam as gravações)
    "cotidiano-tarde": { cooldown: 600, rank: 20, voices: [["tarde-rio", "A tarde está calma, majestade. Dá para ouvir o rio daqui.", "off"], ["sinos-tarde", "Os sinos da tarde tocaram. O povo volta do campo cansado, mas sorrindo."], ["tarde-dourada", "Majestade, a tarde está dourada. O sol bate nos telhados, as galinhas ciscam no quintal, e dá para ouvir o martelo do carpinteiro ao longe, sem pressa. Se a paz tivesse um som, acho que seria esse."]] },
    // ---- V88: falas brutas e medievais
    "pos-batalha": { cooldown: 300, event: true, rank: 10, voices: [["bruto-fedendo-taverna", "Majestade, com todo o respeito, seus homens estão fedendo. Alguns voltaram agora do front, com lama até o pescoço e sangue seco na barba. Podemos preparar uma casa de lazer, uma taverna, para eles beberem e esquecerem. E depois, quem sabe, um centro de treino mais especializado. Soldado que só sabe bater não dura muito.", "tropa"], ["bruto-dormindo-quartel", "Meu rei, os soldados que voltaram da última batalha estão dormindo no chão do quartel, de botas e tudo. Um deles ainda está com a espada na mão. Ninguém tem coragem de acordar. Nem de chegar perto do cheiro.", "quartel"], ["bruto-curandeiro", "Meu rei, o curandeiro está sem mãos para tanto ferido. Ele costura com a mesma linha das velas e esquenta a faca no fogo da cozinha. Os gritos se ouvem até no mercado. Precisamos de mais gente que saiba estancar sangue."], ["bruto-dois-dedos", "Majestade, um soldado voltou do front sem dois dedos. Disse que trocou com um inimigo pelo pescoço dele. Está rindo disso na praça desde cedo. Os homens daqui são feitos de outra madeira.", "tropa"], ["bruto-feridos-dormir", "Meu rei, os feridos que voltaram não conseguem dormir. Acordam gritando nomes de quem ficou no campo. Cerveja ajuda por uma noite. Um lugar para descansar ajudaria por uma vida.", "tropa"], ["bruto-corvos", "Meu rei, os corvos estão rondando o campo da última batalha. Ninguém quer ir lá enterrar os mortos do inimigo. Mas, se deixarmos, a peste vem atrás. Mande alguém, majestade. De preferência alguém que não come muito."]] },
    "recrutas": { cooldown: 900, event: true, rank: 12, voices: [["bruto-recrutas-treino", "Majestade, os recrutas novos seguram a lança igual a quem segura vassoura. Um deles se furou sozinho no treino de hoje. Um centro de treino de verdade, meu rei. Com instrutor que grite e bata. Assim eles aprendem antes de aprender no campo, que ensina uma vez só."]] },
    "tropa-ociosa": { cooldown: 720, rank: 20, voices: [["bruto-piolho", "Meu rei, encontraram piolho em metade da tropa. O barbeiro raspou a cabeça de todo mundo. Agora o exército parece um bando de ovos cozidos com raiva. Pelo menos ninguém mais se coça na hora da marcha."], ["bruto-chiqueiro", "Meu rei, os soldados apostaram quem aguentava mais tempo no chiqueiro. O vencedor ficou lá meia hora. O perdedor ainda está lavando a roupa do vencedor. E o porco não gostou de nenhum dos dois."], ["bruto-inquietos-taverna", "Meu rei, os homens estão inquietos. Soldado parado começa a brigar com soldado. Ontem foram três narizes quebrados por causa de um jogo de dados. Uma taverna, majestade. Com cerveja ruim e música alta. Eles brigam lá dentro e voltam calmos."], ["bruto-arqueiros-gralhas", "Meu rei, os arqueiros estão errando o alvo de propósito para acertar as gralhas. Disseram que é treino. As gralhas discordam. A panela da cozinha agradece.", "arqueiro"], ["bruto-cavalo-chapeu", "Meu rei, o cavalo do capitão comeu o chapéu do capitão. Com a pena e tudo. O capitão ficou tão bravo que não falou com o cavalo o dia inteiro. O cavalo não pareceu se importar.", "cavalaria"]] },
    "bruto-cotidiano": { cooldown: 600, rank: 20, voices: [["bruto-latrina", "Majestade, a latrina do quartel transbordou de novo. O cheiro chegou até a padaria. O padeiro ameaçou fechar as portas se ninguém cavar uma vala nova. Eu sugiro que o castigo dos preguiçosos seja esse.", "quartel"], ["bruto-acougueiro", "Majestade, o açougueiro esqueceu a carne no sol de novo. Os cachorros da vila fizeram festa e as moscas fizeram ninho. Ninguém come carne hoje. Talvez amanhã também não."], ["bruto-poco-velho", "Majestade, a água do poço velho está com gosto de ferro e de coisa morta. Já mandei tampar. Quem bebeu ontem passou a noite inteira correndo para trás das casas. Não pergunte detalhes."], ["bruto-fumaca-forja", "Meu rei, a fumaça da forja está entrando em todas as casas do lado norte. As crianças tossem a noite inteira e as roupas penduradas ficam pretas. Ou mudamos a forja, ou mudamos as crianças.", "forja"], ["bruto-fosso", "Meu rei, o fosso perto do muro virou um pântano. Tem sapo, tem mosquito, tem coisa que eu não sei o nome. Os guardas da noite dizem que algo se mexe lá dentro. Eu digo que é o cheiro tentando sair.", "muro"], ["bruto-ensopado", "Majestade, o cozinheiro do quartel serviu um ensopado misterioso hoje. Ninguém sabe o que tinha dentro. O cachorro do quartel sumiu ontem. Eu não estou dizendo nada. Só estou dizendo.", "quartel"], ["bruto-ladrao-galinhas", "Majestade, pegamos um ladrão de galinhas atrás do celeiro. Ele jurou que estava só olhando. Com duas galinhas debaixo do braço. O povo quer cortar a mão dele. Eu sugiro que ele limpe a latrina por um mês. É pior."], ["bruto-mercenario", "Majestade, um mercenário bêbado tentou pegar a filha do ferreiro na rua. O ferreiro respondeu com o martelo. O mercenário vai sobreviver, mas vai comer sopa pelo resto da vida. Eu acho justo.", "off"], ["bruto-cerveja-aguada", "Majestade, a cerveja do mercado está aguada. O povo diz que o taverneiro mistura água do rio. Do mesmo rio onde os cavalos fazem o que fazem. Talvez seja hora de o rei ter a sua própria taverna.", "off"], ["bruto-botas", "Majestade, as botas dos soldados estão abrindo a boca. Tem homem marchando com pano amarrado no pé. Se o inimigo não matar, as bolhas matam. Mande buscar couro, meu rei. Muito couro.", "tropa"]] },
    "por-do-sol": { cooldown: 1200, rank: 20, off: true /* V148: o jogo não tem pôr do sol */, voices: [["por-do-sol", "O sol está se pondo atrás das colinas. É bonito, meu rei. Mesmo em tempos de guerra."]] },
    humor: { cooldown: 600, rank: 20, voices: [["humor-ovelha-ordenhar", "Majestade, um aldeão tentou ordenhar uma ovelha. A ovelha não concordou."], ["humor-padeiro-pescador", "O padeiro e o pescador estão discutindo quem alimenta mais a vila. Eu não me meto, meu rei.", "barco"],
      ["humor-festa", "Majestade, perguntaram se o rei gosta de festa. Eu disse que o rei gosta de celeiro cheio."], ["humor-carroceiro", "Um carroceiro perdeu a roda na estrada. Três aldeões pararam para ajudar. Isto aqui é uma vila de verdade, meu rei."],
      ["humor-cachorro-pao", "Meu rei, o cachorro do moleiro roubou um pão, e ninguém teve coragem de tirar dele."]] },
    "humor-quartel": { cooldown: 1200, rank: 20, voices: [["humor-ninho-quartel", "Meu rei, encontraram um ninho de passarinho no telhado do quartel. Os soldados votaram por deixar."]] },
    orgulho: { cooldown: 900, rank: 20, voices: [["orgulho-vila-bonita", "Meu rei, os aldeões estão dizendo que nunca viram a vila tão bonita!"], ["orgulho-suor", "Cada pedra desta vila tem o suor de alguém, majestade. Não deixe que esqueçam disso."],
      ["orgulho-outro-rei", "Majestade, as velhas contam que esta ilha já teve outro rei. Ninguém lembra o nome dele. Espero que lembrem o seu.", "off"]] },
    "dica-celeiro": { cooldown: 900, rank: 20, voices: [["dica-celeiro", "Conselho de velho, majestade: nunca deixe o celeiro vazio antes de subir o Centro."]] },
    "dica-batedor": { cooldown: 900, rank: 20, voices: [["dica-batedor", "Batedor que volta vivo traz mais notícia do que dez espiões mortos, meu rei."]] },
    "dica-tropas-mistas": { cooldown: 900, rank: 20, voices: [["dica-tropas-mistas", "Majestade, lanceiro segura cavalo. Arqueiro segura lanceiro. E a espada resolve o resto."]] },
    "dica-tropa-espalhada": { cooldown: 900, rank: 20, voices: [["dica-tropa-espalhada", "Meu rei, tropa espalhada é tropa perdida. Junte os homens antes de atacar."]] },
    "dica-torre-pedreira": { cooldown: 900, rank: 20, voices: [["dica-torre-pedreira", "Uma torre perto da pedreira protege quem trabalha. O povo agradece."]] }
  }
};
for (const l of Object.values(MAO_DO_REI.lines)) l.text = l.voices[0][1];
// V148: a gravação pode tocar agora? (sem fatos do jogo, só as desligadas ficam de fora)
const maoVozPode = (req, f) => !req || (req !== "off" && (!f || Boolean(f[req]))); // compatível: texto principal

// ---------- Lógica: o que está acontecendo e qual conselho cabe ----------
const kWall = b => BUILDINGS[b.kind]?.wall;
class KingsHand {
  constructor() {
    this.last = {}; this.lastAny = -Infinity; this.pending = new Map(); this.turn = {};
    this.mem = { workers: new Set(), army: new Set(), cannons: new Set(), hostileNear: 0, battleAt: -Infinity, nightSpoken: -1, idleSince: null, idleWorkersSince: null,
      mountedFight: new Map(), lonelyCannon: new Map(), deaths: [], level: null, done: new Set(), walls: new Set(), enemyWallTargets: new Set(), seenRival: false,
      battle: null, dark: null, boats: new Map(), catches: [], sheepPanic: false, resultSpoken: false, primed: false };
  }
  ready(key, t) { return t - (this.last[key] ?? -Infinity) >= MAO_DO_REI.lines[key].cooldown; }
  // escolhe a gravação (alternando quando há mais de uma)
  // V148: só entre as gravações que cabem agora (as desligadas e as fora de contexto ficam de fora)
  voice(key) {
    const l = MAO_DO_REI.lines[key], ok = l.voices.filter(x => maoVozPode(x[2], this.facts));
    const list = ok.length ? ok : l.voices, i = (this.turn[key] = ((this.turn[key] ?? -1) + 1)) % list.length;
    return { file: list[i][0], text: list[i][1] };
  }
  can(key) { const l = MAO_DO_REI.lines[key]; return Boolean(l && !l.off && l.voices.some(x => maoVozPode(x[2], this.facts))); }
  // Observa o mundo (a cada ~1 s de jogo). Devolve a fala escolhida ou null.
  observe(v, t) {
    const m = this.mem, H = [v.hall.x + 2, v.hall.y + 2], now = [], events = [];
    const d2H = (x, y) => distanceSq(x, y, ...H);
    // fim de partida
    if (v.result && !m.resultSpoken) { m.resultSpoken = true; return this.pick([/^Vit/.test(v.result) ? "vitoria" : "derrota"], t, true); }
    if (v.result) return null;
    const army = v.units.filter(u => u.team === "jogador" && !u.dead && !u.boat && !u.fantasma); // V153: fantasmas não são recrutas nem baixas
    const fighters = army.filter(u => u.type !== "bombarda" && u.type !== "catapulta");
    const hostile = v.units.filter(u => !u.dead && (u.team === "rival" || (u.team === "inimigo" && !UNIT_TYPES[u.type]?.beast)));
    const near = hostile.filter(u => d2H(u.x, u.y) < 22 ** 2).length;
    // V148: fatos do momento — a gravação só toca se o que ela conta existe no jogo
    const vivo = b => !b.dead && b.done !== false;
    this.facts = {
      quartel: v.buildings.some(b => b.kind === "quartel" && vivo(b)), tropa: fighters.length >= 3,
      forja: v.buildings.some(b => b.kind === "fundicao" && vivo(b)), muro: v.buildings.some(b => kWall(b) && vivo(b)),
      cavalaria: fighters.some(u => UNIT_TYPES[u.type]?.mounted || u.type === "cavaleiro" || u.type === "batedor"),
      arqueiro: fighters.some(u => u.type === "arqueiro"), barco: (v.boats || []).length > 0
    };
    // ---- invasão e batalha
    if (near >= 4 && m.hostileNear < 4) now.push("invasao");
    if (near >= 2) {
      m.battleAt = t; if (!m.battle) m.battle = { start: t, deaths: 0, quiet: null, ours: 0 }; m.battle.quiet = null;
      // V148: quantos soldados nossos estavam na luta (perto da vila) — sem eles não há "voltaram do front"
      m.battle.ours = Math.max(m.battle.ours, fighters.filter(u => d2H(u.x, u.y) < 26 ** 2).length);
    }
    else if (m.battle) { m.battle.quiet ??= t; if (t - m.battle.quiet >= 20) { if (m.battle.deaths >= 2 && v.hall.hp > 0) events.push("vitoria-cara"); if (v.hall.hp > 0 && m.battle.ours >= 2) events.push("pos-batalha"); m.battle = null; } }
    m.hostileNear = near;
    // ---- mortes (aldeões e soldados)
    const nowWorkers = new Set(v.workers), nowArmy = new Set(army);
    const died = [...m.workers].filter(w => !nowWorkers.has(w) && (w.dead || w.hp <= 0)).length + [...m.army].filter(u => !nowArmy.has(u) && (u.dead || u.hp <= 0)).length;
    const workerDied = [...m.workers].some(w => !nowWorkers.has(w) && (w.dead || w.hp <= 0));
    m.workers = nowWorkers; m.army = nowArmy;
    if (died) {
      m.battleAt = t; for (let i = 0; i < died; i++) m.deaths.push(t); if (m.battle) m.battle.deaths += died;
      if (workerDied && fighters.length < 6 && (v.stock?.ouro || 0) >= 40) events.push("arqueiro-barato");
    }
    m.deaths = m.deaths.filter(x => t - x <= 60);
    if (m.deaths.length >= 4) events.push("muitas-baixas");
    // ---- recrutas: saíram 3+ soldados novos do quartel
    if (m.armySize === undefined) m.armySize = fighters.length;
    if (fighters.length >= m.armySize + 3) { events.push("recrutas"); m.armySize = fighters.length; }
    else if (fighters.length < m.armySize) m.armySize = fighters.length;
    // ---- canhão novo
    for (const u of army) if (u.type === "bombarda" && !m.cannons.has(u)) { m.cannons.add(u); if (t > 1) now.push("canhao-pronto"); }
    for (const c of m.cannons) if (c.dead || !nowArmy.has(c)) m.cannons.delete(c);
    // ---- muros: o nosso aberto pelo inimigo; o deles aberto por nós
    const ownWalls = new Set(v.buildings.filter(b => kWall(b) && b.done));
    for (const b of m.walls) if (!ownWalls.has(b) && (b.dead || b.hp <= 0) && m.battleAt >= t - 30) now.push("muro-aberto");
    m.walls = ownWalls;
    for (const b of m.enemyWallTargets) if (b.dead || b.hp <= 0) events.push("muro-deles-aberto");
    m.enemyWallTargets = new Set(army.map(u => u.target).filter(b => b && kWall(b) && b.team === "rival" && !b.dead && b.hp > 0));
    // ---- obras concluídas e Centro novo
    if (m.level === null) m.level = v.hall.level;
    if (v.hall.level > m.level) events.push("centro-cresceu");
    m.level = v.hall.level;
    let wallsDone = false;
    for (const b of v.buildings) if (b.done && !b.dead && !m.done.has(b)) {
      m.done.add(b);
      if (!m.primed) continue; // o que já existia quando o conselheiro começou não conta
      if (b.kind === "quartel") events.push("quartel-pronto");
      else if (b.kind === "torre") events.push("torre-pronta");
      else if (kWall(b)) wallsDone = true;
    }
    // V91: torre — quando um quartel novo sai do papel (obra começada) e ainda não há torre
    const barracks = v.buildings.filter(b => b.kind === "quartel" && !b.dead);
    if (m.barracks && barracks.some(b => !m.barracks.has(b)) && !v.buildings.some(b => b.kind === "torre" && !b.dead)) events.push("torre-apos-quartel");
    m.barracks = new Set(barracks);
    m.primed = true;
    if (wallsDone && !v.buildings.some(b => kWall(b) && !b.done && !b.dead)) events.push("muro-pronto");
    // ---- recursos e trabalho (eventos que vêm do motor)
    for (const e of v._kingsEvents?.splice(0) || []) events.push(e);
    // ---- o Rival por perto
    const rv = v.rival;
    if (rv && !m.seenRival) {
      const close = (rv.workers || []).some(w => d2H(w.x, w.y) < 45 ** 2) || (rv.buildings || []).some(b => d2H(b.x, b.y) < 45 ** 2);
      if (close || t >= 120) { m.seenRival = true; events.push("fumaca-rival"); }
    }
    if (rv && (rv.workers || []).some(w => w.target?.type === "madeira" && w.state === "coletando" && d2H(w.x, w.y) < 20 ** 2)) now.push("rival-mata");
    const rh = rv?.hall;
    if (rh && !rh.dead && rh.hp > 0) {
      const C = [rh.x + 2, rh.y + 2];
      const guards = hostile.some(u => u.team === "rival" && distanceSq(u.x, u.y, ...C) < 15 ** 2);
      if (!guards && fighters.filter(u => distanceSq(u.x, u.y, ...C) < 25 ** 2).length >= 3) now.push("ataque-final");
    }
    // ---- barcos de pesca voltando cheios (2 entregas em 2 min)
    for (const b of v.boats || []) { const c = m.boats.get(b) || 0; if (c > 0 && b.cargo === 0) m.catches.push(t); m.boats.set(b, b.cargo || 0); }
    m.catches = m.catches.filter(x => t - x <= 120);
    if (m.catches.length >= 2) { events.push("barcos-cheios"); m.catches = []; }
    // ---- ovelha fugindo perto da vila, em tempo de paz
    const panic = (v.sheep || []).some(s => s.state === "fugindo" && d2H(s.x, s.y) < 16 ** 2);
    if (panic && !m.sheepPanic && near === 0 && t - m.battleAt > 120) events.push("ovelha-fugiu");
    m.sheepPanic = panic;
    // ---- dia e noite
    if (typeof daylightState === "function") {
      const d = daylightState(t), dark = d.darkness;
      if (m.dark !== null) {
        // a noite vira e desvira aos poucos: guarda "é noite" até o sol nascer de vez
        if (dark >= .5 && !m.night) { m.night = true; if (t - m.battleAt >= 360) events.push("noite-calma"); }
        if (m.night && dark < .1) { m.night = false; events.push("amanhecer"); }
      } else m.night = dark >= .5;
      if (dark > .5 && d.day !== m.nightSpoken && t - m.battleAt < 360 && t - m.battleAt > 20) events.push("noite-vigilia");
      m.dark = dark;
    }
    if (v.weather?.raining) events.push("chuva"); // pronto para quando houver chuva no jogo
    // ---- acontecimentos esperam na fila
    for (const k of events) if (!this.pending.has(k)) this.pending.set(k, t + MAO_DO_REI.queue);
    for (const [k, until] of this.pending) if (t > until) this.pending.delete(k);
    // ---- V91: abertura — boas-vindas logo no início; a escolha do começo depois dos 10 s
    // (assim que a primeira termina); a fala da comida (arbustos e ovelhas) em seguida,
    // só se ainda não há gente colhendo/abatendo. Enquanto isso, só urgências falam.
    const I = m.intro || (m.intro = { stage: t > 30 || MAO_DO_REI.intro === false ? 3 : 0, next: 1 });
    if (I.stage < 3) {
      const L = MAO_DO_REI.lines, urgent = this.pick(now.filter(k => L[k].priority), t);
      if (urgent) { I.next = Math.max(I.next, t + 25); return urgent; }
      if (t > 240) I.stage = 3;
      else if (t >= I.next && !this.busy?.()) {
        let key = I.stage === 0 ? "boas-vindas" : I.stage === 1 ? "inicio-escolha" : null;
        if (I.stage === 2) {
          const food = v.workers.filter(w => w.task === "abater" || (w.task === "coletar" && w.target?.type === "comida")).length;
          if (food < 2) key = "comida-arbustos-ovelhas";
        }
        I.stage++;
        if (key) {
          I.next = Math.max(t + L[key].dur + (I.stage === 1 ? 1 : 8), I.stage === 1 ? 10 : 0);
          this.last[key] = t; this.lastAny = t; this.idleNext = t + L[key].dur + MAO_DO_REI.idleMin;
          return key;
        }
      }
      return null;
    }
    if (t < MAO_DO_REI.warmup) return this.pick(now.filter(k => MAO_DO_REI.lines[k].priority), t);
    // ---- situações que valem enquanto durarem
    const hasBarracks = v.buildings.some(b => b.kind === "quartel" && b.done && !b.dead);
    if (!hasBarracks && (t >= 480 || hostile.some(u => d2H(u.x, u.y) < 34 ** 2))) now.push("sem-quartel");
    if (v.workers.length >= 12 && fighters.length < 4) now.push("saqueadores");
    const walls = v.buildings.filter(b => kWall(b) && !b.dead).length;
    if (walls >= 6 && fighters.length < Math.min(6, v.workers.length / 4)) now.push("muros-soldados");
    const busy = fighters.some(u => u.target || u.order || u.route?.length || u.goal);
    if (fighters.length >= 4 && !busy) { m.idleSince ??= t; if (t - m.idleSince >= 240) now.push("tropa-parada"); } else m.idleSince = null;
    for (const u of fighters) {
      if (!(UNIT_TYPES[u.type]?.mounted || u.type === "cavaleiro" || u.type === "batedor")) continue;
      if (u.target && v.isAlive?.(u.target)) { if (!m.mountedFight.has(u)) m.mountedFight.set(u, t); if (t - m.mountedFight.get(u) >= 25) now.push("cavalaria"); }
      else m.mountedFight.delete(u);
    }
    for (const c of m.cannons) {
      const alone = d2H(c.x, c.y) > 12 ** 2 && !fighters.some(u => distanceSq(u.x, u.y, c.x, c.y) < 5 ** 2);
      if (alone) { if (!m.lonelyCannon.has(c)) m.lonelyCannon.set(c, t); if (t - m.lonelyCannon.get(c) >= 8) now.push("canhao-desprotegido"); }
      else m.lonelyCannon.delete(c);
    }
    if (fighters.length >= 4 && fighters.every(u => d2H(u.x, u.y) > 28 ** 2)) now.push("tropa-longe");
    // recursos: só depois de 3 min, e "baixo" é pouco para o tamanho da vila
    const st = v.stock || {}, pop = v.workers.length;
    if (t >= 180) {
      if ((st.comida ?? 999) < 40 + pop * 2 && pop >= 4) now.push("comida-baixa");
      if ((st.madeira ?? 999) < 40) now.push("madeira-baixa");
      if (t >= 600 && (st.pedra ?? 999) < 25) now.push("pedra-baixa");
      if (t >= 600 && (st.ouro ?? 999) < 25) now.push("ouro-baixo");
    }
    // V91: um em cada material (madeira, pedra, ouro) — depois do primeiro posto pronto
    if (t >= 60 && t < 1500 && v.buildings.some(b => BUILDINGS[b.kind]?.post && b.done && !b.dead)) {
      const on = ty => v.workers.some(w => w.task === "coletar" && w.target?.type === ty);
      if (!on("madeira") || !on("pedra") || !on("ouro")) now.push("dica-um-de-cada");
    }
    // V91: coletando longe com recurso perto do depósito (posto ou Centro)
    if (t >= 240 && (m.farCheck = (m.farCheck || 0) + 1) % 5 === 0) {
      let far = 0;
      for (const w of v.workers) {
        if (w.task !== "coletar" || !w.target?.type || w.carrying) continue;
        const p = w.post && !w.post.dead && v.buildings.includes(w.post) ? [w.post.x + 1, w.post.y + 1] : H;
        if (distanceSq(w.target.x, w.target.y, ...p) < 16 ** 2) continue;
        if (v.nearestResource(w.target.type, ...p, 10)) far++;
        if (far >= 2) { now.push("coleta-longe"); break; }
      }
    }
    const idleW = v.workers.filter(w => w.state === "ocioso").length;
    if (idleW >= 2) { m.idleWorkersSince ??= t; if (t - m.idleWorkersSince >= 45) now.push("aldeoes-ociosos"); } else m.idleWorkersSince = null;
    if (typeof v.popCap === "number" && v.population >= v.popCap && v.popCap < (typeof POP_MAX !== "undefined" ? POP_MAX : 200)) now.push("casas-cheias");
    const chosen = this.pick([...now, ...this.pending.keys()], t);
    if (chosen) return chosen;
    // ---- nada aconteceu há um tempo: fala espontânea
    if (MAO_DO_REI.spontaneous === false) return null;
    this.idleNext ??= t + 60 + this.rand() * 30; // V148: a primeira depois de 1 min a 1 min e meio
    if (t < this.idleNext || t - this.lastAny < MAO_DO_REI.idleMin) return null;
    const night = typeof daylightState === "function" && daylightState(t).darkness > .5, peace = near === 0 && t - m.battleAt > 90;
    const cav = fighters.some(u => UNIT_TYPES[u.type]?.mounted || u.type === "cavaleiro" || u.type === "batedor");
    const phase = t % (24 * 60);
    let spread = false;
    if (fighters.length >= 4) { const cx = fighters.reduce((a, u) => a + u.x, 0) / fighters.length, cy = fighters.reduce((a, u) => a + u.y, 0) / fighters.length; spread = fighters.some(u => distanceSq(u.x, u.y, cx, cy) > 10 ** 2); }
    const pool = [
      [peace && !night, "cotidiano-dia"], [peace && night, "cotidiano-noite"],
      // V148: saíram daqui as falas que contam algo que não aconteceu (ovelha fugiu, aldeão
      // morto, tropa longe, canhão sozinho, muros...): elas só tocam quando a coisa acontece.
      [t >= 300 && !hasBarracks, "sem-quartel"],
      [(st.comida ?? 999) < 70 && pop >= 4, "comida-baixa"], [(st.madeira ?? 999) < 60, "madeira-baixa"],
      [t >= 300 && (st.ouro ?? 999) < 40, "ouro-baixo"],
      // V87: cotidiano por hora do dia, humor, orgulho e dicas que cabem agora
      [peace && !night && phase >= 480 && phase < 640, "cotidiano-tarde"],
      [phase >= 630 && phase < 700, "por-do-sol"],
      [peace && !night, "humor"], [peace && !night && hasBarracks, "humor-quartel"],
      [peace && (v.workers.length >= 15 || v.hall.level >= 2), "orgulho"],
      [peace && v.hall.level < 4 && (st.comida ?? 999) < 500, "dica-celeiro"],
      [hasBarracks && !fighters.some(u => u.type === "batedor"), "dica-batedor"],
      [fighters.length >= 4 && new Set(fighters.map(u => u.type)).size === 1, "dica-tropas-mistas"],
      [spread, "dica-tropa-espalhada"],
      // V88: brutas — tropa parada em paz e o cotidiano sujo da vila
      [peace && fighters.length >= 3 && !fighters.some(u => u.target || u.order || u.route?.length || u.goal), "tropa-ociosa"],
      [peace, "bruto-cotidiano"],
      [!v.buildings.some(b => b.kind === "torre" && b.done && !b.dead) && v.workers.filter(w => w.target?.type === "pedra").length >= 2, "dica-torre-pedreira"]
    ].filter(([ok, k]) => ok && this.can(k) && this.ready(k, t)).map(([, k]) => k);
    this.idleNext = t + this.idleGap();
    if (!pool.length) return null;
    const key = pool[Math.floor(this.rand() * pool.length)];
    this.last[key] = t; this.lastAny = t;
    return key;
  }
  idleGap() { return MAO_DO_REI.idleMin + this.rand() * (MAO_DO_REI.idleMax - MAO_DO_REI.idleMin); }
  rand() { return typeof this.random === "function" ? this.random() : (typeof sorteioDaTela === "function" ? sorteioDaTela() : Math.random()); } // V182: conselho é coisa de tela
  pick(candidates, t, force = false) {
    const L = MAO_DO_REI.lines;
    const ok = [...new Set(candidates)].filter(k => this.can(k) && (force || this.ready(k, t))).sort((a, b) => L[a].rank - L[b].rank);
    const urgent = ok.find(k => L[k].priority);
    const key = urgent || (t - this.lastAny >= MAO_DO_REI.gap ? ok[0] : null);
    if (!key) return null;
    this.last[key] = t; this.lastAny = t; this.pending.delete(key);
    if (key === "noite-vigilia" && typeof daylightState === "function") this.mem.nightSpoken = daylightState(t).day;
    return key;
  }
}

// ---------- Reprodução: voz, legenda e ajuste do som ----------
const KingsVoice = (() => {
  const KEY = "aldeia-mao-do-rei";
  const settings = { on: true, volume: .9 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* sem armazenamento */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignora */ } };
  const CSS = "#mao-do-rei{position:fixed;left:50%;bottom:calc(86px + env(safe-area-inset-bottom));transform:translate(-50%,12px);max-width:min(560px,calc(100vw - 32px));background:#1d1410ee;border:1px solid #c9a45c;border-radius:8px;padding:8px 12px;color:#f3e6c4;font:500 14px/1.35 'Alegreya Sans',system-ui,sans-serif;box-shadow:0 6px 18px #0008;opacity:0;pointer-events:none;transition:opacity .35s,transform .35s;z-index:23}#mao-do-rei.on{opacity:1;transform:translate(-50%,0)}#snd-rei-test{margin-left:auto;min-height:30px;padding:2px 12px;background:#3a2a1e;border:1px solid #c9a45c;border-radius:4px;color:#f3e6c4;font:inherit;cursor:pointer}#snd-rei-test:active{transform:translateY(1px)}#mao-do-rei b{display:block;color:#e7c46e;font-size:12px;letter-spacing:.06em;text-transform:uppercase;margin-bottom:2px}";
  const buffers = new Map(); let current = null, box = null, hideTimer = null, pedido = 0;
  const file = key => { const id = "file:sons/mao-do-rei/" + key + ".ogg"; try { return typeof ResourceCatalog !== "undefined" ? ResourceCatalog.path(id) : "sons/mao-do-rei/" + key + ".ogg"; } catch (e) { return "sons/mao-do-rei/" + key + ".ogg"; } };
  function load(ctx, key) {
    if (!buffers.has(key)) buffers.set(key, fetch(file(key)).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).catch(() => null));
    return buffers.get(key);
  }
  let styled = false;
  function style() {
    if (styled || typeof document === "undefined" || !document.head?.appendChild) return; styled = true;
    try { const css = document.createElement("style"); css.textContent = CSS; document.head.appendChild(css); } catch (e) { /* sem página: só lógica */ }
  }
  function caption(text, seconds, top = false) {
    if (typeof document === "undefined" || !document.body?.appendChild) return;
    if (typeof AJUSTES !== "undefined" && !AJUSTES.legendas && AJUSTES.dublagem) return;   // V171: legendas desligadas (com dublagem ligada)
    style();
    if (!box) {
      box = document.createElement("div"); box.id = "mao-do-rei"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite");
      box.innerHTML = '<b>Mão do Rei</b><span></span>';
      document.body.appendChild(box);
    }
    box.querySelector("span").textContent = text; box.classList.add("on");
    box.style.zIndex = top ? "1001" : ""; // vitória/derrota: acima da tela de resultado
    clearTimeout(hideTimer); hideTimer = setTimeout(() => box.classList.remove("on"), Math.max(4, seconds + .8) * 1000);
  }
  function duck(on) {
    const s = typeof sound !== "undefined" ? sound : null; if (!s?.ctx || !s.bus) return;
    const t = s.ctx.currentTime, k = on ? .35 : 1;
    s.bus.sfx.gain.setTargetAtTime(s.settings.sfx * k, t, .15); s.bus.amb.gain.setTargetAtTime(s.settings.amb * k, t, .3);
  }
  function stop() { pedido++; if (current) { try { current.src.onended = null; current.src.stop(); } catch (e) { /* já parou */ } current = null; duck(false); } }
  async function say(key, chosen) {
    const bloqueado = () => Boolean((typeof village !== "undefined" && village.jornada?.dialogo) || (typeof JornadaVoice !== "undefined" && JornadaVoice.speaking));
    if (bloqueado()) return false;
    const ticket = pedido;
    const base = MAO_DO_REI.lines[key]; if (!base || !settings.on) return false;
    const pickV = chosen || { file: base.voices[0][0], text: base.voices[0][1] };
    const line = { text: pickV.text, priority: base.priority }; key = pickV.file;
    const s = typeof sound !== "undefined" ? sound : null;
    if (!s?.ctx || s.settings.muted || (typeof AJUSTES !== "undefined" && !AJUSTES.dublagem)) { caption(line.text, line.text.length / 14); return true; } // sem áudio liberado (ou dublagem desligada): só a legenda
    if (current && !line.priority) return false;
    const buffer = await load(s.ctx, key);
    if (ticket !== pedido || bloqueado()) return false;
    if (!buffer) { caption(line.text, line.text.length / 14); return true; }
    stop();
    const src = s.ctx.createBufferSource(), gain = s.ctx.createGain();
    src.buffer = buffer; gain.gain.value = settings.volume; src.connect(gain); gain.connect(s.master);
    current = { src, key }; duck(true);
    src.onended = () => { if (current?.src === src) { current = null; duck(false); } };
    src.start(); caption(line.text, buffer.duration, key === "vitoria" || key === "derrota");
    return true;
  }
  // painel de som: liga/desliga e volume da voz
  function bindPanel() {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    style();
    const on = document.getElementById("snd-rei"), vol = document.getElementById("snd-rei-vol"), val = document.getElementById("snd-rei-vol-val");
    if (!on || !vol) return;
    on.checked = settings.on; vol.value = Math.round(settings.volume * 100); if (val) val.textContent = vol.value + "%";
    on.addEventListener("change", () => { settings.on = on.checked; save(); if (!on.checked) stop(); });
    vol.addEventListener("input", () => { settings.volume = vol.value / 100; if (typeof JornadaVoice !== "undefined") JornadaVoice.atualizarVolume(); if (val) val.textContent = vol.value + "%"; save(); if (current) { /* volume novo vale da próxima fala */ } });
    const test = document.getElementById("snd-rei-test");
    if (test) test.addEventListener("click", () => { const keys = Object.keys(MAO_DO_REI.lines).filter(k => !MAO_DO_REI.lines[k].off), k = keys[Math.floor(Math.random() * keys.length)], vs = MAO_DO_REI.lines[k].voices.filter(x => x[2] !== "off"), v = vs[Math.floor(Math.random() * vs.length)]; say(k, { file: v[0], text: v[1] }); });
  }
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindPanel); else bindPanel(); }
  return { say, stop, settings, get speaking() { return current?.key || null; } };
})();

// ---------- Ligação com o jogo ----------
(() => {
  const P = Village.prototype;
  // V185: o conselho da Mão do Rei para uma vila (a de cá pelo passo do jogo; no PvP, a do jogador 2 pela tela dele)
  function conselhos(dt) {
    const hand = this.kingsHand || (this.kingsHand = new KingsHand());
    if (!hand.busy && this === (typeof village !== "undefined" ? village : null)) hand.busy = () => Boolean(KingsVoice.speaking);
    hand.acc = (hand.acc || 0) + dt;
    if (hand.acc >= 1) {
      hand.acc = 0;
      try { const key = hand.observe(this, this.time); if (key) { this.kingsAdvice = key; const voice = hand.voice(key); this.kingsVoice = voice.file; if (this === (typeof village !== "undefined" ? village : null)) KingsVoice.say(key, voice); } }
      catch (e) { /* conselho nunca interrompe o jogo */ }
    }
  }
  globalThis.MaoDoReiConselhos = (v, dt) => conselhos.call(v, dt);
  Ganchos.camada(Village.prototype, "update", "mao-do-rei:conselhos", update => function (dt) {
    const out = update.call(this, dt);
    if (this.world || this.team === "rival") return out; // só a vila do jogador
    conselhos.call(this, dt);
    return out;
  });
  // jazida cheia: o motor avisa quando recusa a ordem por falta de vaga
  const gather = P.gather;
  P.gather = function (w, node) {
    const ok = gather.call(this, w, node);
    if (!ok && !this.world && this.team !== "rival" && /cheia/.test(this.gatherProblem || "")) (this._kingsEvents || (this._kingsEvents = [])).push("jazida-cheia");
    return ok;
  };
})();

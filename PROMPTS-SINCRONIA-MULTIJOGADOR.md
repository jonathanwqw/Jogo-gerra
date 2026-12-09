# Prompts para diagnosticar e corrigir a sincronização multiplayer

## Resultado da verificação inicial

A versão corrigida é V191. O servidor agora confirma se o socket está realmente aberto e, ao recusar uma versão antiga durante o retorno, limpa a presença anterior e avisa os dois jogadores. O ecrã diferencia adversário desligado, estado ainda não recebido, sincronização em curso e versão incompatível. A barreira que exige hashes iguais continua ativa.

Na verificação inicial, os testes de lockstep e WebSocket passaram e uma sala nova chegou ao turno 0 com dois clientes. A análise do novo sintoma encontrou duas causas que podem produzir estados contraditórios: o servidor tratava qualquer referência a um socket como ligado, mesmo fechado; e uma rejeição de versão no retorno não atualizava a presença mostrada ao outro jogador.

## Prompt principal — auditar e corrigir sem permitir partidas divergentes

```text
Analisa este repositório do jogo e corrige a falha em que a partida online fica presa no ecrã de carregamento/sincronização e não começa.

Contexto do projeto:
- O cliente usa lockstep determinístico. O código de simulação está em lockstep.js.
- A ligação e o alinhamento do cliente estão em rede.js.
- A interface de carregamento e a progressão dos turnos estão em multijogador.js.
- O servidor de salas, o histórico, os hashes e a barreira de alinhamento estão em servidor/servidor.js.
- index-dev.html é a origem dos módulos; aldeia.js é gerado. Usa ferramentas/montar-pacote.cjs para regenerar o pacote e os hashes.
- O servidor compara a versão em salvar.js com a versão enviada pelo cliente.

Não removas nem contornes a barreira que exige os dois clientes sincronizados. Nunca deixes começar uma partida quando os hashes são diferentes ou quando falta um turno. Preserva as regras do jogo e o comportamento determinístico.

Segue este processo:
1. Desenha e regista o fluxo real: ambos ficam prontos → servidor envia `comecar` → clientes carregam a URL com semente/sala/chave → enviam `voltar` → servidor envia `retomar` e `alinhar` → clientes alcançam exatamente o passo pedido → enviam `alinhado` com hash → servidor envia `seguir` → começa o turno 0.
2. Acrescenta logs de diagnóstico temporários ou controlados por uma flag. Em cada lado, regista o estado da sala, versão cliente/servidor, eventos WebSocket recebidos, `turnoRecebido`, `alinharAte`, `Lockstep.numeroPasso`, hash enviado/recebido, reconexões e motivo de bloqueio. Não registes chaves de sala nem dados pessoais.
3. Verifica especificamente: versão divergente e cache/service worker antigo; erro de JavaScript antes de `Rede.conectar`/`r.jogar`; WebSocket que não abre ou fecha; eventos `retomar`, `alinhar` ou `seguir` ausentes/duplicados; histórico com buracos; `desde` incorreto; cliente que ultrapassa o passo de alinhamento; hash diferente; ordem dos eventos durante reconexão; duas abas a usar a mesma chave; configuração de proxy/Render para WebSocket `/ws`.
4. Corrige o tratamento de versão em `rede.js`: se a atualização automática já foi tentada e o cliente continua incompatível, apresenta um estado de erro explícito, informa que é preciso atualizar/recarregar o jogo e permite voltar ao menu. Não deixes o jogador num carregamento infinito nem entres num ciclo de reload.
5. Adiciona timeout e recuperação limitada para a barreira de alinhamento. O timeout deve identificar qual cliente não respondeu e tentar uma recuperação segura, se aplicável. Se não for possível confirmar hashes iguais, encerra a tentativa com mensagem clara. Nunca envia `seguir` por timeout.
6. Garante que falhas de rede e de protocolo resultam em estado visível no ecrã, com opção de voltar ao menu. Evita erros silenciosos em `versao`, `erro`, `fechada` e respostas inválidas.
7. Cria testes de regressão para: arranque novo com dois jogadores; versão incompatível; atualização repetida sem laço; cliente que não envia `alinhado`; hash divergente; turno em falta; reconexão durante o carregamento; mensagem `seguir` inválida; e confirmação correta que inicia o turno 0.
8. Executa `npm ci` em `servidor/`, depois `node --test testes/correcao-1-2.cjs testes/correcao-3-4.cjs testes/correcao-5-6.cjs`. Inclui também um teste com dois WebSockets reais, não apenas mocks.
9. Depois das alterações, regenera o bundle e o manifesto usando `node ferramentas/montar-pacote.cjs`. Confirma que aldeia.js, salvar.js, resource-manifest.json, resource-catalog.js e o servidor entregam a mesma versão e os mesmos módulos.
10. No fim, apresenta: causa raiz comprovada, ficheiros alterados, testes executados e passos para publicar/limpar cache. Se a causa depender de logs do ambiente publicado, não inventes uma causa: deixa os logs mínimos necessários para a identificar.

Antes de editar, mostra a sequência atual e aponta a hipótese mais provável. Faz alterações pequenas e testáveis; não refatores módulos fora do fluxo de sincronização.
```

## Prompt de captura do erro no ambiente publicado

```text
Investiga por que esta partida online não sai do ecrã “A sincronizar/Carregando”. Não alteres ainda as regras do jogo. Instrumenta temporariamente o cliente e o servidor para mostrar, sem expor a chave da sala:
- versão do cliente e versão do servidor;
- estado do WebSocket e URL/path usados;
- último evento recebido e hora;
- número do turno contínuo recebido e número do passo local;
- valor de `alinharAte`, se existe;
- hash local enviado e resposta do servidor;
- último erro JavaScript e motivo de reconexão.

Inclui um botão/ação para exportar o diagnóstico em texto. Mantém a barreira de sincronização ativa. Depois diz exatamente quais linhas do console do navegador e do log do servidor devo enviar para encontrares a causa.
```

## Prompt para testar a versão e o cache antigo

```text
Audita o fluxo de atualização de versão multiplayer. Confirma como o servidor obtém a versão em salvar.js, como o cliente envia VERSAO_JOGO, o que acontece quando as versões divergem e se o service worker pode continuar a servir um aldeia.js antigo.

Corrige `rede.js` para não deixar uma sessão presa quando já tentou atualizar e continua incompatível. Mostra uma mensagem com a versão esperada e a versão carregada, oferece voltar ao menu e não faz reload infinito. Cria testes para cliente atualizado, cliente desatualizado, segunda resposta `versao` depois do reload e cache antigo. Regenera aldeia.js e os hashes com o script oficial do projeto e confirma que a versão do bundle e a do servidor coincidem.
```

## Prompt para validar uma publicação antes de testar com jogadores

```text
Prepara um teste de aceitação da sincronização deste jogo em ambiente de produção/staging, sem alterar o código do jogo.

Usa duas sessões isoladas de navegador e o servidor publicado. Regista o caminho completo desde “Estou pronto” até ao primeiro turno. Confirma que:
1. os dois clientes carregam a mesma versão e semente;
2. ambos enviam `voltar` e recebem `retomar`/`alinhar`;
3. ambos chegam ao mesmo passo e enviam o mesmo hash;
4. o servidor envia `seguir` com `conferido: true` para ambos;
5. ambos recebem o turno 0 e o jogo avança;
6. o caso de cliente desconectado, versão incompatível ou hash diferente não inicia uma partida incorreta e mostra uma mensagem clara.

Se falhar, guarda os logs por cliente e servidor com timestamps, removendo chaves de sala. Não declares a publicação aprovada apenas porque a sala foi criada; o critério é observar o turno 0 nos dois clientes.
```

## Mensagens úteis para interpretar o bloqueio

- **Versão diferente:** cliente e servidor não estão a executar o mesmo pacote; verifica cache, publicação e bundle regenerado.
- **WebSocket fechado ou a reconectar:** verifica `/ws`, HTTPS/WSS, proxy e disponibilidade do servidor.
- **`turnoRecebido` inferior ao pedido:** o histórico ainda não chegou ou existe um buraco; verifica `turnos`/`faltantes` e o índice `desde`.
- **Passo local diferente de `(alinharAte + 1) × 2`:** verifica avanço durante o alinhamento, mensagens repetidas e estado restaurado.
- **Hashes diferentes:** compara a semente, a versão, as ordens e o estado determinístico; não desativa a conferência.
- **Não aparece nenhum evento depois de abrir a sala:** procura primeiro erros JavaScript no arranque e falhas na ligação do cliente à sala.

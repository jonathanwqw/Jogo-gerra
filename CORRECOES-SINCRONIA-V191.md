# Correções de sincronização — V191

A divergência de estados era possível por duas falhas no servidor. O resumo da sala tratava qualquer referência a um WebSocket como uma ligação activa, mesmo quando o socket já estava fechado. Além disso, ao recusar uma versão antiga no retorno à partida, o servidor respondia apenas ao cliente que regressava e não actualizava a presença vista pelo adversário.

O servidor agora confirma `readyState === OPEN` antes de anunciar um jogador como ligado. Numa partida em curso, se o retorno trouxer uma versão incompatível, limpa a ligação anterior, marca o jogador com versão incompatível e avisa o outro cliente; o cliente recusado recebe a versão esperada. Ao retomar com a versão correcta, o marcador é removido.

O ecrã de espera diferencia adversário desligado, estado ainda não recebido, jogador ligado mas ainda a sincronizar, sincronizado e versão incompatível. A barreira de alinhamento por hashes iguais continua obrigatória; nenhum destes estados liberta a partida.

A versão do jogo passa para V191. O formato dos saves permanece V187. O bundle, o HTML e o catálogo devem ser regenerados juntos antes de publicar. Os dois jogadores devem receber o pacote completo V191 e recarregar o jogo para evitar misturar versões.

## Validação

Executado `node --test testes/correcao-1-2.cjs testes/correcao-3-4.cjs testes/correcao-5-6.cjs`: 43 testes passaram, sem falhas nem testes ignorados. Incluem arranque com hashes iguais, socket fechado, pausa de turno, recusa de versão notificada aos dois clientes, reconexão e testes WebSocket reais.

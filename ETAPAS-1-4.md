# Aldeia CC V187 — etapas 1 a 4 concluídas

Este checkpoint acumula as correções 1, 2, 3 e 4 sobre o ZIP original aldeia-v187-completo.zip. O conteúdo do jogo e a versão dos saves permanecem os mesmos. ZIP completo somente depois da etapa 7, conforme combinado.

## Etapas 1 e 2 mantidas

Iniciador local independente da pasta de testes; validação de dono e de argumentos das ordens do PvP; custos oficiais de treino e evolução do curral; comandos antigos desativados somente na rede. Os financiamentos internos da IA continuam disponíveis no solo.

## Etapa 3 — continuidade condicionada à sincronização

- O servidor deixa de enviar seguir com conferido:false. Só libera quando os dois hashes do ponto pedido são iguais.
- Uma divergência periódica pausa a emissão de turnos e solicita conferência no último turno enviado.
- O jogador 2 pode reconstruir a partida pelo histórico até duas vezes. Se a diferença persistir, ambos recebem uma mensagem de encerramento por dessincronia; nenhuma vitória é atribuída por esse erro.
- Uma recuperação bem-sucedida zera as tentativas. Uma sala encerrada não pode ser retomada nem voltar a produzir turnos.
- O cliente também recusa seguir sem confirmação, interrompe o avanço direto da simulação e deixa de enviar ordens. A tela explica o encerramento e oferece Voltar ao menu.
- Histórico e objetos não são apagados para tentar corrigir a partida.

## Etapa 4 — resumo determinístico mais completo

O esquema ls2 inclui semente, estado interno do sorteio e passo da simulação; estoques e filas; alvos, ordens, rotas, recargas e tempo de ataque; estado de aldeões, prédios, grupos e rondas; cada recurso do terreno, com posição, tipo e quantidade; ingredientes restantes; barcos, cardumes, trabalhos de navegação, projéteis e efeitos de poções.

Referências entre entidades são identificadas por lado e posição nas listas. A codificação trata ciclos, Map, Set e valores numéricos especiais. A ordem relevante da simulação é preservada; chaves de objetos são ordenadas. São usados dois acumuladores de 32 bits, com identificador explícito do esquema. Isso é uma verificação de consistência, não uma assinatura criptográfica nem uma solução completa contra trapaças.

Câmera, seleção, caches de desenho, sons locais, partículas e fila de comemorações não entram na comparação. Estoques vazios criados ao abrir painéis são normalizados para não gerar falsas diferenças. O campo anim das tropas entra porque também controla o instante em que o dano é aplicado.

A conferência periódica continua a cada 40 passos (2 segundos de simulação); não é executada a cada quadro. Uma medição local com 864 recursos, 9 tropas e 6 aldeões ficou em aproximadamente 1,7 ms por hash na mediana. É uma medição deste ambiente, não uma estimativa para o tablet nem garantia de FPS. A implementação inicial desta etapa foi otimizada para evitar consultas repetidas às funções globais e alocações desnecessárias por recurso.

## Validação

20 testes passaram, sem testes ignorados: 9 das etapas 1/2 e 11 novos das etapas 3/4.

- Negação de continuidade sem conferência, encerramento após duas reconstruções, reconexão de sala encerrada, conferência em passo incorreto, recuperação bem-sucedida e pausa após divergência periódica.
- Duas conexões WebSocket reais testaram as reconstruções e o encerramento recebido pelos dois lados.
- Mudanças isoladas no sorteio, alvo, rota, recarga, temporização do ataque, árvore individual, estoque rival, fila de treino, projétil, poção e navegação alteraram o hash.
- Diferenças apenas de câmera, aparência, som, cache ou comemoração não alteraram o hash.
- Dois mundos do motor real, com economia, vilas e navegação, mantiveram hashes iguais por 120 passos com estados de tela distintos.
- Sintaxe conferida em 146 arquivos JavaScript/CommonJS; manifesto e catálogo atualizados; pacote de produção reconstruído.
- 452 arquivos de mídia originais foram comparados byte a byte e estão intactos. Nenhum arquivo original foi removido.

Não foi realizada uma partida visual completa em navegador ou no celular. O resumo cobre explicitamente os campos relacionados acima; novos sistemas ou novos campos que alterem a simulação precisarão ser incluídos no esquema. Geradores internos de navegação/IA não são serializados por inteiro.

## Ainda pendente, sem implementar neste checkpoint

5. Preservar os saves antigos e mostrar aviso de outra versão, sem permitir continuar um save incompatível.
6. Corrigir os MP3 no cache offline.
7. Corrigir a referência de 30 FPS no diagnóstico.

A mudança no sw.js desta etapa é somente o identificador do cache para distribuir os módulos atualizados; não implementa a etapa 6. salvar.js, menu.js, diagnostic-bot.js e jogo.js permanecem idênticos ao checkpoint das etapas 1 e 2.

## Como retomar as alterações acumuladas

Aplicar Aldeia_CC_V187_etapas_1_a_4.patch na raiz extraída do ZIP V187 original. Este patch já inclui as etapas 1 e 2; não aplicar por cima do patch anterior.

    git apply Aldeia_CC_V187_etapas_1_a_4.patch
    node --test testes/correcao-1-2.cjs testes/correcao-3-4.cjs

Para reconstruir depois de editar módulos:

    node ferramentas/montar-pacote.cjs

Os testes WebSocket fora deste ambiente requerem npm ci na pasta servidor/, usando as dependências já declaradas no projeto.

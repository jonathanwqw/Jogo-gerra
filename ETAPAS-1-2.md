# Aldeia CC V187 — etapas 1 e 2

Concluídas somente as etapas 1 e 2. As etapas 3 a 7 continuam pendentes. Não há mudança de versão do save.

## 1. Iniciador local

O iniciar.cjs usa agora servidor/catalogo.cjs, entregue junto com o jogo. Não depende de testes/. O manifesto é validado antes de abrir a porta. Porta inválida, porta ocupada e arquivo faltando recebem mensagens claras. A entrega local mantém cache comprimido e suporta os formatos de mídia presentes, GET/HEAD, ETag e intervalos de áudio.

## 2. Validação das ordens do PvP

Um contrato comum (protocolo-rede.js) filtra métodos, referências e argumentos no servidor e no cliente. O servidor carimba o jogador da conexão. O motor confere a identidade e o dono de unidades, grupos, aldeões, construções, barcos e rondas antes de executar a ação. Alvos inimigos legítimos continuam aceitos.

Comandos antigos do lockstep continuam no código para solo/testes, mas ficam desativados na entrada de rede. Contas/financiamentos enviados pelo cliente são rejeitados para treino. O motor usa o estoque e custo oficial. A evolução do curral calcula madeira e duração a partir do nível; preços e tempos informados na ordem não governam a evolução. Rotas internas de financiamento da IA permanecem disponíveis.

O pacote aldeia.js foi reconstruído a partir dos módulos. Catálogo e hashes foram atualizados. Apenas o identificador do cache foi trocado para distribuir a correção; a etapa 6 (MP3 offline) permanece pendente.

## Verificação

- 9 testes automatizados passaram, sem testes ignorados.
- Abertura real numa instalação sem testes/.
- HTTP: página, script do protocolo, MP3, intervalos de bytes, HEAD, ETag, gzip, método inválido e porta ocupada.
- Duas conexões WebSocket reais: autor atribuído pela conexão; comandos antigos, financiamento adulterado e método arbitrário rejeitados.
- Motor: dono de unidades e grupos, grupos mistos/incompletos, aldeões e construções; custos oficiais de tropas, aldeões e curral; alvos inimigos, pesca e rondas.
- Sintaxe conferida nos 145 arquivos JavaScript/CommonJS.
- Nenhum arquivo original removido; imagens, áudios e outros conteúdos originais preservados.

Não foi feita validação visual de uma partida completa em navegador/celular. O servidor continua sendo um retransmissor lockstep: não passa a simular a partida nem se torna uma solução completa contra qualquer cliente adulterado.

## Continuação combinada

3. Impedir continuação sem sincronização confirmada.
4. Fortalecer o resumo determinístico da simulação.
5. Preservar saves antigos e mostrar que são de outra versão e não podem ser continuados.
6. Corrigir MP3 no cache offline.
7. Ajustar o diagnóstico para a meta de 30 FPS.

Entregar o ZIP completo somente depois da etapa 7. Não excluir conteúdo do jogo sem perguntar.

## Como retomar este checkpoint

Base: aldeia-v187-completo.zip original, mantido sem alterações. O arquivo de correções da mesma entrega contém todos os arquivos novos e modificados em formato git apply. Aplicar na raiz extraída da V187 e rodar:

    node --test testes/correcao-1-2.cjs

Para reconstruir após editar módulos:

    node ferramentas/montar-pacote.cjs

Para executar o teste WebSocket fora deste ambiente, instalar primeiro as dependências já declaradas em servidor/package.json com npm ci nessa pasta.

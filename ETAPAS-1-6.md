# Aldeia CC V187 — etapas 1 a 6 concluídas

Checkpoint acumulado das etapas 1, 2, 3, 4, 5 e 6 sobre aldeia-v187-completo.zip. A etapa 7 permanece pendente. Entregar o ZIP completo somente depois dela, conforme combinado.

## Correções anteriores preservadas

1. Iniciador local sem dependência da pasta testes/.
2. Validação de dono e de argumentos no PvP; custos oficiais; comandos antigos desativados somente na rede.
3. Continuação somente com sincronização confirmada; interrupção após duas reconstruções sem sucesso.
4. Resumo determinístico com sorteio, alvos, rotas, recargas e cada recurso individual, separado dos dados de tela.

Os arquivos dessas correções permanecem iguais ao checkpoint anterior. O pacote aldeia.js e os hashes foram reconstruídos para incorporar os módulos atualizados.

## Etapa 5 — saves antigos preservados

- A limpeza automática de versões antigas foi desativada. O nome público antigo da função permanece disponível por compatibilidade.
- O menu reconhece o save de outra versão, mostra a versão original e a atual, informa que não pode ser continuado e confirma que foi preservado. O botão Continuar só aparece para o slot compatível.
- Saves sob chaves legadas também são mantidos. Sem um slot ativo, o menu identifica o save incompatível mais recente dessas chaves.
- O carregamento recusa outra versão antes de modificar a partida. Saves V187 continuam compatíveis; VERSAO_JOGO não foi alterada.
- Começar um novo jogo não apaga o save anterior, mesmo se ele for da versão atual. No primeiro salvamento, o anterior é arquivado e o novo é gravado na mesma transação do IndexedDB.
- A chave do arquivo é escolhida sem sobrescrever arquivos existentes, mesmo quando versão e data coincidem. Uma falha ao arquivar ou gravar cancela a transação inteira e mantém o save anterior.
- Autosaves subsequentes da mesma partida atualizam o slot corrente sem criar um arquivo a cada gravação.
- Saves sem metadados reconhecíveis também são preservados.

A preservação vale para dados que ainda existem no navegador. Esta correção não recupera saves que versões anteriores já apagaram, nem faz conversão entre versões. Os arquivos preservados continuam no IndexedDB; não foi adicionada uma interface de exportação ou restauração dos arquivos históricos.

## Etapa 6 — áudios nos dois formatos offline

O cache inclui os 186 sons em OGG e suas 186 variantes MP3: 372 arquivos de áudio. A lista anterior foi preservada, e todos os áudios presentes no manifesto são acrescentados sem duplicação.

A ferramenta de montagem gera esse trecho do sw.js a partir do resource-manifest.json. Isso evita que uma nova voz incluída no manifesto fique fora do cache por esquecimento de uma segunda lista manual. O identificador do cache foi atualizado para distribuir a correção.

A instalação mantém a conferência por hash e a reutilização de arquivos antigos válidos. Se o download estiver corrompido ou a gravação falhar, a instalação nova falha sem remover o cache anterior. A ativação permanece condicionada ao encerramento das páginas antigas, usando o comportamento já existente do jogo.

O caminho de escolha do formato para iPhone/Safari foi mantido: pedidos OGG são convertidos para MP3, agora presentes no cache. Nenhum áudio foi convertido, regravado ou removido nesta etapa.

## Validação

31 testes automatizados aprovados, sem testes ignorados: 9 das etapas 1/2, 11 das etapas 3/4 e 11 das etapas 5/6.

Os novos testes verificaram:

- limpeza automática desativada, aviso de versão, bloqueio de carregamento incompatível e carregamento compatível;
- arquivo de save antigo, colisão de nomes, chaves legadas e dados sem metadados;
- rollback quando falha a gravação do arquivo ou do slot corrente; nova tentativa bem-sucedida;
- novo jogo sem apagar o anterior e autosaves sem multiplicar arquivos;
- código real do menu com DOM simulado, incluindo texto escapado e os botões corretos;
- código real do service worker com Cache API e rede simuladas: instalação, verificação de hashes e leitura dos 372 áudios com a rede desativada;
- seleção MP3 pelo código de formato em um ambiente iPhone/Safari simulado;
- falha por MP3 corrompido ou quota excedida, mantendo o cache anterior.

A sintaxe passou nos 147 arquivos JavaScript/CommonJS. Catálogo e manifesto correspondem aos arquivos atuais. A reconstrução é idempotente. Os 452 arquivos de mídia originais foram comparados byte a byte e estão intactos. Nenhum arquivo original foi removido.

Não houve validação visual completa nem teste em um navegador real ou celular nesta etapa. Os testes de IndexedDB e Cache API usam modelos assíncronos; a reprodução sonora e o comportamento de armazenamento no aparelho ainda precisam ser conferidos.

## Próxima etapa

7. Ajustar o diagnóstico para não tratar o limite de 30 FPS como lentidão. diagnostic-bot.js e jogo.js ainda não foram alterados para essa correção.

Depois da etapa 7: testar o conjunto e entregar o ZIP completo, com os módulos e conteúdos preservados.

## Como retomar este checkpoint acumulado

Aplicar Aldeia_CC_V187_etapas_1_a_6.patch na raiz extraída do ZIP V187 original. O patch inclui todas as etapas anteriores; não aplicar sobre outro patch acumulado.

    git apply Aldeia_CC_V187_etapas_1_a_6.patch
    node --test testes/correcao-1-2.cjs testes/correcao-3-4.cjs testes/correcao-5-6.cjs

Para reconstruir após editar módulos:

    node ferramentas/montar-pacote.cjs

Fora deste ambiente, os testes WebSocket precisam das dependências já declaradas em servidor/package.json, instaladas com npm ci nessa pasta.

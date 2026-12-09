# Correções de sincronização — V190

- O cliente não fica num ciclo de recarregamento quando recebe uma incompatibilidade de versão repetida. Mostra a versão do jogo e do servidor e pede atualização/cache novo.
- Uma rejeição do servidor ao retomar a sala encerra o carregamento com a mensagem recebida e permite voltar ao menu.
- Após oito reconexões sem conseguir retomar, o jogo termina a tentativa com mensagem clara; deixa de esperar indefinidamente.
- A confirmação de sincronização permanece obrigatória. O servidor só liberta o turno quando os dois hashes coincidem.
- Os saves continuam na versão de formato V187; só a versão do jogo sobe para V190.

## Testes

Executado `node --test testes/correcao-1-2.cjs testes/correcao-3-4.cjs testes/correcao-5-6.cjs`: 39 testes passaram, sem falhas nem testes ignorados. Incluem arranque inicial confirmado pelos dois jogadores até ao turno 0, cliente incompatível, erro de sala e reconexão esgotada.

O bundle `aldeia.js`, o HTML, o manifesto e o catálogo foram regenerados/verificados para V190. O projeto deve ser publicado como um pacote consistente; não atualize apenas `aldeia.js` ou apenas o servidor. Depois da publicação, abra a página atualizada nos dois dispositivos e, se algum continuar com a versão antiga, faça recarregamento forçado/limpeza do cache do site.

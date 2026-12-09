# Sincronia do PvP — V193

Revisão das V188–V192 (mantidas) e automação da sincronia, no modelo dos RTS de lockstep
(Age of Empires, StarCraft) com a recuperação por cópia de estado do Factorio.

## Como os jogos fazem
- **Age of Empires / StarCraft:** cada aparelho roda a mesma simulação; só as ordens viajam. Um
  resumo (checksum) é comparado de tempos em tempos. Na divergência ("out of sync") a partida acaba.
  Para achar a causa, os estúdios comparam o resumo **por partes** ("sync logs").
- **Factorio:** mesma base, mas na divergência o aparelho que separou **baixa o mapa** do servidor e
  continua, em vez de encerrar.

## O que a V193 faz
1. **Caçador automático de dessincronia** (`testes/pvp-determinismo.cjs`): duas partidas como dois
   celulares de verdade (jogador 1 sem tela; jogador 2 desenhando a tela, com sorteios de tela
   diferentes e com o navegador de quem já jogou o solo), centenas de ordens aleatórias dos dois
   (coletar, construir, treinar, atacar, poções, rondas, posturas, Comandante). Compara a cada 2 s de
   jogo e, se separar, mostra **qual parte** do estado separou.
2. **Causas reais encontradas e corrigidas pelo caçador:**
   - `vila-gnoma.js`: a relação com o Comandante salva do jogo solo ("aliados"/"hostil") criava a vila
     dele **antes** da partida online, gastando o sorteio do mapa → os dois celulares nasciam com mundos
     diferentes e a partida ficava presa em "Conferindo a partida…".
   - `pocao-areia.js`: o desenho da areia movediça marcava `visto` num objeto da simulação → só o
     celular com a tela aberta mudava o estado.
   - `vila-gnoma.js`: as casinhas do Comandante não eram "prédio" → atacar a vila do Comandante do
     adversário quebrava o passo e **congelava** a partida.
   - `combate.js` e `pocoes.js`: dois erros de execução em combate longo (alvo sem ficha; Celeridade com
     tropa saindo da formação no meio do passo).
3. **Passo que nunca congela:** um erro de programação dentro do passo não repete mais o mesmo passo
   para sempre. O passo termina igual nos dois aparelhos e o erro vai para o diário da sala.
4. **Conferência por partes:** o hash continua um só (`ls2:`), mas cada envio leva também o resumo de
   cada parte (sorteio, vilas, tropas, recursos, caminhos, efeitos…). Na divergência o servidor diz qual
   parte separou (console do jogo, `registrar` do servidor e o diário da sala).
5. **Recuperação em 3 níveis (a peneira continua: nunca segue com estados diferentes):**
   1. realinha os dois no mesmo turno e confere;
   2. refaz a partida (jogador 2; depois os dois) a partir do histórico;
   3. **novo:** o jogador 1 manda uma cópia do estado naquele passo (~1 MB comprimida); os dois
      recarregam e adotam a **mesma** cópia; o servidor confere os hashes antes de liberar.
      Quem recarregar depois disso adota a cópia de novo (não refaz a partida divergente).
   Só se até a cópia falhar a partida é encerrada, com explicação.
6. **Diário da sala:** `GET /diagnostico?codigo=XXXX` mostra os últimos acontecimentos da sala
   (começo, conferências, dessincronias com a parte, cópias, erros de simulação), sem chaves.

## Testes
- `testes/pvp-determinismo.cjs [passos] [semente]` — caçador (10 min de jogo por semente).
- `testes/pvp-copia.cjs` — navegador real: defeito persistente num aparelho → detecta a parte, refaz 2×,
  copia o estado e a partida continua igual; recarregar depois adota a cópia.
- Ajustados para o protocolo novo: `correcao-3-4.cjs` (o 3º nível vem antes do fim),
  `servidor-salas.cjs` e `pvp-espera.cjs` (protocolo/textos da V190–V192).

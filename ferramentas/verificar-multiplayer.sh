#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

node ferramentas/montar-pacote.cjs
node --test testes/correcao-{1-2,3-4,5-6}.cjs \
  testes/{lockstep,missoes,postos,jazidas-pvp,pvp-acoes-interface,pvp-pesca,servidor-salas,salas-retomaveis,fluxo-turnos,ordens-retomaveis,ranking,presenca-saguao,drive-jogador}.cjs

if [[ "${1:-}" == --navegador ]]; then
  node testes/pvp-espera.cjs
  node testes/pvp-avisos.cjs
  node testes/pvp-copia.cjs
  node testes/pvp-copia.cjs --erro-passo
  node testes/pvp-campeonato.cjs
fi

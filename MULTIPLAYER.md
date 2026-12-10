# Multiplayer da V187

A V187 mantém o formato dos saves V187 já gravados. Os clientes de multiplayer atualizam o pacote quando encontram uma versão antiga do protocolo.

A recuperação começa pelo último turno recebido em sequência. Quando falta um lote, o cliente tenta buscá-lo até três vezes e, sem avanço, abre outro WebSocket para retomar na mesma página. Respostas ao ping carregam o último turno do servidor, inclusive para detectar quando o último pacote se perdeu e ainda não chegou um turno novo.

Em caso de divergência de estado, a partida preserva o fluxo de alinhamento, reconstrução e adoção da mesma cópia pelos dois lados. O envio e o download da cópia repetem em falhas temporárias. O saguão também tenta voltar sozinho; o jogador decide se quer abrir ou entrar de novo numa sala que ainda estava aguardando convidados.

## Verificação automática

O workflow **Verificar multiplayer** roda em pushes, pull requests e por execução manual. Ele verifica reconexão, perda de turnos, alinhamento, troféus, saguão e cópia de estado no Chromium. Os navegadores de teste usam um servidor local e não reiniciam o serviço do Render.

Com as dependências do servidor instaladas, rode `bash ferramentas/verificar-multiplayer.sh`. Use `--navegador` para incluir os cenários que exigem Playwright e Chromium.

## Recuperação após reinício do servidor

O servidor registra a identidade da sala e grava cada turno em sequência antes de enviá-lo aos jogadores. Se a sincronização já produziu uma cópia completa do estado, ela também é gravada. Nas demais partidas, a semente e os turnos recompõem o estado.

Quando o processo volta a abrir o mesmo armazenamento, os dois jogadores usam o mesmo código e precisam confirmar o mesmo estado antes de seguir. A recuperação dá até dez minutos para os dois retornarem, limitada pela validade original da sala. A expiração dessa espera encerra a sala sem declarar vencedor por abandono.

`DIRETORIO_SALAS` aponta para a pasta usada pelo servidor. O padrão é `.salas-mp` sob a raiz do jogo. Para sobreviver à substituição da instância, o caminho deve estar em um volume persistente com um único escritor. O disco temporário do Render Free pode desaparecer em um deploy ou quando o serviço muda de instância. O servidor deixa de enviar turnos dessa sala enquanto o registro está indisponível, preservando a ordem assim que a gravação volta.

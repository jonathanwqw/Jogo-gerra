# Deploy Blueprint do Render

O render.yaml foi ajustado para executar na raiz do repositório. O jogo, as mídias, os módulos compartilhados e o servidor passam a fazer parte da mesma raiz do serviço. Assim, mudanças no front-end também podem disparar o deploy automático; com rootDir: servidor, alterações só nos arquivos externos à pasta não disparavam esse deploy.

Configuração:

- rootDir: "."
- buildCommand: npm ci --prefix servidor --omit=dev && node ferramentas/montar-pacote.cjs
- startCommand: node servidor/servidor.js
- RAIZ_JOGO: .
- healthCheckPath: /saude

Nome do serviço aldeia-cc, plano free e deploy automático foram mantidos. Não foi criado outro serviço e nada foi publicado nesta revisão.

Ao receber o ZIP final, extrair e enviar seu CONTEÚDO para a raiz do mesmo repositório Git. render.yaml e index.html devem ficar juntos nessa raiz, com as pastas servidor/, ferramentas/, sons/ e sprites/. Não enviar apenas o ZIP nem colocar todo o projeto dentro de uma pasta extra.

Depois do push na branch conectada ao Render, conferir a sincronização do Blueprint existente. Se as novas configurações não tiverem sido aplicadas automaticamente, usar a sincronização do Blueprint e verificar os campos acima antes do próximo deploy.

Validação local: YAML lido com PyYAML; pacote reconstruído; processo iniciado na raiz com RAIZ_JOGO=.; HTTP 200 para /saude, página, protocolo, pacote do jogo, service worker e MP3; ping/pong WebSocket; 31 testes das etapas 1 a 6 passaram. O teste local forneceu a implementação WebSocket disponível no ambiente; a instalação npm ci no Render e o deploy remoto ainda não foram executados.

O usuário solicitou a entrega antecipada deste ZIP após a etapa 6. A etapa 7 permanece pendente.

Referência consultada: https://render.com/docs/monorepo-support

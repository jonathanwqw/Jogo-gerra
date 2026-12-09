# Instruções para subir o Aldeia CC ao Git e preparar o Render

Entrega antecipada do ZIP, solicitada pelo usuário após a etapa 6. Este pacote contém o jogo V187 completo, as correções 1 a 6 e o Blueprint do Render ajustado. A etapa 7 (diagnóstico de 30 FPS) ainda não foi implementada. Não alegar que as sete etapas estão concluídas.

## Atualização do repositório

1. Usar o mesmo repositório e a branch já conectados ao serviço do Render. Confirmar a branch antes do push; não presumir que seja main.
2. Extrair o ZIP. Enviar os arquivos e pastas extraídos diretamente para a raiz do repositório: render.yaml e index.html precisam ficar juntos. Não subir só o ZIP e não criar uma pasta extra envolvendo o projeto inteiro.
3. Preservar arquivos exclusivos do repositório remoto. Não apagar conteúdo do jogo, não executar limpeza destrutiva e não usar force push. Atualizar os arquivos correspondentes com os deste pacote, mantendo todos os módulos, mídias, servidor/, ferramentas/ e testes/.
4. Antes do commit, executar na raiz: node ferramentas/montar-pacote.cjs. Não editar aldeia.js à mão; ele é gerado pelos módulos.
5. Instalar as dependências de servidor/ e executar: node --test testes/correcao-1-2.cjs testes/correcao-3-4.cjs testes/correcao-5-6.cjs. A validação deste pacote passou em 31 testes.
6. Fazer commit e push na branch conectada. Informar o SHA do commit publicado. Se houver conflito com mudanças mais novas no Git, conciliá-las preservando o conteúdo; não sobrescrever cegamente uma versão mais recente do jogo.

## Configuração do serviço existente no Render

O render.yaml mantém o serviço aldeia-cc, o plano free e o deploy automático. A raiz foi alterada de servidor/ para a raiz do repositório, porque o servidor entrega o jogo inteiro e usa um módulo compartilhado fora de servidor/.

Conferir se o Blueprint existente sincronizou este render.yaml. Com Auto Sync habilitado, a sincronização é automática após o push. Se estiver desligado, usar Manual Sync na página do Blueprint. O Manual Deploy do serviço não substitui a sincronização dessa configuração.

Conferir os campos efetivos:

| Campo | Valor |
| --- | --- |
| Root Directory | raiz do repositório, equivalente a .; não servidor |
| Build Command | npm ci --prefix servidor --omit=dev && node ferramentas/montar-pacote.cjs |
| Start Command | node servidor/servidor.js |
| RAIZ_JOGO | . |
| Health Check Path | /saude |

Não criar outro serviço. Não trocar o nome ou o plano sem instrução do usuário. Não fazer deploy remoto pela IA: o usuário vai usar Manual Deploy → Deploy latest commit no serviço existente.

## Depois do deploy do usuário

Conferir nos logs se o commit implantado é o publicado e se o serviço iniciou. A rota /saude deve responder com ok:true. Validar a abertura do jogo, um áudio e o multiplayer. Nos navegadores com a versão anterior em cache, usar o aviso de atualização do próprio jogo quando disponível ou fechar as abas antigas antes de reabrir. Não apagar o armazenamento do navegador: ele contém os saves que esta correção preserva.

As mudanças de save preservam dados que ainda existem; não recuperam saves já apagados por versões anteriores. A inclusão dos áudios no cache precisa de uma instalação online bem-sucedida antes do uso offline.

Referências consultadas:

- https://render.com/docs/infrastructure-as-code — sincronização do Blueprint.
- https://render.com/docs/deploys — Deploy latest commit usa o commit mais recente da branch conectada.
- https://render.com/docs/monorepo-support — raiz e disparo de deploy por arquivos do projeto.

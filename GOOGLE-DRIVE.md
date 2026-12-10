# Login e cópia pessoal no Google Drive

A V186 usa Google Identity Services na web. Cada conta guarda o progresso na pasta privada `appDataFolder` do jogo, com permissão `drive.appdata`. O aplicativo não recebe acesso aos outros arquivos do Drive.

## Ativação no Render

1. No Google Cloud Console, habilite a **Google Drive API**, configure a tela de consentimento OAuth e crie um **ID de cliente OAuth do tipo Aplicativo da Web**.
2. Em **Origens JavaScript autorizadas**, adicione o endereço do jogo, por exemplo `https://aldeia-cc.onrender.com`. Em modo **Teste** do OAuth, inclua as contas que vão testar.
3. No serviço do Render, configure a variável `GOOGLE_OAUTH_CLIENT_ID` com o ID público que termina em `.apps.googleusercontent.com`. Não é necessário passar um segredo OAuth.
4. Sincronize o Blueprint. Ele gera `PRESENCA_BACKUP_SECRET` para assinar as cópias de presença. Mantenha o mesmo valor entre deploys para recuperar recibos anteriores.

Sem o ID OAuth, a opção Google permanece desativada. A partir da configuração, o menu oferece **Entrar com Google**. O navegador também permite jogar sem vincular uma conta. Para usar outra conta Google no mesmo aparelho, abra outro perfil do navegador.

## Dados e recuperação

- O Drive guarda o save solo, os totais Solo e Multiplayer, a bandeira e um comprovante assinado do histórico pessoal. O navegador importa um save mais novo, arquivando o local anterior.
- Após perder o arquivo temporário do Render, a volta do jogador pode repor até 30 acessos dele nas últimas 20 horas, usando o recibo mais recente que foi sincronizado. Quem ainda não voltou não terá os registros dele repostos automaticamente.
- As partidas ao vivo continuam no servidor. A cópia pessoal não reabre uma sala multiplayer encerrada ou perdida.
- O login é web. Google Play Games para Android nativo exige integração própria.

Referências: [Google Identity Services](https://developers.google.com/identity/oauth2/web/guides/use-token-model) e [pasta privada do app no Drive](https://developers.google.com/workspace/drive/api/guides/appdata).

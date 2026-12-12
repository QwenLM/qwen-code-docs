# WeChat (Weixin)

Este guia cobre a configuração de um canal Qwen Code no WeChat por meio da API oficial do iLink Bot.

## Pré-requisitos

- Uma conta WeChat que possa escanear QR codes (aplicativo móvel)
- Acesso à plataforma iLink Bot (API oficial de bots do WeChat)
- O plugin WeChat ClawBot ativado nessa conta. O login abaixo autoriza
  o bot; o plugin é o que fornece uma conversa para você falar com ele. Consulte
  [Onde enviar mensagens](#where-to-send-messages) — esta é a etapa que a
  maioria das configurações iniciais esquece.

## Configuração na Web Shell

A interface do navegador cuida de todo o fluxo, incluindo o login via QR code — sem terminal e
sem arquivo de configurações editado manualmente.

1. Abra **Channel settings** e escolha **WeChat** nas plataformas disponíveis.
2. Na seção de credenciais do editor, o painel da conta WeChat mostra se
   você está conectado. Clique em **Log in with QR code**.
3. Escaneie o QR code exibido com o WeChat e confirme no seu celular. O painel
   avança de "Scan the QR code" para "Scanned" e depois para "WeChat connected", e o
   daemon armazena a credencial para você.
4. Preencha o nome do canal, workspace e política de acesso, depois clique em **Save**. Deixe
   a allowlist vazia e aprove os remetentes em **Pending requests** em vez disso —
   consulte [Quem pode falar com ele](#who-is-allowed-to-talk-to-it).
5. Inicie o canal a partir do card dele.
6. Envie uma mensagem na conversa do 微信ClawBot —
   [Onde enviar mensagens](#where-to-send-messages).

O painel também oferece **Log in again** e **Log out**. Se o QR code expirar, clique
em **Refresh QR code**. Quando o encoder não consegue renderizar um QR code, o painel mostra a
URL de login como um link.

Duas coisas importantes:

- A conta é **compartilhada por todos os canais WeChat neste daemon**. Fazer login
  novamente a substitui. Canais que já estão em execução mantêm a conta anterior
  até que você os reinicie.
- Salvar um canal não exige estar conectado. Você pode pré-configurá-lo,
  mas iniciá-lo requer uma conta conectada.

Se o painel indicar que o daemon não suporta login WeChat, atualize o daemon ou
use o caminho do terminal abaixo.

## Configuração a partir do terminal

### 1. Faça login via QR code

O WeChat usa autenticação por QR code em vez de um token de bot estático. Execute o comando de login:

```bash
qwen channel configure-weixin
```

Isso exibirá uma URL de QR code. Escaneie-a com seu aplicativo WeChat no celular para autenticar. Suas credenciais são salvas em `~/.qwen/channels/weixin/account.json`.

### 2. Configure o canal

Adicione o canal ao `~/.qwen/settings.json`:

```json
{
  "channels": {
    "my-weixin": {
      "type": "weixin",
      "privatePolicy": "pairing",
      "allowedUsers": [],
      "sessionScope": "user",
      "cwd": "/path/to/your/project",
      "model": "qwen3.5-plus",
      "instructions": "You are a concise coding assistant responding via WeChat. Keep responses under 500 characters. Use plain text only."
    }
  }
}
```

Nota: Canais WeChat não usam um campo `token` — as credenciais vêm da etapa de login via QR code.

### 3. Inicie o canal

```bash
# Iniciar apenas o canal WeChat
qwen channel start my-weixin

# Ou iniciar todos os canais configurados juntos
qwen channel start
```

Depois, envie uma mensagem — consulte a próxima seção para saber em qual conversa enviar.

## Onde enviar mensagens

**Use a conversa "微信ClawBot", não uma mensagem direta para uma conta WeChat.**

Escaneear o QR code autoriza um bot para sua conta; não transforma essa conta em um bot. Depois que o plugin está ativo, uma conversa separada chamada **微信ClawBot** aparece na lista de chats da conta que escaneou o código. Abra essa conversa e envie sua mensagem lá. Você deve ver um indicador de digitação ("...") enquanto o agente processa, seguido pela resposta.

Duas consequências importantes de saber antes de testar:

- **Uma mensagem direta para a conta que escaneou nunca chega ao canal.** Ela chega no WeChat no seu celular como uma conversa comum, e o canal não vê nada — sem erro, sem linha de log, sem solicitação de pareamento. Todos os diagnósticos parecem normais enquanto nada acontece.
- **O bot está vinculado à conta que escaneou.** Outra pessoa não pode alcançá-lo enviando mensagens para essa conta, e o bot não pode iniciar uma conversa sozinho: você sempre envia a primeira mensagem.

Se a conversa do 微信ClawBot estiver ausente, o plugin ainda não está ativo. De acordo com a [documentação do ClawBot](https://developers.weixin.qq.com/doc/aispeech/knowledge/openapi/Clawbotrelated.html) do WeChat, o plugin é gerenciado nas configurações do WeChat na conta que escaneou o código, e requer uma versão recente do WeChat com o OpenClaw instalado no dispositivo. Consulte essa página para o requisito de versão atual e etapas de vinculação em vez de um número de versão citado aqui.

## Quem pode falar com ele

Com a `privatePolicy: "pairing"` padrão, a primeira mensagem de um remetente não reconhecido **não é passada ao agente**: o canal registra uma solicitação de pareamento, responde com um código de pareamento de 8 caracteres e descarta a mensagem em si. Então uma resposta chega — apenas não é uma resposta ao que você perguntou. Aprove a solicitação e depois **envie outra mensagem**; aprovar não reenvia a que foi descartada.

Na conversa do 微信ClawBot você é o único remetente, então a solicitação que você aprova é a que sua própria primeira mensagem criou. Consulte [Pareamento de DM](./overview#dm-pairing) para o fluxo completo, incluindo aprovação por código a partir do terminal.

`allowedUsers` pré-aprova remetentes para que eles pulem o pareamento. Ele faz correspondência com o **ID de usuário da plataforma**, que se parece com `oAbCd… @im.wechat` — não é um nome ou handle do WeChat. Uma entrada que não corresponde é ignorada silenciosamente, então um handle digitado aqui parece configurado mas nunca entra em vigor.

O caminho mais simples é **deixar `allowedUsers` vazio** e aprovar as pessoas em **Pending requests** no editor do canal. Uma aprovação é persistida, então sobrevive a reinicializações. Se você quiser pré-preencher o campo, leia o ID real de uma solicitação de pareamento em vez de adivinhá-lo.

## Imagens e Arquivos

Você pode enviar fotos e documentos para o bot, não apenas texto.

**Fotos:** Envie uma imagem (captura de tela, foto etc.) e o agente a analisará usando suas capacidades de visão. Isso requer um modelo multimodal — adicione `"model": "qwen3.5-plus"` (ou outro modelo com capacidade de visão) à configuração do seu canal. Um indicador de digitação aparece enquanto a imagem está sendo baixada e processada.

**Arquivos:** Envie um PDF, arquivo de código ou qualquer documento. O bot baixa e descriptografa o arquivo do CDN do WeChat, salva localmente, e o agente o lê com suas ferramentas de arquivo. Isso funciona com qualquer modelo.

## Opções de Configuração

Canais WeChat suportam todas as opções padrão de canal (consulte [Visão Geral do Canal](./overview#options)), além de:

| Opção     | Descrição                                                                          |
| --------- | ---------------------------------------------------------------------------------- |
| `baseUrl` | Substitui a URL base da API iLink Bot (padrão: `https://ilinkai.weixin.qq.com`)    |

## Principais Diferenças do Telegram

- **Autenticação:** Login via QR code em vez de um token de bot estático. As sessões podem expirar — o canal pausará e registrará uma mensagem se isso ocorrer.
- **Formatação:** O WeChat só suporta texto simples. O Markdown nas respostas do agente é removido automaticamente.
- **Indicador de digitação:** O WeChat tem um indicador nativo de "..." em vez de uma mensagem de texto "Trabalhando...".
- **Grupos:** O iLink Bot do WeChat funciona apenas em mensagens diretas — grupos não são suportados.
- **Criptografia de mídia:** Imagens e arquivos são criptografados no CDN do WeChat com AES-128-ECB. O canal lida com a descriptografia de forma transparente.

## Dicas

- **Use instruções em texto simples** — Como o WeChat remove todo Markdown, adicione instruções como "Use apenas texto simples" para evitar que o agente produza respostas formatadas que fiquem bagunçadas.
- **Mantenha as respostas curtas** — As bolhas de mensagem do WeChat funcionam melhor com texto conciso. Adicionar um limite de caracteres às suas instruções ajuda (ex.: "Mantenha respostas com menos de 500 caracteres").
- **Expiração de sessão** — Se você vir "Session expired (errcode -14)" nos logs, seu login do WeChat expirou. Pare o canal e execute `qwen channel configure-weixin` novamente para fazer login.
- **Restrinja o acesso** — Use `privatePolicy: "pairing"` ou `"allowlist"` para controlar quem pode falar com o bot. Veja [Pareamento de DM](./overview#dm-pairing) para detalhes.

## Solução de Problemas

### "WeChat account not configured"

Execute `qwen channel configure-weixin` para fazer login via QR code primeiro.

### "Session expired (errcode -14)"

Sua sessão de login do WeChat expirou. Pare o canal e execute `qwen channel configure-weixin` novamente.

### O bot não responde

Percorra estas etapas em ordem — as duas primeiras não produzem erro em lugar nenhum, então verificar apenas os logs não vai encontrá-las:

1. **Para qual conversa você enviou?** Deve ser 微信ClawBot, não uma mensagem direta para uma conta WeChat. Consulte [Onde enviar mensagens](#where-to-send-messages).
2. **Você aprovou uma solicitação de pareamento e depois enviou uma nova mensagem?** A mensagem que disparou a solicitação é descartada, e aprovar não a traz de volta.
3. Verifique se o canal está em execução (`qwen channel status`, ou `qwen channel start my-weixin`).
4. Verifique a saída do terminal em busca de erros. `[weixin] Poll error` aponta para a conexão upstream; `Session expired (errcode -14)` significa que você precisa fazer login novamente.
5. Se você pré-preencheu `allowedUsers`, confirme que a entrada é um ID de usuário da plataforma (`oAbCd… @im.wechat`) e não um handle do WeChat. Uma entrada que não corresponde é ignorada sem nenhum aviso.

**Distinguindo "nada chegou" de "chegou e foi recusado".** O canal registra decisões de entrada em `<channel>-<hash>-channel-events.jsonl` no diretório de estado dele (`~/.qwen/channels/<workspace-scope>/`). Se esse arquivo não existir, nenhuma mensagem chegou ao canal — a causa está a montante dele, quase sempre a conversa para a qual você enviou. Se existir e contiver `"outcome":"skipped"` com `"reason":"sender_pairing_required"`, a mensagem chegou e está aguardando aprovação, e o campo `actor` do registro é o ID exato do usuário da plataforma para aprovar ou colocar na allowlist.

### Imagens não funcionam

- Certifique-se de que a configuração do seu canal tenha um `model` que suporte visão (ex.: `qwen3.5-plus`)
- Verifique o terminal em busca de erros de download do CDN — eles podem indicar um problema de rede
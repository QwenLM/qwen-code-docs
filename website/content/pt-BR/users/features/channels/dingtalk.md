# DingTalk (Dingtalk)

Este guia cobre a configuração de um canal do Qwen Code no DingTalk (钉钉).

Para enviar notificações ou resultados agendados a um robô de grupo personalizado sem um
application bot, use [DingTalk Webhook Sending](./dingtalk-webhook). A configuração
abaixo é para a integração conversacional do application bot.

## Pré-requisitos

- Uma conta organizacional no DingTalk
- Um aplicativo bot do DingTalk com AppKey e AppSecret (veja abaixo)

## Criando um Bot

1. Acesse o [Portal do Desenvolvedor DingTalk](https://open-dev.dingtalk.com)
2. Crie um novo aplicativo (ou use um existente)
3. No aplicativo, habilite a capacidade **Robot**
4. Nas configurações do Robot, habilite **Stream Mode** (机器人协议 → Stream 模式)
5. Anote o **AppKey** (Client ID) e o **AppSecret** (Client Secret) na página de credenciais do aplicativo

### Stream Mode

O Stream Mode do DingTalk usa uma conexão WebSocket de saída — nenhuma URL pública ou servidor é necessária. O bot se conecta aos servidores do DingTalk, que enviam mensagens através do WebSocket. Este é o modelo de implantação mais simples.

## Configuração

Adicione o canal ao arquivo `~/.qwen/settings.json`:

```json
{
  "channels": {
    "my-dingtalk": {
      "type": "dingtalk",
      "clientId": "$DINGTALK_CLIENT_ID",
      "clientSecret": "$DINGTALK_CLIENT_SECRET",
      "useConnectionManager": true,
      "privatePolicy": "open",
      "sessionScope": "user",
      "cwd": "/path/to/your/project",
      "instructions": "You are a concise coding assistant responding via DingTalk.",
      "groupPolicy": "open",
      "atSender": true,
      "groups": {
        "*": { "requireMention": true }
      }
    }
  }
}
```

Defina as credenciais como variáveis de ambiente:

```bash
export DINGTALK_CLIENT_ID=<seu-app-key>
export DINGTALK_CLIENT_SECRET=<seu-app-secret>
```

Ou defina-as na seção `env` do `settings.json`:

```json
{
  "env": {
    "DINGTALK_CLIENT_ID": "seu-app-key",
    "DINGTALK_CLIENT_SECRET": "seu-app-secret"
  }
}
```

### Cartões Interativos

Adicione um objeto `interactiveCards` para ativar os cartões de status e
pergunta do DingTalk. Omitir o objeto desativa os cartões interativos. Quando o
objeto está presente, o switch geral e ambos os tipos de cartão ficam habilitados
por padrão, e os cartões de pergunta expiram após 270.000 milissegundos (270
segundos).

```json
{
  "channels": {
    "my-dingtalk": {
      "type": "dingtalk",
      "clientId": "$DINGTALK_CLIENT_ID",
      "clientSecret": "$DINGTALK_CLIENT_SECRET",
      "interactiveCards": {
        "enabled": true,
        "statusCard": { "enabled": true },
        "questionCard": {
          "enabled": true,
          "timeoutMs": 270000
        }
      }
    }
  }
}
```

Defina `interactiveCards.enabled` como `false` para desativar todos os cartões
interativos. Use `statusCard.enabled` ou `questionCard.enabled` para desativar
um tipo de cartão e defina `questionCard.timeoutMs` como um número positivo
finito para alterar o tempo de espera do Qwen Code por uma resposta do cartão
de pergunta. Valores acima de 2.147.483.647 milissegundos (cerca de 24,8 dias)
são limitados a esse máximo. Cartões interativos são configurados via
`settings.json` ou pela API de gerenciamento; o editor de canal Web Shell não
os renderiza e preserva o objeto armazenado ao editar outros campos.

### Recuperação de Conexão

`useConnectionManager` é `true` por padrão. O gerenciador de conexão monitora o WebSocket do Stream e substitui o cliente do SDK do DingTalk quando a conexão para de responder. Normalmente você deve deixá-lo habilitado.

Defina `"useConnectionManager": false` para desativar o gerenciador de conexão do Qwen Code e usar o comportamento de keepalive e reconexão automática do SDK.

### Modo de Saída do Turno

A [configuração compartilhada `outputMode`](./overview#turn-output-mode) controla quando o DingTalk entrega os resultados do assistente. O DingTalk é atualmente o único adapter integrado com essa política. O padrão é `per_turn`, inclusive quando `outputMode` é omitido:

- `per_task`: aguarda a tarefa principal e suas tarefas e notificações associadas em segundo plano terminarem, e então entrega um único cartão de resultado final contendo a última resposta não vazia do assistente da tarefa.
- `per_response`: cada resposta completa do assistente recebe seu próprio cartão de resultado concluído. Chunks de tokens atualizam o cartão atual; não criam novos cartões. Respostas do assistente em segundo plano também são entregues separadamente.
- `per_turn`: o cartão de status principal é concluído com a última resposta não vazia do assistente do turno assim que o prompt principal termina. Cada turno de notificação em segundo plano posterior mantém sua própria última resposta não vazia do assistente e a envia como um cartão concluído separado.

A saída de shell, monitor e workflow em segundo plano nos modos `per_turn` e `per_task` inclui um cabeçalho com seu tipo, status e rótulo da tarefa quando disponível. Em `per_response`, o corpo da resposta é entregue como está. Respostas de agentes em segundo plano mantêm seu corpo original em todos os modos.

No modo padrão `per_turn`, tarefas em segundo plano nunca estendem o tempo de vida do cartão principal, e um callback posterior não pode sobrescrevê-lo. Por exemplo, um resultado principal seguido de onze turnos de notificação em segundo plano separados produz um cartão de resultado principal e onze cartões de resultado de acompanhamento. Escolha `per_task` para aguardar o trabalho em segundo plano associado àquela tarefa e receber um resultado final em vez disso. O resultado vem do assistente; nenhum resumo adicional é gerado e respostas intermediárias não são concatenadas.

```json
{
  "channels": {
    "my-dingtalk": {
      "type": "dingtalk",
      "clientId": "$DINGTALK_CLIENT_ID",
      "clientSecret": "$DINGTALK_CLIENT_SECRET",
      "outputMode": "per_turn",
      "interactiveCards": {
        "enabled": true,
        "statusCard": { "enabled": true }
      }
    }
  }
}
```

Cartões de status interativos fornecem a apresentação nativa de cartões. Quando os cartões de status não estão disponíveis ou todos os cartões interativos estão desativados, a mesma política de saída se aplica por mensagens comuns: `per_task` aguarda a tarefa completa, `per_response` envia cada resposta completa e `per_turn` envia um resultado por turno. Resultados em segundo plano que excedem o limite de conteúdo do cartão também recorrem a mensagens comuns. Limites de comprimento de mensagem da plataforma podem dividir texto longo. A entrega de arquivos e imagens mantém suas regras existentes.

A configuração se aplica às respostas de conversas do DingTalk e seus acompanhamentos em segundo plano associados. Não mescla tarefas não relacionadas na mesma conversa. Loops de canal e execuções de webhook mantêm sua apresentação existente.

`per_task` aguarda o trabalho de Agent, shell em segundo plano, monitor e workflow vinculado àquele prompt, incluindo trabalho iniciado por seus turnos de notificação. Tarefas pausadas e monitores de execução longa mantêm a requisição aberta até que terminem ou você cancele. Execuções agendadas futuras e sessões filhas de daemon gerenciadas independentemente são trabalho separado e não estão incluídas nesse limite de tarefa.

Se o Todo Stop Guard ceder para uma mensagem enfileirada na mesma sessão, a requisição `per_task` em espera termina como cancelada para que a mensagem enfileirada possa iniciar. Sua resposta retida não é entregue como resultado de tarefa bem-sucedido. O trabalho em segundo plano associado permanece disponível para a sessão.

Turnos de segundo plano independentes que são interrompidos ou que não terminaram após dez minutos podem entregar um resultado marcado como parcial. Isso não reabre um cartão principal concluído.

Apenas `per_task`, `per_response` e `per_turn` são aceitos. Os valores não publicados `final_only` e `process_and_result` não são aliases; substitua-os pelo modo desejado. Remover `outputMode` restaura o padrão `per_turn`. Não há um toggle separado de agregação de segundo plano.

## Executando

```bash
# Iniciar apenas o canal DingTalk
qwen channel start my-dingtalk

# Ou iniciar todos os canais configurados juntos
qwen channel start
```

Abra o DingTalk e envie uma mensagem para o bot. Você deve ver uma reação com emoji 👀 aparecer enquanto o agente processa, seguida pela resposta.

## Entrega via Webhook do Daemon

Quando o canal é executado sob `qwen serve`, eventos de Webhook externos autenticados podem acionar tarefas do agente sem supervisão e entregar a resposta final em Markdown para um usuário ou grupo do DingTalk. Use os campos de destino do Webhook existentes; nenhum tipo de canal separado é necessário:

```json
{
  "webhooks": {
    "sources": {
      "manual-test": {
        "secretEnv": "QWEN_CHANNEL_DINGTALK_TEST_SECRET",
        "targets": {
          "operator": {
            "chatId": "DINGTALK_USER_ID",
            "senderId": "webhook:manual-test",
            "isGroup": false
          },
          "team": {
            "chatId": "OPEN_CONVERSATION_ID",
            "senderId": "webhook:manual-test",
            "isGroup": true
          }
        }
      }
    }
  }
}
```

Cada destino deve definir `isGroup` explicitamente. Para mensagens diretas, `chatId` é o ID de usuário do DingTalk do destinatário. Para mensagens em grupo, `chatId` é o `openConversationId` do grupo. Alvos de thread e URLs de Webhook de robô recebido não são suportados para entrega proativa. Consulte [Tarefas acionadas por Webhook](./overview#webhook-triggered-tasks) para a configuração completa do canal e o formato da requisição.

## Conversas em Grupo

Os bots do DingTalk funcionam tanto em conversas DM quanto em grupos. Para habilitar o suporte a grupos:

1. Defina `groupPolicy` como `"allowlist"`, `"pairing"` ou `"open"` na configuração do seu canal
2. Adicione o bot a um grupo do DingTalk
3. Mencione o bot com @ no grupo para acionar uma resposta
4. Se estiver usando `groupPolicy: "pairing"`, aprove a solicitação de pairing do grupo uma vez antes que as respostas comecem

Por padrão, o bot exige menção com @ em conversas de grupo (`requireMention: true`). Defina `"requireMention": false` para um grupo específico para fazê-lo responder a todas as mensagens. Consulte [Conversas em Grupo](./overview#group-chats) para detalhes completos.

Defina `"atSender": true` para que o bot @mencione o membro cuja mensagem no grupo acionou sua resposta. Está desativado por padrão e só se aplica a respostas do agente com um ID de funcionário do DingTalk. As respostas são enviadas como markdown do DingTalk independentemente de conterem uma menção; o prefixo de menção é incluído no primeiro bloco da mensagem.

### Encontrando o ID de Conversa de um Grupo

O DingTalk usa `conversationId` para identificar grupos. Você pode encontrá-lo nos logs do serviço do canal quando alguém envia uma mensagem no grupo — procure pelo campo `conversationId` na saída do log.

## Imagens e Arquivos

Você pode enviar fotos e documentos para o bot, não apenas texto.

**Fotos:** Envie uma imagem (captura de tela, diagrama, etc.) e o agente a analisará usando suas capacidades de visão. Isso requer um modelo multimodal — adicione `"model": "qwen3.5-plus"` (ou outro modelo com capacidade de visão) à configuração do seu canal. O DingTalk suporta o envio de imagens diretamente ou como parte de mensagens de texto rico (texto + imagens misturados).

**Arquivos:** Envie um PDF, arquivo de código ou qualquer documento. O bot baixa o arquivo dos servidores do DingTalk e o salva localmente para que o agente possa lê-lo com suas ferramentas de arquivo. Arquivos de áudio e vídeo também são suportados. Isso funciona com qualquer modelo.

**Arquivos gerados:** Peça explicitamente ao agente para enviar um arquivo local concluído e ele pode retornar o arquivo como um anexo nativo do DingTalk. Os arquivos devem ser não vazios, ter no máximo 20 MB e estar localizados dentro do workspace configurado ou do diretório temporário do sistema. Uma resposta pode enviar no máximo cinco arquivos. Falhas de upload ou entrega são relatadas no texto final.

## Mensagens Encaminhadas

Você pode encaminhar uma sequência de mensagens de outra conversa para o bot (o "encaminhamento combinado" do DingTalk), seja como uma mensagem própria ou como a mensagem à qual você está respondendo. O bot expande o registro em texto para o agente: o título e o resumo do registro viram uma linha de cabeçalho, e cada mensagem encaminhada é listada sob `[Chat record messages]` como `Remetente: mensagem`. Uma mensagem encaminhada cujo conteúdo não seja texto é exibida como um placeholder — `[image]`, `[file: <name>]`, `[audio]`, `[video]`.

Registros longos são **limitados, e o limite é informado**: no máximo 50 mensagens, no máximo 4000 caracteres no total e no máximo 500 caracteres por mensagem. O que for cortado é reportado ao agente no mesmo texto — uma linha final `[N more message(s) not shown]` para mensagens descartadas e um marcador ` [truncated]` em qualquer mensagem que tenha sido encurtada. Assim, o agente sabe que está respondendo sobre um registro parcial; se você precisa do conteúdo completo, encaminhe em lotes menores.

Um registro ao qual você está **respondendo** é citado em vez de enviado, e o texto citado é limitado a 500 caracteres em qualquer channel — então o registro é renderizado dentro desse orçamento de 500 caracteres em vez do limite de 4000 caracteres, e os mesmos avisos se aplicam. Espere que um registro citado traga seu cabeçalho e a primeira mensagem ou duas; encaminhe-o como mensagem própria para fornecer o conteúdo completo ao agente.

Como um registro encaminhado é escrito por outras pessoas, todo conteúdo extraído dele — títulos, nomes de remetentes, corpos de mensagens — é neutralizado antes de chegar ao agente, para que uma mensagem encaminhada não possa se passar por uma instrução ao bot.

O layout multilinhas acima é o que o agente vê em um chat 1:1. Em um grupo, a mensagem inteira é neutralizada uma segunda vez antes de chegar ao agente, que a compacta em uma linha e remove os colchetes ao redor dos marcadores; o conteúdo e os avisos de limite são os mesmos de qualquer forma.

## Principais Diferenças do Telegram

- **Autenticação:** AppKey + AppSecret em vez de um token de bot estático. O SDK gerencia a renovação do token de acesso automaticamente.
- **Conexão:** WebSocket stream em vez de polling — nenhum IP público ou URL de webhook é necessária.
- **Formatação:** As respostas usam o dialeto markdown do DingTalk. Tabelas markdown são enviadas diretamente ao cliente do DingTalk; mensagens longas são divididas em blocos de aproximadamente 3800 caracteres.
- **Indicador de trabalho:** Uma reação com emoji 👀 é adicionada à mensagem do usuário durante o processamento e removida quando a resposta é enviada.
- **Download de mídia:** Processo de duas etapas — um `downloadCode` da mensagem é trocado por uma URL de download temporária através da API do DingTalk.
- **Grupos:** O DingTalk usa `isInAtList` para detecção de menção com @ em vez de analisar entidades de mensagem.

## Dicas

- **Use instruções que considerem o markdown do DingTalk** — O DingTalk suporta cabeçalhos, negrito, links, blocos de código e tabelas. Mantenha as tabelas compactas porque telas estreitas podem rolar horizontalmente.
- **Restrinja o acesso** — Em um contexto organizacional, `privatePolicy: "open"` pode ser aceitável. Para um controle mais rigoroso, use `"allowlist"` ou `"pairing"`. Consulte [Emparelhamento DM](./overview#dm-pairing) para detalhes.
- **Mensagens referenciadas** — Citar (responder a) uma mensagem de usuário inclui o texto citado como contexto para o agente. Citações em texto rico preservam a ordem do texto e anexam imagens incorporadas. Se a mensagem citada for uma imagem, arquivo, áudio ou vídeo, o bot a baixa e anexa da mesma forma que quando enviada diretamente. Citar respostas do bot ainda não é suportado.

## Solução de Problemas

### O bot não conecta

- Verifique se seu AppKey e AppSecret estão corretos
- Confirme que as variáveis de ambiente foram definidas antes de executar `qwen channel start`
- Certifique-se de que o **Stream Mode** está habilitado nas configurações do bot no Portal do Desenvolvedor DingTalk
- Verifique a saída do terminal para erros de conexão

### O bot não responde em grupos

- Verifique se `groupPolicy` está definido como `"allowlist"`, `"pairing"` ou `"open"` (o padrão é `"disabled"`)
- Se estiver usando `"pairing"`, verifique se a solicitação de pairing do grupo foi aprovada
- Certifique-se de mencionar o bot com @ na mensagem do grupo
- Verifique se o bot foi adicionado ao grupo

### "No sessionWebhook in message"

Isso significa que o DingTalk não incluiu um endpoint de resposta no callback da mensagem. Pode acontecer se as permissões do bot estiverem mal configuradas. Verifique as configurações do bot no Portal do Desenvolvedor.

### "Unable to process this message"

A resposta identifica a categoria da falha e sugere um próximo passo. Se o problema persistir, informe ao administrador do bot a referência exibida na resposta; a mesma referência aparece ao lado do erro detalhado no log do processo do canal.

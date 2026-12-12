# Guia do Desenvolvedor de Plugins de Canal

Um plugin de canal conecta o Qwen Code a uma plataforma de mensagens. Ele é empacotado como uma [extensão](../users/extension/introduction) e carregado na inicialização. Para a documentação voltada ao usuário sobre como instalar e configurar plugins, consulte [Plugins](../users/features/channels/plugins).

## Como Tudo se Encaixa

Seu plugin fica na camada do Adaptador de Plataforma. Você lida com questões específicas da plataforma (conexão, recebimento de mensagens, envio de respostas). O `ChannelBase` cuida de todo o resto (controle de acesso, roteamento de sessões, fila de prompts, comandos slash, recuperação de falhas).

```
Your Plugin  →  builds Envelope  →  handleInbound()
ChannelBase  →  gates → commands → routing → ChannelAgentBridge.prompt()
ChannelBase  →  calls your sendMessage() with the agent's response
```

`ChannelAgentBridge` é o contrato de bridge voltado para o adaptador. O caminho standalone atual do `qwen channel start` fornece um `AcpBridge`, mas o código do plugin deve tipar os parâmetros do construtor como `ChannelAgentBridge` para que o mesmo adaptador possa ser executado por trás de outras implementações de bridge no futuro.

Nota de migração para plugins TypeScript existentes: se o construtor ou a factory do seu adaptador tipa explicitamente `bridge` como `AcpBridge`, altere essa anotação para `ChannelAgentBridge` e continue usando apenas os métodos expostos por esse contrato. Plugins JavaScript não são afetados em tempo de execução, e o `qwen channel start` standalone ainda passa a implementação atual do `AcpBridge`.

## Modos de Runtime

O mesmo adaptador de plugin pode ser hospedado por qualquer um dos runtimes de canal:

- `qwen channel start [name]` é o serviço standalone com suporte a ACP. Ele ainda usa `AcpBridge` e continua sendo o comando estável para executar canais fora de um daemon.
- `qwen serve --channel <name>` e as flags `--channel` repetíveis iniciam workers de canal experimentais gerenciados por daemon. Canais nomeados são agrupados pelo workspace proprietário, com um worker por runtime proprietário. `--channel all` inicia intencionalmente apenas os canais configurados do workspace primário. Os workers são gerenciados pelo `qwen serve`, conectam-se a esse daemon através do SDK e passam aos adaptadores uma facade `ChannelAgentBridge` com suporte do `DaemonChannelBridge`.

Canais gerenciados por daemon herdam o ciclo de vida e o relatório de status do daemon. Eles são intencionalmente out-of-process para que falhas no adaptador ou no SDK da plataforma não derrubem o daemon. Cada canal nomeado deve resolver para exatamente um workspace registrado e confiável; seu worker recebe o cwd canônico e o overlay de ambiente desse runtime. Um canal de usuário/sistema sem cwd é ambíguo quando vários workspaces estão registrados, enquanto um canal em um arquivo de configurações local de workspace pertence àquele workspace por padrão. `--channel all` permanece somente-primário e não pode ser combinado com seleções nomeadas.

## O Objeto Plugin

O ponto de entrada da sua extensão exporta um `plugin` em conformidade com `ChannelPlugin`:

```typescript
import type { ChannelPlugin } from '@qwen-code/channel-base';
import { MyChannel } from './MyChannel.js';

export const plugin: ChannelPlugin = {
  channelType: 'my-platform', // Unique ID, used in settings.json "type" field
  displayName: 'My Platform', // Shown in CLI output
  requiredConfigFields: ['apiKey'], // Validated at startup (beyond standard ChannelConfig)
  createChannel: (name, config, bridge, options) =>
    new MyChannel(name, config, bridge, options),
};
```

## O Adaptador de Canal

Estenda `ChannelBase` e implemente três métodos:

```typescript
import { ChannelBase } from '@qwen-code/channel-base';
import type {
  ChannelBaseOptions,
  ChannelAgentBridge,
  ChannelConfig,
  Envelope,
  SessionTarget,
} from '@qwen-code/channel-base';

export class MyChannel extends ChannelBase {
  constructor(
    name: string,
    config: ChannelConfig,
    bridge: ChannelAgentBridge,
    options?: ChannelBaseOptions,
  ) {
    super(name, config, bridge, options);
  }

  async connect(): Promise<void> {
    // Connect to your platform, register message handlers
    // When a message arrives:
    const envelope: Envelope = {
      channelName: this.name,
      senderId: '...', // Stable, unique platform user ID
      senderName: '...', // Display name
      chatId: '...', // Chat/conversation ID (distinct for DMs vs groups)
      text: '...', // Message text (strip @mentions)
      isGroup: false, // Accurate — used by GroupGate
      isMentioned: false, // Accurate — used by GroupGate
      isReplyToBot: false, // Accurate — used by GroupGate
    };
    this.handleInbound(envelope);
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    // Format markdown → platform format, chunk if needed, deliver
  }

  disconnect(): void {
    // Clean up connections
  }
}
```

A maioria dos adaptadores deve passar `options` sem alterações. Se um adaptador criar seu próprio `SessionRouter` e passar esse roteador para `super()`, defina `registerBridgeEvents: true` em `ChannelBaseOptions` para que o `ChannelBase` ainda receba os eventos `toolCall` e `sessionDied` diretamente. Deixe-o não definido para roteadores fornecidos pelo gateway de canal.

Se o seu adaptador expõe comportamento de comando shell ou de pergunta lateral BTW, verifique se o método correspondente `bridge.shellCommand` / `bridge.btw` existe antes de habilitá-lo. Workers gerenciados por daemon omitem esses métodos opcionais, a menos que o daemon anuncie o capability correspondente `session_shell_command` / `session_btw`. Esses métodos do adaptador de canal cobrem a API JSON existente de perguntas laterais. Clientes daemon diretos que usam SSE devem verificar separadamente `session_btw_stream` antes de chamar `streamSessionBtw`; o daemon o anuncia apenas quando toda a bridge de sessão ACP do runtime registrada implementa `generateSessionBtwStream`. O contrato de adaptador `bridge.btw` existente não implica suporte a streaming.

## O Envelope

O objeto de mensagem normalizado que você constrói a partir dos dados da plataforma. As flags booleanas acionam a lógica de gate, portanto, devem ser precisas.

| Campo            | Tipo         | Obrigatório | Notas                                                                         |
| ---------------- | ------------ | ----------- | ----------------------------------------------------------------------------- |
| `channelName`    | string       | Sim         | Use `this.name`                                                               |
| `senderId`       | string       | Sim         | Deve ser estável entre mensagens (usado para roteamento de sessão + controle de acesso) |
| `senderName`     | string       | Sim         | Nome de exibição                                                              |
| `chatId`         | string       | Sim         | Deve distinguir DMs de grupos                                                 |
| `chatName`       | string       | Não         | Nome do grupo/conversa quando fornecido pela plataforma                       |
| `text`           | string       | Sim         | Remover @menções do bot                                                       |
| `threadId`       | string       | Não         | Para `sessionScope: "thread"`                                                  |
| `messageId`      | string       | Não         | ID da mensagem da plataforma — útil para correlação de respostas              |
| `isGroup`        | boolean      | Sim         | O GroupGate depende disso                                                     |
| `isMentioned`    | boolean      | Sim         | O GroupGate depende disso                                                     |
| `isReplyToBot`   | boolean      | Sim         | O GroupGate depende disso                                                     |
| `referencedText` | string       | Não         | Mensagem citada — adicionada como contexto                                    |
| `imageBase64`    | string       | Não         | Imagem codificada em Base64 (legado — prefira `attachments`)                  |
| `imageMimeType`  | string       | Não         | ex.: `image/jpeg` (legado — prefira `attachments`)                            |
| `attachments`    | Attachment[] | Não         | Anexos de mídia estruturados (veja abaixo)                                    |

### Anexos

Use o array `attachments` para imagens, arquivos, áudio e vídeo. O `handleInbound()` os resolve automaticamente: imagens com `data` em base64 são enviadas ao modelo como entrada de visão, arquivos com um `filePath` têm seu caminho anexado ao prompt para que o agente possa lê-los.

```typescript
interface Attachment {
  type: 'image' | 'file' | 'audio' | 'video';
  data?: string; // base64-encoded data (images, small files)
  filePath?: string; // absolute path to local file (large files saved to disk)
  mimeType: string; // e.g. 'application/pdf', 'image/jpeg'
  fileName?: string; // original file name from the platform
}
```

Exemplo — manipulando o upload de um arquivo no seu adaptador:

```typescript
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const buf = await downloadFromPlatform(fileId);
const dir = join(tmpdir(), 'channel-files');
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
const filePath = join(dir, fileName);
writeFileSync(filePath, buf);

envelope.attachments = [
  {
    type: 'file',
    filePath,
    mimeType: 'application/pdf',
    fileName,
  },
];
```

Os campos legados `imageBase64`/`imageMimeType` ainda funcionam para compatibilidade com versões anteriores, mas `attachments` é o preferido para novos códigos.

## Manifesto da Extensão

Seu `qwen-extension.json` declara o tipo de canal. A chave deve corresponder ao `channelType` no seu objeto plugin:

```json
{
  "name": "my-channel-extension",
  "version": "1.0.0",
  "channels": {
    "my-platform": {
      "entry": "dist/index.js",
      "displayName": "My Platform Channel"
    }
  }
}
```

## Pontos de Extensão Opcionais

**Comandos slash personalizados** — registre no seu construtor:

```typescript
this.registerCommand('mycommand', async (envelope, args) => {
  await this.sendMessage(envelope.chatId, 'Response');
  return true; // handled, don't forward to agent
});
```

**Indicadores de processamento** — sobrescreva `onPromptStart()` e `onPromptEnd()` para mostrar indicadores de digitação específicos da plataforma. Esses hooks são disparados apenas quando um prompt realmente começa a ser processado — não para mensagens em buffer (modo de coleta) ou mensagens bloqueadas/barradas:

```typescript
protected override onPromptStart(chatId: string, sessionId: string, messageId?: string): void {
  this.platformClient.sendTyping(chatId); // your platform API
}

protected override onPromptEnd(chatId: string, sessionId: string, messageId?: string): void {
  this.platformClient.stopTyping(chatId);
}
```

**Hooks de chamada de ferramenta** — sobrescreva `onToolCall()` para exibir a atividade do agente (ex.: "Executando comando shell...").

**Hooks de streaming** — sobrescreva `onResponseChunk(chatId, chunk, sessionId, segment)` para exibição progressiva por chunk (ex.: editar uma mensagem no local). Sobrescreva `onResponseComplete(chatId, fullText, sessionId, segment)` para personalizar a entrega final. No modo de tarefa nomeada gerenciada por daemon, `segment.sourceLabel` é metadados de entrega imutáveis para aquele segmento. Renderize-o uma vez em cada mensagem ou card visível de forma independente, incluindo uma resposta final visível separadamente, mas não o adicione a buffers brutos ou texto do modelo. Limpe o estado de segmento pertencente ao adaptador a partir de `onOutputSegmentEnd()`.

O `ChannelUserInputRequestContext` interativo também carrega `sourceLabel`. Cards, substituições de terminal e fallbacks simples devem retê-lo sem enfraquecer as verificações existentes de requisição, sessão, execução, proprietário e alvo.

**Atribuição de tarefa nomeada** — `sendThreadMessage(chatId, threadId, text, sourceLabel)` recebe o mesmo label opcional em texto simples para limites de entrega pontual e proativa. A implementação padrão trata de mensagens simples. Adaptadores que sobrescrevem a entrega, dividem mensagens, emitem cards ou fornecem envios fallback devem repetir o label em cada limite visível de forma independente, fazer escape apenas do label para o dialeto de marcação alvo, e incluir seu tamanho renderizado nos limites da plataforma. Execute verificações de no-reply, projeção de marcadores de mídia, hash de auditoria, persistência de transcrição e captura de corpo de retry contra a resposta bruta antes da apresentação; se a entrega for persistida para retry seguro contra reinicialização, persista o label capturado separadamente.

O `ChannelUserInputRequestContext` interativo também carrega `sourceLabel`. Cards, substituições de terminal e fallbacks simples devem retê-lo sem enfraquecer as verificações existentes de requisição, sessão, execução, proprietário e alvo.

**Entrega proativa** — sobrescreva `supportsProactiveSend()` para retornar `true` quando o adaptador puder enviar sem uma requisição de entrada ativa. O `ChannelBase` usa essa capability para loops de canal persistentes, tarefas de webhook, resultados de agente em background e entrega do daemon. A política de alvo padrão rejeita alvos com thread; sobrescreva as verificações de alvo protegidas apenas para formas de alvo que sua plataforma pode entregar com segurança:

```typescript
override supportsProactiveSend(): boolean {
  return true;
}

protected override supportsProactiveTarget(target: SessionTarget): boolean {
  return target.threadId === undefined;
}

protected override async pushProactive(
  target: SessionTarget,
  text: string,
  sourceLabel?: string,
): Promise<void> {
  await this.sendThreadMessage(
    target.chatId,
    target.threadId,
    text,
    sourceLabel,
  );
}
```

Use `supportsProactiveDeliveryTarget()` quando a entrega genérica do daemon aceitar uma forma de alvo diferente, e `supportsProactiveWebhookTarget()` quando a entrega de webhook diferir de loops e resultados de background. Mantenha alvos não suportados rejeitados em vez de fazer fallback para outra conversa.

Um adaptador que faz streaming de chunks a partir de `onResponseChunk` também deve consultar `isProactivePromptTurn(sessionId)`: ele retorna `true` para turnos de loop e webhook, cujo resultado o `ChannelBase` entrega uma única vez, de forma completa, através de `pushProactive` e para os quais nunca chama `onResponseComplete`. Postar saída progressiva para esses turnos postaria o mesmo texto duas vezes, portanto um sink de descarga de chunks deve suprimi-los.

Um adaptador que faz streaming de chunks a partir de `onResponseChunk` também deve consultar `isProactivePromptTurn(sessionId)`: ele retorna `true` para turnos de loop e webhook, cujo resultado o `ChannelBase` entrega uma única vez, de forma completa, através de `pushProactive` e para os quais nunca chama `onResponseComplete`. Postar saída progressiva para esses turnos postaria o mesmo texto duas vezes, portanto um sink de descarga de chunks deve suprimi-los.

**Mídia** — popule `envelope.attachments` com imagens/arquivos. Consulte [Anexos](#attachments) acima.

## Implementações de Referência

- **Exemplo de plugin** (`packages/channels/plugin-example/`) — adaptador mínimo baseado em WebSocket, bom ponto de partida
- **Telegram** (`packages/channels/telegram/`) — completo: imagens, arquivos, formatação, indicadores de digitação
- **DingTalk** (`packages/channels/dingtalk/`) — baseado em stream com tratamento de rich text
- **Microsoft Teams** (`packages/channels/msteams/`) — webhook autenticado por SDK, texto privado/em grupo e respostas em thread; também expõe aceitação de host aguardada e entrega protegida para aplicações que possuem persistência. Consulte o [guia do pacote](../../packages/channels/msteams/README.md) para os contratos standalone e hospedado.
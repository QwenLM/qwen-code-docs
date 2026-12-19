# Adaptadores de Canal

## Visão Geral

`packages/channels/` contém os **adaptadores de canal de IM** que transformam a mensagem recebida de uma plataforma de chat em um prompt para o agente e enviam a resposta do agente de volta para a plataforma de chat. Quatro canais concretos são distribuídos atualmente: DingTalk, WeChat (Weixin), Telegram e Feishu. Eles compartilham uma camada base (`packages/channels/base/`) e um contrato `ChannelAgentBridge` voltado para os adaptadores.

Existem dois modos de host atuais:

- `qwen channel start [name]` é o serviço de canal independente com suporte a ACP. Ele passa aos adaptadores uma implementação `AcpBridge` de `ChannelAgentBridge`.
- `qwen serve --channel <name>` e `qwen serve --channel all` são modos experimentais gerenciados por daemon. As seleções nomeadas são agrupadas por workspace proprietário e o `qwen serve` inicia um worker fora do processo por runtime proprietário; cada worker se conecta ao daemon através do SDK e os adaptadores recebem uma fachada `ChannelAgentBridge` com suporte de `DaemonChannelBridge`. `--channel all` continua sendo uma seleção apenas do primário.

No modo gerenciado por daemon, cada canal mapeia o tráfego de chat recebido para sessões do daemon sob um `SessionScope` configurável (`user`, `chat_thread` ou `single`). O valor legado `thread` do Channel permanece legível e editável para configurações existentes, mas novas configurações do Web Shell não o oferecem; isso é separado do próprio controle de criação de sessão `single`/`thread` da bridge do daemon. Com `sessionScope: "user"` e `multiSession: true`, o `ChannelBase` adiciona um catálogo persistido de sessões nomeadas, indexado por canal, chat e remetente, enquanto o `SessionRouter` mantém a sessão selecionada como sua rota de compatibilidade. Carregamentos exatos de sessões nomeadas nunca usam o caminho legado de load-or-replace. Um turno nomeado reserva sua sessão exata antes da preparação assíncrona e permanece vinculado após alterações de seleção posteriores sem reassociar a rota de compatibilidade. Tarefas nomeadas podem ser executadas concorrentemente, `/session cancel [<name>]` atinge apenas o prompt ativo verificado e comandos de permissão de texto simples consideram apenas a tarefa selecionada. `/session new <name> --worktree` também solicita isolamento Git worktree gerenciado pelo daemon. O daemon retorna o caminho canônico do worktree mais `worktreeState: "persisted-v1"`; a bridge valida essa atestação antes de registrar qualquer rota, e o reattach repete a mesma verificação. Turnos nomeados também capturam um rótulo de origem de tarefa apenas para entrega: mensagens diretas usam `[task]`, grupos usam `[sender · task]`, e prompts de permissão de texto exatos incluem o ID da requisição. O rótulo não é adicionado à resposta do modelo ou à transcrição. O adaptador delega para o `DaemonChannelBridge`, que por sua vez delega para o `DaemonSessionClient` do SDK (consulte [`13-sdk-daemon-client.md`](./13-sdk-daemon-client.md)). Cada canal nomeado deve resolver para um workspace registrado e confiável. O worker usa o cwd canônico desse runtime, `QWEN_DAEMON_WORKSPACE` e a sobreposição de ambiente; a resolução de propriedade nunca faz fallback para o primário.

### Tarefas de canal disparadas por webhook

Tarefas disparadas por webhook são hospedadas pelo `qwen serve` e executadas dentro do worker de canal gerenciado pelo daemon. A rota HTTP valida a origem e encaminha um `ChannelWebhookTask` para o worker via IPC. O worker chama `ChannelBase.runWebhookTask()`, então os adaptadores não implementam parsing de webhook.

Os adaptadores ainda participam através do suporte a envio proativo: `supportsProactiveSend()` informa ao host se um canal pode enviar sem uma mensagem recebida, `supportsProactiveTarget()` trata limites de entrega para formatos de alvo específicos, e `pushProactive()` carrega o conteúdo de saída.

## Responsabilidades

- Receber mensagens recebidas do transporte nativo do canal (stream WebSocket do DingTalk, long-poll HTTP do WeChat, long-poll do Telegram Bot, WebSocket ou webhook HTTP do Feishu).
- Resolver `(senderId, groupId?)` em uma sessão do daemon via `DaemonChannelSessionFactory`.
- Encaminhar a mensagem do usuário como um prompt do daemon e transmitir a resposta de volta como mensagens de chat de saída, possivelmente em chunks.
- Renderizar solicitações de permissão como prompts nativos do chat quando interativas; caso contrário, aprovar automaticamente de acordo com `ChannelConfig.approvalMode`.
- Aplicar filtragem de remetente (allowlists / denylists), filtragem de grupo e normalização de conteúdo (markdown / HTML por canal).

## Arquitetura

### `DaemonChannelBridge` (base compartilhada, `packages/channels/base/src/DaemonChannelBridge.ts`)

```ts
class DaemonChannelBridge extends EventEmitter {
  constructor(opts: {
    cwd: string;
    sessionFactory: DaemonChannelSessionFactory;
    modelServiceId?: string;
    sessionScope?: SessionScope;
  });
  newSession(cwd: string, options?: { worktree?: {} }): Promise<string>;
  loadSession(sessionId: string, cwd: string): Promise<string>;
  prompt(sessionId: string, text: string, options?): Promise<string>;
  cancelSession(sessionId: string): Promise<void>;
  stop(): void;
}
```

Mantém clientes de sessão do daemon indexados pelo `sessionId` do daemon; `ChannelBase` e `SessionRouter` decidem qual alvo de chat recebido mapeia para essa sessão. Cada sessão anexada tem:

- Um `DaemonChannelSessionClient` (formato de `DaemonSessionClient` sem os métodos irrelevantes para o canal).
- Um pump consumidor de SSE ao vivo.
- Um montador de prompt com debounce (para adaptadores que fragmentam a entrada do usuário em várias mensagens recebidas).
- Uma política de aprovação automática por solicitação.

Eventos emitidos: `textChunk`, `toolCall`, `sessionUpdate`, `permissionRequest`, `permissionResolved`, `modelSwitched`, `modelSwitchFailed`, `sessionDied`, `promptComplete` e `error`. Os adaptadores de canal conectam esses eventos a APIs nativas da plataforma.

### `ChannelBase` (`packages/channels/base/src/ChannelBase.ts`)

Classe base abstrata que todo adaptador estende:

```ts
abstract class ChannelBase {
  abstract connect(): Promise<void>;
  abstract sendMessage(chatId: string, text: string): Promise<void>;
  abstract disconnect(): void;
  handleInbound(envelope: Envelope): Promise<void>; // → SessionRouter.resolve + bridge.prompt
}
```

Toda entrega interna de mensagens passa por `sendThreadMessage(chatId, threadId, text, sourceLabel)`. A implementação padrão delega para `sendMessage(chatId, attributedText)`, ignorando `threadId`. Adaptadores de polling, rich-card, mídia, streaming e divisão por plataforma sobrescrevem esse limite para que o rótulo de origem opcional em texto simples seja escapado para a plataforma e repetido em cada objeto visível independentemente sem mutar o estado bruto da resposta.

Lida com preocupações transversais comuns: filtragem de remetente (allowlist / denylist), filtragem de grupo, debounce de entrada.

### Adaptadores por canal

| Adaptador       | Arquivo                                             | Transporte                                           | Notas                                                                                                          |
| --------------- | --------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| DingTalk        | `packages/channels/dingtalk/src/DingtalkAdapter.ts` | DingTalk Stream SDK WebSocket                        | Envia via POST `sessionWebhook`; imagens de mídia baixadas via API do DT, base64 no envelope.                  |
| WeChat (Weixin) | `packages/channels/weixin/src/WeixinAdapter.ts`     | iLink Bot HTTP long-poll                             | Envia via API proprietária `sendText` / `sendImage`; indicadores de digitação.                                 |
| Telegram        | `packages/channels/telegram/src/TelegramAdapter.ts` | Telegram Bot API long-poll (grammy)                  | Envia chunks HTML via `sendMessage`.                                                                           |
| Feishu          | `packages/channels/feishu/src/FeishuAdapter.ts`     | Feishu/Lark Stream WebSocket (padrão) ou HTTP webhook| Envia via Lark SDK como cartões interativos; o modo webhook requer `encryptKey` para verificação de assinatura HMAC. |
| GitHub          | `packages/channels/github/src/GithubAdapter.ts`     | GitHub Notifications API polling (`@octokit/rest`)   | Estende `PollingChannelBase`; dedup de janela de comentários baseada em cursor; posta comentários via Issues API. |
| GitLab          | `packages/channels/gitlab/src/GitlabAdapter.ts`     | GitLab Todos API polling (`@gitbeaker/rest`)         | Estende `PollingChannelBase`; despacha `todo.body` diretamente; a config `action_prompt_template` controla filtragem de eventos e renderização de metadados. |
| Email           | `packages/channels/email/src/email-channel.ts`      | IMAP polling + SMTP over TLS                           | Threads por remetente; admissões duráveis; destinatários restritos de resposta/proativo.                                                       |

Cada adaptador implementa:

1. Transporte de entrada (subscribe / poll para mensagens).
2. Construção do envelope (`{ senderId, groupId?, text, media?, raw }`).
3. Filtragem de remetente / grupo (delega para `ChannelBase`).
4. Serialização de saída (markdown → HTML / nativo do WeChat / nativo do DingTalk).
5. Ciclo de vida (start / shutdown).

### Matriz de adaptadores

| Adaptador    | Transporte                      | Identidade                                             | UX de Permissão                   | Configuração de aprovação automática            |
| ------------ | ------------------------------- | ------------------------------------------------------ | --------------------------------- | ----------------------------------------------- |
| **DingTalk** | WebSocket stream                | `senderStaffId` (+ `conversationId` opcional para grupos) | Botões inline via markdown do DT  | `ChannelConfig.approvalMode = 'auto' \| 'prompt'` |
| **WeChat**   | HTTP long-poll                  | `senderWxid` (+ `groupWxid` opcional)                  | Prompts apenas de texto com tokens de resposta | Mesma                                           |
| **Telegram** | Bot API long-poll               | `from.id` (+ `chat.id` opcional para grupos)           | Botões de teclado inline          | Mesma                                           |
| **Feishu**   | WebSocket stream / HTTP webhook | `sender.open_id` (+ `chat_id` opcional para grupos)    | Botões de cartão interativo       | Mesma                                           |
| **GitHub**   | Notifications API polling       | `user.id` numérico (imutável; login resolvido na conexão) | Comentário de erro + re-mention | `groups["*"].senders: 'allowlist' \| 'open'`      |
| **GitLab**   | Todos API polling               | `author.username` (minúsculas)                         | Log + re-mention                  | `groups["*"].senders: 'allowlist' \| 'open'`      |

> **Nota:** A coluna "UX de Permissão" descreve o recurso nativo de cada plataforma, mas nenhuma está conectada ainda — `AcpBridge.requestPermission` atualmente aprova automaticamente todas as solicitações (`packages/channels/base/src/AcpBridge.ts`), e `ChannelConfig.approvalMode` está declarado, mas ainda não é lido. A aprovação interativa está planejada (Fase 5).

## Fluxo de Trabalho

### Prompt de entrada

```mermaid
sequenceDiagram
    autonumber
    participant CH as Channel platform
    participant AD as Channel adapter
    participant CB as ChannelBase
    participant BR as DaemonChannelBridge
    participant SC as DaemonChannelSessionClient
    participant D as Daemon

    CH-->>AD: inbound message
    AD->>AD: build Envelope { senderId, groupId?, text, media? }
    AD->>CB: handleInbound(envelope)
    CB->>CB: sender / group gating
    CB->>CB: SessionRouter.resolve(...) → sessionId
    CB->>BR: prompt(sessionId, promptText, attachments?)
    BR->>SC: session.prompt({...})
    SC->>D: POST /session/:id/prompt
```

### Saída orientada por SSE

```mermaid
sequenceDiagram
    autonumber
    participant D as Daemon
    participant SC as DaemonChannelSessionClient
    participant BR as DaemonChannelBridge
    participant CB as ChannelBase
    participant AD as Channel adapter
    participant CH as Channel platform

    D-->>SC: SSE: session_update (agent_message_chunk)
    SC-->>BR: DaemonEvent
    BR-->>CB: emit 'textChunk' -> onResponseChunk (default no-op)
    BR-->>CB: prompt() resolves with the full response
    CB->>AD: sendThreadMessage(chatId, threadId, full response, sourceLabel)
    AD->>CH: sendText / sendMessage / sendChunk
```

### Aprovação automática de permissão

```mermaid
sequenceDiagram
    autonumber
    participant D as Daemon
    participant SC as DaemonChannelSessionClient
    participant BR as DaemonChannelBridge
    participant AD as Channel adapter

    D-->>SC: SSE: permission_request
    SC-->>BR: DaemonEvent
    alt config.approvalMode == 'auto'
        alt daemon advertises session_permission_vote
            BR->>SC: session.respondToSessionPermission({...})
        else host does not advertise it
            BR->>SC: session.respondToPermission({...})
        end
    else 'prompt'
        BR-->>AD: emit 'permissionRequest' (renders chat-native UI)
        AD->>BR: user picks option → respondToPermission
    end
```

## Estado e Ciclo de Vida

- O `DaemonChannelBridge` vive durante o tempo de vida do adaptador de canal; as sessões dentro dele vivem de acordo com o `SessionScope` configurado.
- Cada sessão ativa reconecta automaticamente se o SSE cair — `DaemonSessionClient.events()` rastreia `lastSeenEventId` para que o replay seja correto.
- `shutdown()` fecha todas as sessões ativas e o transporte subjacente (WebSocket / long-poll do canal).
- O stream WebSocket do DingTalk suporta server-push; o long-poll do WeChat requer uma estratégia de backoff em respostas ociosas; o long-poll do Telegram tem um parâmetro `timeout` embutido.

### Seleção de runtime e recarga de configurações

O `ChannelWorkerManager` de longa duração possui a seleção consolidada do daemon e os supervisores agrupados por workspace. Uma seleção explícita com `--channel` tem precedência e permanece fail-fast. Na inicialização sem flag, a configuração `serve.channels` de cada workspace registrado e confiável é restaurada; isso carrega dinamicamente o runtime de canal, reserva o pidfile do serviço, resolve a propriedade do workspace e inicia os workers selecionados. O workspace que listou um nome resolve um empate de propriedade ambíguo, e um nome irresolúvel contribuído por um workspace não primário é descartado com um log em vez de falhar toda a restauração. `all` permanece apenas do primário. Um workspace não primário confiável registrado após a inicialização restaura seus próprios nomes uma vez por execução do daemon — não novamente quando é removido e registrado de volta, nem quando sua confiança é rematerializada — e nem sob uma seleção explícita de `--channel`, que registros posteriores nunca estendem, nem após `DELETE /workspace/channel` ter parado a hospedagem, nem enquanto uma restauração de inicialização recusada por conflito de lease de serviço de canal persistir (mesmo após o registro do detentor desaparecer; a corrida transitória de "already starting" não é travada), até que um `PUT /workspace/channel` faça commit novamente ou o daemon reinicie. O registro não aguarda essa restauração, que adiciona os nomes do workspace à seleção consolidada em uma alteração, uma restauração atrasada por vez. Sem nenhuma dessas fontes — um `--channel` explícito, uma restauração de `serve.channels` na inicialização ou o registro de um workspace que configura seu próprio `serve.channels` — o primeiro `PUT /workspace/channel` com gate estrito realiza inicialização preguiçosa. `GET /workspace/channel` lê o snapshot do manager e `DELETE /workspace/channel` o interrompe de forma idempotente. Os helpers do SDK são `getChannelWorkerControl()`, `setChannelWorkerSelection()` e `stopChannelWorker()`; a entrada CLI é `qwen channel set` mais as variantes remotas `status` e `stop`.

Nomes de inicialização armazenados devem ser não vazios, não ter espaços em branco no início ou no fim e não conter caracteres de controle inseguros ou invisíveis. Entradas inválidas são ignoradas individualmente e registradas por índice do array; o daemon não as ajusta para outro nome de instância nem reescreve as configurações. Os argumentos do worker usam `--channel=<value>`, o que mantém um traço inicial no nome. O gerenciamento de canal continua reportando as configurações de inicialização persistidas e o estado de runtime real.

Um campo de inicialização inválido ou um erro de validação ou de lease antes dos workers iniciarem ignora a restauração automática e registra sua fonte `serve.channels` sem descartar configurações não relacionadas. Após uma falha na inicialização do worker, o daemon continua apenas se a limpeza for bem-sucedida. Uma restauração orientada por configurações é enfileirada na lane de controle e resolvida em background, então a prontidão do runtime é publicada antes que os adaptadores se conectem e o timeout global de inicialização do runtime não a limita; o próprio `startupTimeoutMs` do supervisor ainda o faz. Paradas de worker não confirmadas seguem o caminho existente de falha de inicialização, e o lease do serviço permanece mantido enquanto a terminação do worker não é confirmada. Uma inicialização explícita com `--channel` mantém o caminho síncrono e o timeout global de inicialização do runtime. Inspecione o log do daemon para tentativas de restauração ignoradas ou com falha.

O daemon lê as configurações de canal do `settings.json` quando cada worker inicia (`packages/cli/src/commands/channel/daemon-worker.ts` → `loadSettings` → `loadChannelsConfig`). `POST /workspace/channel/reload` relê essas configurações e força a reconciliação da seleção consolidada. Todas as mutações de ciclo de vida compartilham uma única fila FIFO. Grupos de workspace inalterados sobrevivem à substituição ordinária de seleção; grupos alterados param e iniciam sequencialmente enquanto o lease de PID do serve permanece mantido.

Se uma substituição falhar, os workers recém-iniciados são interrompidos e os workers antigos são restaurados antes que a requisição retorne. Um supervisor que não consegue observar a saída após SIGTERM e SIGKILL retém sua referência filha e falha na parada; o manager mantém o lease de PID e nunca inicia um segundo worker. A configuração e o roteamento de webhook mudam apenas quando o commit da seleção é bem-sucedido. As seleções de runtime são locais ao processo e desaparecem na reinicialização do daemon.

Falhas no `connect()` do adaptador são reportadas separadamente dos erros de ciclo de vida do worker. O worker inicia o `connect()` de cada adaptador configurado concorrentemente, depois reporta cada falha delimitada e com credenciais redigidas pelo IPC de startup uma de cada vez, aguardando o reconhecimento do supervisor antes de enviar o próximo relatório; uma falha rápida é portanto reportada sem aguardar um irmão mais lento se conectar. Canais conectados são publicados na ordem configurada, independente da ordem de conclusão. Um worker parcialmente conectado permanece em execução e expõe `startupFailures` em seu snapshot. Se todo adaptador em uma tentativa dinâmica falhar, a resposta `502 channel_worker_start_failed` carrega falhas tentadas anotadas com workspace enquanto `state` reflete o resultado do rollback; respostas GET subsequentes não retêm a tentativa. Uma inicialização explícita com `--channel` sem nenhum adaptador conectado continua sendo fail-fast. Uma falha de inicialização derivada de configurações é registrada e permite que o daemon continue após a limpeza ser bem-sucedida; é resolvida em background e não está sujeita ao timeout global de inicialização do runtime. O `code` opcional do adaptador é apenas diagnóstico, e a `phase` atual é `connect`.

Um `DELETE /workspaces/:workspace/channels/:name` explícito também pode convergir um Channel cuja configuração esteja ausente do escopo de configurações resolvidas do workspace; essa extensão do contrato de `DELETE` é anunciada sob a tag de capability `channel_delete_config_loss_convergence`. A convergência requer que a visão mesclada de configurações que o Worker resolve (escopos system + user + workspace) não mantenha mais uma entrada de configuração válida para o Channel — uma entrada que a visão de leitura filtra, como um valor escalar legado, não executa nada e conta como perdida. O runtime deve então estar resolvido e seja silencioso sobre o Channel (sem seleção consolidada e sem Worker) ou confirmar exatamente um proprietário Worker consolidado no Workspace selecionado; quando um proprietário existe, ele é parado antes que a seleção de inicialização persistida mantida nesse escopo seja removida. A visão mesclada é relida após a parada, então uma configuração que reaparece em outro escopo durante ela falha com `channel_settings_conflict` em vez de convergir. Uma seleção de inicialização persistida em outro escopo (por exemplo, o arquivo do workspace primário) não é removida. Um Channel cuja configuração a visão mesclada ainda mantém em um escopo que o escopo de configurações de canal do Workspace selecionado não possui — um configurado apenas no escopo do usuário enquanto o Workspace selecionado é um diretório de projeto — reporta `channel_instance_not_found` com o runtime intacto; um Workspace cujo diretório é o diretório home do usuário resolve seu escopo de configurações de canal para o arquivo compartilhado do usuário, então um Channel de escopo do usuário é configurado lá e um `DELETE` explícito o remove. Um manager de Worker ainda iniciando ou reconciliando é lido como silencioso sem sê-lo, então um delete chegando no meio da transição é rejeitado com `channel_service_conflict` e pode ser tentado novamente quando o manager se resolver; propriedade de runtime desconhecida, ambígua, não consolidada ou estrangeira é rejeitada da mesma forma. Verificações de revisão e falhas de parada de Worker ainda se aplicam. Se configuração, seleção de inicialização e runtime estiverem todos ausentes, a deleção é idempotente. Ler uma configuração ausente não aciona limpeza. Channels consolidados restantes ainda devem resolver através da reconciliação existente do manager; se outro Channel selecionado também perdeu sua configuração, a deleção pode falhar sem convergir o alvo. Quando dois Channels selecionados perderam ambos sua configuração, cada `DELETE` falha com `channel_workspace_mismatch` nomeando o outro; parar toda a hospedagem de Channel primeiro (`DELETE /workspace/channel`) permite que ambas as deleções converjam.

## Dependências

- `packages/channels/base/` — `ChannelBase`, `PollingChannelBase`, `DaemonChannelBridge`, `types.ts` (`ChannelConfig`, `Envelope`, `SessionScope`, `ChannelPlugin`).
- `packages/sdk-typescript/src/daemon/` — `DaemonSessionClient` e relacionados.
- SDKs por canal: `@dingtalk/stream` (DingTalk), HTTP iLink Bot proprietário (Weixin), `grammy` (Telegram), `@octokit/rest` (polling do GitHub), `@gitbeaker/rest` (polling do GitLab).

## Configuração

`ChannelConfig` (de `packages/channels/base/src/types.ts`):

| Parâmetro                                | Efeito                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `sessionScope`                           | `'user'` (remetente + chat), `'chat_thread'` (canal + chatId + threadId) ou `'single'` (uma sessão compartilhada por canal). O `'thread'` legado é preservado quando já configurado, mas não é oferecido para novas configurações do Web Shell. |
| `multiSession`                           | Tarefas nomeadas apenas do daemon para `sessionScope: 'user'`. O catálogo do proprietário é persistido abaixo do diretório de estado do workspace/canal; tarefas podem ser executadas concorrentemente, podem optar por worktrees Git por tarefa, comandos de cancelamento e permissão permanecem correlacionados à tarefa exata, e resultados e superfícies interativas identificam sua tarefa de origem. Webhooks, backfill de histórico de grupo e loops permanecem excluídos. |
| `approvalMode`                           | `'auto'` (resposta automática) / `'prompt'` (renderiza UI).                                                 |
| `allowlist?: string[]`                   | IDs de remetente permitidos; ausente = aberto.                                                              |
| `denylist?: string[]`                    | IDs de remetente negados.                                                                                   |
| `daemon: { baseUrl, token?, clientId? }` | Encaminhado para `DaemonChannelSessionFactory`.                                                             |

Chaves específicas do canal são adicionadas por cima (DingTalk: `streamCredentials`; WeChat: `ilinkUrl`, `botId`; Telegram: `botToken`; Feishu: `clientId` (appId), `clientSecret` (appSecret), `verificationToken`, `encryptKey` (modo webhook)).

## Ressalvas e Limitações Conhecidas

- **Os canais não importam diretamente `@qwen-code/sdk`.** Eles passam por `ChannelBase` → `DaemonChannelBridge` → `DaemonChannelSessionClient` (que a bridge constrói a partir do SDK). A indireção permite que a bridge troque implementações, como um stub de teste, sem exigir alterações nos canais.
- **A UX de permissão é por canal.** O DingTalk usa botões de markdown; o WeChat é apenas texto; o Telegram usa teclados inline; o Feishu usa botões de cartão interativo. (Todos atualmente aprovam automaticamente via `AcpBridge`; a aprovação interativa está planejada). Ainda não há uma abstração comum de "widget de permissão interativa".
- **A aprovação automática é uma decisão do lado do deployment**, não do lado do daemon. A política `permission_mediation` do daemon ainda se aplica; a aprovação automática significa apenas que o canal responde sem solicitar ao humano. Não combine `auto` com fluxos de grau `enforce`.
- **Os limites de taxa / limites de tamanho de mensagem por canal são responsabilidade do adaptador.** O `DaemonChannelBridge` lida apenas com o chunking; ultrapassar o limite de tamanho por mensagem do WeChat ou o limite de flood do Telegram é responsabilidade do adaptador.
- **Sem reverse-call de DingTalk / WeChat / Telegram / Feishu** — os canais são unidirecionais (chat → daemon → chat). O caminho de push nativo da plataforma de IM, como um callback de cartão do DingTalk, ainda não está conectado à bridge.

## Referências

- `packages/channels/base/src/DaemonChannelBridge.ts`
- `packages/channels/base/src/ChannelBase.ts`
- `packages/channels/base/src/types.ts`
- `packages/cli/src/serve/channel-worker-manager.ts` (ciclo de vida de seleção + serialização)
- `packages/cli/src/serve/channel-worker-group.ts` (reconciliação diferencial por workspace)
- `packages/cli/src/serve/channel-worker-supervisor.ts` (supervisão de processos filhos)
- `packages/cli/src/serve/routes/workspace-channel-control.ts` (recurso GET/PUT/DELETE/reload)
- `packages/channels/dingtalk/src/DingtalkAdapter.ts`
- `packages/channels/weixin/src/WeixinAdapter.ts`
- `packages/channels/telegram/src/TelegramAdapter.ts`
- `packages/channels/plugin-example/` (scaffold de plugin de referência)
- Guia de plugin de canal: [`../channel-plugins.md`](../channel-plugins.md).
- Referência do SDK: [`13-sdk-daemon-client.md`](./13-sdk-daemon-client.md).

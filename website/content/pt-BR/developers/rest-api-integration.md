# Guia de integração com a API REST

Para equipes que estão integrando o Qwen Code em seu próprio produto via HTTP: execute `qwen serve`
como backend e controle a partir do seu próprio front end.

Esta página é o ponto de entrada. A [referência da API REST do daemon](./daemon-rest-api-reference.md) cobre a superfície de integração estável e vincula ao seu contrato OpenAPI 3.1. O protocolo completo é
[`qwen-serve-protocol.md`](./qwen-serve-protocol.md); os detalhes internos são o
[deep dive do daemon](./daemon/00-index.md); um passo a passo executável em TypeScript está em
[`examples/daemon-client-quickstart.md`](./examples/daemon-client-quickstart.md).

## Quais caminhos existem

Sete maneiras de construir sobre o daemon, separadas por uma pergunta — **quanto do
front end você controla?**

| Caminho                                | Você controla                     | Status                                                                                                                                                                                                                         |
| -------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| daemon + Web Shell integrado           | nada — use como entregue          | disponível hoje ([guia do usuário](../users/qwen-serve.md))                                                                                                                                                                    |
| daemon `--no-web` + sua própria UI     | o front end inteiro               | disponível hoje — **esta página**                                                                                                                                                                                              |
| daemon + Web Shell com marca própria   | marca, não código                 | não construído ([#11357](https://github.com/QwenLM/qwen-code/issues/11357))                                                                                                                                                    |
| daemon + build do Web Shell auto-hospedado | o build do front end          | não construído ([#11358](https://github.com/QwenLM/qwen-code/issues/11358))                                                                                                                                                    |
| daemon via SDK `DaemonClient`          | código do cliente, nunca HTTP puro | disponível hoje ([TS](./sdk-typescript.md), [Java](./sdk-java.md)) — o [Python SDK](./sdk-python.md) é apenas transporte por processo e não tem cliente daemon, então uma integração Python usa o caminho 2 via HTTP puro      |
| daemon via bridge MCP                  | nada — outro agente o controla    | disponível como `qwen-serve-mcp` em ` @qwen-code/sdk` — veja [Acionar o daemon via MCP](#acionar-o-daemon-via-mcp)                                                                                          |
| componentes Web Shell embarcáveis      | seu app e servidor; o QC fornece a UI de chat | interno ao workspace (ainda não no npm) — compile a partir do monorepo, veja [Embutir o Web Shell](#embutir-o-web-shell)                                                                                             |

O `qwen -p` headless e o ACP via stdio para editores são caminhos de integração
separados. Canais e extensões também podem ser executados pelo daemon; consulte o
[guia de canais](../users/features/channels/overview.md) e a
[referência de extensões](./qwen-serve-protocol.md#extension-management-v2-wire-contract).

### Acionar o daemon via MCP

` @qwen-code/sdk` publica o `qwen-serve-mcp`, um servidor MCP stdio que mapeia suas
ferramentas para um daemon em execução. Inicie `qwen serve` e adicione este servidor a qualquer cliente MCP
no Node.js 22 ou mais recente:

```json
{
  "mcpServers": {
    "qwen-serve-bridge": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "-p", " @qwen-code/sdk", "qwen-serve-mcp"],
      "env": {
        "QWEN_DAEMON_URL": "http://127.0.0.1:4170",
        "QWEN_DAEMON_TOKEN": "<your-token>",
        "QWEN_WORKSPACE_CWD": "/path/to/your/project"
      }
    }
  }
}
```

`QWEN_DAEMON_URL` usa como padrão `http://127.0.0.1:4170`;
`QWEN_DAEMON_TOKEN` carrega o token bearer do daemon quando a autenticação está
habilitada; e `QWEN_WORKSPACE_CWD` opcionalmente fornece o workspace padrão para
criação de sessão — o caminho já deve estar registrado no daemon (inicie
com `--workspace <path>`), porque o valor é encaminhado literalmente como
`cwd` do `POST /session` e um caminho não registrado faz com que toda
ferramenta de estabelecimento de sessão falhe com `400 workspace_mismatch`; deixe não definido para
usar o workspace primário. Estes nomes são lidos pela bridge MCP. O daemon
e os adaptadores TUI usam `QWEN_DAEMON_WORKSPACE` para sua
substituição de workspace; eles também leem `QWEN_DAEMON_URL` e `QWEN_DAEMON_TOKEN`.
Deixe `QWEN_BRIDGE_ALLOW_GLOBAL_SCOPE` não definido a menos que o cliente MCP seja confiável
para realizar escritas restritas. Defina como `true` para habilitar exatamente: os
modos de aprovação `auto-edit`, `auto` e `yolo` mais qualquer escrita de modo de aprovação com `persist: true`;
alternância de ferramentas do workspace; reinício de servidor MCP; e
escritas de memória e agente de escopo global. Alternar entre `plan` e `default`
e escritas de memória de escopo do workspace funcionam sem isso. O [README da bridge](https://github.com/QwenLM/qwen-code/blob/main/packages/sdk-typescript/src/daemon-mcp/serve-bridge/README.md) do pacote
lista cada ferramenta e a API programática.

### Embutir o Web Shell

Use ` @qwen-code/web-shell` quando sua aplicação React deve controlar a página e o
servidor enquanto o Qwen Code fornece a UI de chat. O pacote é interno ao workspace
por enquanto — nenhum passo de publicação o envia para o npm ainda — então compile-o a partir do
[monorepo](https://github.com/QwenLM/qwen-code) e dependa dele por caminho, da
mesma forma que `packages/web-templates` o consome:

```bash
cd qwen-code
npm ci
npm run build --workspace= @qwen-code/web-shell
```

Então em sua aplicação:

```bash
npm install @qwen-code/sdk react react-dom
npm install file:../qwen-code/packages/web-shell
```

```tsx
import { WebShellWithProviders } from ' @qwen-code/web-shell';

<WebShellWithProviders
  baseUrl="https://daemon.example.com"
  token={daemonToken}
  sessionId={sessionId}
  sessionContext={{ kind: 'standalone' }}
/>;
```

Esta conexão direta do navegador é adequada apenas para o modelo confiável
de operador único descrito abaixo: o `token` concede ao navegador autoridade total
do daemon. Quando a aplicação e o daemon usam origens diferentes, inicie
o daemon com `--allow-origin <application-origin>`; uma origem não-loopback
também requer um token bearer, e o daemon se recusa a iniciar sem um —
veja [Iniciar o daemon](#iniciar-o-daemon). O pacote também exporta
providers para compartilhar uma sessão do daemon entre várias views e um
` @qwen-code/web-shell/transcript` separado para renderização de transcrição
somente leitura. Veja o
[README do pacote](https://github.com/QwenLM/qwen-code/blob/main/packages/web-shell/README.md)
para essas variantes e o contrato de props.

## Duas coisas para saber antes de projetar

**O daemon não executa inferência no próprio processo.** Ele cria processos filhos
`qwen --acp` e faz a mediação entre eles e o HTTP. Ele executa o script de entrada
da CLI sob o mesmo binário do Node, usando `QWEN_CLI_ENTRY` ou, caso contrário,
`process.argv[1]`. Um backend Node embarcado deve apontar `QWEN_CLI_ENTRY` para o
script de entrada da CLI Qwen instalada; não há busca por `qwen` no `PATH`. Um
ponto de entrada ausente se manifesta como `MissingCliEntryError`.

No estado estável, há **um processo filho por runtime de workspace ativo**, não um
por sessão. Cada sessão em um workspace multiplexa nesse processo filho e
compartilha seu processo, estado OAuth, cache de arquivos e análise de memória
hierárquica. Portanto, o domínio de falha é o workspace: se o processo filho sai,
todas as sessões multiplexadas nele são encerradas juntas. Dimensione o contêiner
para o daemon mais um processo filho por workspace registrado, com margem para um
processo filho extra por runtime durante uma troca de canal. Quando as sessões
devem falhar independentemente, execute daemons separados —
`--max-sessions` limita a concorrência, não o raio de impacto.

**A autenticação é de operador único.** O token bearer do runtime concede acesso a
toda a API protegida por bearer, e um chamador de loopback confiável obtém
autoridade total, incluindo execução de código como o usuário do daemon. Não há
modelo de principal por usuário final. Se você está colocando
isto atrás de um produto multiusuário, seu backend é responsável pela identidade
do usuário e não deve passar o token do daemon para navegadores. Implantações containerizadas devem aplicar as
mesmas regras de listener, token e origem do navegador. Implantações multi-tenant também
requerem um orquestrador externo com daemons separados para principais de segurança
independentes — veja
[Antes de expor](../users/qwen-serve.md#before-you-expose-it)
e
[Implantação multi-sessão e multi-workspace](../users/qwen-serve-sessions.md#multi-session--multi-workspace-deployment)
no guia do usuário.

A entrada de webhook de canal configurado (`POST /channels/:channelName/webhooks/:source`)
usa sua própria autenticação `x-qwen-webhook-secret` antes da autenticação
bearer; ela permanece inerte até que uma fonte de webhook de canal seja configurada.

## Iniciar o daemon

Gere o token uma vez no terminal 1. O builtin do shell o imprime para que você possa
colar o mesmo valor no prompt oculto mostrado abaixo em cada outro terminal:

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
printf 'Copy this token to the other terminals: %s\n' "$QWEN_SERVER_TOKEN"
export DAEMON_URL=http://127.0.0.1:4170
```

Terminal 1 — este comando bloqueia, então deixe-o executando:

```bash
qwen serve --no-web --require-auth \
  --hostname 0.0.0.0 --port 4170 \
  --workspace /srv/project
```

Em cada outro terminal, cole o token impresso pelo terminal 1 quando `read`
solicitar. Isso mantém o token fora do histórico do shell e dos argumentos
de processos filhos:

```bash
read -rsp 'QWEN_SERVER_TOKEN: ' QWEN_SERVER_TOKEN; printf '\n'
export QWEN_SERVER_TOKEN
export DAEMON_URL=http://127.0.0.1:4170
```

`DAEMON_URL` é a URL base de loopback que cada comando de cliente abaixo usa — exporte
com o mesmo valor, em cada terminal onde executá-los — e corresponde a
`servers[0].url` no [artefato OpenAPI](./daemon-rest-api-reference.md). O
daemon ainda vincula `0.0.0.0` para que um host remoto possa alcançá-lo, mas não aponte
`DAEMON_URL` para esse host em texto plano: um token bearer que pode controlar um shell é
legível por qualquer um no caminho. Alcançe um host não-loopback via TLS (veja abaixo).

`--no-web` preserva as rotas listadas abaixo, mas desabilita os ativos do Web Shell e
superfícies dependentes: no macOS, as rotas `/live/*` e o socket `/live/host`, e em
todas as plataformas `GET /mcp-app-sandbox`. Passe o token por variável de ambiente em vez de
`--token`, que é legível por qualquer usuário local através de `/proc/<pid>/cmdline`.

Os exemplos Bash abaixo passam o cabeçalho Authorization através de um descritor de arquivo
usando o builtin `printf` do shell, mantendo o token fora dos argumentos do curl.
Eles requerem Bash, curl e jq. Para acesso entre dispositivos, termine TLS conforme
descrito em [HTTPS / TLS para acesso móvel e entre dispositivos](../users/qwen-serve-security.md#https--tls);
o daemon então serve `https://` na mesma porta, então re-exporte `DAEMON_URL`
com o esquema `https://` antes de executar os comandos abaixo.

## As rotas que uma integração realmente usa

A maior parte do que o daemon registra existe para acionar o Web Shell — operações
git, instalação de extensões, confiança de workspace, voz, tarefas agendadas — e
muda com essa UI. O subconjunto abaixo é uma ordem de grandeza menor.

Estas são as rotas que uma integração REST precisa. Trate o restante como interno.

### Descoberta

| Rota                                                             | Finalidade                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [`GET /health`](./qwen-serve-protocol.md#get-health)             | Sonda de atividade                                                             |
| [`GET /capabilities`](./qwen-serve-protocol.md#get-capabilities) | Pré-voo — leia `workspaceCwd` e `policy.permission` antes de qualquer outra coisa |

### Ciclo de vida de sessão

| Rota                                                                                                                                               | Finalidade                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [`POST /session`](./qwen-serve-protocol.md#post-session)                                                                                              | Criar. Envie `sessionScope: "thread"` para uma conversa independente |
| [`POST /sessions/catalog`](./qwen-serve-protocol.md#post-sessionscatalog)                                                                             | Páginas de workspace independentes com replay opcional de ETag por membro      |
| [`DELETE /session/:id`](./qwen-serve-protocol.md#delete-sessionid)                                                                                    | Fechar. A sessão persistida sobrevive e pode ser recarregada             |
| [`POST /session/:id/load`](./qwen-serve-protocol.md#post-sessionidload) · [`POST /session/:id/resume`](./qwen-serve-protocol.md#post-sessionidresume) | Restaurar uma sessão persistida                                      |
| [`POST /session/:id/heartbeat`](./qwen-serve-protocol.md#post-sessionidheartbeat)                                                                  | Adiar o ceifador de inatividade                                      |
| [`PATCH /session/:id/metadata`](./qwen-serve-protocol.md#patch-sessionidmetadata)                                                                  | Metadados da sessão                                                  |
| [`POST /session/:id/model`](./qwen-serve-protocol.md#post-sessionidmodel)                                                                             | Trocar modelo dentro do serviço vinculado                            |
| [`GET /session/:id/status`](./qwen-serve-protocol.md#get-sessionidstatus)                                                                             | Status do runtime                                                    |

### Prompts e streaming

| Rota                                                                              | Finalidade                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [`POST /session/:id/prompt`](./qwen-serve-protocol.md#post-sessionidprompt)       | Submeter. Retorna `202` na **admissão**, não na conclusão |
| [`POST /session/:id/cancel`](./qwen-serve-protocol.md#post-sessionidcancel)                                                                                             | Cancelar apenas o prompt ativo                                                             |
| [`POST /session/:id/retry-now`](./qwen-serve-protocol.md#post-sessionidretry-now)                                                                                       | Pular a espera de backoff de retry ativo do modelo                                                  |
| [`GET /session/:id/events`](./qwen-serve-protocol.md#get-sessionidevents-sse)                                                                                           | Stream SSE. Inscreva-se **antes** de fazer o prompt                                                |
| [`GET /session/:id/transcript`](./qwen-serve-protocol.md#get-sessionidtranscript) | Histórico de conversas                                  |
| [`GET /session/:id/context`](./qwen-serve-protocol.md#get-sessionidcontext)                                                                                             | Modelo de nível superior, modo e estado de opções de configuração; subagentes virtuais retornam um `state` vazio |
| [`GET /session/:id/export`](./qwen-serve-protocol.md#get-sessionidexport) · [`GET /session/:id/pending-prompts`](./qwen-serve-protocol.md#get-sessionidpending-prompts) | Exportar a transcrição persistida · listar prompts enfileirados                                     |

### Permissões

| Rota                                                                               | Finalidade                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`POST /session/:id/permission/:requestId`](./qwen-serve-protocol.md#post-sessionidpermissionrequestid) | Responder a um `permission_request`. Roteado para o runtime que possui a sessão e nunca faz fallback para a bridge primária; um proprietário não-primário não confiável é rejeitado, enquanto um proprietário primário não confiável prossegue para a política de permissão ativa                                                |
| [`POST /permission/:requestId`](./qwen-serve-protocol.md#post-permissionrequestid) | Forma global do processo, conectada apenas ao bridge do workspace **primário**: retorna `404` para uma sessão pertencente a outro runtime registrado, com o mesmo corpo de um voto perdido sob a política padrão `first-responder` — portanto, um `404` aqui não significa por si só que a solicitação já foi respondida |

### Contexto de workspace somente leitura

| Rota                                                                                                         | Finalidade                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`GET /file`](./qwen-serve-protocol.md#get-file) · [`GET /file/bytes`](./qwen-serve-protocol.md#get-filebytes)                                         | Ler um arquivo ou um intervalo de bytes                                                                                                        |
| [`GET /stat`](./qwen-serve-protocol.md#get-stat) · [`GET /list`](./qwen-serve-protocol.md#get-list) · [`GET /glob`](./qwen-serve-protocol.md#get-glob) | Metadados de caminho, listagem de diretório, glob                                                                                              |
| [`GET /workspace/tools`](./qwen-serve-protocol.md#get-workspacetools)                                                                                  | Ferramentas reportadas pelo processo filho ACP ativo; sem um, a resposta tem `acpChannelLive: false`, `tools: []` e um erro `not_started` |

Quando uma sessão ao vivo está esperando em backoff de retry do modelo, `GET /session/:id/status`
(e linhas de sessão de workspace ativo / estado ao vivo) carrega um objeto opcional
`retryStatus` enquanto o stream SSE da sessão emite frames `retry_status`:
`{sessionId, active: true, attempt, maxRetries, delayMs, retryAt, statusCode?, phase?, errorMessage?}`
seguido por `{sessionId, active: false}` uma vez que o retry é limpo. O estado é
apenas ao vivo e nunca persistido; `POST /session/:id/retry-now` pula a espera.

O uso de token não faz parte desta superfície: para uma sessão de nível superior,
`GET /session/:id/context` retorna o modelo ao vivo, modo e
estado de opções de configuração. Um id de sessão virtual com prefixo `subagent.` resolve
contra seu runtime pai e retorna um objeto `state` vazio. Contadores de uso
ficam em `GET /session/:id/context-usage`, uma rota que este contrato não especifica
— ela carrega a tag de capability `session_context_usage` e é descrita apenas
nas [notas do ciclo de vida de sessão](./daemon/08-session-lifecycle.md#context-usage-session_context_usage-capability-tag) internas.

## Fluxo mínimo

**1. Pré-voo.** Leia `workspaceCwd` (para poder omitir `cwd` na criação) e
`policy.permission` (para saber quem pode responder a solicitações de permissão).

```bash
curl -sH @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") "$DAEMON_URL/capabilities"
```

**2. Criar uma sessão.** Use `sessionScope: "thread"` a menos que os chamadores devam
compartilhar uma conversa — o `"single"` padrão faz uma segunda criação no mesmo
workspace _reutilizar_ a sessão existente, serializando chamadores não relacionados
através de uma fila.

```bash
SESSION_JSON="$(curl -sX POST "$DAEMON_URL/session" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") -H 'Content-Type: application/json' \
  -d '{"sessionScope":"thread"}')" || echo "create failed (curl exit $?)" >&2
printf '%s\n' "$SESSION_JSON"
SID="$(printf '%s' "$SESSION_JSON" | jq -er '.sessionId // empty')"
export SID
: "${SID:?no sessionId in the create response}"
# → {"sessionId":"…","workspaceCwd":"/srv/project","attached":false}
```

**3. Inscrever-se antes de fazer o prompt.** Execute isso em um segundo terminal com o mesmo
`QWEN_SERVER_TOKEN` e `DAEMON_URL`, e com `SID` definido como o `sessionId` que o passo
2 imprimiu: exports não cruzam terminais, então re-exporte o token e
`DAEMON_URL` lá e defina `SID` como esse `sessionId` você mesmo. Não cole o
bloco de volta no terminal 1 — sua atribuição `SID=` sobrescreveria o valor que os
passos 4-6 usam. `Last-Event-ID: 0` faz replay a partir do
evento retido mais antigo, que é como você captura eventos disparados entre a criação e
a inscrição — notavelmente `model_switch_failed`. Em um **attach** (o `sessionScope: "single"`
padrão reutilizando uma sessão existente), esse evento é o único sinal de que um
`modelServiceId` inválido foi rejeitado, porque a falha é deliberadamente não propagada
como um erro HTTP. Em uma **criação nova** que carrega
`modelServiceId` — que o corpo do passo 2 não carrega — o corpo `200` também carrega
`modelApplied`, `false` quando a troca foi rejeitada, e esse é o determinístico para agir, em vez de um evento em um anel limitado. Uma criação
que não carrega nem `modelServiceId` nem `startupConfig` não tem sua própria chave `modelApplied`
— uma que coalesceu com um spawn em andamento reporta o `modelApplied` do proprietário do spawn,
que é por isso que o sinal de attach para agir permanece
`model_switch_failed`.

Para confirmar uma seleção de inicialização em vez de usar troca best-effort legada,
faça pré-voo de `session_startup_config` e envie `startupConfig: { modelServiceId,
reasoningEffort? }`. A criação somente de modelo funciona sem controle de raciocínio; um
esforço não suportado explícito falha com `422 startup_config_rejected` em vez de
retornar `modelApplied: false`. A inicialização não escreve padrões compartilhados.

```bash
# terminal 2 — re-exporte o que você precisa; variáveis de shell não cruzam terminais
# export QWEN_SERVER_TOKEN='<the token from step 1>'
# export DAEMON_URL=http://127.0.0.1:4170
SID='<sessionId from step 2>'
curl -N "$DAEMON_URL/session/$SID/events" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") \
  -H 'Accept: text/event-stream' -H 'Last-Event-ID: 0'
```

Cada linha `data:` é um envelope completo em uma linha; o `type` do envelope corresponde
à linha `event:`.

O replay é limitado por `--event-ring-size` e um orçamento fixo de 8 MiB por assinatura.
Se o stream emitir `state_resync_required` com
`reason: "replay_budget_exceeded"`, recupere através de `POST /session/:id/load`
em vez de tratar o replay como completo.

**4. Prompt.** `202` significa admitido, não finalizado. Correlacione `turn_complete` /
`turn_error` no stream por `promptId`. Leia `stopReason` em `turn_complete`;
em `turn_error`, leia `message` e qualquer `code` / `errorKind` opcional — consulte
[`POST /session/:id/prompt`](./qwen-serve-protocol.md#post-sessionidprompt).

```bash
curl -sX POST "$DAEMON_URL/session/$SID/prompt" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") -H 'Content-Type: application/json' \
  -d '{"prompt":[{"type":"text","text":"What does src/main.ts do?"}]}'
# → 202 {"promptId":"…","lastEventId":42}
```

**5. Responder a solicitações de permissão.** Quando o agente quer executar uma ferramenta _e seu
modo de aprovação pede confirmação_, ele emite `permission_request` e o turno
bloqueia até que alguém responda ou você cancele — **por padrão não há timeout**
(`--permission-response-timeout-ms` padrão é `0` = espera indefinida), então uma
solicitação não respondida continua ocupando um slot na fila de prompts da sessão até que você
cancele ou feche a sessão. Configure seu próprio deadline se o fluxo precisar de um.

O modo é a configuração própria do processo filho Qwen `tools.approvalMode`, resolvida a partir das
configurações do host do daemon e do diretório `--workspace`; o daemon não fixa
nada no spawn. Seu padrão é `auto`, que aprova uma classe de chamadas de ferramenta
sem perguntar — essas não publicam `permission_request` — e ainda pergunta
para o restante. Uma pasta de workspace não confiável é forçada para `default` (perguntar),
e é por isso que uma implantação vê esses eventos e outra não vê nenhum, e
`GET /capabilities` reporta a política de mediação de votos em vez do modo de aprovação,
então o pré-voo não dirá em qual postura você está. Se sua
integração depende de gate de aprovação, fixe `tools.approvalMode` explicitamente e
decida de antemão como ela responde: a auto-aprovação já pode estar em vigor sem
que ninguém a tenha escolhido.

Responda na rota de escopo da sessão: ela alcança o workspace proprietário sempre que
exatamente um runtime ao vivo possui a sessão, e nunca faz fallback para a bridge
primária. Um proprietário não-primário não confiável retorna `403 untrusted_workspace`; o
runtime primário é isento desta verificação de confiança, então um proprietário primário não confiável
pode aceitar o voto. Um proprietário não resolvido faz fail closed em vez de votar no
runtime errado — `404 session_not_found`, `500 ambiguous_session_owner`, ou
`503 workspace_runtime_unavailable` com `Retry-After: 1` (retry; o voto não foi
registrado). Copie `data.requestId` do evento `permission_request` e
defina-o antes de votar:

```bash
export REQUEST_ID='<data.requestId>'
curl -sX POST "$DAEMON_URL/session/$SID/permission/$REQUEST_ID" \
  -H @<(printf 'Authorization: Bearer %s\n' "$QWEN_SERVER_TOKEN") -H 'Content-Type: application/json' \
  -d '{"outcome":{"outcome":"selected","optionId":"proceed_once"}}'
```

**6. Fechar.** `DELETE /session/$SID` → `204`. A sessão em disco é retida.

## Operações

| Preocupação        | Onde                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Limites de concorrência | `--max-sessions`, `--max-total-sessions`; criações acima do limite retornam `503` com `Retry-After`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Limitação de taxa  | `--rate-limit` mais as flags por classe `--rate-limit-*`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Limpeza de inatividade | `--session-idle-timeout-ms`; mantenha vivo com `POST /session/:id/heartbeat`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Memória            | `--child-heap-mode` é apenas observação. `--memory-budget-mb` controla o pool de crescimento adaptativo do diário ativo para `POST /session/:id/load`, não replay SSE; fixar `--max-journal-bytes` ou `--max-journal-events` desabilita o crescimento. Nenhuma das flags dimensiona processos filhos ou recusa spawns, nem governa seu limite real de heap (`--max-old-space-size`, derivado da memória do host). Consulte [Configuration](./daemon/17-configuration.md) para cálculo de orçamento. O replay SSE é limitado separadamente por `--event-ring-size` e um orçamento fixo de 8 MiB por assinatura; uma cauda omitida produz `state_resync_required` com `reason: "replay_budget_exceeded"` |
| Prazos de prompt   | `--prompt-deadline-ms`; expiração emite `turn_error`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Erros              | [Taxonomia de erros](./daemon/18-error-taxonomy.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Observabilidade    | [Observabilidade](./daemon/19-observability.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Lista completa de flags | [Configuração](./daemon/17-configuration.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

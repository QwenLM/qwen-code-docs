# Conecte o Qwen Code a ferramentas via MCP

O Qwen Code pode se conectar a ferramentas e fontes de dados externas através do [Model Context Protocol (MCP)](https://modelcontextprotocol.io/introduction). Os servidores MCP dão ao Qwen Code acesso às suas ferramentas, bancos de dados e APIs.

## O que você pode fazer com o MCP

Com os servidores MCP conectados, você pode pedir ao Qwen Code para:

- Trabalhar com arquivos e repositórios (ler/pesquisar/escrever, dependendo das ferramentas que você habilitar)
- Consultar bancos de dados (inspeção de schema, queries, relatórios)
- Integrar serviços internos (encapsular suas APIs como ferramentas MCP)
- Automatizar fluxos de trabalho (tarefas repetitivas expostas como ferramentas/prompts)

> [!tip]
>
> Se você está procurando o "comando único para começar", pule para [Início rápido](#quick-start).

## Início rápido

O Qwen Code carrega os servidores MCP a partir de `mcpServers` no seu `settings.json`. Você pode configurar os servidores de duas formas:

- Editando o `settings.json` diretamente
- Usando os comandos `qwen mcp` (veja a [referência da CLI](#manage-mcp-servers-with-qwen-mcp))

### Adicione seu primeiro servidor

1. Adicione um servidor (exemplo: servidor MCP HTTP remoto):

```bash
qwen mcp add --transport http my-server http://localhost:3000/mcp
```

2. Inicie o Qwen Code e abra a caixa de diálogo de gerenciamento do MCP para visualizar e gerenciar
   os servidores:

```bash
qwen
```

Em seguida, digite:

```text
/mcp
```

3. Quando o `/mcp` mostrar que o servidor está conectado, peça ao modelo para usar suas ferramentas.
   Sessões interativas que carregam servidores do `settings.json` aplicam
   mudanças em `mcpServers` sem reiniciar (hot reload). Se você editar o
   `.mcp.json` do projeto, reinicie o Qwen Code no mesmo projeto para carregar
   as alterações.

### Aprovação de servidor e restrições de sessão

- Em uma [pasta não confiável](../configuration/trusted-folders.md), a sessão
  ignora conexões MCP, incluindo servidores configurados no escopo de usuário.
- Se um servidor do `.mcp.json` do projeto ou do `.qwen/settings.json` estiver
  com aprovação pendente na sessão interativa, use o prompt de aprovação para
  conectá-lo. Para aprová-lo a partir de um shell, execute
  `qwen mcp approve <name>` nesse projeto e inicie uma nova sessão interativa,
  ou use `qwen mcp reject <name>` para negá-lo.
- Com `--bare` ou `--safe-mode`, o Qwen Code ignora servidores do `settings.json`
  e do `.mcp.json` do projeto. Passe servidores na inicialização com `--mcp-config`.
- O [sandbox de execução de ferramentas do Linux](./sandbox.md#linux-tool-execution-sandbox)
  rejeita a inicialização se a configuração da sessão incluir um servidor MCP. Para iniciar
  neste sandbox, remova as entradas de servidor das configurações e da configuração
  do projeto usadas pela sessão e omita `--mcp-config`. Se configurado,
  também desfaça `mcp.serverCommand` e remova `memory.mem0`, que registra
  o servidor Mem0 integrado.

Se a sessão suporta servidores baseados em configurações e um servidor elegível ainda
não aparece em `/mcp` após uma alteração de configurações, reinicie o Qwen Code no
mesmo projeto.

## Onde a configuração é armazenada (escopos)

A maioria dos usuários precisa apenas destes dois escopos:

- **Escopo de usuário (padrão)**: `~/.qwen/settings.json` em todos os projetos na sua máquina
- **Escopo de projeto**: `.qwen/settings.json` na raiz do seu projeto

Gravar no escopo de usuário:

```bash
qwen mcp add --scope user --transport http my-server http://localhost:3000/mcp
```

> [!tip]
>
> Para camadas de configuração avançadas (padrões do sistema/configurações do sistema e regras de precedência), veja [Settings](../configuration/settings).

## Configurar servidores

### Escolha um transporte

| Transporte | Quando usar                                                       | Campo(s) JSON                               |
| --------- | ----------------------------------------------------------------- | ------------------------------------------- |
| `http`    | Recomendado para serviços remotos; funciona bem para servidores MCP em nuvem | `httpUrl` (+ `headers` opcional)            |
| `sse`     | Servidores legados/depreciados que suportam apenas Server-Sent Events    | `url` (+ `headers` opcional)                |
| `stdio`   | Processo local (scripts, CLIs, Docker) na sua máquina             | `command`, `args` (+ `cwd`, `env` opcionais) |

> [!note]
>
> Se um servidor suportar ambos, prefira **HTTP** em vez de **SSE**.

### Configurar via `settings.json` vs `qwen mcp add`

Ambas as abordagens produzem as mesmas entradas `mcpServers` no seu `settings.json` — use a que preferir.

#### Servidor Stdio (processo local)

JSON (`.qwen/settings.json`):

```json
{
  "mcpServers": {
    "pythonTools": {
      "command": "python",
      "args": ["-m", "my_mcp_server", "--port", "8080"],
      "cwd": "./mcp-servers/python",
      "env": {
        "DATABASE_URL": "$DB_CONNECTION_STRING",
        "API_KEY": "${EXTERNAL_API_KEY}"
      },
      "timeout": 15000
    }
  }
}
```

CLI (grava no escopo de usuário por padrão):

```bash
qwen mcp add pythonTools -e DATABASE_URL=$DB_CONNECTION_STRING -e API_KEY=$EXTERNAL_API_KEY \
  --timeout 15000 python -m my_mcp_server --port 8080
```

#### Servidor HTTP (HTTP streamable remoto)

JSON:

```json
{
  "mcpServers": {
    "httpServerWithAuth": {
      "httpUrl": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer your-api-token"
      },
      "timeout": 5000
    }
  }
}
```

CLI:

```bash
qwen mcp add --transport http httpServerWithAuth http://localhost:3000/mcp \
  --header "Authorization: Bearer your-api-token" --timeout 5000
```

#### Servidor SSE (Server-Sent Events remoto)

JSON:

```json
{
  "mcpServers": {
    "sseServer": {
      "url": "http://localhost:8080/sse",
      "timeout": 30000
    }
  }
}
```

CLI:

```bash
qwen mcp add --transport sse sseServer http://localhost:8080/sse --timeout 30000
```

## Usando prompts e recursos do MCP

Além de ferramentas, o Qwen Code descobre e expõe outras duas primitivas do MCP.

### Prompts (comandos slash)

Qualquer prompt que um servidor anuncie via `prompts/list` se torna um **comando slash** executável. Após a descoberta, digite `/` e você verá o prompt
listado (rotulado como `MCP: <server>`); execute-o como qualquer outro comando:

```text
/my_prompt --arg1="value" --arg2="value"
# positional form also works:
/my_prompt "value" "value"
# show the prompt's arguments:
/my_prompt help
```

As mensagens do prompt são enviadas ao modelo, que então age sobre elas.

> A descoberta é flexível em relação à capacidade `prompts` declarada: alguns
> servidores implementam `prompts/list` mas omitem `prompts` de suas
> capacidades de `initialize`. O Qwen Code tenta `prompts/list` mesmo assim, então
> esses prompts ainda aparecem. Um servidor que genuinamente não tem prompts simplesmente
> responde `Method not found`, o que é ignorado.

### Recursos

Os recursos que um servidor anuncia via `resources/list` são descobertos por
servidor. Abra a caixa de diálogo de gerenciamento com `/mcp` e selecione um servidor para ver
sua contagem de **Resources** ao lado de suas ferramentas e prompts. Escolha **View
resources** para navegar pelos URIs de recursos do servidor; selecionar um mostra sua
descrição e tipo MIME junto com a referência exata `@server:uri` para
colar em uma mensagem. Assim como nos prompts, a capacidade `resources` não
precisa ser declarada.

Injete o conteúdo de um recurso na sua mensagem com a sintaxe `@server:uri`
— digite `@`, depois o nome do servidor, dois pontos e o URI do recurso:

```text
summarize @myserver:file:///docs/spec.md and list the open questions
```

Digitar `@myserver:` mostra uma lista de autocompletar com os recursos desse servidor;
continue digitando para filtrar, correspondendo (sem diferenciar maiúsculas de minúsculas) ao URI do recurso
ou ao seu nome/título amigável. Você não precisa saber um URI de cor — antes
de chegar aos dois pontos, digitar parte do nome de um servidor também sugere
servidores correspondentes que expõem recursos, para que você possa escolher um e ir direto para
sua lista de recursos. Ao enviar, o recurso referenciado é lido e seu conteúdo é
anexado à sua mensagem (texto inline, blobs binários como anexos); a
referência `@server:uri` é preservada no prompt para que o modelo saiba o que
está olhando. O prefixo `server` deve corresponder a um servidor MCP configurado —
caso contrário, o token é tratado como um caminho de arquivo normal, então as
referências `@path/to/file` existentes não são afetadas. A leitura de recursos é desativada em
pastas não confiáveis.

## Eventos de servidores MCP (experimental)

Um servidor MCP pode oferecer **eventos**: mensagens que envia quando algo muda, por exemplo, uma nova issue ou um build concluído. Com este recurso, o modelo pode se inscrever em um tipo de evento e, posteriormente, os eventos ativam a sessão para que ela possa reagir sem polling.

O recurso está desativado por padrão e funciona apenas na UI interativa do terminal. Para ativá-lo, defina `experimental.mcpEvents` e reinicie o Qwen Code:

```json
{
  "experimental": { "mcpEvents": true },
  "mcpServers": {
    "tracker": {
      "httpUrl": "https://tracker.example.com/mcp",
      "versionNegotiation": "auto"
    }
  }
}
```

Os eventos precisam de um servidor que suporte a extensão `io.modelcontextprotocol/events`, conectado com o protocolo 2026-07-28. Para servidores Stdio e `httpUrl`, isso significa `"versionNegotiation": "auto"` (veja [Negociação automática de protocolo](#negociação-automática-de-protocolo)).

Como funciona:

- Peça o que você quer em palavras simples, por exemplo "me avise quando uma nova issue com o label bug aparecer". O modelo consulta os tipos de evento do servidor com a ferramenta `mcp_events` e se inscreve com `subscribe_mcp_event`.
- **Você aprova cada inscrição.** A caixa de diálogo mostra o servidor, o tipo de evento, os argumentos e o propósito. Nenhuma regra de permissão ou modo de aprovação a ignora, e não existe "sempre permitir". A inscrição é recusada no modo YOLO e no modo plan, e uma mudança para YOLO interrompe todas as inscrições em execução, porque um evento inicia um turno enquanto ninguém o revisa.
- Quando os eventos chegam, a sessão recebe um aviso curto com o número de eventos não lidos. O aviso nunca contém dados do servidor. O modelo então lê os eventos com `mcp_events`, onde são marcados como dados não confiáveis, e trabalha com as permissões do modo de aprovação atual.
- Uma inscrição é uma tarefa em segundo plano. Ela é listada com as outras tarefas em segundo plano, rotulada `[mcp events]`, e você ou o modelo podem pará-la lá (o modelo usa `task_stop`). Ela também para quando seu timeout opcional passa, após 100 avisos, ou quando a sessão termina. As inscrições não são restauradas quando você retoma uma sessão.
- Quando a conexão com o servidor é perdida, a inscrição aguarda e continua de sua última posição após o servidor reconectar. Se o servidor não puder fazer replay do que foi perdido, o próximo aviso diz que eventos podem ter sido perdidos.

Limites: 8 inscrições por sessão, e 200 eventos não lidos ou 256 KiB por inscrição. Quando esse buffer está cheio, o Qwen Code para de receber eventos do servidor até que o modelo os leia. Uma leitura retorna no máximo 50 eventos ou 32 KiB.

Subagentes não podem se inscrever ou ler eventos.

## Disponibilidade progressiva e timeouts de descoberta

O Qwen Code descobre os servidores MCP em segundo plano depois que a UI já está
interativa. Você vê o primeiro prompt da CLI em algumas centenas de
milissegundos, mesmo que um dos seus servidores MCP leve vários segundos
(ou nunca responda), e a lista de ferramentas do modelo é atualizada em cerca de
um frame (~16 ms) após cada servidor completar seu handshake de descoberta.

- **Modo interativo**: a UI aparece imediatamente; um indicador de status do MCP no
  canto inferior direito mostra `N/M MCP servers ready` enquanto a descoberta está
  em andamento. Enviar um prompt antes do MCP terminar significa simplesmente que o modelo
  vê as ferramentas que estão prontas _naquele momento_; prompts subsequentes veem
  mais ferramentas à medida que os servidores ficam online.
- **Modo não interativo** (`--prompt`, stream-json, ACP): a CLI ainda
  aguarda a descoberta do MCP estabilizar antes de enviar o primeiro prompt, então
  invocações via script / pipe veem o mesmo conjunto completo de ferramentas que
  o comportamento síncrono legado produzia.

### `discoveryTimeoutMs` por servidor

Cada servidor MCP recebe um timeout apenas para descoberta que limita o tempo que o
handshake inicial (`connect` + `tools/list` + `prompts/list` +
`resources/list`) pode levar. Padrões:

- **servidores stdio**: 30 s
- **servidores HTTP / SSE remotos**: 5 s (o risco de rede é maior)

Substitua por servidor quando necessário:

```jsonc
{
  "mcpServers": {
    "slow-stdio": {
      "command": "node",
      "args": ["./slow-server.js"],
      "discoveryTimeoutMs": 60000,
    },
    "flaky-remote": {
      "httpUrl": "https://example.com/mcp",
      "discoveryTimeoutMs": 10000,
    },
  },
}
```

O campo `timeout` existente é o timeout de **chamada de ferramenta** (usado para cada
requisição `tools/call`, padrão de 10 minutos) e não é afetado por
`discoveryTimeoutMs` — uma invocação de ferramenta de longa duração não é uma
patologia de inicialização.

### Negociação automática de protocolo

Servidores Stdio e HTTP (`httpUrl`) usam o fluxo de inicialização legado por padrão.
Para conectar a um servidor que fala apenas o protocolo 2026-07-28, ou para receber
suas alterações de ferramentas nesse protocolo, ative a negociação automática de protocolo:

```jsonc
{
  "mcpServers": {
    "modern-server": {
      "command": "node",
      "args": ["./server.js"],
      "versionNegotiation": "auto",
    },
  },
}
```

Para um servidor stdio, a negociação automática executa uma cópia de curta duração do
servidor configurado antes de iniciar o processo da sessão e pode usar até cinco
segundos do orçamento de descoberta. Mantenha a política legado padrão para servidores
stdio com efeitos colaterais de inicialização não idempotentes, locks de proprietário
único ou pidfiles, ou handshakes lentos de inicialização.

Para um servidor HTTP, o Qwen Code primeiro pergunta ao servidor qual protocolo ele fala.
O Qwen Code tenta o handshake legado se o servidor retornar uma página de erro,
descartar a requisição ou levar mais da metade do orçamento de descoberta para responder
(2,5 segundos por padrão, limitado a cinco segundos). Se o SDK rejeitar uma lista de
versões mistas (`-32022`) durante o probe 2026-07-28, um retry requer uma versão
legado que ambos suportem. HTTP 401 e 403 não acionam fallback.
SSE (`url`) usa o handshake legado. Se você definir tanto `httpUrl` quanto `url`,
o Qwen Code usa `httpUrl` e pode negociar.

Em conexões 2026-07-28, o Qwen Code tenta reabrir o change stream quando
ele termina. Se o servidor recusar explicitamente, o Qwen Code registra um aviso e mantém
o servidor conectado. Após três falhas de transporte consecutivas ao
reabrir o stream, o Qwen Code marca o servidor como desconectado.

### Quando um servidor altera suas ferramentas

Um servidor pode adicionar ou remover ferramentas enquanto está em execução, por exemplo, após você fazer login
através de uma de suas ferramentas. Quando envia `notifications/tools/list_changed`,
o Qwen Code lista suas ferramentas novamente e as atualiza sem reconectar; os
filtros de `trust` e de ferramentas do servidor se aplicam como na inicialização. O modelo pode
encontrar uma nova ferramenta com a pesquisa de ferramentas no mesmo turno, e na UI interativa
o próximo prompt também diz ao modelo quais ferramentas MCP foram adicionadas ou removidas. Se
listar as ferramentas novamente falhar, as ferramentas anteriores permanecem.

### Revertendo o MCP progressivo

Se você precisar do comportamento síncrono antigo (a CLI espera por todos os servidores MCP
antes de mostrar qualquer UI), defina `QWEN_CODE_LEGACY_MCP_BLOCKING=1` no seu
ambiente. Isso é mantido como uma saída de emergência por pelo menos um release.

## Segurança e controle

### Confiança (pular confirmações)

- **Confiança do servidor** (`trust: true`): ignora os prompts de confirmação de chamada de ferramenta para este servidor em um workspace confiável (use com moderação). No [Modo Auto](./auto-mode.md), as chamadas ainda passam pelo classificador, porque a confiança também cobre ferramentas que o servidor adicionar posteriormente.

### Replay em caso de perda de conexão

O Qwen Code somente reconecta e faz replay da chamada de ferramenta MCP atual quando o servidor tem `trust: true`, o workspace é confiável e a ferramenta declara explicitamente `idempotentHint: true` ou uma anotação consistente de somente leitura. Anotações de somente leitura conflitem com `destructiveHint: true` ou `idempotentHint: false` e não são replayadas.

Chamadas sem anotações, com anotações conflitantes, um servidor não confiável ou um workspace não confiável não são replayadas após uma falha de conexão. O Qwen Code reporta que o resultado pode ser desconhecido porque o servidor poderia ter concluído a operação antes que a resposta fosse perdida. Verifique o resultado antes de tentar novamente. Esse comportamento conservador pode diferir de releases anteriores que faziam retry transparente de ferramentas sem anotações.

Anotações são dicas de comportamento fornecidas pelo servidor, não permissões ou uma fronteira de autorização. Configure `trust: true` apenas para servidores que você controla e cujas anotações você verificou.

### Autenticação OAuth

O Qwen Code suporta autenticação OAuth 2.0 para servidores MCP. Isso é útil ao acessar servidores remotos que requerem autenticação.

#### Uso básico

Quando você adiciona um servidor MCP com credenciais OAuth, o Qwen Code lidará automaticamente com o fluxo de autenticação:

```bash
qwen mcp add --transport sse oauth-server https://api.example.com/sse/ \
  --oauth-client-id your-client-id \
  --oauth-redirect-uri https://your-server.com/oauth/callback \
  --oauth-authorization-url https://provider.example.com/authorize \
  --oauth-token-url https://provider.example.com/token
```

#### Importante: Configuração do Redirect URI

O fluxo OAuth requer um redirect URI para onde o provedor de autorização envia o código de autenticação.

- **Desenvolvimento local**: Por padrão, o Qwen Code usa `http://localhost:7777/oauth/callback`. Isso funciona ao executar o Qwen Code na sua máquina local com um navegador local.

- **Deployments remotos/em nuvem**: Ao executar o Qwen Code em servidores remotos, IDEs em nuvem ou terminais web, o redirect `localhost` padrão NÃO funcionará. Configure `--oauth-redirect-uri` com uma URL pública que termine em `/oauth/callback`, e faça reverse-proxy desse caminho para `http://127.0.0.1:7777/oauth/callback` na máquina que executa o Qwen Code. O Qwen Code não faz terminação TLS; o proxy deve fazê-lo.

Exemplo para servidores remotos:

```bash
qwen mcp add --transport sse remote-server https://api.example.com/sse/ \
  --oauth-redirect-uri https://your-remote-server.example.com/oauth/callback
```

Por exemplo, um reverse proxy pode encaminhar apenas este caminho de callback para o listener local:

```nginx
location = /oauth/callback {
  proxy_pass http://127.0.0.1:7777;
}
```

#### Configuração manual via settings.json

Você também pode configurar o OAuth editando o `settings.json` diretamente:

```json
{
  "mcpServers": {
    "oauthServer": {
      "url": "https://api.example.com/sse/",
      "oauth": {
        "enabled": true,
        "clientId": "your-client-id",
        "clientSecret": "your-client-secret",
        "authorizationUrl": "https://provider.example.com/authorize",
        "tokenUrl": "https://provider.example.com/token",
        "redirectUri": "https://your-server.com/oauth/callback",
        "scopes": ["read", "write"]
      }
    }
  }
}
```

Propriedades de configuração do OAuth:

| Propriedade           | Descrição                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `enabled`          | Habilita o OAuth para este servidor (booleano)                                                                                |
| `clientId`         | Identificador do cliente OAuth (string, opcional com registro dinâmico)                                                  |
| `clientSecret`     | Segredo do cliente OAuth (string, opcional para clientes públicos)                                                             |
| `authorizationUrl` | Endpoint de autorização OAuth (string, auto-descoberto se omitido)                                                     |
| `tokenUrl`         | Endpoint de token OAuth (string, auto-descoberto se omitido)                                                             |
| `scopes`           | Escopos OAuth obrigatórios (array de strings)                                                                              |
| `redirectUri`      | Redirect URI personalizado (string). **Crítico para deployments remotos**. O padrão é `http://localhost:7777/oauth/callback` |
| `tokenParamName`   | Nome do parâmetro de query para tokens em URLs SSE (string)                                                                  |
| `audiences`        | Audiências para as quais o token é válido (array de strings)                                                                   |

#### Gerenciamento de tokens

Os tokens OAuth são automaticamente:

- **Armazenados** em `~/.qwen/mcp-oauth-tokens.json` (texto simples, modo 0600) por padrão. Se `QWEN_CODE_FORCE_ENCRYPTED_FILE_STORAGE=true` estiver definido, o Qwen Code usa armazenamento com suporte de keychain quando disponível, ou `~/.qwen/mcp-oauth-tokens-v2.json` com criptografia AES-256-GCM.
- **Atualizados** quando expirados (se tokens de atualização estiverem disponíveis)
- **Validados** antes de cada tentativa de conexão

> [!WARNING]
> Por padrão, os tokens OAuth são armazenados sem criptografia no disco. Em máquinas compartilhadas ou multiusuário, defina `QWEN_CODE_FORCE_ENCRYPTED_FILE_STORAGE=true` para proteger as credenciais.

Use a caixa de diálogo `/mcp` no Qwen Code para inspecionar os servidores MCP e gerenciar
a autenticação de forma interativa.

### Filtragem de ferramentas (permitir/negar ferramentas por servidor)

Use `includeTools` / `excludeTools` para restringir as ferramentas expostas por um servidor (da perspectiva do Qwen Code).

Exemplo: incluir apenas algumas ferramentas:

```json
{
  "mcpServers": {
    "filteredServer": {
      "command": "python",
      "args": ["-m", "my_mcp_server"],
      "includeTools": ["safe_tool", "file_reader", "data_processor"],
      "timeout": 30000
    }
  }
}
```

### Listas globais de permissão/negação

O objeto `mcp` no seu `settings.json` define regras globais para todos os servidores MCP:

- `mcp.allowed`: lista de permissão de nomes de servidores MCP (chaves em `mcpServers`)
- `mcp.excluded`: lista de negação de nomes de servidores MCP

Ambas as listas suportam padrões glob: `*` corresponde a qualquer sequência de caracteres e `?` corresponde a um único caractere (por exemplo, `"*puppeteer*"` corresponde a qualquer servidor cujo nome contenha `puppeteer`). Entradas sem caracteres glob são correspondidas exatamente. Quando um servidor corresponde a ambas as listas, `mcp.excluded` tem precedência.

Fora dos modos safe e bare, o servidor de runtime integrado de primeira parte `channel_loop` está isento dos globs wildcards de `mcp.excluded`. Adicione a entrada exata `"channel_loop"` em `mcp.excluded` para desativá-lo. Os modos safe e bare ignoram o `mcp.excluded` das configurações. Use `--disable-mcp-server channel_loop` nesses modos. A lista `mcp.allowed` ainda filtra os servidores configurados normalmente.

Exemplo:

```json
{
  "mcp": {
    "allowed": ["my-trusted-server", "*-internal"],
    "excluded": ["experimental-server"]
  }
}
```

## Solução de problemas

- **Servidor mostra "Disconnected" no `qwen mcp list`**: verifique a URL ou o comando. O probe independente tem um prazo fixo de conexão de 10 segundos, independentemente do `timeout` ou `discoveryTimeoutMs`. Se o servidor demorar mais para iniciar, pré-instale suas dependências ou verifique seu status com `/mcp` em uma sessão em execução. Se a descoberta da sessão também expirar, aumente o [`discoveryTimeoutMs`](#per-server-discoverytimeoutms).
- **Servidor Stdio falha ao iniciar**: use um caminho `command` absoluto e verifique novamente o `cwd`/`env`.
- **Variáveis de ambiente no JSON não são resolvidas**: certifique-se de que elas existam no ambiente onde o Qwen Code é executado (os ambientes de shell vs aplicativo GUI podem diferir).

## Referência

### Estrutura do settings.json

#### Configuração específica do servidor (`mcpServers`)

Adicione um objeto `mcpServers` ao seu arquivo `settings.json`:

```json
// ... file contains other config objects
{
  "mcpServers": {
    "serverName": {
      "command": "path/to/server",
      "args": ["--arg1", "value1"],
      "env": {
        "API_KEY": "$MY_API_TOKEN"
      },
      "cwd": "./server-directory",
      "timeout": 30000,
      "trust": false
    }
  }
}
```

Propriedades de configuração:

Obrigatório (um dos seguintes):

| Propriedade  | Descrição                                            |
| --------- | ------------------------------------------------------ |
| `command` | Caminho para o executável para o transporte Stdio             |
| `url`     | URL do endpoint SSE (ex.: `"http://localhost:8080/sse"`) |
| `httpUrl` | URL do endpoint de streaming HTTP                            |

Opcional:

| Propriedade               | Tipo/Padrão                 | Descrição                                                                                                                                                                                                                                                       |
| ---------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `args`                 | array                        | Argumentos de linha de comando para o transporte Stdio                                                                                                                                                                                                                        |
| `headers`              | object                       | Cabeçalhos HTTP personalizados ao usar `url` ou `httpUrl`                                                                                                                                                                                                                 |
| `env`                  | object                       | Variáveis de ambiente para o processo do servidor. Os valores podem referenciar variáveis de ambiente usando a sintaxe `$VAR_NAME` ou `${VAR_NAME}`                                                                                                                                |
| `cwd`                  | string                       | Diretório de trabalho para o transporte Stdio                                                                                                                                                                                                                             |
| `timeout`              | number<br>(default: 600,000) | Timeout da requisição em milissegundos (padrão: 600.000ms = 10 minutos)                                                                                                                                                                                                 |
| `versionNegotiation`   | `"auto" \| "legacy"`<br>(default: `"legacy"`) | Para servidores Stdio, `"auto"` ativa a negociação de protocolo em um processo irmão descartável. O padrão `"legacy"` inicia apenas o processo da sessão.                                                                                                               |
| `trust`                | boolean<br>(default: false)  | Quando `true`, ignora as confirmações de chamada de ferramenta para este servidor em um workspace confiável (padrão: `false`)                                                                                                                                                           |
| `includeTools`         | array                        | Lista de nomes de ferramentas a serem incluídas deste servidor MCP. Quando especificado, apenas as ferramentas listadas aqui estarão disponíveis neste servidor (comportamento de lista de permissão). Se não especificado, todas as ferramentas do servidor são habilitadas por padrão.                                       |
| `excludeTools`         | array                        | Lista de nomes de ferramentas a serem excluídas deste servidor MCP. As ferramentas listadas aqui não estarão disponíveis para o modelo, mesmo que sejam expostas pelo servidor.<br>Nota: `excludeTools` tem precedência sobre `includeTools` - se uma ferramenta estiver em ambas as listas, ela será excluída. |
| `targetAudience`       | string                       | O Client ID do OAuth na lista de permissões do aplicativo protegido por IAP que você está tentando acessar. Usado com `authProviderType: 'service_account_impersonation'`.                                                                                                         |
| `targetServiceAccount` | string                       | O endereço de e-mail da Conta de Serviço do Google Cloud a ser personificada. Usado com `authProviderType: 'service_account_impersonation'`.                                                                                                                              |

### Limites de recursos de MCP Apps

MCP Apps podem retornar HTML empacotado maior que o padrão de 1 MiB ou levar mais
tempo que o padrão de 10 segundos para carregar. Configure apenas o servidor que precisa
de mais margem no `settings.json`:

```json
{
  "mcpServers": {
    "amplitude": {
      "httpUrl": "https://mcp.amplitude.com/mcp",
      "appResourceMaxBytes": 4194304,
      "appResourceTimeoutMs": 120000
    }
  }
}
```

O Amplitude ainda requer autenticação OAuth. Essas configurações não habilitam
capacidades adicionais do App bridge nem garantem que todo App seja compatível.

- `appResourceMaxBytes`: tamanho máximo de HTML decodificado em bytes UTF-8. O padrão é
  1.048.576 (1 MiB); limitado a 1–4.194.304 bytes (4 MiB).
- `appResourceTimeoutMs`: prazo de leitura de recurso, independente da execução de ferramenta
  quando definido explicitamente; limitado a 100–120.000 ms. Sem uma substituição, o
  prazo permanece o menor entre o `timeout` geral e 10.000 ms.
- Valores finitos são arredondados para baixo e limitados. Valores não numéricos ou não finitos
  voltam ao padrão. O cancelamento permanece efetivo em qualquer limite configurado.

Uma falha de limite preserva o resultado de ferramenta bem-sucedido e exibe um aviso
com a chave de configuração aplicável. HTML maior permanece fora do contexto do modelo,
embora aumente a transcrição retida e o tamanho de replay. A verificação de tamanho ocorre
**depois** que o SDK lê a resposta; não limita a transferência de rede nem o pico
de memória. Essas duas configurações de limite não alteram o sandbox nem o CSP.

O HTML do App é montado apenas em uma sessão WebShell com suporte de daemon e no replay de
uma transcrição gravada. Sessões de terminal e headless renderizam o texto de fallback,
então essas chaves alteram apenas o texto do aviso, o custo e a latência de fetch,
e o tamanho da transcrição retida.

Defina essas chaves na mesma fonte que declara o servidor. Fontes de configuração
substituem objetos de servidor inteiros por precedência em vez de mesclar campos,
então uma entrada com o mesmo nome adicionada em outro arquivo sobrepõe o servidor original
em vez de ajustar seus limites.

<a id="qwen-mcp-cli"></a>

### Gerenciar servidores MCP com `qwen mcp`

Você sempre pode configurar servidores MCP editando manualmente o `settings.json`, mas a CLI geralmente é mais rápida.

#### Adicionando um servidor (`qwen mcp add`)

```bash
qwen mcp add [options] <name> <commandOrUrl> [args...]
```

| Argumento/Opção             | Descrição                                                         | Padrão                                | Exemplo                                                            |
| --------------------------- | ------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------ |
| `<name>`                    | Um nome exclusivo para o servidor.                                       | —                                      | `example-server`                                                   |
| `<commandOrUrl>`            | O comando a ser executado (para `stdio`) ou a URL (para `http`/`sse`). | —                                      | `/usr/bin/python` ou `http://localhost:8`                          |
| `[args...]`                 | Argumentos opcionais para um comando `stdio`.                           | —                                      | `--port 5000`                                                      |
| `-s`, `--scope`             | Escopo de configuração (user ou project).                              | `user`                                 | `-s user`                                                          |
| `-t`, `--transport`         | Tipo de transporte (`stdio`, `sse`, `http`).                            | `stdio`                                | `-t sse`                                                           |
| `-e`, `--env`               | Define variáveis de ambiente.                                          | —                                      | `-e KEY=value`                                                     |
| `-H`, `--header`            | Define cabeçalhos HTTP para transportes SSE e HTTP.                       | —                                      | `-H "X-Api-Key: abc123"`                                           |
| `--timeout`                 | Define o timeout de conexão em milissegundos.                             | —                                      | `--timeout 30000`                                                  |
| `--trust`                   | Confiar no servidor; pular confirmações em workspaces confiáveis.         | — (`false`)                            | `--trust`                                                          |
| `--description`             | Define a descrição para o servidor.                                 | —                                      | `--description "Local tools"`                                      |
| `--include-tools`           | Uma lista separada por vírgulas de ferramentas a serem incluídas.                         | todas as ferramentas incluídas           | `--include-tools mytool,othertool`                                 |
| `--exclude-tools`           | Uma lista separada por vírgulas de ferramentas a serem excluídas.                         | nenhuma                                | `--exclude-tools mytool`                                           |
| `--oauth-client-id`         | Client ID do OAuth para autenticação do servidor MCP.                      | —                                      | `--oauth-client-id your-client-id`                                 |
| `--oauth-client-secret`     | Client secret do OAuth para autenticação do servidor MCP.                  | —                                      | `--oauth-client-secret your-client-secret`                         |
| `--oauth-redirect-uri`      | Redirect URI do OAuth para callback de autenticação.                     | `http://localhost:7777/oauth/callback` | `--oauth-redirect-uri https://your-server.com/oauth/callback`      |
| `--oauth-authorization-url` | URL de autorização do OAuth.                                            | —                                      | `--oauth-authorization-url https://provider.example.com/authorize` |
| `--oauth-token-url`         | URL de token do OAuth.                                                    | —                                      | `--oauth-token-url https://provider.example.com/token`             |
| `--oauth-scopes`            | Escopos do OAuth (separados por vírgula).                                     | —                                      | `--oauth-scopes scope1,scope2`                                     |
> As flags `--oauth-*` se aplicam apenas a `--transport sse` e `--transport http`. A combinação delas com `--transport stdio` é rejeitada.

#### Removendo um servidor (`qwen mcp remove`)

```bash
qwen mcp remove <name>
```

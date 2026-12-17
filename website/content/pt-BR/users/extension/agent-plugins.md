# Agent Plugins v1

O Qwen Code carrega nativamente pacotes portáteis do [Agent Plugins v1](https://agent-plugins.org/). O pacote mantém seus arquivos padrão `plugin.json`, `mcp.json` e `SKILL.md`: a instalação não gera `qwen-extension.json` nem reescreve arquivos portáteis.

Use os comandos de extensão existentes com um diretório local, link, arquivo, repositório Git, URL de arquivo ou pacote npm:

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

O manifesto raiz seleciona o formato com `$schema`. O `version` do pacote é independente. Este exemplo tem como alvo o formato publicado 1.0.0.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-agent-plugin",
  "version": "1.0.0"
}
```

## Capabilities suportadas

| Capability                                 | Support                                  |
| ------------------------------------------ | ---------------------------------------- |
| `skills/*/SKILL.md` filho direto           | Sim                                      |
| Servidores MCP stdio                       | Sim                                      |
| Servidores MCP HTTP streamable             | Sim                                      |
| Servidores MCP HTTP+SSE legados            | Não; a entrada é ignorada                |
| `hooks.json` raiz                          | Apenas working draft 1.1.0               |
| Diretórios de comandos, agentes e hooks    | Ignorado                                 |
| Workflows                                  | Não; o diretório é ignorado              |
| Contexto, configurações, canais e apps Qwen | Não                                     |
| Namespaces de cliente `extensions.*`       | Não; namespaces não implementados são ignorados |

Skills seguem a [especificação Agent Skills](https://agentskills.io/specification). Uma skill inválida é ignorada sem desabilitar skills irmãs válidas. O campo experimental `allowed-tools` é reconhecido como string, mas não concede ferramentas Qwen pré-aprovadas.

Para servidores MCP stdio, o Qwen Code expande `${PLUGIN_ROOT}` e `${PLUGIN_DATA}` uma vez em `args`, valores de ambiente e `cwd`. `PLUGIN_DATA` é um diretório gravável por instalação cujo conteúdo persiste entre atualizações e reinstalações. Endpoints MCP remotos devem usar HTTPS, exceto endpoints HTTP de loopback.

## Hooks portáteis no draft 1.1.0

Para aderir ao [working draft](https://github.com/agentplugins/agent-plugins-spec/blob/01193ad39587f071ecb811f0b472c8a22c0fb840/spec/1.1.0.md#73-hooks), defina o schema do `plugin.json` raiz como `https://agent-plugins.org/schemas/1.1.0/plugin.schema.json`. Se o pacote incluir `mcp.json`, use `https://agent-plugins.org/schemas/1.1.0/mcp.schema.json` lá também. Coloque `hooks.json` ao lado de `plugin.json`. Um pacote 1.0.0 ignora esse arquivo. Arquivos específicos do cliente, como `hooks/hooks.json`, permanecem inativos em ambas as versões.

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  "hooks": {
    "UserPromptSubmit": [{ "command": "node", "args": ["check.mjs"] }]
  }
}
```

Por exemplo, salve isso como `check.mjs` na raiz do plugin.

```js
import { readFileSync } from 'node:fs';

const { prompt } = JSON.parse(readFileSync(0, 'utf8'));
if (prompt.startsWith('private:')) {
  console.log(JSON.stringify({ decision: 'deny', reason: 'Private prompt' }));
}
```

Instale apenas hooks em que você confia. Cada handler é executado como um novo processo local na raiz do plugin, com argumentos diretos e sem shell implícito. Ele recebe `PLUGIN_ROOT` e `PLUGIN_DATA` em seu ambiente. O Qwen Code expande `${PLUGIN_ROOT}` e `${PLUGIN_DATA}` uma vez nos argumentos.

Cada processo lê um evento JSON da stdin. Saia com sucesso com stdout vazio se não tiver opinião, ou escreva um dos seguintes resultados JSON.

| Event              | Example result                                                        |
| ------------------ | --------------------------------------------------------------------- |
| `SessionStart`     | `{"additional_context":"Read the project guide."}`                    |
| `UserPromptSubmit` | `{"decision":"deny","reason":"Private prompt"}` ou contexto adicional |
| `PreToolUse`       | `{"decision":"allow"}` ou `{"decision":"deny","reason":"Read only"}`  |
| `PostToolUse`      | `{"additional_context":"Check the result."}`                          |
| `Stop`             | `{"decision":"continue","reason":"Verify the change."}`               |

Uma negação prevalece sobre uma aprovação. Uma aprovação cobre apenas a entrada de ferramenta atual e não pode sobrescrever políticas explícitas ou interação obrigatória do usuário. Eventos de ferramenta carregam os dados nativos do Qwen Code e omitem o `tool_profile` opcional. Saída inválida, timeouts e códigos de saída diferentes de zero não contribuem com nenhuma decisão. O CLI headless reporta o motivo de um prompt bloqueado no stderr.

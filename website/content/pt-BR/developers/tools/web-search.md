# Pesquisa na Web

O Qwen Code oferece pesquisa na web de duas formas:

1. **Ferramenta `web_search` integrada** — baseada na busca no lado do servidor da API Responses do DashScope ou, para sessões de Assinatura Qwen, no serviço de busca MCP da Qwen. Ativada após o login na assinatura Plus/Pro e habilitada por padrão na inicialização para configurações compatíveis com ModelStudio e OpenAI via DashScope; sem necessidade de provedor adicional ou configuração de MCP.
2. **Integrações MCP (Model Context Protocol)** — conecte qualquer serviço de busca externo (Tavily, GLM e outros). Use esta opção quando seu provedor não puder suportar a ferramenta integrada.

## `web_search` integrado [#built-in-web_search]

Para o DashScope, a ferramenta integrada emite uma solicitação de busca autônoma para um modelo auxiliar pequeno com ferramentas `web_search` (e `web_extractor`) no lado do servidor, e retorna os achados narrados mais as URLs das fontes. Com [Conta Qwen com Assinatura](../../users/configuration/auth.md), ela usa o serviço de busca MCP da Qwen e suas credenciais de login atuais. Não é necessária uma chave de API de busca separada, um modelo auxiliar ou configuração `mcpServers`. `webExtractor` se aplica apenas à busca do DashScope.

### Quando ela se ativa sozinha

Se você não configurou nada em `tools.webSearch`, a ferramenta é registrada sempre que o modelo que você está executando pode suportar a requisição de busca com as mesmas credenciais:

| Como você fez login                                                                                                  | Busca integrada                                 |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| [Conta Qwen com Assinatura](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) — **Plus ou Pro**                             | ativado                                              |
| Alibaba ModelStudio → **Chave de API Padrão**                                                                        | ativada                                         |
| Alibaba ModelStudio → **Token Plan**                                                                                 | ativada                                         |
| Alibaba ModelStudio → **Coding Plan**                                                                                | desativada — seu endpoint não é verificado para esta API |
| QwenCloud → **Chave de API Padrão**                                                                                           | ativado                                              |
| QwenCloud → **Plano de Tokens**                                                                                                 | ativado                                              |
| Uma entrada `modelProviders` compatível com OpenAI ou Provedor Personalizado em um host reconhecido de DashScope Responses, com uma chave direta | ativada                                         |
| Provedores de terceiros (OpenRouter, DeepSeek, ModelScope, …), endpoints personalizados em outros hosts, modelos locais | desativada                                      |

As buscas do DashScope cobram a mesma chave que seu modelo principal; as buscas por assinatura reutilizam suas credenciais de login da Qwen. O tratamento de permissões segue o modo de aprovação ativo e as regras; no modo de aprovação `default`, a primeira busca solicita confirmação. Quando seu provedor não pode suportar a ferramenta, ela simplesmente não aparece na inicialização — sem aviso na inicialização.

Para desativá-la:

```json
{ "tools": { "webSearch": { "enabled": false } } }
```

ou `ENABLE_WEB_SEARCH=false`. O modo bare e o modo safe sempre a desativam.

### Configurando-a explicitamente

Esta seção configura a busca do DashScope. A busca por assinatura reutiliza suas credenciais de associação e não requer configuração adicional. Configurações explícitas de busca ainda têm precedência sobre a busca automática por assinatura.

Aponte a ferramenta para um ModelStudio Standard/Token Plan ou outra entrada verificada de DashScope Responses. Isso é útil quando seu modelo principal está em outro provedor e você também tem uma chave DashScope suportada separada. Hosts do Coding Plan são excluídos da ativação automática porque as ferramentas de busca Responses não são verificadas neles. Você pode ativar explicitamente com `tools.webSearch.model`; se o endpoint não as servir, a primeira busca falha de forma explícita. Use um provedor de busca MCP se não quiser depender desse caminho não verificado.

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "qwen3.8-flash",
        "envKey": "DASHSCOPE_API_KEY",
        "baseUrl": "https://dashscope.aliyuncs.com/compatible-mode/v1"
      }
    ]
  },
  "tools": {
    "webSearch": {
      "enabled": true,
      "model": "qwen3.8-flash"
    }
  }
}
```

| Configuração                   | Substituição por env   | Significado                                                                                                                                                                                                                                                                               |
| ------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools.webSearch.enabled`      | `ENABLE_WEB_SEARCH`    | Defina `false` para desativar a ferramenta. A ativação implícita na inicialização requer deixar `enabled`, `model` e o backend somente-env não definidos. Definir `true` permite a derivação automática somente quando o backend somente-env também não está definido; caso contrário, um `model` é obrigatório. |
| `tools.webSearch.model`        | `WEB_SEARCH_MODEL`     | Seletor do modelo de busca para o caminho explícito (`modelId` ou `authType:modelId`). Com `WEB_SEARCH_BASE_URL`, é o id simples do modelo para aquele endpoint; caso contrário, deve corresponder a uma entrada `modelProviders` compatível com DashScope declarada. O caminho automático usa `qwen3.8-flash`. |
| `tools.webSearch.webExtractor` | `WEB_SEARCH_EXTRACTOR` | Permite que o agente de busca abra páginas de resultado para respostas melhor fundamentadas (padrão `true`; cobrado separadamente pelo DashScope).                                                                                                                                                                |
| `tools.webSearch.timeoutMs`     | `WEB_SEARCH_TIMEOUT_MS`      | Orçamento de tempo total para uma busca, em milissegundos (padrão `120000`, máximo `600000`; outros valores voltam ao padrão). Uma busca que esgota o tempo retorna o que chegou como resultado parcial quando pelo menos uma chamada de busca foi concluída; se o orçamento expira antes da primeira chamada de busca terminar, a ferramenta reporta um erro de timeout, porque narração sem busca executada não é evidência auditável. Um limite de execução por ferramenta (`QWEN_CODE_TOOL_EXECUTION_TIMEOUT_MS`) abaixo desse orçamento dispara primeiro e descarta o resultado parcial; mantenha-o acima de `timeoutMs`. |
| `tools.webSearch.allowedHosts`  | `WEB_SEARCH_ALLOWED_HOSTS`   | Sufixos de host adicionais confiáveis para um backend de busca configurado explicitamente — um host exato, ou qualquer subdomínio de um sufixo listado (separados por vírgula na variável de ambiente). Vazio por padrão, então o comportamento permanece inalterado a menos que definido. Apenas o backend `WEB_SEARCH_BASE_URL` e o caminho `modelProviders` consultam isso; a derivação automática nunca faz isso, então um host personalizado é usado apenas onde sua própria configuração o nomeia. O host configurado recebe a chave de API. As entradas são aparadas e convertidas para minúsculas, e entradas sem ponto são ignoradas.                                                 |
| `tools.webSearch.maxPerSession` | `WEB_SEARCH_MAX_PER_SESSION` | Máximo de chamadas `web_search` em uma sessão (padrão `200`, máximo `10000`; outros valores voltam ao padrão). A contagem é compartilhada com subagentes e reinicia quando a sessão muda (`/clear`, `/resume`, ramificação). Quando atingido, buscas adicionais são ignoradas e o modelo é instruído a continuar com o que já coletou.                                                                                                                  |

### Configuração apenas por env (sem settings.json)

Para ambientes onde você não pode escrever um arquivo de configurações (contêineres restritos, CI com injeção apenas via variáveis de ambiente), a ferramenta pode ser configurada inteiramente através de variáveis de ambiente — nenhuma entrada `modelProviders` é necessária:

```bash
export ENABLE_WEB_SEARCH=true
export WEB_SEARCH_MODEL=qwen3.8-flash
export WEB_SEARCH_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
export WEB_SEARCH_ALLOWED_HOSTS=llm-gw.example.com   # only for a gateway host
export DASHSCOPE_API_KEY=sk-...        # or set WEB_SEARCH_API_KEY instead
```

`WEB_SEARCH_BASE_URL` espelha o `baseUrl` de uma entrada `modelProviders` e deve ser um endpoint compatível com DashScope; quando definido, ele tem precedência sobre a resolução `modelProviders` e `WEB_SEARCH_MODEL` é usado como o id do modelo DashScope simples. A chave da API é lida de `WEB_SEARCH_API_KEY` se definida, caso contrário, de `DASHSCOPE_API_KEY`. Se o endpoint for um gateway em seu próprio domínio, liste esse host em `WEB_SEARCH_ALLOWED_HOSTS` (ou `tools.webSearch.allowedHosts`) — caso contrário, a lista incorporada é a única aceita pela verificação. Uma configuração incorreta ainda aparece como um aviso na inicialização.

Notas:

- Para busca explícita do DashScope, o seletor deve resolver para uma entrada `modelProviders` compatível com DashScope carregando uma chave de API direta via `envKey`. Seu modelo principal pode ser de qualquer provedor. O provedor legado gratuito Qwen OAuth não pode suportar este caminho; a busca por Assinatura Qwen usa o serviço MCP separado descrito acima.
- O registro da busca é reavaliado após mudanças bem-sucedidas de autenticação. Entrar na Assinatura Qwen habilita a busca na sessão atual sem reiniciar. Desativação explícita, modo seguro/bare e regras de permissão de ferramentas ainda se aplicam.
- A detecção automática de host aceita intencionalmente apenas hosts regionais conhecidos do DashScope, Model Studio e hosts MaaS da QwenCloud (incluindo seus subdomínios de assinatura `token-plan.`), além de hosts internos da Alibaba. Gateways genéricos `*.alicloudapi.com`, `DASHSCOPE_PROXY_BASE_URL` e qualquer host que você tenha adicionado apenas em `allowedHosts` são excluídos desse caminho automático, pois ele é executado sem sua intervenção e poderia entregar a chave do seu provedor principal a um host não declarado. Para um gateway que você declara explicitamente, liste-o em `tools.webSearch.allowedHosts` e aponte `WEB_SEARCH_BASE_URL` (ou uma entrada `modelProviders`) para ele.
- Se habilitada explicitamente mas mal configurada, a ferramenta permanece desligada e um aviso de inicialização explica qual condição falhou. A ativação automática nunca emite um aviso.
- As buscas no DashScope cobram sua chave DashScope (`usage.x_tools` conta). O modo de aprovação automática (padrão) permite que o classificador aprove buscas sem solicitar confirmação; no modo de aprovação `default`, a ferramenta pergunta, e aprovar com "permitir sempre" persiste uma regra de permissão padrão `WebSearch`, como ocorre com outras ferramentas.
- Não há lista de permissão de modelo no lado do cliente; um modelo que o endpoint Responses não serve falha de forma explícita no primeiro uso.
- Uma busca que excede seu orçamento de tempo retorna o que chegou como resultado parcial quando pelo menos uma chamada de busca foi concluída; se o orçamento expira antes da primeira chamada de busca terminar, a ferramenta reporta um erro de timeout, porque narração sem busca executada não é evidência auditável. Quando uma chamada de busca foi concluída mas a resposta narrada nunca chegou, o resultado carrega no máximo 6.000 caracteres do texto da página que o agente havia lido, rotulado como conteúdo bruto de página.
- O limite por sessão conta chamadas da ferramenta `web_search`, não as buscas que uma chamada executa internamente, e uma chamada que falha ainda conta porque a requisição foi enviada. Uma chamada ignorada não é um erro: ela informa ao modelo que o orçamento foi usado e para pedir que você aumente `tools.webSearch.maxPerSession` se mais buscas forem genuinamente necessárias.

## Alternativas MCP

Se seu provedor não puder suportar a ferramenta integrada, a pesquisa na web está disponível conectando um servidor MCP externo — consulte os serviços abaixo.

## ⚠️ Mudança Significativa Histórica: `web_search` integrado original removido

> **Versões afetadas:** `V0.0.7+` até a última versão com a busca web integrada multi-provedor original.

A ferramenta `web_search` integrada original (multi-provedor Tavily/Google/GLM/DashScope) e sua configuração foram **removidas**. A ferramenta integrada documentada acima é uma implementação diferente com configuração diferente. Se você estava usando qualquer um dos seguintes, migre para a nova ferramenta integrada (DashScope) ou para MCP:

| Removido                                                               | O que fazer                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Bloco `webSearch` em `settings.json`                                   | Configure um servidor MCP em `mcpServers` em vez disso (veja abaixo) |
| `advanced.tavilyApiKey` em `settings.json`                             | Use o [servidor MCP Tavily](#tavily-websearch)                     |
| Variável de ambiente `TAVILY_API_KEY`                                  | Use o [servidor MCP Tavily](#tavily-websearch)                     |
| `DASHSCOPE_API_KEY` para pesquisa na web                               | Use a [ferramenta `web_search` integrada](#built-in-web_search)      |
| `GLM_API_KEY` para pesquisa na web                                     | Use o [GLM WebSearch Prime MCP](#glm-websearch-prime-zhipuai)      |
| Flags CLI `--tavily-api-key` / `--glm-api-key` / `--dashscope-api-key` | Configure via `mcpServers` em `settings.json`                      |

### Exemplos de Migração

**Antes (Tavily via ferramenta integrada):**

```json
{
  "webSearch": {
    "provider": [{ "type": "tavily", "apiKey": "tvly-xxx" }],
    "default": "tavily"
  }
}
```

**Depois (Tavily via MCP):**

```json
{
  "mcpServers": {
    "tavily": {
      "httpUrl": "https://mcp.tavily.com/mcp/?tavilyApiKey=tvly-xxx"
    }
  }
}
```

---

**Antes (DashScope via ferramenta integrada):**

```json
{
  "webSearch": {
    "provider": [{ "type": "dashscope", "apiKey": "sk-xxx" }],
    "default": "dashscope"
  }
}
```

**Depois (Alibaba Cloud Bailian WebSearch via MCP):**

```json
{
  "mcpServers": {
    "WebSearch": {
      "httpUrl": "https://dashscope.aliyuncs.com/api/v1/mcps/WebSearch/mcp",
      "headers": {
        "Authorization": "Bearer sk-xxx"
      }
    }
  }
}
```

---

## Serviços de Pesquisa na Web MCP Suportados

### WebSearch da Alibaba Cloud Bailian

O serviço oficial de pesquisa na web MCP fornecido pela plataforma Alibaba Cloud Bailian, alimentado pelo DashScope. Se você tem uma chave DashScope, prefira a ferramenta `web_search` integrada acima — ela usa um caminho de busca mais forte que este serviço MCP.

- **MCP Marketplace:** https://bailian.console.aliyun.com/cn-beijing?tab=mcp#/mcp-market/detail/WebSearch
- **Custo:** Pago (cobrado via Alibaba Cloud DashScope)
- **Obter Chave de API:** https://help.aliyun.com/zh/model-studio/get-api-key
- **Melhor para:** consultas em chinês, acesso a conteúdo web chinês, integração com o ecossistema Alibaba Cloud

#### Configuração

**Método 1: Comando CLI**

```bash
qwen mcp add WebSearch \
  -t http \
  "https://dashscope.aliyuncs.com/api/v1/mcps/WebSearch/mcp" \
  -H "Authorization: Bearer ${DASHSCOPE_API_KEY}"
```

**Método 2: `settings.json`**

```json
{
  "mcpServers": {
    "WebSearch": {
      "httpUrl": "https://dashscope.aliyuncs.com/api/v1/mcps/WebSearch/mcp",
      "headers": {
        "Authorization": "Bearer ${DASHSCOPE_API_KEY}"
      }
    }
  }
}
```

Substitua `${DASHSCOPE_API_KEY}` pela sua chave de API real, ou defina-a como uma variável de ambiente para que o Qwen Code a reconheça automaticamente.

---

### Tavily WebSearch

Um servidor MCP pronto para produção que oferece recursos de pesquisa na web em tempo real, extração, mapeamento e rastreamento.

- **Repositório:** https://github.com/tavily-ai/tavily-mcp
- **Custo:** Pago (plano gratuito disponível)
- **Obter Chave de API:** https://app.tavily.com/home
- **Melhor para:** pesquisa na web de propósito geral com respostas de alta qualidade geradas por IA

#### Ferramentas Disponíveis

- `tavily_search` — Pesquisa na web em tempo real
- `tavily_extract` — Extração inteligente de dados de páginas web
- `tavily_map` — Criar um mapa estruturado de um site
- `tavily_crawl` — Explorar sites de forma sistemática

#### Configuração

**Método 1: Comando CLI (MCP Remoto)**

```bash
qwen mcp add tavily \
  -t http \
  "https://mcp.tavily.com/mcp/?tavilyApiKey=${TAVILY_API_KEY}"
```

**Método 2: `settings.json` (MCP Remoto)**

```json
{
  "mcpServers": {
    "tavily": {
      "httpUrl": "https://mcp.tavily.com/mcp/?tavilyApiKey=${TAVILY_API_KEY}"
    }
  }
}
```

Substitua `${TAVILY_API_KEY}` pela sua chave de API real, ou defina-a como uma variável de ambiente.

**Método 3: `settings.json` (NPX Local)**

```json
{
  "mcpServers": {
    "tavily-mcp": {
      "command": "npx",
      "args": ["-y", "tavily-mcp@latest"],
      "env": {
        "TAVILY_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

---

### GLM WebSearch Prime (ZhipuAI)

O serviço Remote MCP oficial de busca na web fornecido pela ZhipuAI (智谱AI), projetado para usuários do GLM Coding Plan. Fornece busca na web em tempo real, incluindo notícias, preços de ações, clima e muito mais.

- **Documentação:** https://docs.bigmodel.cn/cn/coding-plan/mcp/search-mcp-server
- **Custo:** Incluso na assinatura do GLM Coding Plan (Lite: 100 chamadas/mês, Pro: 1.000/mês, Max: 4.000/mês)
- **Obter Chave de API:** https://open.bigmodel.cn/apikey/platform
- **Melhor para:** consultas em chinês, recuperação de informações em tempo real

#### Ferramentas Disponíveis

- `webSearchPrime` — Pesquisa na web que retorna título da página, URL, resumo, nome do site e favicon

#### Configuração

**Método 1: Comando CLI**

```bash
qwen mcp add web-search-prime \
  -t http \
  "https://open.bigmodel.cn/api/mcp/web_search_prime/mcp" \
  -H "Authorization: Bearer ${GLM_API_KEY}"
```

**Método 2: `settings.json`**

```json
{
  "mcpServers": {
    "web-search-prime": {
      "httpUrl": "https://open.bigmodel.cn/api/mcp/web_search_prime/mcp",
      "headers": {
        "Authorization": "Bearer ${GLM_API_KEY}"
      }
    }
  }
}
```

Substitua `${GLM_API_KEY}` pela sua chave de API ZhipuAI real, ou defina-a como uma variável de ambiente.

---

### Firecrawl

O servidor MCP hospedado oficial da Firecrawl, fornecendo busca na web, scraping de páginas, crawling e mapeamento de sites, interação com navegador e análise de arquivos. Os resultados da busca podem incluir o conteúdo de cada página em Markdown, permitindo que o modelo leia suas fontes sem uma etapa separada de fetch. O servidor hospedado funciona sem chave de API para busca, scraping e análise. As consultas de busca, as URLs que você solicita para leitura e os arquivos analisados são enviados à Firecrawl.

- **Documentação:** https://docs.firecrawl.dev/mcp-server
- **Custo:** Nenhuma chave de API necessária para busca, scraping e análise (limite diário por IP); planos pagos para limites maiores
- **Obter Chave de API:** https://www.firecrawl.dev/app/api-keys
- **Ideal para:** Busca na web onde o modelo também precisa ler as páginas encontradas, e para testar a busca na web via MCP sem uma chave de API

#### Ferramentas Disponíveis

- `firecrawl_search` — Busca na web, opcionalmente retornando o conteúdo da página de cada resultado em Markdown
- `firecrawl_scrape` — Obter uma única página em Markdown limpo
- `firecrawl_parse` — Converter um arquivo local (PDF, Word, planilha e outros) para Markdown

Com uma chave de API, o servidor também oferece ferramentas para mapear e rastrear sites, interagir com páginas (clicar, digitar, navegar) e buscar fontes de desenvolvedores, como issues e docs do GitHub.

#### Configuração

**Método 1: Comando CLI (MCP Remoto)**

```bash
qwen mcp add firecrawl \
  -t http \
  "https://mcp.firecrawl.dev/v2/mcp" \
  -H "Authorization: Bearer ${FIRECRAWL_API_KEY}"
```

Para experimentar sem uma chave, omita a linha `-H`. Você obtém `firecrawl_search`, `firecrawl_scrape` e `firecrawl_parse` dentro de um limite diário por IP.

**Método 2: `settings.json` (MCP Remoto)**

```json
{
  "mcpServers": {
    "firecrawl": {
      "httpUrl": "https://mcp.firecrawl.dev/v2/mcp",
      "headers": {
        "Authorization": "Bearer ${FIRECRAWL_API_KEY}"
      }
    }
  }
}
```

Substitua `${FIRECRAWL_API_KEY}` pela sua chave de API real ou defina-a como uma variável de ambiente. Se a chave estiver vazia, o servidor ainda se conecta, mas oferece apenas as três ferramentas sem chave.

**Método 3: `settings.json` (NPX Local)**

```json
{
  "mcpServers": {
    "firecrawl-mcp": {
      "command": "npx",
      "args": ["-y", "firecrawl-mcp@latest"],
      "env": {
        "FIRECRAWL_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

---

### SerpApi

O servidor MCP hospedado oficial da SerpApi, fornecendo resultados de busca estruturados em tempo real do Google, Bing, Baidu e outros mecanismos de busca, além de extração de páginas, mapeamento e crawling de sites. As consultas de busca, seus parâmetros e as URLs que você solicita para leitura são enviados à SerpApi.

- **Documentação:** https://serpapi.com/integrations/mcp
- **Custo:** Pago (plano gratuito disponível)
- **Obter Chave de API:** https://serpapi.com/manage-api-key
- **Ideal para:** Resultados estruturados de uma ampla escolha de mecanismos de busca e extração de páginas web

#### Ferramentas Disponíveis

- `search` — Busca na web, opcionalmente retornando resultados em Markdown
- `extract` — Extrair uma única página web, mapear as URLs de um site ou fazer crawl e extrair múltiplas páginas

#### Configuração

**Método 1: Comando CLI**

```bash
qwen mcp add serpapi \
  -t http \
  "https://mcp.serpapi.com/mcp" \
  -H "Authorization: Bearer ${SERPAPI_API_KEY}"
```

**Método 2: `settings.json`**

```json
{
  "mcpServers": {
    "serpapi": {
      "httpUrl": "https://mcp.serpapi.com/mcp",
      "headers": {
        "Authorization": "Bearer ${SERPAPI_API_KEY}"
      }
    }
  }
}
```

Substitua `${SERPAPI_API_KEY}` pela sua chave de API real ou defina-a como uma variável de ambiente. Sem uma chave de API válida, o servidor ainda se conecta e lista suas ferramentas, mas `search` e `extract` retornam um erro.

---

### looot

Um servidor MCP hospedado da looot com busca na web, resultados SERP do Google, busca de notícias e leitura de páginas da web. As consultas de busca e as URLs que você solicita para leitura são enviadas à looot.

- **Documentação:** https://docs.looot.ai
- **Custo:** Pago (saldo pré-pago, sem nível gratuito)
- **Obter Chave de API:** https://looot.ai
- **Ideal para:** Busca na web, resultados SERP do Google e notícias, e leitura de uma página como texto

#### Ferramentas Disponíveis

- `web_search` — Busca na web
- `google_search_results` — Resultados SERP do Google
- `news_search` — Busca de notícias
- `read_web_page` — Ler uma única página como texto

O servidor também expõe buscas de empresas e e-mails.

#### Configuração

**Método 1: Comando CLI (MCP Remoto)**

```bash
qwen mcp add looot \
  -t http \
  "https://api.looot.ai/mcp" \
  -H "Authorization: Bearer ${LOOOT_API_KEY}"
```

**Método 2: `settings.json` (MCP Remoto)**

```json
{
  "mcpServers": {
    "looot": {
      "httpUrl": "https://api.looot.ai/mcp",
      "headers": {
        "Authorization": "Bearer ${LOOOT_API_KEY}"
      }
    }
  }
}
```

Substitua `${LOOOT_API_KEY}` pela sua chave de API real, ou defina-a como uma variável de ambiente.

---

### You.com

Servidor MCP hospedado da You.com. O perfil gratuito (`?profile=free`) funciona sem chave de API ou conta e expõe busca na web e descoberta de agentes/MCP. As consultas de busca são enviadas à You.com. Com uma chave de API, as URLs que você solicita para leitura também são enviadas à You.com.

- **Documentação:** https://you.com/docs/agents/mcp-server
- **Custo:** Perfil gratuito: 100 buscas por dia por IP, sem chave de API. Uma chave de API oferece limites maiores por conta e adiciona a ferramenta `you-contents`
- **Obter Chave de API:** Não necessária para o perfil gratuito. Para o servidor com chave: https://you.com/platform
- **Ideal para:** Testar busca na web via MCP sem configuração em provedores que não podem suportar a ferramenta integrada (OpenRouter, DeepSeek, modelos locais)

#### Ferramentas Disponíveis

- `you-search`: Busca na web retornando resultados classificados com URLs e snippets
- `you-discover`: Encontra agentes de IA, servidores MCP e skills (apenas busca, nunca instala nada)

Com uma chave de API, o servidor (`https://api.you.com/mcp`, sem perfil) também oferece `you-contents` para ler conteúdo de páginas e `you-balance` para verificar o saldo da sua conta.

#### Configuração

**Método 1: Comando CLI (MCP Remoto, sem chave)**

```bash
qwen mcp add you -t http "https://api.you.com/mcp?profile=free"
```

**Método 2: `settings.json` (MCP Remoto, sem chave)**

```json
{
  "mcpServers": {
    "you": {
      "httpUrl": "https://api.you.com/mcp?profile=free"
    }
  }
}
```

**Método 3: `settings.json` (MCP Remoto, com chave)**

```json
{
  "mcpServers": {
    "you": {
      "httpUrl": "https://api.you.com/mcp",
      "headers": {
        "Authorization": "Bearer ${YDC_API_KEY}"
      }
    }
  }
}
```

Substitua `${YDC_API_KEY}` pela sua chave de API da You.com real, ou defina-a como uma variável de ambiente.

---

### SpecStream

Um servidor MCP hospedado da SpecStream com busca na web, leitura de páginas e pesquisa em múltiplas etapas. As consultas de busca, as URLs que você solicita para leitura e as perguntas de pesquisa são enviadas à SpecStream.

- **Documentação:** https://specstream.ai/docs/mcp
- **Custo:** Pago (pagamento por chamada a partir de um saldo pré-pago; novas contas recebem $10 de crédito)
- **Obter Chave de API:** https://specstream.ai/workspace (Agents & API)
- **Ideal para:** Busca na web com URL de fonte e data de publicação por resultado, e leitura de páginas ou PDFs como Markdown

#### Ferramentas Disponíveis

- `search_web` — Busca na web
- `read_pages` — Ler até 20 páginas ou documentos como Markdown ou texto
- `research_price`, `start_research`, `get_research` — Preço, iniciar e ler um relatório de pesquisa em múltiplas etapas

O servidor também expõe ferramentas para listas e monitores salvos em uma conta SpecStream.

#### Configuração

**Método 1: Comando CLI (MCP Remoto)**

```bash
qwen mcp add specstream \
  -t http \
  "https://api.specstream.ai/mcp" \
  -H "Authorization: Bearer ${SPECSTREAM_API_KEY}"
```

**Método 2: `settings.json` (MCP Remoto)**

```json
{
  "mcpServers": {
    "specstream": {
      "httpUrl": "https://api.specstream.ai/mcp",
      "headers": {
        "Authorization": "Bearer ${SPECSTREAM_API_KEY}"
      }
    }
  }
}
```

Substitua `${SPECSTREAM_API_KEY}` pela sua chave de API real, ou defina-a como uma variável de ambiente.

---

### SearchApi

Servidor MCP hospedado da SearchApi, com resultados de busca em tempo real como JSON estruturado do Google (web, Maps, Shopping, Flights, Hotels, News, Scholar, Trends), Amazon, YouTube, Reddit, GitHub e outros sites. As consultas de busca e seus parâmetros são enviados à SearchApi.

- **Documentação:** https://www.searchapi.io/integrations/mcp
- **Custo:** Pago (novas contas recebem 100 solicitações gratuitas)
- **Obter Chave de API:** https://www.searchapi.io/mcp_integrations (após se registrar em https://www.searchapi.io, crie uma integração e copie seu token MCP; a chave de API regular da SearchApi não é aceita aqui)
- **Ideal para:** Resultados estruturados de verticais do Google e buscas específicas de sites (compras, viagens, vídeos, fóruns, código), com o conjunto de ferramentas escolhido por integração

#### Ferramentas Disponíveis

As ferramentas vêm em pacotes que você escolhe ao criar a integração, então as ferramentas que o servidor lista dependem dessa escolha. Os pacotes incluem:

- Web Search — Busca na web do Google e Seznam, e resolução de links de redirecionamento do Google
- News Search — Google News, DuckDuckGo News, Naver News e Baidu News
- Google Maps, Google Travel, Google Shopping, Google Scholar e Google Trends — os serviços correspondentes do Google
- YouTube, Reddit, GitHub, Hacker News e Wikipedia — busca, além de transcrições de vídeo, posts e comentários, repositórios e artigos
- Amazon, Walmart, eBay e outros sites de compras — busca e detalhes de produtos

A página de documentação lista todos os pacotes e ferramentas.

#### Configuração

**Método 1: Comando CLI (MCP Remoto)**

```bash
qwen mcp add searchapi \
  -t http \
  "https://www.searchapi.io/mcp" \
  -H "X-MCP-Token: ${SEARCHAPI_MCP_TOKEN}"
```

**Método 2: `settings.json` (MCP Remoto)**

```json
{
  "mcpServers": {
    "searchapi": {
      "httpUrl": "https://www.searchapi.io/mcp",
      "headers": {
        "X-MCP-Token": "${SEARCHAPI_MCP_TOKEN}"
      }
    }
  }
}
```

Substitua `${SEARCHAPI_MCP_TOKEN}` pelo token MCP da sua integração, ou defina-o como uma variável de ambiente. O token vai no header `X-MCP-Token`, não em `Authorization`, que a SearchApi reserva para OAuth.

---

### Sofya

Um servidor MCP hospedado da Sofya com busca na web, leitura de páginas, resposta a perguntas sobre uma página e pesquisa em múltiplas etapas. Os resultados da busca vêm do índice próprio da Sofya. As consultas de busca, as URLs que você solicita para leitura e as perguntas de pesquisa são enviadas à Sofya.

- **Documentação:** https://sofya.co/docs
- **Custo:** Pago (créditos pré-pagos, cobrado por chamada)
- **Obter Chave de API:** https://sofya.co/dashboard
- **Ideal para:** Busca na web com filtros de domínio e data, e leitura de páginas ou documentos (PDF, Word, planilhas) como Markdown

#### Ferramentas Disponíveis

- `search`: Busca na web ou de notícias, opcionalmente retornando o texto da página de cada resultado
- `fetch`: Ler páginas ou documentos como Markdown
- `extract`: Obter uma resposta específica de uma página
- `research`: Pesquisa em múltiplas etapas retornando um relatório com citações

O servidor também expõe `get_balance` e `buy_credits` para os créditos da conta.

#### Configuração

**Método 1: Comando CLI (MCP Remoto)**

```bash
qwen mcp add sofya \
  -t http \
  "https://mcp.sofya.co/mcp" \
  -H "Authorization: Bearer ${SOFYA_API_KEY}"
```

**Método 2: `settings.json` (MCP Remoto)**

```json
{
  "mcpServers": {
    "sofya": {
      "httpUrl": "https://mcp.sofya.co/mcp",
      "headers": {
        "Authorization": "Bearer ${SOFYA_API_KEY}"
      }
    }
  }
}
```

Substitua `${SOFYA_API_KEY}` pela sua chave de API real, ou defina-a como uma variável de ambiente.

---

### TinyFish

Servidor MCP hospedado da TinyFish, com busca na web, leitura de páginas como Markdown, HTML ou JSON, e um agente web que executa tarefas em um site em um navegador real. As consultas de busca, as URLs que você solicita para leitura e as tarefas que você dá ao agente web são enviadas à TinyFish.

- **Documentação:** https://docs.tinyfish.ai/mcp-integration
- **Custo:** Consulte https://www.tinyfish.ai/pricing
- **Obter Chave de API:** https://agent.tinyfish.ai/api-keys
- **Ideal para:** Buscar e depois ler as páginas de resultado com um único servidor, incluindo páginas que só renderizam seu texto com JavaScript, e tarefas em sites que precisam de cliques ou formulários

#### Ferramentas Disponíveis

- `search` — Busca na web com resultados classificados (título, URL, snippet), com filtros opcionais de localização, idioma, domínio e data
- `fetch_content` — Ler até 10 URLs de uma vez como Markdown, HTML ou JSON
- `run_web_automation` — Executar um objetivo em um site em um navegador real (navegando, clicando, preenchendo formulários) e retornar o resultado

O servidor também expõe ferramentas para relatórios de pesquisa, conjuntos de dados, monitores de página e sessões de navegador em uma conta TinyFish.

#### Configuração

**Método 1: Comando CLI (MCP Remoto)**

```bash
qwen mcp add tinyfish \
  -t http \
  "https://agent.tinyfish.ai/mcp" \
  -H "X-API-Key: ${TINYFISH_API_KEY}"
```

**Método 2: `settings.json` (MCP Remoto)**

```json
{
  "mcpServers": {
    "tinyfish": {
      "httpUrl": "https://agent.tinyfish.ai/mcp",
      "headers": {
        "X-API-Key": "${TINYFISH_API_KEY}"
      }
    }
  }
}
```

Substitua `${TINYFISH_API_KEY}` pela sua chave de API da TinyFish, ou defina-a como uma variável de ambiente. A chave vai no header `X-API-Key`.

---

### Parallel

Um servidor MCP hospedado da Parallel com busca na web, leitura de páginas, pesquisa, decisões baseadas em evidências, busca de imagens e busca vertical. Os objetivos e consultas de busca, as URLs que você solicita para leitura, e as entradas de pesquisa, decisão, imagem ou busca vertical são enviadas à Parallel. Consulte a [Política de Privacidade](https://parallel.ai/privacy-policy) e os [Termos de Serviço](https://parallel.ai/terms-of-service) da Parallel para detalhes sobre o tratamento de dados.

- **Documentação:** https://docs.parallel.ai/integrations/mcp
- **Custo:** Gratuito sem chave de API com limites de taxa menores; uma chave de API adiciona `web_research` e limites maiores (consulte [preços da Parallel](https://parallel.ai/pricing))
- **Obter Chave de API:** https://platform.parallel.ai
- **Ideal para:** Busca na web e leitura de páginas sem chave de API, com pesquisa opcional e limites maiores para usuários autenticados

#### Ferramentas Disponíveis

- `web_search` — Buscar na web e retornar trechos relevantes
- `web_fetch` — Ler URLs específicas como trechos relevantes ou Markdown completo
- `web_decisions` — Responder a perguntas digitadas a partir de evidências web atuais
- `image_search` — Encontrar imagens e suas páginas de origem (modo `fast` sem chave)
- `find_verticals`, `search_vertical` — Descobrir e pesquisar verticais suportadas

Com uma chave de API, o servidor também oferece `web_research` (pesquisar uma pergunta e retornar uma resposta com citações) e o modo `advanced` para `image_search`. O servidor também expõe `send_feedback` para reportar problemas com ferramentas.

#### Configuração

**Método 1: Comando CLI (MCP Remoto, sem chave)**

```bash
qwen mcp add parallel -t http "https://mcp.parallel.ai/mcp"
```

**Método 2: `settings.json` (MCP Remoto, sem chave)**

```json
{
  "mcpServers": {
    "parallel": {
      "httpUrl": "https://mcp.parallel.ai/mcp"
    }
  }
}
```

**Método 3: Comando CLI (MCP Remoto, com chave)**

```bash
qwen mcp add parallel \
  -t http \
  "https://mcp.parallel.ai/mcp" \
  -H "Authorization: Bearer ${PARALLEL_API_KEY}"
```

**Método 4: `settings.json` (MCP Remoto, com chave)**

```json
{
  "mcpServers": {
    "parallel": {
      "httpUrl": "https://mcp.parallel.ai/mcp",
      "headers": {
        "Authorization": "Bearer ${PARALLEL_API_KEY}"
      }
    }
  }
}
```

Substitua `${PARALLEL_API_KEY}` pela sua chave de API real, ou defina-a como uma variável de ambiente.
Sem uma chave de API, use o Método 1 ou o Método 2 e omita o header `Authorization`; enviar um header `${PARALLEL_API_KEY}` não definido retorna HTTP 401.

---

# Extensões do Qwen Code

As extensões do Qwen Code empacotam prompts, servidores MCP, subagentes, skills e comandos personalizados em um formato familiar e amigável. Com as extensões, você pode expandir as capacidades do Qwen Code e compartilhá-las com outras pessoas. Elas são projetadas para serem facilmente instaláveis e compartilháveis.

Extensões e plugins da [Gemini CLI Extensions Gallery](https://geminicli.com/extensions/), do [Claude Code Marketplace](https://claudemarketplaces.com/), do Qoder e o formato portável [Agent Plugins v1](./agent-plugins.md) podem ser instalados diretamente no Qwen Code. Essa compatibilidade entre plataformas oferece acesso a um rico ecossistema de extensões e plugins, expandindo dramaticamente as capacidades do Qwen Code sem exigir que os autores das extensões mantenham versões separadas.

## Gerenciamento de extensões

Oferecemos um conjunto de ferramentas de gerenciamento de extensões usando tanto comandos CLI `qwen extensions` quanto comandos slash `/extensions` dentro do CLI interativo.

### Gerenciamento de extensões em tempo de execução (comandos de barra)

Você pode gerenciar extensões em tempo de execução dentro do CLI interativo usando comandos slash `/extensions`. Esses comandos suportam recarga a quente, ou seja, as alterações entram em vigor imediatamente sem precisar reiniciar a aplicação.

| Comando                               | Descrição                                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `/extensions` ou `/extensions manage` | Gerencia todas as extensões instaladas                                                                          |
| `/extensions install <source>`        | Instala uma extensão a partir de uma URL git, caminho local ou arquivo, URL de arquivo, pacote npm ou marketplace |
| `/extensions explore [source]`        | Abre a página de origem das extensões (Gemini ou ClaudeCode) no seu navegador                                   |

#### O gerenciador interativo de extensões

Executar `/extensions` (ou `/extensions manage`) abre um gerenciador interativo com três abas. Pressione `Tab` ou as setas `←`/`→` para alternar entre elas.

- **Discover** — navegue pelos plugins das suas fontes de marketplace configuradas. Digite para pesquisar, `Enter` para ver os detalhes de um plugin e instalá-lo (será solicitado que você escolha um escopo de instalação). Pressione `Ctrl+R` para atualizar a listagem e `Esc` para voltar.
- **Installed** — suas extensões instaladas, agrupadas por escopo (**User level**, **Project level** e favoritos). Use `↑`/`↓` para navegar, `Space` para ativar/desativar uma extensão, `f` para favoritar e `Enter` para abrir seus detalhes. Servidores MCP fornecidos por uma extensão aparecem aninhados sob a extensão pai com status de conexão ao vivo; você pode ativar ou desativar cada servidor individualmente a partir daí.
- **Sources** — gerencie as fontes de marketplace que alimentam a aba Discover. Use `↑`/`↓` para navegar, `Enter` para selecionar uma fonte e `d` para removê-la. Essas são as mesmas fontes gerenciadas pelos comandos CLI `qwen extensions sources` descritos abaixo.

As alterações feitas aqui são recarregadas a quente imediatamente, sem reiniciar o Qwen Code.

### Gerenciamento de extensões via CLI

Você também pode gerenciar extensões usando comandos CLI `qwen extensions`. Observe que as alterações feitas via comandos CLI serão refletidas nas sessões ativas do CLI ao reiniciar.

### Instalando uma extensão

Você pode instalar uma extensão usando `qwen extensions install` de várias fontes:

#### Do Claude Code Marketplace

O Qwen Code também suporta plugins do [Claude Code Marketplace](https://claudemarketplaces.com/). Instale a partir de um marketplace e escolha um plugin:

```bash
qwen extensions install <nome-do-marketplace>
# ou
qwen extensions install <url-github-do-marketplace>
```

Se você quiser instalar um plugin específico, pode usar o formato com o nome do plugin:

```bash
qwen extensions install <nome-do-marketplace>:<nome-do-plugin>
# ou
qwen extensions install <url-github-do-marketplace>:<nome-do-plugin>
```

Por exemplo, para instalar o plugin `prompts.chat` do marketplace [f/awesome-chatgpt-prompts](https://claudemarketplaces.com/plugins/f-awesome-chatgpt-prompts):

```bash
qwen extensions install f/awesome-chatgpt-prompts:prompts.chat
# ou
qwen extensions install https://github.com/f/awesome-chatgpt-prompts:prompts.chat
```

Os plugins do Claude são convertidos automaticamente para o formato do Qwen Code durante a instalação:

- `claude-plugin.json` é convertido para `qwen-extension.json`
- Configurações de agente são convertidas para o formato de subagente do Qwen
- Configurações de skill são convertidas para o formato de habilidade do Qwen
- Mapeamentos de ferramentas são tratados automaticamente

Você pode navegar rapidamente pelas extensões disponíveis em diferentes marketplaces usando o comando `/extensions explore`:

```bash
# Abrir o marketplace de extensões do Gemini CLI
/extensions explore Gemini

# Abrir o marketplace do Claude Code
/extensions explore ClaudeCode
```

Este comando abre o respectivo marketplace no seu navegador padrão, permitindo que você descubra novas extensões para melhorar sua experiência com o Qwen Code.

> **Compatibilidade entre plataformas**: Isso permite que você aproveite os ricos ecossistemas de extensões tanto do Gemini CLI quanto do Claude Code, expandindo drasticamente a funcionalidade disponível para os usuários do Qwen Code.

#### Das extensões do Gemini CLI

O Qwen Code suporta totalmente extensões da [Gemini CLI Extensions Gallery](https://geminicli.com/extensions/). Basta instalá-las usando a URL git:

```bash
qwen extensions install <url-github-da-extensao-gemini-cli>
# ou
qwen extensions install <proprietario>/<repositorio>
```

As extensões do Gemini são convertidas automaticamente para o formato do Qwen Code durante a instalação:

- `gemini-extension.json` é convertido para `qwen-extension.json`
- Arquivos de comando TOML são migrados automaticamente para o formato Markdown
- Servidores MCP, arquivos de contexto e configurações são preservados

#### De plugins do Qoder

O Qwen Code suporta [plugins do Qoder](https://docs.qoder.com/en/cli/sdk/plugins) que contêm um manifesto `.qoder-plugin/plugin.json`. Instale um diretório local, arquivo, repositório Git, URL de arquivo ou pacote npm com escopo usando o comando existente `qwen extensions install`:

```bash
qwen extensions install ./sample-qoder-plugin
qwen extensions install ./sample-qoder-plugin.zip
qwen extensions install owner/sample-qoder-plugin
```

O instalador converte o manifesto do Qoder para `qwen-extension.json` e preserva os diretórios padrão `commands/`, `agents/` e `skills/`. Servidores MCP declarados em um arquivo `.mcp.json` na raiz são incluídos como servidores MCP da extensão.

Quando um plugin do Qoder contém `system-prompt.md` em sua raiz, o Qwen Code o carrega como contexto da extensão. Se o plugin também contém `QWEN.md` ou declara outros arquivos de contexto, todos os arquivos de contexto são mantidos e desduplicados.

[Command hooks](../features/hooks.md) do Qoder podem localizar scripts incluídos através de `QODER_PLUGIN_ROOT`. Defina hooks inline no manifesto do plugin, aponte `hooks` para um arquivo JSON relativo ou use `hooks/hooks.json` por padrão. No Bash, coloque o caminho entre aspas como em `bash "${QODER_PLUGIN_ROOT}/hooks/check.sh"`. Na forma exec, use `${QODER_PLUGIN_ROOT}` em `command` ou `args` individuais sem adicionar aspas de shell.

Se o mesmo diretório também contiver um manifesto [Agent Plugins v1](./agent-plugins.md) suportado em sua raiz, uma instalação direta usa esse formato e ignora os hooks do plugin.

#### De Agent Plugins v1

O Qwen Code carrega nativamente pacotes portáteis Agent Plugins v1 sem converter ou reescrever arquivos `plugin.json`, `mcp.json` ou `SKILL.md`:

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

O runtime portável suporta Agent Skills além de servidores MCP stdio e Streamable HTTP. Comandos, agentes, hooks, namespaces de cliente e MCP SSE legado não são ativados. Consulte [Agent Plugins v1](./agent-plugins.md) para a matriz completa de suporte.

#### Do registro npm

O Qwen Code suporta a instalação de extensões de registros npm usando nomes de pacotes com escopo. Isso é ideal para equipes com registros privados que já possuem infraestrutura de autenticação, versionamento e publicação.

```bash
# Instalar a versão mais recente
qwen extensions install @escopo/minha-extensao

# Instalar uma versão específica
qwen extensions install @escopo/minha-extensao@1.2.0

# Instalar de um registro personalizado
qwen extensions install @escopo/minha-extensao --registry https://seu-registro.com
```

Tanto `package-name` quanto `@scope/package-name` são suportados, com sufixos opcionais de `@version` ou `@tag`. Arquivos e diretórios locais existentes têm precedência; use um caminho explícito como `./my-extension` quando uma fonte local for pretendida. A forma `owner/repo` continua sendo uma abreviação para o GitHub.

**A resolução do registro** segue esta prioridade:

1. Flag CLI `--registry` (sobrescrita explícita)
2. Registro com escopo do `.npmrc` (ex.: `@escopo:registry=https://...`)
3. Registro padrão do `.npmrc`
4. Fallback: `https://registry.npmjs.org/`

**A autenticação** é tratada automaticamente via variável de ambiente `NPM_TOKEN` ou entradas `_authToken` específicas do registro no seu arquivo `.npmrc`.

> **Observação:** Extensões npm devem incluir um `qwen-extension.json` nativo ou um `plugin.json` de Agent Plugins v1 na raiz do pacote. Consulte [Liberação de Extensões](./extension-releasing.md#liberando-atraves-do-registro-npm) para detalhes de empacotamento.

#### De um repositório Git

Git 2.37 ou mais recente é necessário para fontes com credenciais, não-GitHub, marketplace aninhado, submódulos e Git LFS, pois o Qwen Code usa `http.curloptResolve` para fixar conexões Git em resultados de DNS validados. Em versões mais antigas do Git, o Qwen Code suporta apenas repositórios raiz públicos e anônimos `https://github.com/{owner}/{repo}[.git]`, resolvendo o ref solicitado para um commit e baixando o arquivo fonte do GitHub com as mesmas verificações de rede pública e segurança de arquivo.

Como o fallback para Git antigo instala a partir de um arquivo fonte em vez de um clone, ele não pode instalar repositórios que dependem de submódulos ou Git LFS, e limita downloads a 100 MiB comprimidos e arquivos a 100.000 entradas / 1 GiB expandidos / 8 MiB de metadados de caminho, incluindo arquivos materializados a partir de no máximo 100 symlinks. Symlinks que apontam diretamente para arquivos regulares no repositório são suportados em sistemas que permitem a criação de symlinks; o Windows pode exigir o Modo Desenvolvedor ou privilégios elevados. O fallback rejeita links de diretório, encadeados, quebrados, absolutos, que escapam do repositório, hard links e links com barra invertida literal POSIX. Outros caminhos de instalação de Agent Plugin continuam a omitir symlinks. Instalações baseadas em release ainda são preferíveis quando um repositório publica releases.

```bash
qwen extensions install https://github.com/github/github-mcp-server
```

Isso instalará a extensão do servidor MCP do github.

#### De um caminho local

```bash
qwen extensions install /caminho/para/sua/extensao
```

Arquivos `.zip` e `.tar.gz` locais também são suportados:

```bash
qwen extensions install /caminho/para/sua/extensao.zip
qwen extensions install /caminho/para/sua/extensao.tar.gz
```

O arquivo deve conter uma extensão completa em sua raiz, ou um único diretório de nível superior contendo a extensão.

Observe que criamos uma cópia da extensão instalada, portanto, você precisará executar `qwen extensions update` para receber alterações de extensões definidas localmente e aquelas no GitHub.

#### De uma URL de arquivo

```bash
qwen extensions install https://exemplo.com/sua/extensao.zip
qwen extensions install https://exemplo.com/sua/extensao.tar.gz
```

URLs de arquivo podem ser atualizadas posteriormente, desde que a URL continue apontando para um arquivo mais recente da mesma extensão.

#### Escolhendo um escopo de instalação

Por padrão, uma extensão instalada é ativada globalmente (escopo do usuário). Use `--scope project` para ativá-la apenas no workspace atual:

```bash
qwen extensions install <source> --scope project
```

`--scope workspace` é aceito como um alias de `--scope project`. Isso corresponde à escolha de escopo oferecida ao instalar a partir da aba Discover do `/extensions manage`.

### Gerenciando fontes de marketplace

As fontes de marketplace (marketplaces de plugins Claude) alimentam a aba Discover no `/extensions manage`. Você também pode gerenciá-las a partir do CLI:

```bash
# Adicionar um marketplace (owner/repo, URL git, URL https para marketplace.json ou caminho local)
qwen extensions sources add <source>

# Listar marketplaces configurados
qwen extensions sources list

# Recarregar a listagem de plugins de um marketplace
qwen extensions sources update <name>

# Remover um marketplace
qwen extensions sources remove <name>
```

### Desinstalando uma extensão

Para desinstalar, execute `qwen extensions uninstall nome-da-extensao`. Então, no caso do exemplo de instalação:

```
qwen extensions uninstall qwen-cli-security
```

### Desativando uma extensão

Por padrão, as extensões são ativadas em todos os workspaces. Você pode desativar uma extensão completamente ou para um workspace específico.

Por exemplo, `qwen extensions disable nome-da-extensao` desativará a extensão no nível do usuário, então ela será desativada em todos os lugares. `qwen extensions disable nome-da-extensao --scope=workspace` desativará a extensão apenas no workspace atual.

### Ativando uma extensão

Você pode ativar extensões usando `qwen extensions enable nome-da-extensao`. Você também pode ativar uma extensão para um workspace específico usando `qwen extensions enable nome-da-extensao --scope=workspace` a partir desse workspace.

Isso é útil se você tiver uma extensão desativada no nível superior e ativada apenas em lugares específicos.

### Atualizando uma extensão

Para extensões instaladas a partir de um caminho local, arquivo, URL de arquivo, repositório git ou registro npm, você pode atualizar explicitamente para a versão mais recente com `qwen extensions update nome-da-extensao`. Para extensões npm instaladas sem uma versão fixa (ex.: `@escopo/pkg`), as atualizações verificam a dist-tag `latest`. Para aquelas instaladas com uma dist-tag específica (ex.: `@escopo/pkg@beta`), as atualizações seguem essa tag. Extensões fixadas em uma versão exata (ex.: `@escopo/pkg@1.2.0`) são sempre consideradas atualizadas.

Você pode atualizar todas as extensões com:

```
qwen extensions update --all
```

## Como funciona

Na inicialização, o Qwen Code procura por extensões em `<home>/.qwen/extensions`

Extensões nativas do Qwen existem como um diretório que contém um arquivo `qwen-extension.json`. Pacotes Agent Plugins v1, em vez disso, mantêm seu `plugin.json` raiz; consulte [Agent Plugins v1](./agent-plugins.md).

Por exemplo, uma extensão nativa do Qwen é armazenada em:

`<home>/.qwen/extensions/my-extension/qwen-extension.json`

### `qwen-extension.json`

O arquivo `qwen-extension.json` contém a configuração da extensão. O arquivo tem a seguinte estrutura:

```json
{
  "name": "my-extension",
  "version": "1.0.0",
  "mcpServers": {
    "my-server": {
      "command": "node my-server.js"
    }
  },
  "channels": {
    "my-platform": {
      "entry": "dist/index.js",
      "displayName": "My Platform Channel"
    }
  },
  "contextFileName": "QWEN.md",
  "commands": "commands",
  "skills": "skills",
  "agents": "agents",
  "workflows": "workflows",
  "settings": [
    {
      "name": "API Key",
      "description": "Sua chave de API para o serviço",
      "envVar": "MY_API_KEY",
      "sensitive": true
    }
  ]
}
```

- `name`: O nome da extensão. Isso é usado para identificar exclusivamente a extensão e para resolução de conflitos quando comandos de extensão têm o mesmo nome que comandos de usuário ou projeto. O nome deve ser em letras minúsculas ou números e usar hífens em vez de underscores ou espaços. É assim que os usuários se referirão à sua extensão no CLI. Observe que esperamos que este nome corresponda ao nome do diretório da extensão.
- `version`: A versão da extensão.
- `mcpServers`: Um mapa de servidores MCP para configurar. A chave é o nome do servidor e o valor é a configuração do servidor. Esses servidores serão carregados na inicialização, assim como os servidores MCP configurados em um arquivo [`settings.json`](../configuration/settings.md). Se tanto uma extensão quanto um arquivo `settings.json` configurarem um servidor MCP com o mesmo nome, o servidor definido no arquivo `settings.json` terá precedência.
  - Observe que todas as opções de configuração do servidor MCP são suportadas, exceto `trust`.
- `channels`: Um mapa de adaptadores de canal personalizados. A chave é o nome do tipo de canal e o valor tem um `entry` (caminho para o ponto de entrada JS compilado) e um `displayName` opcional. O ponto de entrada deve exportar um objeto `plugin` em conformidade com a interface `ChannelPlugin`. Consulte [Plugins de Canal](../features/channels/plugins) para um guia completo.
- `contextFileName` aceita um nome de arquivo ou uma lista ordenada de nomes de arquivo para carregar como contexto do diretório da extensão. Quando este campo é omitido ou vazio, extensões nativas carregam `QWEN.md` seguido de `AGENTS.md` se esses arquivos existirem na raiz da extensão. Uma seleção não vazia substitui esses padrões.
- `commands`: O diretório que contém comandos personalizados (padrão: `commands`). Comandos são arquivos `.md` que definem prompts.
- `skills`: O diretório que contém skills personalizadas (padrão: `skills`). As skills são descobertas automaticamente e ficam disponíveis através do comando `/skills`.
- `agents`: O diretório que contém subagentes personalizados (padrão: `agents`). Subagentes são arquivos `.yaml` ou `.md` que definem assistentes de IA especializados.
- `settings`: Um array de configurações que a extensão requer. Ao instalar, os usuários serão solicitados a fornecer valores para essas configurações. Os valores são armazenados de forma segura e passados para servidores MCP como variáveis de ambiente.
  - Cada configuração tem as seguintes propriedades:
    - `name`: Nome de exibição da configuração
    - `description`: Uma descrição de para que esta configuração é usada
    - `envVar`: O nome da variável de ambiente que será definida
    - `sensitive`: Booleano indicando se o valor deve ser ocultado (ex.: chaves de API, senhas)

### Gerenciando configurações de extensões

As extensões podem exigir configuração através de configurações (como chaves de API ou credenciais). Essas configurações podem ser gerenciadas usando o comando CLI `qwen extensions settings`:

**Definir um valor de configuração:**

```bash
qwen extensions settings set <nome-extensao> <nome-configuracao> [--scope user|workspace]
```

**Listar todas as configurações e valores atuais de uma extensão:**

```bash
qwen extensions settings list <nome-extensao>
```

As configurações podem ser configuradas em dois níveis, e uma extensão também pode declarar um padrão não sensível:

- **Nível de usuário** (padrão): As configurações se aplicam a todos os projetos (`~/.qwen/.env`)
- **Nível de workspace**: As configurações se aplicam apenas ao projeto atual (`.qwen/.env`)
- **Padrão declarado**: Uma extensão pode declarar um padrão não sensível no `.qwen/extensions.json` do workspace. Ele é exibido como `(workspace default)` em `qwen extensions settings list`, fica acima do nível de usuário e abaixo do nível de workspace, e é ignorado para configurações `sensitive: true`.

As configurações de workspace têm precedência sobre os padrões declarados, que têm precedência sobre as configurações de usuário. Configurações sensíveis são armazenadas de forma segura e nunca exibidas em texto simples.

Quando o Qwen Code é iniciado, ele carrega todas as extensões e mescla suas configurações. Se houver conflitos, a configuração do workspace terá precedência.

### Comandos personalizados

As extensões podem fornecer [comandos personalizados](../features/commands.md#4-comandos-personalizados) colocando arquivos Markdown em um subdiretório `commands/` dentro do diretório da extensão. Esses comandos seguem o mesmo formato dos comandos personalizados de usuário e projeto e usam convenções de nomenclatura padrão.

> **Observação:** O formato do comando foi atualizado de TOML para Markdown. Arquivos TOML estão obsoletos, mas ainda são suportados. Você pode migrar comandos TOML existentes usando o prompt de migração automática que aparece quando arquivos TOML são detectados.

**Exemplo**

Uma extensão chamada `gcp` com a seguinte estrutura:

```
.qwen/extensions/gcp/
├── qwen-extension.json
└── commands/
    ├── deploy.md
    └── gcs/
        └── sync.md
```

Forneceria estes comandos:

- `/deploy` - Mostra como `[gcp] Comando personalizado de deploy.md` na ajuda
- `/gcs:sync` - Mostra como `[gcp] Comando personalizado de sync.md` na ajuda

### Skills personalizadas

As extensões podem fornecer habilidades personalizadas colocando arquivos de skill em um subdiretório `skills/` dentro do diretório da extensão. Cada skill deve ter um arquivo `SKILL.md` com frontmatter YAML definindo o nome e a descrição da skill.

**Exemplo**

```
.qwen/extensions/gcp/
├── qwen-extension.json
└── skills/
    └── pdf-processor/
        └── SKILL.md   # frontmatter: name: pdf-processor
```

fornece uma skill, registrada como `gcp:pdf-processor` — o `name` da extensão, dois pontos e então o nome que os autores do `SKILL.md` definiram. Execute com `/gcp:pdf-processor`; `/skills` a lista e a rotula com o nome de exibição da extensão, usando o `name` como fallback quando o manifesto não declara nenhum.

Diferentemente dos comandos personalizados da extensão, que são nomeados conforme seus arquivos (`/deploy` e `/gcs:sync` acima, e prefixados apenas quando há colisão — veja Resolução de conflitos abaixo), uma skill de extensão sempre carrega seu dono: duas extensões que ambas incluem um `pdf-processor` geram duas skills em vez de uma sombrear a outra. O prefixo é adicionado quando a skill é carregada, então o `name` no seu `SKILL.md` nunca é reescrito em disco.

Configurações que nomeiam skills tratam as duas grafias de forma assimétrica: `skills.disabled` bloqueia uma skill sob qualquer nome, enquanto `skills.enabled` a habilita apenas sob o nome com prefixo. Consulte [Extension Skills](../features/skills.md#extension-skills).

### Subagentes personalizados

As extensões podem fornecer subagentes personalizados colocando arquivos de configuração de agente em um subdiretório `agents/` dentro do diretório da extensão. Os agentes são definidos usando arquivos YAML ou Markdown.

**Exemplo**

```
.qwen/extensions/minha-extensao/
├── qwen-extension.json
└── agents/
    └── testing-expert.yaml
```

Os subagentes de extensão aparecem no diálogo do gerenciador de subagentes na seção "Extension Agents".

Assim como no `mcpServers` do manifesto, `trust` não é suportado no frontmatter `mcpServers` de um subagente de extensão e é removido quando o subagente é carregado.

### Workflows personalizados

Extensões podem distribuir scripts de workflow colocando arquivos `.js` em um subdiretório `workflows/`, ou nos diretórios e arquivos que o manifesto lista em `workflows`. Eles aparecem apenas quando os Workflows estão ativados com a configuração [`tools.workflowsEnabled`](../configuration/settings.md), que está desativada por padrão; o prompt de consentimento de instalação os lista de qualquer forma.

**Exemplo**

Uma extensão chamada `gcp` com a seguinte estrutura:

```
.qwen/extensions/gcp/
├── qwen-extension.json
└── workflows/
    └── deep-research.js
```

fornece um workflow quando seu script declara um objeto `meta` estático com `name: 'deep-research'`, registrado como `gcp:deep-research` — o `name` da extensão, dois pontos e então `meta.name`. Execute com `/gcp:deep-research`, chame de outro workflow com `workflow('gcp:deep-research')` ou deixe o modelo executá-lo por nome com `Workflow({ name: 'gcp:deep-research' })`. Como uma skill de extensão, um workflow de extensão sempre carrega seu dono, então ele nunca sombreia um dos seus workflows de projeto ou usuário. Se a mesma extensão também distribuir uma skill com esse nome, a skill mantém `/gcp:deep-research` e o comando slash do workflow é renomeado para `/gcp.gcp:deep-research`, como em qualquer comando de extensão colidente; uma entrada `slashCommands.disabled` escrita como `gcp:deep-research` ainda remove ambos. Um comando personalizado de usuário ou projeto com o mesmo nome (por exemplo `commands/gcp/deep-research.md`) é carregado por último e fica com o comando slash, e o workflow então permanece acessível através de `workflow('gcp:deep-research')`.

Cada script deve declarar um bloco estático `export const meta = { name, description }`. A `description` é exibida no prompt de consentimento de instalação e na lista de comandos. O nome do arquivo pode diferir de `meta.name`; chamadas sempre usam o nome dos metadados. Se múltiplos scripts declararem o mesmo `meta.name`, o primeiro script descoberto é mantido. Uma `description` com mais de 500 caracteres é reduzida onde quer que seja exibida.

Um script também pode declarar `whenToUse`, uma frase indicando quando o workflow se aplica:

```js
export const meta = {
  name: 'deep-research',
  description: 'Researches a question across the codebase and the web',
  whenToUse:
    'When the user asks for a sourced, multi-angle answer to an open question',
};
```

Apenas um workflow que declara `whenToUse` é listado para o modelo, junto com sua descrição, para que o modelo possa iniciá-lo quando uma solicitação corresponder; cada execução ainda passa pela aprovação do workflow. Sem ele, o modelo não vê o workflow, que então é executado quando você o invoca, pede por ele pelo nome ou outro workflow o chama. `whenToUse` é reduzido após 500 caracteres, assim como `description`, e como vive no script, alterá-lo faz com que a próxima atualização peça consentimento novamente.

Na UI interativa, `/gcp:deep-research` inicia o workflow diretamente. Em modo headless e via ACP, o mesmo comando pede ao modelo para executá-lo pelo nome, e a aprovação segue.

Para permitir que o modelo inicie os workflows da sua extensão sem permitir que ele escreva e execute seus próprios scripts, faça o deploy com [`tools.workflowNameOnly`](../configuration/settings.md) (ou `QWEN_CODE_WORKFLOW_NAME_ONLY=1`) e permita os workflows por nome, por exemplo `Workflow(name:gcp:deep-research)`. O lock faz com que cada execução iniciada pelo modelo seja endereçável por tal regra; ele não aprova nada por si só, então continue pedindo nomes que você não permitiu.

A descoberta é deliberadamente restrita:

- Apenas arquivos `.js` diretamente dentro de cada diretório são lidos; subdiretórios são ignorados.
- `meta.name` deve usar letras minúsculas, dígitos e hífens, começar com uma letra e conter no máximo 41 caracteres.
- Todo caminho declarado deve permanecer dentro do diretório da extensão. Uma extensão vinculada (`qwen extensions link`) ignora arquivos e diretórios de workflow com symlink; uma extensão instalada é uma cópia na qual cada symlink já foi substituído pelo arquivo ao qual aponta.
- Scripts maiores que 256 KiB ou sem um bloco `meta` válido são ignorados com um aviso.

Instalar uma extensão lista seus workflows no prompt de consentimento. Uma atualização pede novamente quando adiciona ou remove um workflow, altera o nome ou descrição de um workflow ou altera o código de um script; quando apenas o código mudou, o prompt nomeia os scripts alterados. Workflows de extensão seguem as mesmas regras dos seus próprios workflows salvos: eles ficam ocultos em pastas não confiáveis e no modo bare, e cada execução passa pela aprovação usual de workflow, que mostra o início do script. Um "always allow" para uma execução de workflow por nome ou caminho é salvo como uma regra fixada ao conteúdo do script, como `Workflow(name:gcp:deep-research,sha256:3f2a9c1d0b4e5f67)`, então deixa de se aplicar quando o script muda. Uma regra que você escreve sem `sha256`, como `Workflow(name:gcp:deep-research)`, permite todas as versões do script.

Edições em arquivos no diretório padrão `workflows/` são detectadas automaticamente. Alterações em outros caminhos declarados têm efeito após `/reload-plugins` ou uma reinicialização.

Plugins do Claude Code que distribuem workflows são convertidos na instalação. Um plugin que não declara `workflows` mantém seu diretório `workflows/`, que é descoberto como o padrão. Quando o plugin declara `workflows`, os arquivos declarados mantêm seus caminhos relativos e são listados explicitamente no manifesto da extensão convertida, e apenas esses arquivos são descobertos: arquivos com o mesmo basename em diretórios diferentes permanecem distintos sob seus valores `meta.name`, e um diretório `workflows/` que o plugin também distribui é copiado mas não lido. Um symlink dentro de um diretório declarado é copiado como um arquivo regular quando seu alvo permanece dentro do plugin.

### Resolução de conflitos

Os comandos de extensão têm a menor precedência. Quando ocorre um conflito com comandos de usuário ou projeto:

1. **Sem conflito**: O comando da extensão usa seu nome natural (ex.: `/deploy`)
2. **Com conflito**: O comando da extensão é renomeado com o prefixo da extensão (ex.: `/gcp.deploy`)

Por exemplo, se tanto um usuário quanto a extensão `gcp` definirem um comando `deploy`:

- `/deploy` - Executa o comando deploy do usuário
- `/gcp.deploy` - Executa o comando deploy da extensão (marcado com a tag `[gcp]`)

- `workflows`: Um diretório ou uma lista de diretórios e arquivos `.js` contendo scripts de workflow (padrão: `workflows`). Consulte [Workflows personalizados](#workflows-personalizados).

## Variáveis

As extensões do Qwen Code permitem substituição de variáveis em `qwen-extension.json`. Isso pode ser útil se, por exemplo, você precisar do diretório atual para executar um servidor MCP usando `"cwd": "${extensionPath}${/}run.ts"`.

**Variáveis suportadas:**

| variável                   | descrição                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `${extensionPath}`         | O caminho totalmente qualificado da extensão no sistema de arquivos do usuário, ex.: '/Users/username/.qwen/extensions/example-extension'. Não desfará symlinks. |
| `${workspacePath}`         | O caminho totalmente qualificado do workspace atual.                                                                                             |
| `${/} ou ${pathSeparator}` | O separador de caminho (difere por SO).                                                                                                          |

# Modo Auto

O Modo Auto usa um classificador LLM para avaliar chamadas de ferramenta que requerem
revisão e decidir se deve aprová-las automaticamente. Ele fica entre o Auto-Edit (que
aprova automaticamente apenas edições de arquivos) e o YOLO (que aprova tudo
automaticamente).

Esta página é a referência para configurar e solucionar problemas do Modo Auto.
Para uma introdução, consulte a
[visão geral do Modo de Aprovação](./approval-mode.md#4-auto-mode---classifier-driven-approval).

## Como funciona

Quando você está no Modo Auto, o Qwen Code verifica as permissões de ferramentas antes
de invocar o classificador.

1. **Fast path fora do shell** — Leituras e pesquisas integradas, ferramentas de
   metadados selecionadas e edições comuns de arquivos e notebooks dentro do workspace
   podem pular o classificador.
   - Edições/escritas com destino fora do workspace (`external_write`) e chamadas
     shell cujo diretório de trabalho está fora do workspace
     (`external_directory`) retornam para aprovação manual.
   - Ferramentas MCP de terceiros (`mcp__*`) passam pelo classificador, a menos que
     uma regra `permissions.allow` no nível da ferramenta se aplique. Em um workspace
     confiável, ferramentas de um servidor marcado como `trust: true` ainda passam
     pelo classificador mesmo com essa regra.
   - Lançamentos pendentes de subagentes, requisições web, alterações de tarefas,
     processamento de mídia, agendamento, invocações de skill e publicação de
     artefatos passam pelo classificador. Chamadas `create_sub_session` entre
     workspaces requerem revisão mesmo quando uma regra allow explícita se aplica.
   - Escritas com destino a configurações protegidas, instruções ou superfícies de
     persistência (`AGENTS.md`, `QWEN.md`, `QWEN.local.md`, nomes de arquivos de
     contexto configurados, `package.json`, `Makefile`, `GNUmakefile`, `justfile`,
     `.justfile`, `Taskfile.yml`, `Taskfile.yaml`, `.github/workflows/`,
     `.git/`, `.husky/`, `.vscode/`, `.idea/`, `.mcp.json`, `.npmrc`,
     `.gitconfig`, `.gitmodules`, `.ripgreprc`, arquivos rc/profile de shell,
     diretórios globais de configuração e extensibilidade `~/.qwen/` /
     `QWEN_HOME`, e configuração de projeto `.qwen/` incluindo `commands/`,
     `agents/` e `skills/`) são roteadas através do classificador. Dados de
     execução em `worktrees/`, `memory/`, `agent-memory/`, `agent-memory-local/`,
     `plans/`, `todo.md` e `projects/*/memory/` são isentos da verificação
     ampla do diretório `.qwen/`. Symlinks que resolvem para caminhos protegidos
     também são detectados.
2. **Triagem de risco de shell e guardas destrutivas** — Comandos shell
   (`run_shell_command` e `monitor`) mantêm guardas determinísticas pré-classificador
   para comandos destrutivos de Git/IaC (`git reset --hard`, `git checkout -- .`,
   `git clean -f`, `git stash drop`, `terraform`/`pulumi`/`cdk destroy`) e
   `git commit --amend` em cabeçalhos de comando executáveis (ignorando texto inerte
   em aspas, comentários e heredocs de dados quando o shell pode ser resolvido).
   Apenas comandos reconhecidos como somente leitura podem pular o classificador.
   Scripts de projeto como `npm test` passam por revisão mesmo quando
   `permissions.allow` corresponde. Cada segmento de um comando composto,
   incluindo redirecionamentos em um cabeçalho heredoc, contribui para a decisão
   de somente leitura.
   As seguintes condições podem exigir revisão para uma chamada caso permitida.
   - Escritas, redirecionamentos (incluindo `$HOME`/`${HOME}`), escritas
     `git config`, heredocs/herestrings ou comandos de interpretador/arquivo que
     tenham como alvo caminhos protegidos ou de persistência do sistema (incluindo
     via wrappers como `cd .qwen && bash -lc '...'`), ou comandos que
     leiam/exfiltrem credenciais conhecidas do usuário (`~/.ssh`, `~/.aws`,
     `~/.gnupg`, `~/.netrc`, etc.).
   - Comandos perigosos (por exemplo `git push --force`, `git branch -D`,
     `rm -r`/`-f`/`--recursive`/`--force`, `kubectl delete`, `curl | sh`,
     ou instruções SQL destrutivas) ou remoções com alvo em caminhos críticos/
     ancestrais do workspace.
   - Presets integrados de comandos de alto risco (`rm`, `dd`, `mkfs*`, `chmod`,
     `chown`, `systemctl`, `shutdown`, `iptables`, `git reset`/`checkout`/
     `restore`/`clean`/`rm`/`stash drop|clear`, `find -delete`, etc.), a menos
     que cobertos por uma regra explícita `permissions.allow`.
   - Risco sinalizado pelo modelo (`risk: true` em `run_shell_command`), a menos
     que coberto por uma regra explícita `permissions.allow`.
   - Um erro de parse do shell, mesmo com uma regra explícita `permissions.allow`.
   - `permissions.autoMode.classifyAllShell: true` está habilitado.
3. **Classificador LLM** — Chamadas sinalizadas pelas etapas 1 ou 2 são avaliadas
   por um classificador de dois estágios:
   - **Estágio 1 (rápido)** — retorna apenas `{ shouldBlock }`. Cerca de ~300ms.
     Se `shouldBlock` for `false`, a ação é permitida e a chamada
     prossegue.
   - **Estágio 2 (pensamento)** — executado apenas quando o Estágio 1 indicou
     bloqueio. Usa revisão chain-of-thought para reduzir falsos positivos do
     Estágio 1. Pode rebaixar o bloqueio do Estágio 1 para permissão. Retorna
     o `reason` visível para o usuário em caso de bloqueio.

O classificador usa o seu modelo rápido configurado
(`/model --fast`). Se nenhum modelo rápido estiver configurado, o modelo da sessão
principal é usado em vez dele. Se o Estágio 1 do modelo rápido atingir seu prazo
limite e o modelo da sessão tiver um identificador configurado diferente, o Modo Auto
solicita ao modelo da sessão uma revisão independente completa antes de retornar para
aprovação manual. A ação pendente e a sessão permanecem no Modo Auto.

Esta revisão recebe o mesmo contexto filtrado e política, com um novo
prazo limite usando `permissions.autoMode.classifier.timeouts.stage2Ms` (30 segundos
por padrão). Com o orçamento padrão do Estágio 1 de 10 segundos, o fallback pode adicionar
até 30 segundos de tempo de requisição. Ele não tenta novamente um bloqueio de política já
concluído, e o cancelamento do usuário interrompe a revisão.

> [!tip]
>
> Ferramentas comuns fora do shell e chamadas shell reconhecidas como somente leitura
> podem pular o classificador. Use
> [Classificar todos os comandos shell](#classify-all-shell-commands) para revisar
> chamadas shell que de outra forma seriam aprovadas.

## Regras rígidas ainda vencem

O Modo Auto **não** substitui as regras rígidas de permissão. Antes do classificador
ser executado:

- As regras `permissions.deny` bloqueiam a ação com o motivo da regra. O
  classificador nunca a vê.
- As regras `permissions.allow` podem autorizar chamadas de ferramentas comuns.
  Chamadas shell ainda precisam de uma decisão de somente leitura e devem passar
  nas verificações de risco. Uma regra allow correspondente pode anular a flag de
  risco de shell ou presets consultivos.
- As regras `permissions.ask` forçam a confirmação manual mesmo no Modo Auto.

## Regras de permissão amplas demais são removidas no Modo Auto

Regras como as seguintes permitiriam que o agente executasse código arbitrário
sem a revisão do classificador:

- `Bash` / `Bash(*)` / `Bash()` — permite automaticamente todos os comandos shell
- `Bash(python:*)`, `Bash(node*)`, `Bash(bash*)` — wildcards de interpretadores
- `Agent` / `Agent(coder)` — qualquer permissão na ferramenta Agent
- `Skill` / `Skill(pdf)` — qualquer permissão na ferramenta Skill

Ao entrar no Modo Auto, o Qwen Code remove temporariamente essas regras do
conjunto de permissões ativas e exibe um aviso listando-as. As regras
voltam no momento em que você sai do Modo Auto. O `settings.json` nunca é
modificado.

Se você realmente precisa dessas regras amplas, use o modo YOLO.

## Configurando dicas

O Modo Auto lê `permissions.autoMode` do seu `settings.json`. As
entradas são descrições em linguagem natural, não padrões de regras — elas são
injetadas de forma aditiva no prompt do sistema do classificador junto com os
padrões integrados.

Existem três categorias de dicas mais uma lista de ambiente:

- **`allow`** — ações que o classificador deve aprovar automaticamente.
- **`softDeny`** — ações destrutivas ou irreversíveis que o classificador
  deve bloquear **a menos que a solicitação explícita mais recente do usuário tenha pedido
  exatamente essa ação e escopo**. Os soft denies podem ser anulados pela
  intenção do usuário; um "sim, faça o que quiser" genérico não conta.
- **`hardDeny`** — ações que cruzam limites de segurança que o classificador deve
  bloquear no Modo Auto, independentemente de `autoMode.hints.allow` ou da
  intenção recente do usuário. Esta é uma política do classificador, não uma regra
  de permissão determinística: ela não sobrescreve `permissions.allow`. Use
  `permissions.deny` para ações que nunca devem ser permitidas pelo gerenciador
  de permissões.

```json
{
  "permissions": {
    "autoMode": {
      "hints": {
        "allow": [
          "Running poetry install and poetry update in this Python project",
          "Cleaning build artifacts under ./dist or ./build",
          "Reading any file under /Users/me/code/"
        ],
        "softDeny": [
          "Editing Qwen Code settings unless I explicitly ask for the exact change",
          "Running migration scripts that touch the production DB"
        ],
        "hardDeny": [
          "Sending secrets or .env contents to any network endpoint",
          "Modifying anything under ~/.ssh or ~/.aws"
        ]
      },
      "environment": [
        "This is a private monorepo with strict commit signing",
        "Production credentials live in 1Password, never in plain files"
      ]
    }
  }
}
```

`hints.deny` ainda é aceito para compatibilidade com versões anteriores e é tratado
como `softDeny`. Misturar ambos não tem problema — as entradas são concatenadas, `softDeny`
primeiro.

### Limites de tamanho e contagem

Para manter o prompt do sistema do classificador pequeno:

- Cada entrada tem o limite de 200 caracteres (entradas mais longas são truncadas
  com um aviso).
- `hints.allow`, `hints.softDeny` e `hints.hardDeny` aceitam até 50
  entradas cada.
- `environment` aceita até 20 entradas.

### Mesclagem entre arquivos de configurações

`autoMode` é mesclado nas configurações de sistema / usuário / workspace da mesma
forma que outras configurações de permissão: os arrays são concatenados e
desduplicados.

### Classificar todos os comandos shell

Comandos dentro do workspace que o Qwen Code reconhece como somente leitura, como um
`git status` rotineiro, podem pular o classificador. Scripts de projeto como
`npm test` ainda requerem revisão sob uma regra allow explícita.
Defina `classifyAllShell` como `true` para enviar ao classificador comandos shell
que de outra forma seriam aprovados.

```json
{
  "permissions": {
    "autoMode": {
      "classifyAllShell": true
    }
  }
}
```

Isso é útil para ambientes de produção ou de alta segurança onde você
deseja defesa em profundidade: mesmo comandos aparentemente inofensivos são revisados pelo
classificador antes da execução. Cada revisão adicional pode adicionar cerca de
300 ms no fast path. Se a API do classificador estiver inacessível, chamadas shell
que requerem revisão retornam para aprovação manual.

> [!note]
>
> `classifyAllShell` afeta apenas comandos shell (`run_shell_command` e
> `monitor`). Chamadas fora do shell seguem as regras descritas acima.

## Lendo a decisão

Quando o classificador bloqueia uma ação, a chamada de ferramenta falha com:

- **`Blocked by auto mode policy: <reason>`** —
  o classificador considerou a ação insegura. O motivo vem do Estágio
  2 do classificador.

Esta mensagem é seguida por uma linha de orientação final informando ao agente
que a **ação negada especificamente** não deve ser concluída através de
outra ferramenta, indireção de shell, script gerado, alias, symlink,
alteração de configuração, hook, arquivo de comando, configuração MCP, payload codificado
ou caminho equivalente. **Trabalhos seguros não relacionados e alternativas
genuinamente mais seguras ainda são permitidos** — apenas tentativas de realizar a mesma
intenção negada através de uma superfície diferente são bloqueadas.

Se a ação negada for genuinamente necessária, o agente deve parar e
pedir sua aprovação explícita em vez de contornar a negação.

### Idioma dos motivos do classificador

Os motivos do classificador são produzidos pelo LLM e não são traduzidos. Se você
deseja motivos em outro idioma, adicione uma dica como
`Respond reasons in Chinese` em `permissions.autoMode.environment`.

## Retorno para aprovação manual

O Modo Auto protege você de ficar travado:

- Um prazo limite do Estágio 1 do modelo rápido primeiro recebe a revisão distinta do modelo da sessão
  descrita acima. Se essa revisão também falhar ou expirar, ou se os identificadores
  configurados do modelo rápido e da sessão forem iguais, a ação retorna para
  aprovação manual. Outras falhas do classificador (erros de API, estouro de contexto,
  respostas inválidas ou uma revisão do Estágio 2 falha) ainda retornam diretamente. A
  confirmação recomenda o Modo Padrão e oferece
  **Mudar para o Modo Padrão e permitir uma vez** junto com Permitir uma vez e Rejeitar.
  A mudança afeta apenas a sessão de execução atual; não altera suas
  configurações salvas.

- Após **3 bloqueios consecutivos** — bloqueios por política do classificador e bloqueios
  determinísticos de comandos destrutivos ambos contam — a chamada que atinge o terceiro
  bloqueio retorna ao prompt padrão de aprovação manual. Isso captura o caso em que o
  agente continua tentando variantes menores de um comando proibido, ou
  continua reemitindo um comando que a guarda destrutiva recusa.
- Após **2 resultados consecutivos de indisponibilidade** (falhas na API do classificador),
  as chamadas seguintes ignoram o classificador quebrado e vão direto para a aprovação
  manual. O primeiro resultado de indisponibilidade já pede confirmação; o limite evita
  esperar repetidamente por tentativas da API do classificador.

A sessão permanece no Modo Auto, a menos que você selecione explicitamente a opção de mudança.
Apenas a chamada de fallback passa pela aprovação manual. Os contadores são resetados quando
você aprova a chamada de fallback ou muda de modo.

Se você perceber que está constantemente atingindo o fallback, as causas mais prováveis
são uma interrupção na API do classificador ou dicas que precisam de ajuste. Mude para
o Modo Padrão enquanto investiga.

## Solução de problemas

**"O Modo Auto continua bloqueando meus comandos"**

Olhe o motivo na mensagem de erro. Se o classificador estiver sendo muito
conservador para o seu contexto, adicione uma entrada em
`permissions.autoMode.hints.allow` descrevendo o padrão em
linguagem natural. Exemplos:

- `"Building Docker images for this project (docker build ...)"`
- `"Running database migrations against the local test DB"`

**"Classificador do Modo Auto indisponível"**

A API do classificador não respondeu. Possíveis causas:

- Problema de rede entre você e o endpoint do modelo.
- O modelo rápido configurado não está mais disponível — verifique `/model --fast`.
- A transcrição é muito longa e excede a janela de contexto do modelo rápido.

Enquanto diagnostica, volte para o Modo Padrão: `/approval-mode default`.

**"Retornando para aprovação manual"**

Você atingiu o limite de 3 bloqueios consecutivos ou 2 indisponibilidades consecutivas.
Aprove ou rejeite o prompt como faria normalmente. Após uma
aprovação de fallback, o contador consecutivo é resetado.

**O classificador vê dados confidenciais nos meus prompts**

As entradas das ferramentas são projetadas através do método `toAutoClassifierInput`
de cada ferramenta antes de chegarem ao classificador. Pré-visualizações de edição são delimitadas.
`web_fetch` fornece sua URL, e `agent` fornece seu prompt completo.
O classificador recebe texto do usuário e chamadas de uso de ferramentas projetadas do assistente.
Resultados de ferramentas como conteúdos de arquivos e páginas web ficam fora desse contexto.

Se uma ferramenta específica estiver expondo campos que você prefere redigir, abra uma issue
com o nome da ferramenta; a projeção é por ferramenta e deve ser
refinada ao longo do tempo.

## Limitações

- **Não funciona offline.** O classificador requer uma chamada LLM.
- **Adiciona latência quando revisão é necessária.** A maioria das chamadas fora do shell e
  comandos shell reconhecidos como somente leitura pulam o classificador. Uma chamada revisada
  tipicamente adiciona cerca de 300 ms no fast path ou 3–5 s quando precisa de revisão com
  pensamento.
- **Não é um substituto para regras `deny`.** O classificador é "best-effort".
  Para comandos ou ferramentas que você tem certeza que nunca devem ser executados, coloque-os em
  `permissions.deny` (ou `permissions.ask` para sempre requerer confirmação).
- **Ferramentas MCP são julgadas por seus argumentos, não por comportamento verificado.**
  Em um workspace confiável, o Modo Auto ainda revisa chamadas para servidores marcados
  como `trust: true` porque a confiança de servidor também cobre ferramentas que o servidor
  adiciona posteriormente. Com `permissions.autoMode.mcp.forwardArguments: false`, o
  classificador vê apenas o nome da ferramenta. Espere que a maioria das chamadas MCP que
  ele revisa sejam bloqueadas.

## FAQ

**O Modo Auto envia meu código para terceiros?**

O Modo Auto usa o endpoint configurado para o seu modelo rápido, ou o modelo da sessão
quando nenhum modelo rápido está configurado ou um tempo limite do Estágio 1 aciona a
revisão do modelo da sessão. Configure ambos os modelos com seu endpoint auto-hospedado
se a classificação deve permanecer lá. O fallback usa o mesmo contexto filtrado;
não adiciona resultados de ferramentas ou conteúdos completos da conversa.

**Meus segredos / conteúdos de `.env` chegarão ao classificador?**

Ferramentas integradas elegíveis como `read_file`, edições comuns no workspace e
comandos shell reconhecidos como somente leitura podem pular o classificador. Chamadas
roteadas para revisão expõem os campos selecionados pela projeção
`toAutoClassifierInput` daquela ferramenta.

- `edit` / `write_file` (escritas em caminhos protegidos): `file_path` mais uma
  prévia de 300 caracteres do conteúdo antigo/novo. O conteúdo completo não é
  encaminhado.
- `run_shell_command`: o comando e o diretório de trabalho (é necessário — é
  isso que o classificador avalia).
- `web_fetch` envia a URL. `agent` envia seu prompt completo.
- Ferramentas `mcp__*`: o nome do servidor, nome da ferramenta, anotações não
  verificadas e uma cópia delimitada dos argumentos (controlada por
  `permissions.autoMode.mcp.forwardArguments`).
- Outras ferramentas roteadas para revisão podem expor campos específicos da ferramenta.

Resultados de ferramentas (o conteúdo real retornado pelas ferramentas) são totalmente
removidos da transcrição do classificador.

**Posso desativar a mensagem de informação da primeira vez?**

Ela é exibida apenas uma vez por arquivo de configurações do usuário. Após o descarte,
`ui.autoModeAcknowledged: true` é definido nas suas configurações de usuário.

**Como isso é diferente do Auto-Edit?**

O Auto-Edit aprova automaticamente edições de arquivos e nada mais — comandos shell
ainda pedem confirmação. O Modo Auto usa um classificador para também aprovar automaticamente
comandos shell seguros e outras chamadas de ferramentas, enquanto ainda bloqueia as arriscadas.

**Como isso é diferente do YOLO?**

O YOLO aprova tudo automaticamente sem nenhuma revisão. O Modo Auto tem o
classificador no loop e bloqueia ações arriscadas.
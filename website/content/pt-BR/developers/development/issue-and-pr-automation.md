# Processos de Automação e Triagem

Este documento fornece uma visão geral detalhada dos processos automatizados que usamos para gerenciar e fazer a triagem de issues e pull requests. Nosso objetivo é fornecer feedback rápido e garantir que as contribuições sejam revisadas e integradas de forma eficiente. Entender essa automação ajudará você, como contribuidor, a saber o que esperar e como interagir melhor com os bots do nosso repositório.

## Princípio Orientador: Issues e Pull Requests

Antes de mais nada, quase todo Pull Request (PR) deve estar vinculado a uma Issue correspondente. A issue descreve o "o quê" e o "porquê" (o bug ou funcionalidade), enquanto o PR é o "como" (a implementação). Essa separação nos ajuda a rastrear o trabalho, priorizar funcionalidades e manter um contexto histórico claro. Nossa automação é construída em torno desse princípio.

---

## Fluxos de Automação Detalhados

Aqui está uma descrição dos fluxos de automação específicos que são executados em nosso repositório.

### 1. Ao abrir uma Issue: `Qwen Triage`

Este é o primeiro bot com o qual você interagirá ao criar uma issue. Sua função é realizar uma análise inicial e aplicar os rótulos (labels) corretos.

- **Arquivo do Workflow**: `.github/workflows/qwen-triage.yml`
- **Quando é executado**: Imediatamente após uma issue ser criada, editada ou reaberta, ou quando um mantenedor solicita a triagem manualmente.
- **O que faz**:
  - Usa um modelo Qwen para analisar o título e o corpo da issue com base em um conjunto detalhado de diretrizes.
  - **Aplica um rótulo `area/*`**: Categoriza a issue em uma área funcional do projeto (ex.: `area/ux`, `area/models`, `area/platform`).
  - **Aplica um rótulo `kind/*`**: Identifica o tipo de issue (ex.: `kind/bug`, `kind/enhancement`, `kind/question`).
  - **Aplica um rótulo `priority/*`**: Atribui uma prioridade de P0 (crítica) a P3 (baixa) com base no impacto descrito.
  - **Pode aplicar `status/need-information`**: Se a issue não tiver detalhes críticos (como logs ou passos para reproduzir), ela será sinalizada para solicitar mais informações.
  - **Pode aplicar `status/need-retesting`**: Se a issue fizer referência a uma versão da CLI com mais de seis versões de diferença, ela será sinalizada para ser testada novamente em uma versão atual.
- **O que você deve fazer**:
  - Preencha o template da issue da forma mais completa possível. Quanto mais detalhes você fornecer, mais precisa será a triagem.
  - Se o rótulo `status/need-information` for adicionado, forneça as informações solicitadas em um comentário.
  - Mantenedores podem comentar `@qwen-code /triage` para executar a triagem novamente.

### 2. Ao abrir um Pull Request: `Integração Contínua (CI)`

Este workflow garante que todas as alterações atendam aos nossos padrões de qualidade antes de serem mescladas.

- **Arquivo do Workflow**: `.github/workflows/ci.yml`
- **Quando é executado**: Em cada push para um pull request.
- **O que faz**:
  - **Lint**: Verifica se seu código segue as regras de formatação e estilo do nosso projeto.
  - **Teste**: Executa nossa suíte completa de testes automatizados em macOS, Windows e Linux, e em várias versões do Node.js. Esta é a parte mais demorada do processo de CI.
  - **Postar Comentário de Cobertura**: Após todos os testes serem aprovados com sucesso, um bot publica um comentário no seu PR. Este comentário fornece um resumo de quão bem suas alterações são cobertas pelos testes.
- **O que você deve fazer**:
  - Garanta que todas as verificações de CI passem. Um visto verde ✅ aparecerá ao lado do seu commit quando tudo estiver bem-sucedido.
  - Se uma verificação falhar (um "X" vermelho ❌), clique no link "Detalhes" ao lado da verificação com falha para visualizar os logs, identificar o problema e enviar uma correção.

### 3. Automação de Release

Este workflow lida com o processo de empacotamento e publicação de novas versões do Qwen Code.

- **Arquivo do Workflow**: `.github/workflows/release.yml`
- **Quando é executado**: Em uma programação diária para lançamentos "noturnos" (nightly), e manualmente para lançamentos oficiais de patch/minor.
- **O que faz**:
  - Constrói automaticamente o projeto, incrementa os números de versão e publica os pacotes no npm.
  - Cria um lançamento correspondente no GitHub com notas de lançamento geradas.
- **O que você deve fazer**:
  - Como contribuidor, você não precisa fazer nada para este processo. Pode ficar tranquilo que, uma vez que seu PR for mesclado no branch `main`, suas alterações serão incluídas no próximo lançamento noturno.

### 4. Relatórios de falha de CI

`.github/workflows/main-ci-failure-issue.yml` monitora `E2E Tests`, `Managed Agent gate`, `SDK Java`, `SDK Python`, `Qwen Code CI` e `Desktop Checks`. Ele relata execuções falhas de `push` na `main`, falhas agendadas na `main` vindas de `Qwen Code CI`, `SDK Java` e `Desktop Checks`, falhas de `SDK Java` disparadas manualmente e falhas de `Managed Agent gate` disparadas por `pull_request` ou `pull_request_review`. Tentativas de execução substituídas são ignoradas.

Falhas na branch main e falhas admitidas de PRs já mesclados compartilham um issue de rastreamento por workflow. Falhas em PRs abertos são reportadas no PR correspondente. Na primeira tentativa, falhas apenas de infraestrutura que se qualificam para um issue de rastreamento são reexecutadas sem abertura de issue, caso a reexecução possa ser disparada; falhas de infraestrutura em PRs abertos são reportadas sem reexecução. Tentativas falhas subsequentes e disparos de reexecução com falha são reportados.

Tanto os issues de rastreamento quanto os comentários em PR usam o mesmo resumo de falha. Sua contagem de **Logs de Job analisados** compara os arquivos de log fornecidos com os jobs cuja conclusão é `failure`. Uma incompatibilidade é marcada como cobertura incompleta: os logs podem estar faltando ou a lista de jobs pode estar incompleta. Contagens iguais não estabelecem conteúdo de log completo nem uma lista completa de testes com falha; logs vazios ainda contam, e jobs cancelados ou com tempo esgotado são excluídos do total de jobs com falha. Sem entradas de job com falha, o resumo indica que a lista estava vazia ou indisponível. Cada ocorrência registra seu próprio resumo.

Quando o GitHub confirma que uma tentativa teve zero jobs, o resumo aponta para as anotações da execução. Uma execução de PR com zero jobs permanece no PR mesmo que ele tenha sido mesclado. Uma execução da main ainda recebe um issue de rastreamento. Uma lista de jobs incompleta nunca se qualifica para essa exceção.

Quando um relatório provisório do Qwen Code CI alcança um agregado de workflow fechado após a falha, o escritor verifica o último push bem-sucedido na main. Se esse push começou após a falha e todos os jobs com falha passaram nele, o relatório é adicionado como comentário sem reabrir o issue. Cobertura faltando ou uma busca malsucedida preservam o comportamento normal de reabertura.

Um identificador de teste ausente também pode significar que o download do log falhou ou que a saída não continha nenhum identificador de falha reconhecido. Use o link da execução e quaisquer nomes de jobs e etapas com falha para investigar.

Esperamos que esta visão geral detalhada seja útil. Se você tiver alguma dúvida sobre nossa automação ou processos, não hesite em perguntar!

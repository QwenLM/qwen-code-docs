# Modo Headless

O modo headless permite executar o Qwen Code programaticamente a partir de scripts de linha de comando e ferramentas de automação, sem nenhuma interface interativa. Isso é ideal para criação de scripts, automação, pipelines de CI/CD e construção de ferramentas com IA.

## Visão Geral

O modo headless fornece uma interface headless para o Qwen Code que:

- Aceita prompts via argumentos de linha de comando ou stdin
- Retorna saída estruturada (texto ou JSON)
- Suporta redirecionamento de arquivos e piping
- Habilita fluxos de trabalho de automação e scripts
- Fornece códigos de saída consistentes para tratamento de erros
- Pode retomar sessões anteriores escopadas ao projeto atual para automação em múltiplas etapas

## Uso Básico

### Prompts Diretos

Use a flag `--prompt` (ou `-p`) para executar no modo headless:

```bash
qwen --prompt "What is machine learning?"
```

### Entrada via Stdin

Envie a entrada via pipe para o Qwen Code a partir do seu terminal:

```bash
echo "Explain this code" | qwen
```

### Combinando com Entrada de Arquivo

Leia de arquivos e processe com o Qwen Code:

```bash
cat README.md | qwen --prompt "Summarize this documentation"
```

### Retomar Sessões Anteriores (Headless)

Reutilize o contexto de conversas do projeto atual em scripts headless:

```bash
# Continua a sessão mais recente deste projeto e executa um novo prompt
qwen --continue -p "Run the tests again and summarize failures"

# Retoma um ID de sessão específico diretamente (sem UI)
qwen --resume 123e4567-e89b-12d3-a456-426614174000 -p "Apply the follow-up refactor"
```

> [!note]
>
> - Os dados da sessão são JSONL com escopo do projeto em `~/.qwen/projects/<sanitized-cwd>/chats`.
> - Restaura o histórico de conversas, saídas de ferramentas e checkpoints de compressão de chat antes de enviar o novo prompt.

## Executar um Objetivo Persistente

O modo headless aceita `/goal` como o prompt inteiro. O estado do Goal é armazenado com a sessão, então use `--continue` ou `--resume <sessionId>` para inspecionar ou controlar o mesmo Goal a partir de um processo posterior. Isso requer que `general.chatRecording` permaneça habilitado (o padrão).

```bash
# Criar um Goal e iniciar seu worker
qwen -p "/goal Finish the release checklist"

# Inspecionar seu estado salvo na mesma sessão
qwen --continue -p "/goal"
```

Use o mesmo padrão `qwen --continue -p "<control>"` para as outras operações:

| Controle                               | Comportamento                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `/goal`                                | Reporta o estado armazenado sem chamar o modelo.                                           |
| `/goal <objetivo>` ou `/goal set …`    | Cria ou substitui o Goal e inicia o trabalho headless do Goal.                             |
| `/goal edit <objetivo>`                | Revisa um Goal não concluído; o trabalho começa imediatamente quando o estado resultante está ativo. |
| `/goal pause`                          | Pausa um Goal ativo sem chamar o modelo.                                                   |
| `/goal resume`                         | Retoma um Goal elegível e inicia o trabalho headless do Goal.                              |
| `/goal clear`                          | Limpa o Goal sem confirmação ou chamada de modelo.                                         |

Segmentos de continuação de Goal agendados em runtime não contam contra `--max-session-turns`, mas prompts reais do usuário ainda contam. Orçamentos explícitos de `--max-wall-time` e `--max-tool-calls` continuam a se aplicar; exceder qualquer um deles pausa o trabalho ativo do Goal antes da execução sair com o erro específico do orçamento.

Com `--output-format stream-json`, cada mudança de estado do Goal emite um `stream_event` cujo `event.type` é `goal_state`. Este evento de estado é emitido mesmo sem `--include-partial-messages`. O evento `active_goal` que costumava segui-lo como uma projeção de compatibilidade não é mais emitido; a automação lê `goal_state`.

> [!note]
>
> Este comportamento se aplica a execuções headless padrão da CLI. Sessões conduzidas por ACP (integrações de IDE, Web Shell) conduzem o mesmo runtime do Goal através do método de extensão `sessionGoalControl`, e recebem cada mudança de estado como uma notificação `session/update` contendo `_meta.goalState` em vez de um evento de stream `goal_state`.

## Personalizar o Prompt da Sessão Principal

Você pode alterar o prompt do sistema da sessão principal para uma única execução na CLI sem editar arquivos de memória compartilhada.

### Substituir o Prompt do Sistema Integrado

Use `--system-prompt` para substituir o prompt da sessão principal integrado do Qwen Code para a execução atual:

```bash
qwen -p "Review this patch" --system-prompt "You are a terse release reviewer. Report only blocking issues."
```

### Adicionar Instruções Extras

Use `--append-system-prompt` para manter o prompt integrado e adicionar instruções extras para esta execução:

```bash
qwen -p "Review this patch" --append-system-prompt "Be terse and focus on concrete findings."
```

Você pode combinar ambas as flags quando quiser um prompt base personalizado mais uma instrução extra específica para a execução:

```bash
qwen -p "Summarize this repository" \
  --system-prompt "You are a migration planner." \
  --append-system-prompt "Return exactly three bullets."
```

### Escolher um Estilo de Saída

Use `--output-style` para escolher um [estilo de saída](./output-styles) — integrado ou personalizado — para esta execução. Um estilo é um bloco nomeado de instruções sobreposto ao prompt integrado que muda como a resposta é escrita — `Concise` começa com o resultado e remove preâmbulos e narração, `Proactive` começa a trabalhar em vez de propor, `Explanatory` adiciona notas curtas sobre o código ao longo do caminho. Ele sobrescreve a configuração `general.outputStyle`; `default` não seleciona nenhum estilo.

```bash
qwen -p "Why does the build fail on Windows?" --output-style Concise
```

> [!note]
>
> - `Learning` pede que você escreva parte do código e aguarda uma resposta, então é ignorado em execuções headless.
> - Um nome de estilo desconhecido imprime um aviso e a execução continua com o estilo padrão.
> - `--output-style` não tem efeito quando `--system-prompt` ou `QWEN_SYSTEM_MD` substitui o prompt integrado — um estilo só é sobreposto ao prompt integrado.

> [!note]
>
> - `--system-prompt` se aplica apenas à sessão principal da execução atual.
> - Arquivos de memória e contexto carregados, como `QWEN.md`, ainda são anexados após o `--system-prompt`.
> - `--append-system-prompt` é aplicado após o prompt integrado e a memória carregada, e pode ser usado junto com `--system-prompt`.

## Formatos de Saída

O Qwen Code suporta múltiplos formatos de saída para diferentes casos de uso:

### Saída de Texto (Padrão)

Saída padrão legível por humanos:

```bash
qwen -p "What is the capital of France?"
```

Formato da resposta:

```
The capital of France is Paris.
```

Após imprimir a resposta, a CLI ainda pode aguardar o trabalho de memória gerenciada antes de sair. Consulte [Conclusão de Memória Gerenciada](#managed-memory-completion).

### Saída JSON

Retorna dados estruturados como um array JSON. Todas as mensagens são armazenadas em buffer e geradas juntas quando a sessão é concluída. Este formato é ideal para processamento programático e scripts de automação.

A saída JSON é um array de objetos de mensagem. A saída inclui vários tipos de mensagens: mensagens do sistema (inicialização da sessão), mensagens do assistente (respostas da IA) e mensagens de resultado (resumo da execução).

#### Exemplo de Uso

```bash
qwen -p "What is the capital of France?" --output-format json
```

Saída (com o resultado terminal):

```json
[
  {
    "type": "system",
    "subtype": "session_start",
    "uuid": "...",
    "session_id": "...",
    "model": "qwen3-coder-plus",
    ...
  },
  {
    "type": "assistant",
    "uuid": "...",
    "session_id": "...",
    "message": {
      "id": "...",
      "type": "message",
      "role": "assistant",
      "model": "qwen3-coder-plus",
      "content": [
        {
          "type": "text",
          "text": "The capital of France is Paris."
        }
      ],
      "usage": {...}
    },
    "parent_tool_use_id": null
  },
  {
    "type": "result",
    "subtype": "success",
    "uuid": "...",
    "session_id": "...",
    "is_error": false,
    "terminal_reason": "completed",
    "duration_ms": 1234,
    "result": "The capital of France is Paris.",
    "usage": {...}
  }
]
```

### Saída Stream-JSON

O formato Stream-JSON emite mensagens JSON imediatamente à medida que ocorrem durante a execução, permitindo o monitoramento em tempo real. Este formato usa JSON delimitado por linha, onde cada mensagem é um objeto JSON completo em uma única linha.

```bash
qwen -p "Explain TypeScript" --output-format stream-json
```

Saída (streaming à medida que os eventos ocorrem):

```json
{"type":"system","subtype":"session_start","uuid":"...","session_id":"..."}
{"type":"assistant","uuid":"...","session_id":"...","message":{...}}
{"type":"result","subtype":"success","uuid":"...","session_id":"...","is_error":false,"terminal_reason":"completed"}
```

#### Motivos Terminais (`terminal_reason`)

As mensagens `result` dos formatos JSON e stream-JSON incluem uma string opcional `terminal_reason` que identifica por que o turno terminou. Ela está ausente em resultados de CLIs mais antigas e em caminhos de saída que não emitem uma mensagem `result`; os consumidores devem tolerar valores ausentes ou desconhecidos.

- **Conclusões sem erro (`is_error: false`):** `completed`, `max_tokens`, `model_refusal`, `hook_stopped`, `tool_ended_turn`, `session_token_limit`, `user_prompt_blocked`
- **Términos por erro (`is_error: true`):** `loop_detected`, `prompt_too_long`, `api_error`, `budget_exceeded`, `cancelled`, `structured_output_missing`, `execution_error`

Note que `max_tokens` e `model_refusal` não definem `is_error: true` — inspecione `terminal_reason` para distinguir uma resposta truncada ou filtrada por conteúdo de um turno `completed` normal.

Quando combinado com `--include-partial-messages`, eventos de stream adicionais são emitidos em tempo real (message_start, content_block_delta, etc.) para atualizações de UI em tempo real.

Para saída JSON e stream-JSON, valores textuais de `tool_result.content` são limitados a 65.536 bytes UTF-8 após a serialização da string JSON. Valores maiores são emitidos como pré-visualizações determinísticas de início/fim. O mesmo limite se aplica a sessões stream-JSON persistentes, transportes SDK, resultados de ferramentas de subagentes e Dual Output. O modo texto ainda imprime apenas a resposta final, retendo internamente apenas a pré-visualização limitada. Esse limite não restringe uma sessão JSON inteira, um evento JSONL, entrada de ferramenta ou mensagem parcial.

```bash
qwen -p "Write a Python script" --output-format stream-json --include-partial-messages
```

### Conclusão de Memória Gerenciada

O trabalho pendente de memória gerenciada não atrasa a mensagem `result` terminal na saída JSON ou stream-JSON. Após escrever sua saída terminal (uma mensagem result em formatos JSON, ou a resposta final ou erro na saída de texto), a CLI normalmente aguarda as tarefas de extração rastreadas, dreaming e revisões de skill agendadas antes de encerrar a invocação. Um processo de uso único pode, portanto, permanecer em execução após sua saída ser escrita. Em uma sessão stream-JSON reutilizável, o próximo turno serializado também pode aguardar essas tarefas enquanto o stdin permanece aberto.

O EOF normal em `--input-format stream-json` libera o sinal de graça de espera de memória da sessão: uma espera já em andamento no turno atual para de aguardar (sua tarefa permanece rastreada), e os turnos restantes são concluídos sem um limite de memória. Quando esse trabalho é liquidado, a drenagem final de memória retida recebe um novo período de graça de 5000 ms; ao expirar, a CLI para de aguardar a memória sem cancelar o trabalho em primeiro plano ou alterar um resultado já emitido. O período de graça não é medido a partir do EOF e não é consumido pelo trabalho em primeiro plano — um turno em primeiro plano ainda é concluído mesmo que ultrapasse qualquer intervalo fixo. Este não é um limite de 5 segundos para todo o desligamento: trabalho em primeiro plano, descarga de saída, gravação e outra limpeza podem levar mais tempo. Invocações de uso único não têm momento de EOF de sessão. Seus terminais de falha e cancelamento recebem uma janela de 5000 ms; um uso único bem-sucedido, em vez disso, aguarda as escritas de memória que seu turno iniciou e é limitado apenas pelo próprio abort da execução, correspondendo ao comportamento base. Sessões cujo stdin permanece aberto aguardam dentro de seus turnos sob o sinal de graça da sessão.

Cancelamentos e aborts por orçamento de execução interrompem essa espera, inclusive quando chegam após a saída terminal ter sido escrita; saídas por limite de turno de sessão também não aguardam. Interromper a espera não cancela as tarefas de memória subjacentes. Em uma sessão reutilizável, tarefas inacabadas permanecem rastreadas para uma espera posterior enquanto o processo estiver vivo. Esta é uma conclusão de melhor esforço: a saída do processo pode abandonar atualizações de memória inacabadas, e elas não são retomadas automaticamente em um processo posterior. Nem o recebimento de um resultado nem o alcance do prazo de EOF garante que todas as escritas de memória foram concluídas. Nenhum resultado substituto é emitido se um já foi escrito, então os consumidores também devem verificar o resultado da invocação ou o status de saída do processo. A migração de metadados de memória agendada independentemente está fora desta lista de tarefas rastreadas e é cancelada quando o `Config` da invocação é encerrado.

O `usage` do resultado em ambos os formatos JSON, e `stats` na saída JSON bem-sucedida, capturam telemetria enquanto o resultado é preparado e emitido. Eles podem incluir o uso de memória gerenciada já registrado, mas omitem o uso registrado posteriormente. Concluir o trabalho pendente de memória não atualiza o resultado emitido. Esses totais, portanto, não garantem contagem completa de tokens ou API para a invocação; um resultado anterior não reduz o uso ou custo real do modelo.

### Formato de Entrada

O parâmetro `--input-format` controla como o Qwen Code consome a entrada da entrada padrão:

- **`text`** (padrão): Entrada de texto padrão do stdin ou argumentos de linha de comando
- **`stream-json`**: Protocolo de mensagens JSON via stdin para comunicação bidirecional

> **Nota:** O modo de entrada stream-json está atualmente em construção e é destinado à integração com SDK. Requer que `--output-format stream-json` seja definido.

### Redirecionamento de Arquivo

Salve a saída em arquivos ou envie via pipe para outros comandos:

```bash
# Salva em arquivo
qwen -p "Explain Docker" > docker-explanation.txt
qwen -p "Explain Docker" --output-format json > docker-explanation.json

# Adiciona ao arquivo
qwen -p "Add more details" >> docker-explanation.txt

# Envia via pipe para outras ferramentas
qwen -p "What is Kubernetes?" --output-format json | jq -r '.[-1].result'
qwen -p "Explain microservices" | wc -w
qwen -p "List programming languages" | grep -i "python"

# Saída Stream-JSON para processamento em tempo real
qwen -p "Explain Docker" --output-format stream-json | jq '.type'
qwen -p "Write code" --output-format stream-json --include-partial-messages | jq '.event.type'
```

## Opções de Configuração

Principais opções de linha de comando para uso headless:

| Opção                        | Descrição                                                                                                                                                                                                                                                                                                                                                                                                                      | Exemplo                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `--prompt`, `-p`             | Executar no modo headless                                                                                                                                                                                                                                                                                                                                                                                                      | `qwen -p "query"`                                                        |
| `--output-format`, `-o`      | Especificar o formato de saída (text, json, stream-json)                                                                                                                                                                                                                                                                                                                                                                       | `qwen -p "query" --output-format json`                                   |
| `--input-format`             | Especificar o formato de entrada (text, stream-json)                                                                                                                                                                                                                                                                                                                                                                           | `qwen --input-format text --output-format stream-json`                   |
| `--include-partial-messages` | Incluir mensagens parciais na saída stream-json                                                                                                                                                                                                                                                                                                                                                                                | `qwen -p "query" --output-format stream-json --include-partial-messages` |
| `--system-prompt`            | Substituir o prompt do sistema da sessão principal para esta execução                                                                                                                                                                                                                                                                                                                                                          | `qwen -p "query" --system-prompt "You are a terse reviewer."`            |
| `--append-system-prompt`     | Adicionar instruções extras ao prompt do sistema da sessão principal para esta execução                                                                                                                                                                                                                                                                                                                                        | `qwen -p "query" --append-system-prompt "Focus on concrete findings."`   |
| `--output-style`             | Estilo de saída para esta execução (`Concise`, `Proactive`, `Explanatory`, `Learning`, o nome de um estilo personalizado ou `default` para nenhum); sobrescreve `general.outputStyle`                                                                                                                                                                                                                                                                                 | `qwen -p "query" --output-style Concise`                                 |
| `--debug`, `-d`              | Habilitar o modo de depuração                                                                                                                                                                                                                                                                                                                                                                                                  | `qwen -p "query" --debug`                                                |
| `--safe-mode`                | Desativar todas as personalizações — arquivos de contexto, hooks, extensões, skills, servidores MCP, subagentes personalizados (apenas subagentes integrados são carregados), regras de permissão, substituições de modo de aprovação originadas de configurações, recursos de memória, mensagens entre sessões, LSP e configurações de sandbox — para isolar problemas; as flags da CLI `--yolo` e `--approval-mode` ainda têm efeito. Consulte [Troubleshooting](../support/troubleshooting). Também pode ser definido via `QWEN_CODE_SAFE_MODE=true`. | `qwen -p "query" --safe-mode`                                            |
| `--model`, `-m`              | Modelo a ser usado para esta execução                                                                                                                                                                                                                                                                                                                                                                                          | `qwen -p "query" --model qwen3-coder-plus`                               |
| `--include-directories`      | Incluir diretórios adicionais                                                                                                                                                                                                                                                                                                                                                                                                  | `qwen -p "query" --include-directories src,docs`                         |
| `--yolo`, `-y`               | Aprovar automaticamente todas as ações                                                                                                                                                                                                                                                                                                                                                                                         | `qwen -p "query" --yolo`                                                 |
| `--approval-mode`            | Definir o modo de aprovação (`plan`, `default`, `auto-edit`, `auto`, `yolo`)                                                                                                                                                                                                                                                                                                                                                   | `qwen -p "query" --approval-mode auto-edit`                              |
| `--continue`                 | Retomar a sessão mais recente para este projeto                                                                                                                                                                                                                                                                                                                                                                                | `qwen --continue -p "Pick up where we left off"`                         |
| `--resume [sessionId]`       | Retomar uma sessão específica (ou escolher interativamente)                                                                                                                                                                                                                                                                                                                                                                    | `qwen --resume 123e... -p "Finish the refactor"`                         |
| `--max-session-turns`        | Limitar o número de turnos de usuário/modelo/ferramenta na execução                                                                                                                                                                                                                                                                                                                                                            | `qwen -p "..." --max-session-turns 30`                                   |
| `--max-wall-time`            | Orçamento de tempo de execução (wall-clock); aceita `90` (s), `30s`, `5m`, `1h`, `1.5h`                                                                                                                                                                                                                                                                                                                                        | `qwen -p "..." --max-wall-time 10m`                                      |
| `--max-tool-calls`           | Orçamento cumulativo de chamadas de ferramentas para a execução                                                                                                                                                                                                                                                                                                                                                                | `qwen -p "..." --max-tool-calls 50`                                      |
Para detalhes completos sobre todas as opções de configuração, arquivos de configurações e variáveis de ambiente disponíveis, consulte o [Guia de Configuração](../configuration/settings).

### Schemas de ferramentas em janelas de contexto pequenas

`--max-tool-calls 0` limita a execução de ferramentas; não remove os schemas de ferramentas da requisição ao modelo. `--safe-mode` também mantém as ferramentas integradas e ignora a allowlist `tools.eager` originada de configurações, então não é um modo somente texto.

Fora do modo seguro ou bare, use [`tools.eager`](../configuration/settings#tools) para adiar schemas de ferramentas não listadas e não isentas. Uma lista vazia adia todas as ferramentas eager não isentas, mas ferramentas isentas e outros caminhos de revelação de schema ainda podem contribuir para a requisição. Com o modo seguro habilitado, use `--exclude-tools <nome,...>` para remover ferramentas integradas desnecessárias. As exclusões desativam essas ferramentas, em vez de mantê-las disponíveis através de descoberta diferida. Reconfira os nomes das ferramentas e a requisição resultante após a atualização; o conjunto integrado pode mudar entre versões.

Calcule o orçamento da entrada serializada completa, incluindo instruções do sistema, histórico e schemas de ferramentas, junto com a saída solicitada. O adiamento e os limites de saída não garantem que a entrada caiba: uma requisição inicial muito grande ainda pode ser rejeitada antes da geração. Não confie em um aviso de pré-verificação de tamanho de schema para estabelecer compatibilidade com o limite de contexto de um provedor.

## Segurança em execuções não supervisionadas

Execuções headless / CI combinadas com `--yolo` (ou `--approval-mode=yolo`) aprovam automaticamente cada chamada de ferramenta, incluindo `shell`, `write` e `edit`. **`--yolo` não habilita um sandbox** — essas ferramentas são executadas no nível de privilégio do processo host. Quando o Qwen Code detecta essa combinação sem um sandbox configurado, ele imprime um aviso de uma linha no stderr na inicialização. Suprima o aviso com `QWEN_CODE_SUPPRESS_YOLO_WARNING=1` depois de avaliar os prós e contras.

### Limites no nível da execução

O Qwen Code pode abortar uma execução não supervisionada quando ultrapassa um dos seguintes limites. Cada um é `-1` (ilimitado) por padrão; definir qualquer um deles é suficiente para limitar comportamentos descontrolados. Eles são aplicados cooperativamente contra o mesmo `AbortController` que já lida com o SIGINT, então um aborto por limite emite um `FatalBudgetExceededError` estruturado (código de saída **55**) — distinto do código de saída 53 do limite de turnos e do 130 do SIGINT, para que os scripts de CI possam ramificar com base no motivo.

| Flag                  | Chave de configuração        | O que limita                                                                                                                                                                                                |
| --------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--max-wall-time`     | `model.maxWallTimeSeconds`   | Duração total da execução em tempo real. A flag aceita `90` (s), `30s`, `5m`, `1h`, `1.5h` (unidades fracionárias suportadas). Mínimo de 1s — valores abaixo de um segundo são rejeitados como erros de digitação. A configuração é em segundos. |
| `--max-tool-calls`    | `model.maxToolCalls`         | Chamadas de ferramentas de nível superior cumulativas despachadas pelo loop de execução principal (conta sucessos _e_ falhas — o modelo ainda consome tokens em erros). Veja "Escopo" abaixo para isenções de subagentes / saída estruturada. |
| `--max-session-turns` | `model.maxSessionTurns`      | Número de turnos de usuário/modelo/ferramenta; pré-existente. Sai com o código 53 em caso de excesso (distinto do código de saída 55 por limite).                                                                                                  |

#### Escopo

- **`--max-tool-calls` conta apenas despachos de nível superior.** Quando o modelo chama a ferramenta `agent`, o despacho conta como **1**; as chamadas de ferramentas internas realizadas pelo subagente gerado **não** são contadas. Um modelo que direciona o trabalho através de subagentes pode realizar um trabalho interno ilimitado sob um pequeno orçamento de nível superior. Combine com `--exclude-tools agent` se precisar de um limite mais restrito.
- **`structured_output` é isento de `--max-tool-calls`.** Sob `--json-schema`, a chamada terminal `structured_output` do modelo é o contrato de "terminei", não um trabalho real — ela não conta contra `--max-tool-calls` para que uma conclusão no limite do orçamento não seja abortada como um falso positivo. A isenção é incondicional (incluindo validações Ajv com falha), então um modelo preso em um loop de repetição de saída malformada NÃO é limitado por `--max-tool-calls`; combine com `--max-session-turns` ou `--max-wall-time` para limitar as repetições.
- **`structured_output` NÃO é isento de `--max-session-turns`.** Esse contador é pré-existente e incrementa a cada turno, incluindo o contrato terminal. Dimensione `--max-session-turns` para `N+1` se quiser permitir `N` turnos de trabalho real sob `--json-schema`.
- **Single-shot vs `--input-format stream-json`:** no modo de entrada stream-json, o daemon redefine os contadores de orçamento no início de cada mensagem do usuário; o orçamento é por mensagem, não por processo.
- **Sessões `qwen serve` / ACP:** o caminho da sessão ACP do daemon atualmente NÃO consulta `--max-wall-time` / `--max-tool-calls` do settings.json. Esses orçamentos se aplicam apenas a execuções single-shot `qwen -p` e a sessões `--input-format stream-json`. (`qwen serve` emite o aviso de YOLO-sem-sandbox na inicialização se `tools.approvalMode: 'yolo'` estiver definido nas configurações.)

### Combinações recomendadas

- **Ambiente isolado e confiável (runner de CI efêmero, contêiner):** `qwen -p "..." --yolo --max-session-turns N --max-wall-time 10m --output-format json`. Defina um orçamento de turnos e um orçamento de tempo real para que um agente travado não consuma todos os minutos do seu CI, e capture `--output-format json` para auditoria de uso / chamadas de ferramentas pós-execução.
- **Máquina local ou infraestrutura compartilhada:** passe também `--sandbox` (ou defina `QWEN_SANDBOX=1`) para que as ferramentas shell / write / edit sejam executadas dentro da imagem do sandbox.
- **CI de longa duração com retry-on-rate-limit:** combine `QWEN_CODE_UNATTENDED_RETRY=1` com `--max-wall-time`. A variável de ambiente de retry mantém a execução ativa após respostas transitórias 429 / 529; o orçamento de tempo real garante que um provedor com falha persistente não possa estender o trabalho indefinidamente.
- **Auditoria / exploração limitada:** para tarefas somente leitura, `--max-tool-calls 25` limita o quão agressivamente o modelo pode usar grep / read. Combine com `--exclude-tools shell,write,edit` para tornar o limite significativo.

## Exemplos

### Revisão de código

```bash
cat src/auth.py | qwen -p "Review this authentication code for security issues" > security-review.txt
```

### Gerar mensagens de commit

```bash
result=$(git diff --cached | qwen -p "Write a concise commit message for these changes" --output-format json)
echo "$result" | jq -r '.[-1].result'
```

### Documentação da API

```bash
result=$(cat api/routes.js | qwen -p "Generate OpenAPI spec for these routes" --output-format json)
echo "$result" | jq -r '.[-1].result' > openapi.json
```

### Análise de código em lote

```bash
for file in src/*.py; do
    echo "Analyzing $file..."
    result=$(cat "$file" | qwen -p "Find potential bugs and suggest improvements" --output-format json)
    echo "$result" | jq -r '.[-1].result' > "reports/$(basename "$file").analysis"
    echo "Completed analysis for $(basename "$file")" >> reports/progress.log
done
```

### Revisão de código de PR

```bash
result=$(git diff origin/main...HEAD | qwen -p "Review these changes for bugs, security issues, and code quality" --output-format json)
echo "$result" | jq -r '.[-1].result' > pr-review.json
```

### Análise de logs

```bash
grep "ERROR" /var/log/app.log | tail -20 | qwen -p "Analyze these errors and suggest root cause and fixes" > error-analysis.txt
```

### Geração de release notes

```bash
result=$(git log --oneline v1.0.0..HEAD | qwen -p "Generate release notes from these commits" --output-format json)
response=$(echo "$result" | jq -r '.[-1].result')
echo "$response"
echo "$response" >> CHANGELOG.md
```

### Rastreamento de uso de modelo e ferramentas

```bash
result=$(qwen -p "Explain this database schema" --include-directories db --output-format json)
total_tokens=$(echo "$result" | jq -r '.[-1].stats.models // {} | to_entries | map(.value.tokens.total) | add // 0')
models_used=$(echo "$result" | jq -r '.[-1].stats.models // {} | keys | join(", ") | if . == "" then "none" else . end')
tool_calls=$(echo "$result" | jq -r '.[-1].stats.tools.totalCalls // 0')
tools_used=$(echo "$result" | jq -r '.[-1].stats.tools.byName // {} | keys | join(", ") | if . == "" then "none" else . end')
echo "$(date): $total_tokens tokens, $tool_calls tool calls ($tools_used) used with models: $models_used" >> usage.log
echo "$result" | jq -r '.[-1].result' > schema-docs.md
echo "Recent usage trends:"
tail -5 usage.log
```

## Modo de Retry Persistente

Quando o Qwen Code é executado em pipelines de CI/CD ou como um daemon em segundo plano, uma breve indisponibilidade da API (limitação de taxa ou sobrecarga) não deve encerrar uma tarefa de várias horas. O **modo de retry persistente** faz com que o Qwen Code repita erros transitórios da API indefinidamente até que o serviço se recupere.

### Como funciona

- **Apenas erros transitórios**: HTTP 429 (Rate Limit) e 529 (Overloaded) são repetidos indefinidamente. Outros erros (400, 500, etc.) ainda falham normalmente.
- **Backoff exponencial com limite**: Os atrasos de retry crescem exponencialmente, mas são limitados a **5 minutos** por retry.
- **Keepalive de heartbeat**: Durante longas esperas, uma linha de status é impressa no stderr a cada **30 segundos** para evitar que os runners de CI encerrem o processo por inatividade.
- **Degradação graciosa**: Erros não transitórios e o modo interativo não são afetados.

### Ativação

Defina a variável de ambiente `QWEN_CODE_UNATTENDED_RETRY` como `true` ou `1` (correspondência estrita, diferencia maiúsculas de minúsculas):

```bash
export QWEN_CODE_UNATTENDED_RETRY=1
```

> [!important]
> O retry persistente requer uma **opt-in explícita**. Apenas `CI=true` **não** o ativa — transformar silenciosamente um job de CI de falha rápida em um job de espera infinita seria perigoso. Sempre defina `QWEN_CODE_UNATTENDED_RETRY` explicitamente na configuração do seu pipeline.

### Exemplos

#### GitHub Actions

```yaml
- name: Automated code review
  env:
    QWEN_CODE_UNATTENDED_RETRY: '1'
  run: |
    qwen -p "Review all files in src/ for security issues" \
      --output-format json \
      --yolo > review.json
```

#### Processamento em lote noturno

```bash
export QWEN_CODE_UNATTENDED_RETRY=1
qwen -p "Migrate all callback-style functions to async/await in src/" --yolo
```

#### Daemon em segundo plano

```bash
QWEN_CODE_UNATTENDED_RETRY=1 nohup qwen -p "Audit all dependencies for known CVEs" \
  --output-format json > audit.json 2> audit.log &
```

### Monitoramento

Durante o retry persistente, mensagens de heartbeat são impressas no **stderr**:

```
[qwen-code] Waiting for API capacity... attempt 3, retry in 45s
[qwen-code] Waiting for API capacity... attempt 3, retry in 15s
```

Essas mensagens mantêm os runners de CI ativos e permitem que você monitore o progresso. Elas não aparecem no stdout, então a saída JSON canalizada para outras ferramentas permanece limpa.

## Recursos

- [Configuração da CLI](../configuration/settings#command-line-arguments) - Guia completo de configuração
- [Autenticação](../configuration/auth.md) - Configurar autenticação
- [Comandos](../features/commands) - Referência de comandos interativos
- [Tutoriais](../quickstart) - Guias de automação passo a passo
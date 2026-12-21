# 无头模式

无头模式允许你通过命令行脚本和自动化工具以编程方式运行 Qwen Code，而无需任何交互式 UI。这非常适合用于脚本编写、自动化、CI/CD 流水线以及构建 AI 驱动的工具。

## 概述

无头模式为 Qwen Code 提供了一个无头接口，该接口：

- 通过命令行参数或 stdin 接收 prompt
- 返回结构化输出（文本或 JSON）
- 支持文件重定向和管道操作
- 支持自动化和脚本工作流
- 提供一致的退出码以进行错误处理
- 能够恢复限定在当前项目范围内的历史会话，以支持多步自动化

## 基本用法

### 直接指定 Prompt

使用 `--prompt`（或 `-p`）标志以无头模式运行：

```bash
qwen --prompt "What is machine learning?"
```

### Stdin 输入

从终端将输入通过管道传递给 Qwen Code：

```bash
echo "Explain this code" | qwen
```

### 结合文件输入

从文件读取并使用 Qwen Code 处理：

```bash
cat README.md | qwen --prompt "Summarize this documentation"
```

### 恢复历史会话（无头模式）

在无头脚本中复用当前项目的对话上下文：

```bash
# 继续该项目最近的会话并运行新的 prompt
qwen --continue -p "Run the tests again and summarize failures"

# 直接恢复特定的会话 ID（无 UI）
qwen --resume 123e4567-e89b-12d3-a456-426614174000 -p "Apply the follow-up refactor"
```

> [!note]
>
> - 会话数据是限定在项目范围内的 JSONL 文件，存储在 `~/.qwen/projects/<sanitized-cwd>/chats` 目录下。
> - 在发送新 prompt 之前，恢复对话历史、工具输出和聊天压缩检查点。

## 运行持久目标

无头模式接受 `/goal` 作为完整的 prompt。Goal 状态与会话一起存储，因此请使用 `--continue` 或 `--resume <sessionId>` 从后续进程中检查或控制同一个 Goal。这需要 `general.chatRecording` 保持启用状态（默认值）。

```bash
# 创建一个 Goal 并启动其 worker
qwen -p "/goal Finish the release checklist"

# 在同一会话中检查其保存的状态
qwen --continue -p "/goal"
```

对其余操作使用相同的 `qwen --continue -p "<control>"` 模式：

| 控制                                 | 行为                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------ |
| `/goal`                              | 报告存储的状态，不调用模型。                                                               |
| `/goal <objective>` 或 `/goal set …` | 创建或替换 Goal 并启动无头 Goal 工作。                                                     |
| `/goal edit <objective>`             | 修改未完成的 Goal；当结果状态为 active 时，工作立即开始。                                  |
| `/goal pause`                        | 暂停一个 active 的 Goal，不调用模型。                                                      |
| `/goal resume`                       | 恢复符合条件的 Goal 并启动无头 Goal 工作。                                                 |
| `/goal clear`                        | 清除 Goal，无需确认也不调用模型。                                                          |

Goal 的质量取决于其完成条件。请参阅 [Goals](./goals.md) 了解验证器能判断和不能判断的内容，并使用 `qwen -p "/goal-draft <intent>"` 在设置目标之前让系统先起草目标。

运行时调度的 Goal 续接段不计入 `--max-session-turns`，但真实用户 prompt 仍然计入。显式的 `--max-wall-time` 和 `--max-tool-calls` 预算继续生效；超过任一限制会在运行以预算特定的错误退出之前暂停 active 的 Goal 工作。

使用 `--output-format stream-json` 时，每次 Goal 状态变更都会发出一个 `stream_event`，其 `event.type` 为 `goal_state`。即使没有 `--include-partial-messages` 也会发出此状态事件。过去作为兼容性投影跟随其后的 `active_goal` 事件不再发出；自动化读取 `goal_state`。

> [!note]
>
> 此行为适用于标准无头 CLI 运行。ACP 驱动的会话（IDE 集成、Web Shell）通过 `sessionGoalControl` 扩展方法驱动相同的 Goal 运行时，并以携带 `_meta.goalState` 的 `session/update` 通知接收每次状态变更，而非 `goal_state` 流事件。

## 自定义主会话 Prompt

你可以在单次 CLI 运行中更改主会话的系统 prompt，而无需编辑共享内存文件。

### 覆盖内置系统 Prompt

使用 `--system-prompt` 替换当前运行中 Qwen Code 内置的主会话 prompt：

```bash
qwen -p "Review this patch" --system-prompt "You are a terse release reviewer. Report only blocking issues."
```

### 追加额外指令

使用 `--append-system-prompt` 保留内置 prompt 并为本次运行添加额外指令：

```bash
qwen -p "Review this patch" --append-system-prompt "Be terse and focus on concrete findings."
```

当你需要自定义基础 prompt 加上特定于本次运行的额外指令时，可以结合使用这两个标志：

```bash
qwen -p "Summarize this repository" \
  --system-prompt "You are a migration planner." \
  --append-system-prompt "Return exactly three bullets."
```

### 选择输出风格

使用 `--output-style` 为本次运行选择一种[输出风格](./output-styles)——内置或自定义。风格是叠加在内置 prompt 上的命名指令块，用于改变回答的撰写方式——`Concise` 以结果开头并省略前言和叙述，`Proactive` 直接开始工作而非提出建议，`Explanatory` 在此过程中添加关于代码库的简短说明。它会覆盖 `general.outputStyle` 设置；`default` 表示不选择任何风格。

```bash
qwen -p "Why does the build fail on Windows?" --output-style Concise
```

> [!note]
>
> - `Learning` 要求你编写部分代码并等待回复，因此在无头运行中会被跳过。
> - 未知的风格名称会打印一条警告，运行将继续使用默认风格。
> - 当 `--system-prompt` 或 `QWEN_SYSTEM_MD` 替换了内置 prompt 时，`--output-style` 无效——风格只能叠加在内置 prompt 上。

> [!note]
>
> - `--system-prompt` 仅应用于当前运行的主会话。
> - 加载的 memory 和上下文文件（如 `QWEN.md`）仍会追加在 `--system-prompt` 之后。
> - `--append-system-prompt` 在内置 prompt 和加载的 memory 之后应用，并且可以与 `--system-prompt` 一起使用。

## 输出格式

Qwen Code 支持多种输出格式，适用于不同的使用场景：

### 文本输出（默认）

标准的人类可读输出：

```bash
qwen -p "What is the capital of France?"
```

响应格式：

```
The capital of France is Paris.
```

打印响应后，CLI 可能仍会等待托管内存工作完成再退出。请参阅[托管内存完成](#托管内存完成)。

### JSON 输出

以 JSON 数组形式返回结构化数据。所有消息都会被缓冲，并与最终结果一起输出。此格式非常适合程序化处理和自动化脚本。

JSON 输出是一个消息对象数组。输出包含多种消息类型：系统消息（会话初始化）、助手消息（AI 响应）和结果消息（执行摘要）。

#### 用法示例

```bash
qwen -p "What is the capital of France?" --output-format json
```

输出（执行结束时）：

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

### Stream-JSON 输出

Stream-JSON 格式在执行期间立即发出 JSON 消息，从而实现实时监控。此格式使用按行分隔的 JSON，每条消息都是单行上的完整 JSON 对象。

```bash
qwen -p "Explain TypeScript" --output-format stream-json
```

输出（随事件发生流式输出）：

```json
{"type":"system","subtype":"session_start","uuid":"...","session_id":"..."}
{"type":"assistant","uuid":"...","session_id":"...","message":{...}}
{"type":"result","subtype":"success","uuid":"...","session_id":"...","is_error":false,"terminal_reason":"completed"}
```

#### 终止原因（`terminal_reason`）

JSON 和 stream-JSON 的 `result` 消息包含一个可选的 `terminal_reason` 字符串，用于标识轮次结束的原因。在旧版 CLI 的结果以及不发出 `result` 消息的退出路径中，该字段不存在；调用方应容忍缺失或不熟悉的值。

- **非错误完成（`is_error: false`）：** `completed`、`max_tokens`、`model_refusal`、`hook_stopped`、`tool_ended_turn`、`session_token_limit`、`user_prompt_blocked`
- **错误终止（`is_error: true`）：** `loop_detected`、`prompt_too_long`、`api_error`、`budget_exceeded`、`cancelled`、`structured_output_missing`、`execution_error`

请注意，`max_tokens` 和 `model_refusal` 不会设置 `is_error: true`——请检查 `terminal_reason` 以区分被截断或内容过滤的响应与正常的 `completed` 轮次。

与 `--include-partial-messages` 结合使用时，会实时发出额外的流事件（如 `message_start`、`content_block_delta` 等），用于实时更新 UI。

对于 JSON 和 stream-JSON 输出，文本 `tool_result.content` 值在 JSON 字符串序列化后被限制为最多 65,536 个 UTF-8 字节。超大的值会作为确定性的 head/tail 预览发出。相同的限制适用于持久化 stream-JSON 会话、SDK 传输、子代理工具结果和 Dual Output。文本模式仍然只打印最终响应，内部仅保留有界的预览。此限制不会限制整个 JSON 会话、JSONL 事件、工具输入或部分消息。

```bash
qwen -p "Write a Python script" --output-format stream-json --include-partial-messages
```

### 托管内存完成

待处理的托管内存工作不会延迟 JSON 或 stream-JSON 输出中的最终 `result` 消息。在写入最终输出（JSON 格式中的 result 消息，或文本输出中的最终响应或错误）之后，CLI 通常会等待跟踪的提取、dreaming 和调度的 skill 审查任务完成，然后结束调用。因此，一次性进程可能会在输出写入后继续运行。在可复用的 stream-JSON 会话中，下一个序列化的轮次也可能在 stdin 保持打开时等待这些任务。

`--input-format stream-json` 中的正常 EOF 会释放会话的内存等待宽限信号：当前轮次中已进行的等待会停止等待（其任务仍被跟踪），其余轮次在没有内存约束的情况下完成。当这些工作完成后，最终保留内存的 drain 会获得一个新的 5000 毫秒宽限期；到期后，CLI 停止等待内存，但不会取消前台工作或更改已发出的结果。宽限期不是从 EOF 开始计算的，也不会被前台工作消耗——即使前台轮次运行时间超过任何固定间隔，它仍会完成。这不是整个关闭过程的 5 秒限制：前台工作、输出刷新、录制和其他清理可能需要更长时间。一次性调用没有会话 EOF 时刻。其失败和取消终止各自获得 5000 毫秒的窗口；成功的一次性调用则等待其轮次启动的内存写入，并且仅受运行自身中止的限制，与基础行为一致。stdin 保持打开的会话在其轮次内在会话的宽限信号下等待。

取消和运行预算中止会停止此等待，包括在最终输出写入后到达的情况；会话轮次上限退出也不会等待。停止等待不会取消底层的内存任务。在可复用会话中，未完成的任务仍被跟踪，以便在进程存活时进行后续等待。这是尽力完成：进程退出可能会放弃未完成的内存更新，并且它们不会在后续进程中自动恢复。接收结果或达到 EOF 截止时间都不保证所有内存写入已完成。如果已经写入了结果，则不会发出替代结果，因此消费者还应检查调用结果或进程退出状态。独立调度的内存元数据迁移不在此跟踪任务列表中，并在调用的 `Config` 关闭时被取消。

两种 JSON 格式中结果的 `usage`，以及成功 JSON 输出中的 `stats`，在准备和发出结果时捕获遥测数据。它们可以包含已记录的托管内存使用量，但会省略之后记录的使用量。完成待处理的内存工作不会更新已发出的结果。因此，这些总计不保证调用的完整 token 或 API 核算；较早的结果不会减少实际模型使用量或成本。

### 输入格式

`--input-format` 参数控制 Qwen Code 如何从标准输入消费输入：

- **`text`**（默认）：来自 stdin 或命令行参数的标准文本输入
- **`stream-json`**：通过 stdin 的 JSON 消息协议，用于双向通信

> **注意：** Stream-json 输入模式目前正在开发中，旨在用于 SDK 集成。它需要设置 `--output-format stream-json`。

### 文件重定向

将输出保存到文件或通过管道传递给其他命令：

```bash
# 保存到文件
qwen -p "Explain Docker" > docker-explanation.txt
qwen -p "Explain Docker" --output-format json > docker-explanation.json

# 追加到文件
qwen -p "Add more details" >> docker-explanation.txt

# 通过管道传递给其他工具
qwen -p "What is Kubernetes?" --output-format json | jq -r '.[-1].result'
qwen -p "Explain microservices" | wc -w
qwen -p "List programming languages" | grep -i "python"

# 用于实时处理的 Stream-JSON 输出
qwen -p "Explain Docker" --output-format stream-json | jq '.type'
qwen -p "Write code" --output-format stream-json --include-partial-messages | jq '.event.type'
```

## 配置选项

无头使用的关键命令行选项：

| 选项                         | 描述                                                                                                                                                                                                                                                                                                                                                                                                                    | 示例                                                                     |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `--prompt`, `-p`             | 以无头模式运行                                                                                                                                                                                                                                                                                                                                                                                                          | `qwen -p "query"`                                                        |
| `--output-format`, `-o`      | 指定输出格式（text、json、stream-json）                                                                                                                                                                                                                                                                                                                                                                                 | `qwen -p "query" --output-format json`                                   |
| `--input-format`             | 指定输入格式（text、stream-json）                                                                                                                                                                                                                                                                                                                                                                                       | `qwen --input-format text --output-format stream-json`                   |
| `--include-partial-messages` | 在 stream-json 输出中包含部分消息                                                                                                                                                                                                                                                                                                                                                                                       | `qwen -p "query" --output-format stream-json --include-partial-messages` |
| `--system-prompt`            | 覆盖本次运行的主会话系统 prompt                                                                                                                                                                                                                                                                                                                                                                                         | `qwen -p "query" --system-prompt "You are a terse reviewer."`            |
| `--append-system-prompt`     | 为本次运行向主会话系统 prompt 追加额外指令                                                                                                                                                                                                                                                                                                                                                                              | `qwen -p "query" --append-system-prompt "Focus on concrete findings."`   |
| `--output-style`             | 本次运行的输出风格（`Concise`、`Proactive`、`Explanatory`、`Learning`、自定义风格名称，或 `default` 表示无）；覆盖 `general.outputStyle`                                                                                                                                                                                                                                                                                                | `qwen -p "query" --output-style Concise`                                 |
| `--debug`, `-d`              | 启用调试模式                                                                                                                                                                                                                                                                                                                                                                                                            | `qwen -p "query" --debug`                                                |
| `--safe-mode`                | 禁用所有自定义项（包括上下文文件、hooks、扩展、skills、MCP 服务器、自定义 subagents（仅加载内置 subagents）、权限规则、源自设置的审批模式覆盖、memory 功能、跨会话消息传递、LSP 和沙盒设置）以隔离问题；CLI 标志 `--yolo` 和 `--approval-mode` 仍然生效。请参阅[故障排除](../support/troubleshooting)。也可通过 `QWEN_CODE_SAFE_MODE=true` 进行设置。 | `qwen -p "query" --safe-mode`                                            |
| `--model`, `-m`              | 本次运行使用的模型                                                                                                                                                                                                                                                                                                                                                                                                      | `qwen -p "query" --model qwen3-coder-plus`                               |
| `--include-directories`      | 包含额外的目录                                                                                                                                                                                                                                                                                                                                                                                                          | `qwen -p "query" --include-directories src,docs`                         |
| `--yolo`, `-y`               | 自动批准所有操作                                                                                                                                                                                                                                                                                                                                                                                                        | `qwen -p "query" --yolo`                                                 |
| `--approval-mode`            | 设置审批模式（`plan`、`default`、`auto-edit`、`auto`、`yolo`）                                                                                                                                                                                                                                                                                                                                                          | `qwen -p "query" --approval-mode auto-edit`                              |
| `--continue`                 | 恢复该项目最近的会话                                                                                                                                                                                                                                                                                                                                                                                                    | `qwen --continue -p "Pick up where we left off"`                         |
| `--resume [sessionId]`       | 恢复特定会话（或交互式选择）                                                                                                                                                                                                                                                                                                                                                                                            | `qwen --resume 123e... -p "Finish the refactor"`                         |
| `--max-session-turns`        | 限制本次运行中 user/model/tool 轮次的数量                                                                                                                                                                                                                                                                                                                                                                               | `qwen -p "..." --max-session-turns 30`                                   |
| `--max-wall-time`            | 实际时间预算；接受 `90`（秒）、`30s`、`5m`、`1h`、`1.5h`                                                                                                                                                                                                                                                                                                                                                                | `qwen -p "..." --max-wall-time 10m`                                      |
| `--max-tool-calls`           | 本次运行的累计工具调用预算                                                                                                                                                                                                                                                                                                                                                                                              | `qwen -p "..." --max-tool-calls 50`                                      |
有关所有可用配置选项、设置文件和环境变量的完整详细信息，请参阅[配置指南](../configuration/settings)。

### 小上下文窗口中的工具 schema

`--max-tool-calls 0` 限制工具执行；它不会从模型请求中移除工具 schema。`--safe-mode` 也会保留内置工具并忽略源自设置的 `tools.eager` 允许列表，因此它不是纯文本模式。

在 safe 或 bare 模式之外，使用 [`tools.eager`](../configuration/settings#tools) 延迟未列出的、非豁免的工具 schema。空列表会延迟所有非豁免的 eager 工具，但豁免工具和其他 schema 揭示路径仍可能贡献到请求中。启用 safe 模式时，使用 `--exclude-tools <name,...>` 来移除不需要的内置工具。排除会禁用这些工具，而不是通过延迟发现使其保持可用。升级后请重新检查工具名称和生成的请求；内置集可能在版本之间发生变化。

对完整的序列化输入进行预算，包括系统指令、历史和工具 schema，以及请求的输出。延迟和输出限制不保证输入适合：过大的初始请求仍可能在生成之前被拒绝。不要依赖 schema 大小的预检警告来建立与提供商上下文限制的兼容性。

## 无人值守运行的安全性

无头/CI 运行结合 `--yolo`（或 `--approval-mode=yolo`）会自动批准每次工具调用，包括 `shell`、`write` 和 `edit`。**`--yolo` 不会启用沙箱**——这些工具将以宿主进程的权限级别运行。当 Qwen Code 检测到这种组合且未配置沙箱时，它会在启动时向 stderr 打印一行警告。在权衡利弊后，可以使用 `QWEN_CODE_SUPPRESS_YOLO_WARNING=1` 来抑制该警告。

### 运行级预算

当超过以下阈值之一时，Qwen Code 可以中止无人值守运行。每个阈值默认均为 `-1`（无限制）；设置其中任何一个都足以限制失控行为。它们与已承载 SIGINT 的同一个 `AbortController` 协同执行，因此预算中止会发出结构化的 `FatalBudgetExceededError`（退出代码 **55**）——这与轮次上限退出代码 53 和 SIGINT 的 130 不同，以便 CI 脚本可以根据原因进行分支处理。

| 标志 | 设置键 | 限制内容 |
| --------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--max-wall-time` | `model.maxWallTimeSeconds` | 整个运行的挂钟时间。标志接受 `90`（秒）、`30s`、`5m`、`1h`、`1.5h`（支持小数单位）。最小值为 1 秒——小于 1 秒的值会被视为拼写错误而拒绝。设置项单位为秒。 |
| `--max-tool-calls` | `model.maxToolCalls` | 主运行循环调度的累计顶层工具调用数（计算成功_和_失败——模型在出错时仍会消耗 token）。子代理/结构化输出的豁免情况请参见下方的“范围”。 |
| `--max-session-turns` | `model.maxSessionTurns` | 用户/模型/工具的轮次数；预先存在。超限时以代码 53 退出（与预算退出代码 55 不同）。 |

#### 范围

- **`--max-tool-calls` 仅计算顶层调度。** 当模型调用 `agent` 工具时，该调度计为 **1** 次；生成的子代理执行的内部工具调用**不**计入。将工作通过子代理漏斗化的模型可以在较小的顶层预算下执行无限制的内部工作。如果需要更严格的上限，请结合使用 `--exclude-tools agent`。
- **`structured_output` 豁免于 `--max-tool-calls`。** 在 `--json-schema` 下，模型的最终 `structured_output` 调用是“我已完成”的契约，而不是实际工作——它不计入 `--max-tool-calls`，因此预算边缘的完成不会被误报中止。该豁免是无条件的（包括 Ajv 验证失败的情况），因此陷入格式错误输出重试循环的模型**不**受 `--max-tool-calls` 限制；请结合 `--max-session-turns` 或 `--max-wall-time` 来限制重试次数。
- **`structured_output` 不豁免于 `--max-session-turns`。** 该计数器是预先存在的，并且每次轮次（包括最终契约）都会增加。如果要在 `--json-schema` 下允许 `N` 次实际工作轮次，请将 `--max-session-turns` 设置为 `N+1`。
- **单次运行与 `--input-format stream-json`：** 在 stream-json 输入模式下，守护进程会在每条用户消息开始时重置预算计数器；预算是按消息计算的，而不是按进程计算的。
- **`qwen serve` / ACP 会话：** 守护进程 ACP 会话路径目前**不**读取 settings.json 中的 `--max-wall-time` / `--max-tool-calls`。这些预算仅适用于单次 `qwen -p` 运行和 `--input-format stream-json` 会话。（如果在 settings 中设置了 `tools.approvalMode: 'yolo'`，`qwen serve` 确实会在启动时发出 YOLO 无沙箱警告。）

### 推荐组合

- **受信任的隔离环境（临时 CI 运行器、容器）：** `qwen -p "..." --yolo --max-session-turns N --max-wall-time 10m --output-format json`。固定轮次预算和挂钟时间预算，这样卡住的代理就不会耗尽你的 CI 分钟数，并捕获 `--output-format json` 用于运行后的使用量/工具调用审计。
- **本地机器或共享基础设施：** 同时传递 `--sandbox`（或设置 `QWEN_SANDBOX=1`），以便 shell / write / edit 工具在沙箱镜像内运行。
- **带有速率限制重试的长时间运行 CI：** 将 `QWEN_CODE_UNATTENDED_RETRY=1` 与 `--max-wall-time` 结合使用。重试环境变量使运行在遇到瞬态 429 / 529 响应时保持存活；挂钟时间预算确保持续失败的提供商无法无限期延长作业。
- **有界审计/探索：** 对于只读任务，`--max-tool-calls 25` 限制了模型进行 grep / read 的激进程度。结合 `--exclude-tools shell,write,edit` 使该限制具有实际意义。

## 示例

### 代码审查

```bash
cat src/auth.py | qwen -p "Review this authentication code for security issues" > security-review.txt
```

### 生成提交信息

```bash
result=$(git diff --cached | qwen -p "Write a concise commit message for these changes" --output-format json)
echo "$result" | jq -r '.[-1].result'
```

### API 文档

```bash
result=$(cat api/routes.js | qwen -p "Generate OpenAPI spec for these routes" --output-format json)
echo "$result" | jq -r '.[-1].result' > openapi.json
```

### 批量代码分析

```bash
for file in src/*.py; do
    echo "Analyzing $file..."
    result=$(cat "$file" | qwen -p "Find potential bugs and suggest improvements" --output-format json)
    echo "$result" | jq -r '.[-1].result' > "reports/$(basename "$file").analysis"
    echo "Completed analysis for $(basename "$file")" >> reports/progress.log
done
```

### PR 代码审查

```bash
result=$(git diff origin/main...HEAD | qwen -p "Review these changes for bugs, security issues, and code quality" --output-format json)
echo "$result" | jq -r '.[-1].result' > pr-review.json
```

### 日志分析

```bash
grep "ERROR" /var/log/app.log | tail -20 | qwen -p "Analyze these errors and suggest root cause and fixes" > error-analysis.txt
```

### 生成发布说明

```bash
result=$(git log --oneline v1.0.0..HEAD | qwen -p "Generate release notes from these commits" --output-format json)
response=$(echo "$result" | jq -r '.[-1].result')
echo "$response"
echo "$response" >> CHANGELOG.md
```

### 模型和工具使用量跟踪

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

## 持久重试模式

当 Qwen Code 在 CI/CD 管道中运行或作为后台守护进程运行时，短暂的 API 中断（速率限制或过载）不应终止长达数小时的任务。**持久重试模式**使 Qwen Code 无限期重试瞬态 API 错误，直到服务恢复。

### 工作原理

- **仅限瞬态错误**：HTTP 429（速率限制）和 529（过载）会被无限期重试。其他错误（400、500 等）仍会正常失败。
- **带上限的指数退避**：重试延迟呈指数增长，但每次重试的上限为 **5 分钟**。
- **心跳保活**：在长时间等待期间，每 **30 秒**向 stderr 打印一行状态，以防止 CI 运行器因不活动而终止进程。
- **优雅降级**：非瞬态错误和交互模式完全不受影响。

### 激活

将 `QWEN_CODE_UNATTENDED_RETRY` 环境变量设置为 `true` 或 `1`（严格匹配，区分大小写）：

```bash
export QWEN_CODE_UNATTENDED_RETRY=1
```

> [!important]
> 持久重试需要**显式启用**。仅设置 `CI=true` **不会**激活它——默默地将快速失败的 CI 作业变成无限等待的作业是危险的。请始终在管道配置中显式设置 `QWEN_CODE_UNATTENDED_RETRY`。

### 示例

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

#### 夜间批处理

```bash
export QWEN_CODE_UNATTENDED_RETRY=1
qwen -p "Migrate all callback-style functions to async/await in src/" --yolo
```

#### 后台守护进程

```bash
QWEN_CODE_UNATTENDED_RETRY=1 nohup qwen -p "Audit all dependencies for known CVEs" \
  --output-format json > audit.json 2> audit.log &
```

### 监控

在持久重试期间，心跳消息会打印到 **stderr**：

```
[qwen-code] Waiting for API capacity... attempt 3, retry in 45s
[qwen-code] Waiting for API capacity... attempt 3, retry in 15s
```

这些消息使 CI 运行器保持存活，并让你能够监控进度。它们不会出现在 stdout 中，因此通过管道传递给其他工具的 JSON 输出保持干净。

## 资源

- [CLI 配置](../configuration/settings#command-line-arguments) - 完整配置指南
- [身份验证](../configuration/auth.md) - 设置身份验证
- [命令](../features/commands) - 交互命令参考
- [教程](../quickstart) - 逐步自动化指南
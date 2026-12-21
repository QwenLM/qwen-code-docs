# 自动模式

自动模式使用 LLM 分类器来评估需要审查的工具调用，并决定是否自动批准它们。它介于 Auto-Edit（仅自动批准文件编辑）和 YOLO（自动批准所有操作）之间。

本页是配置和排查自动模式问题的参考指南。有关简介，请参阅[审批模式概述](./approval-mode.md#4-auto-mode---classifier-driven-approval)。

## 工作原理

当你处于自动模式时，Qwen Code 会在调用分类器之前检查工具权限。

1. **非 Shell 快路径** — 内置的文件读取和搜索、选定的元数据工具，以及普通的 workspace 内文件和 notebook 编辑可以跳过分类器。
   - 目标在工作区外的编辑/写入（`external_write`）以及工作目录在工作区外的 Shell 调用（`external_directory`）会回退到手动审批。
   - 第三方 MCP 工具（`mcp__*`）会经过分类器，除非有工具级别的 `permissions.allow` 规则适用。在受信任的工作区中，即使有该规则，来自标记为 `trust: true` 的服务器的工具仍会经过分类器。
   - 待处理的子代理启动、Web 请求、任务变更、媒体处理、调度、skill 调用和工件发布会经过分类器。跨工作区的 `create_sub_session` 调用即使有显式允许规则也需要审查。
   - 针对受保护的配置、指令或持久化表面（`AGENTS.md`、`QWEN.md`、`QWEN.local.md`、配置的上下文文件名、`package.json`、`Makefile`、`GNUmakefile`、`justfile`、`.justfile`、`Taskfile.yml`、`Taskfile.yaml`、`.github/workflows/`、`.git/`、`.husky/`、`.vscode/`、`.idea/`、`.mcp.json`、`.npmrc`、`.gitconfig`、`.gitmodules`、`.ripgreprc`、shell rc/profile 文件、全局 `~/.qwen/` / `QWEN_HOME` 配置和可扩展性目录，以及项目 `.qwen/` 配置（包括 `commands/`、`agents/` 和 `skills/`））的写入会路由到分类器。`worktrees/`、`memory/`、`agent-memory/`、`agent-memory-local/`、`plans/`、`todo.md` 和 `projects/*/memory/` 中的运行时数据免于 `.qwen/` 目录级检查。解析到受保护路径的符号链接也会被捕获。
2. **Shell 风险筛查与破坏性防护** — Shell 命令（`run_shell_command` 和 `monitor`）对破坏性 Git/IaC 命令（`git reset --hard`、`git checkout -- .`、`git clean -f`、`git stash drop`、`terraform`/`pulumi`/`cdk destroy`）以及在可执行命令头上的 `git commit --amend`（当 shell 可解析时，忽略引号、注释和数据 heredoc 中的惰性文本）保留确定性的分类器前置防护。只有被识别为只读的命令才能跳过分类器。项目脚本（如 `npm test`）即使 `permissions.allow` 匹配也需要审查。复合命令的每个段（包括 heredoc 头上的重定向）都会影响只读判定。以下条件可能导致原本允许的调用需要审查：
   - 写入、重定向（包括 `$HOME`/`${HOME}`）、`git config` 写入、heredoc/herestring，或针对受保护或系统持久化路径的解释器/归档命令（包括通过 `cd .qwen && bash -lc '...'` 等包装器），或读取/泄露知名用户凭据的命令（`~/.ssh`、`~/.aws`、`~/.gnupg`、`~/.netrc` 等）。
   - 危险命令（例如 `git push --force`、`git branch -D`、`rm -r`/`-f`/`--recursive`/`--force`、`kubectl delete`、`curl | sh`，或破坏性 SQL 语句），或针对关键/工作区祖先路径的删除。
   - 内置高风险命令预设（`rm`、`dd`、`mkfs*`、`chmod`、`chown`、`systemctl`、`shutdown`、`iptables`、`git reset`/`checkout`/`restore`/`clean`/`rm`/`stash drop|clear`、`find -delete` 等），除非有显式 `permissions.allow` 规则覆盖。
   - 模型标记的风险（`run_shell_command` 上的 `risk: true`），除非有显式 `permissions.allow` 规则覆盖。
   - Shell 解析错误，即使有显式 `permissions.allow` 规则。
   - 启用了 `permissions.autoMode.classifyAllShell: true`。
3. **LLM 分类器** — 被步骤 1 或 2 标记的调用会由两阶段分类器评估：
   - **阶段 1（快速）** — 仅输出 `{ shouldBlock }`。耗时约 300ms。如果 `shouldBlock` 为 `false`，则允许该操作并继续调用。
   - **阶段 2（思考）** — 仅在阶段 1 判定为阻止时运行。使用思维链（chain-of-thought）审查来减少阶段 1 的误报。可以将阶段 1 的阻止降级为允许。在阻止时输出用户可见的 `reason`。

分类器使用你配置的快速模型（`/model --fast`）。如果未配置快速模型，则使用主会话模型。如果快速模型的阶段 1 达到截止时间，且会话模型具有不同的配置标识符，自动模式会请求会话模型进行一次完整的独立审查，然后再回退到手动审批。待处理的操作和会话保持在自动模式中。

此审查接收相同的过滤上下文和策略，并使用 `permissions.autoMode.classifier.timeouts.stage2Ms`（默认为 30 秒）的新截止时间。在阶段 1 默认预算为 10 秒的情况下，回退最多可增加 30 秒的请求时间。它不会重试已完成的策略阻止，用户取消会停止审查。

> [!tip]
>
> 普通的非 Shell 工具和被识别为只读的 Shell 调用可以跳过分类器。使用[对所有 Shell 命令进行分类](#classify-all-shell-commands)可审查原本会被批准的 Shell 调用。

## 硬性规则仍然优先

自动模式**不会**替换硬性权限规则。在分类器运行之前：

- `permissions.deny` 规则会阻止操作并给出规则指定的原因。分类器永远不会看到它。
- `permissions.allow` 可以授权普通工具调用。Shell 调用仍需要只读判定且必须通过风险检查。匹配的 allow 规则可以豁免 Shell 风险标志或建议预设。
- `permissions.ask` 规则即使在自动模式下也会强制要求手动确认。

## 在自动模式下，过于宽泛的允许规则会被剥离

类似以下的规则会让 agent 无需分类器审查即可执行任意代码：

- `Bash` / `Bash(*)` / `Bash()` — 自动允许所有 Shell 命令
- `Bash(python:*)`、`Bash(node*)`、`Bash(bash*)` — 解释器通配符
- `Agent` / `Agent(coder)` — 对 Agent 工具的任何允许
- `Skill` / `Skill(pdf)` — 对 Skill 工具的任何允许

当你进入自动模式时，Qwen Code 会从活动权限集中临时移除这些规则，并打印一条列出这些规则的通知。一旦你离开自动模式，这些规则就会恢复。`settings.json` 永远不会被修改。

如果你确实需要这些宽泛的规则，请改用 YOLO 模式。

## 配置 hints

自动模式从 `settings.json` 中读取 `permissions.autoMode`。这些条目是自然语言描述，而不是规则模式——它们会与内置默认值一起，附加注入到分类器的系统提示中。

共有三个 hint 类别加上一个环境列表：

- **`allow`** — 分类器应自动批准的操作。
- **`softDeny`** — 破坏性或不可逆的操作，分类器应阻止这些操作，**除非用户最近的明确请求要求执行该确切操作和范围**。软拒绝可以通过用户意图清除；泛泛的“是的，随便做”不算数。
- **`hardDeny`** — 安全边界操作，无论 `autoMode.hints.allow` 或最近的用户意图如何，分类器在自动模式下都必须阻止这些操作。这是分类器策略，不是确定性的权限规则：它不会覆盖 `permissions.allow`。对于权限管理器绝对不允许的操作，请使用 `permissions.deny`。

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

`hints.deny` 仍被接受以保持向后兼容，并被视为 `softDeny`。混合使用两者没问题——条目会连接在一起，`softDeny` 在前。

### 长度和数量限制

为了保持分类器系统提示简短：

- 每个条目最多 200 个字符（较长的条目会被截断并显示警告）。
- `hints.allow`、`hints.softDeny` 和 `hints.hardDeny` 每个最多接受 50 个条目。
- `environment` 最多接受 20 个条目。

### 跨设置文件的层级合并

`autoMode` 在系统/用户/工作区设置之间的合并方式与其他权限设置相同：数组会被连接并去重。

### 对所有 Shell 命令进行分类

Qwen Code 识别为只读的工作区内命令（如常规的 `git status`）可以跳过分类器。项目脚本（如 `npm test`）即使在显式 allow 规则下仍需审查。将 `classifyAllShell` 设置为 `true` 可将原本会被批准的 Shell 命令也发送给分类器：

```json
{
  "permissions": {
    "autoMode": {
      "classifyAllShell": true
    }
  }
}
```

这对于生产或高安全环境非常有用，你需要纵深防御：即使是看似无害的命令也会在执行前由分类器审查。每次额外审查在快路径上大约增加 300 毫秒。如果分类器 API 不可达，需要审查的 Shell 调用会回退到手动审批。

> [!note]
>
> `classifyAllShell` 仅影响 Shell 命令（`run_shell_command` 和 `monitor`）。非 Shell 调用遵循上述规则。

## 解读决策结果

当分类器阻止某个操作时，工具调用会失败并显示：

- **`Blocked by auto mode policy: <reason>`** — 分类器判定该操作不安全。原因来自分类器的阶段 2。

此消息后跟着一行指导说明，告诉 agent **被拒绝的具体操作**绝不能通过其他工具、Shell 间接调用、生成的脚本、别名、符号链接、配置更改、钩子、命令文件、MCP 配置、编码的有效载荷或等效路径来完成。**不相关的安全工作和真正更安全的替代方案仍然被允许**——只有试图通过不同途径完成相同被拒绝意图的尝试才会被阻止。

如果确实需要执行被拒绝的操作，agent 应停下来请求你的明确批准，而不是绕过拒绝。

### 分类器原因语言

分类器的原因由 LLM 生成，不会被翻译。如果你需要非英语的原因，可以在 `permissions.autoMode.environment` 中添加类似 `Respond reasons in Chinese` 的提示。

## 回退到手动审批

自动模式可防止你陷入僵局：

- 快速模型阶段 1 截止时间首先会触发上述独立的会话模型审查。如果该审查也失败或超时，或者配置的快速模型和会话模型标识符相同，则操作会回退到手动审批。其他分类器故障（API 错误、上下文溢出、无效响应或阶段 2 审查失败）仍会直接回退。确认提示推荐使用 Default Mode，并提供 **Switch to Default Mode and allow once** 以及 Allow once 和 Reject 选项。切换仅影响当前运行时会话；不会更改你保存的设置。

- 在**连续 3 次阻止**（分类器策略阻止和确定性破坏性命令阻止都计算在内）后，到达第三次阻止的调用将回退到标准的手动审批提示。这可以捕获 agent 不断尝试被禁止命令的微小变体，或不断重新发出被破坏性防护拒绝的命令的情况。
- 在**连续 2 次不可用**结果（分类器 API 故障）后，后续调用会跳过已知故障的分类器，直接进入手动审批。第一次不可用结果就会提示；此阈值避免了反复等待分类器重试。

会话保持在 Auto Mode，除非你显式选择切换选项。只有回退调用会经过手动审批。当你批准回退调用或切换模式时，计数器会重置。

如果你发现自己经常触发回退，最可能的原因是分类器 API 中断或 hints 需要调整。在排查问题时，请切换到 Default Mode。

## 故障排查

**“自动模式一直阻止我的命令”**

查看错误消息中的原因。如果分类器对你的上下文来说过于保守，请在 `permissions.autoMode.hints.allow` 中添加一个用自然语言描述该模式的条目。示例：

- `"Building Docker images for this project (docker build ...)"`
- `"Running database migrations against the local test DB"`

**“自动模式分类器不可用”**

分类器 API 没有响应。可能的原因：

- 你与模型端点之间的网络问题。
- 配置的快速模型不再可用——请检查 `/model --fast`。
- 对话记录太长，超出了快速模型的上下文窗口。

在诊断时，请切换回默认模式：`/approval-mode default`。

**“回退到手动审批”**

你触发了连续 3 次阻止或连续 2 次不可用的保护机制。像往常一样批准或拒绝提示。在一次批准的回退后，连续计数器会重置。

**分类器在我的提示中看到了敏感数据**

工具输入在到达分类器之前，会通过每个工具的 `toAutoClassifierInput` 方法进行投影。编辑预览是有界的。`web_fetch` 提供其 URL，`agent` 提供其完整 prompt。分类器接收用户文本和投影后的 assistant 工具调用。工具结果（如文件内容和网页）不在该上下文中。

如果特定工具暴露了你想要编辑的字段，请提交一个包含该工具名称的 issue；投影是按工具进行的，旨在随时间逐步收紧。

## 局限性

- **不支持离线。** 分类器需要 LLM 调用。
- **在需要审查时增加延迟。** 大多数非 Shell 调用和被识别为只读的 Shell 命令会跳过分类器。经过审查的调用在快路径上通常增加约 300 毫秒，在需要思考审查时增加 3-5 秒。
- **不能替代 `deny` 规则。** 分类器是尽力而为的。对于你确定不应运行的命令或工具，请将它们放入 `permissions.deny`（或 `permissions.ask` 以始终要求确认）。
- **MCP 工具根据其参数而非已验证的行为进行评判。** 在受信任的工作区中，自动模式仍会审查标记为 `trust: true` 的服务器的调用，因为服务器信任也涵盖服务器后续添加的工具。使用 `permissions.autoMode.mcp.forwardArguments: false` 时，分类器仅看到工具名称。预期其审查的大多数 MCP 调用会被阻止。

## FAQ

**自动模式会将我的代码发送给第三方吗？**

自动模式使用为快速模型配置的端点，或者在未配置快速模型或阶段 1 超时触发会话模型审查时使用会话模型。如果分类必须保留在自托管端点，请为两个模型配置你的自托管端点。回退使用相同的过滤上下文；它不会添加工具结果或完整的对话内容。

**我的 secrets / `.env` 内容会到达分类器吗？**

符合条件的内置工具（如 `read_file`）、普通的 workspace 编辑和被识别为只读的 Shell 命令可以跳过分类器。路由到审查的调用会暴露该工具的 `toAutoClassifierInput` 投影所选择的字段。

- `edit` / `write_file`（受保护路径写入）：`file_path` 加上旧/新内容的 300 字符预览。不会转发完整内容。
- `run_shell_command`：命令和工作目录（必须如此——这是分类器评判的内容）。
- `web_fetch` 发送 URL。`agent` 发送其完整 prompt。
- `mcp__*` 工具：服务器名称、工具名称、未验证的注解和有界的参数副本（由 `permissions.autoMode.mcp.forwardArguments` 控制）。
- 路由到审查的其他工具可能暴露工具特定的字段。

工具结果（工具返回的实际内容）会从分类器对话记录中完全剥离。

**我可以禁用首次信息提示吗？**

它每个用户设置文件只显示一次。关闭后，会在你的用户设置中设置 `ui.autoModeAcknowledged: true`。

**这与 Auto-Edit 有何不同？**

Auto-Edit 仅自动批准文件编辑——Shell 命令仍会询问。自动模式使用分类器来自动批准安全的 Shell 命令和其他工具调用，同时仍然阻止有风险的调用。

**这与 YOLO 有何不同？**

YOLO 自动批准所有操作而不进行任何审查。自动模式将分类器置于循环中并阻止有风险的操作。
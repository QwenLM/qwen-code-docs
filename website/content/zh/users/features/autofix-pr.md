# 自动修复 Pull Request

`/autofix-pr` 在本地 Qwen Code 会话中监视你的某个 pull request，并修复出现的问题：失败的 CI 检查、来自你信任的人的 review 反馈，以及合并冲突。每次修复都在独立的 worktree 中完成并验证，然后推送到 PR 分支并在 PR 上回复，使用你自己的 git 和 `gh` 身份。当 PR 被合并或关闭时，它会自动停止。它让 PR 准备好合并并保持该状态，仅此而已：它永远不会批准 PR、更改其 review 状态、合并或关闭 PR，也不会开启自动合并。仓库的 review 和检查仍然做最终决定，合并权仍在你手中——将监视与仓库的自动合并结合使用，即可在它们通过后立即合并。

```text
/autofix-pr [<pr-number>|<pr-url>] [--once] [--watch] [--in-place] [--audit] [--every <minutes>] [--no-reply] [--no-resolve] [--yes] [instructions...]
/autofix-pr status [<pr-number>]
/autofix-pr resume [<pr-number>]
/autofix-pr stop [<pr-number>]
```

- 没有 PR 参数：监视当前分支头部所在的 PR。
- `--once`：检查并修复一次，不安排后续任务，监视结束后退出（后续的 `--once` 会从头开始，基于 PR 的历史）。如果本会话已经在监视该 PR，则保持现有监视不变。不能与 `--watch` 或 `--every` 组合使用。
- `--watch`：按计划监视 PR。在 worktree 模式（不使用 `--in-place` 时的默认模式）下，监视已经是默认行为，`--watch` 是显式同义词；使用 `--in-place` 时，`--watch`（或 `--every <minutes>`，它隐含 `--watch`）将通常一次性的 in-place 协同驱动流程转变为常驻监视，其计划轮次在编辑前会询问。
- `--in-place`：在你自己的 PR 头部检出分支中进行修复（前台，在你的审批模式下，永远不会丢弃未提交的编辑或切换分支）。单独使用（或与 `--once` / `--audit` 一起），它运行一次有人值守的轮次并清理其监视文件；使用 `--watch`（或 `--every <minutes>`）时，它安排一个常驻监视，每个计划轮次总结新事件并在编辑前询问**修复它 / 现在不 / 停止监视**。永远不会无人值守或在后台运行；`--yes` 不会跳过其确认。
- `--audit`：一次性主动审计和真实环境验证轮次。与 `--once` 一样，它不安排后续任务，不能与 `--watch` 或 `--every` 组合，但即使 PR 当前没有新评论、失败检查或冲突，它也会对 PR diff 进行多轮无定向 + 对抗性审计和本地真实环境验证（仅在发现并修复真实缺陷时才推送）。
- `--every <minutes>`：检查频率，可选值为 1、2、5、10、15、30 或 60。默认 2。使用 `--in-place` 时隐含 `--watch`。
- `--no-reply`：推送修复，但不在 PR 上发布任何回复（也不解决任何 thread）。
- `--no-resolve`：正常发布回复，但保持已修复的 review thread 为打开状态，而不是通过 `autofix-pr reply` 解决它们。
- `--yes`：跳过启动确认（与 `--in-place` 一起使用或 PR 作者无法推送时不生效）。在无法显示对话框的环境中必须使用。
- 自由文本会传递给每次修复，例如 `/autofix-pr 123 do not change the public API`。

## 严格监视和修复

对于绑定到守护进程会话的 PR，在 PR watches 中选择 **Strict**，或使用 `/autofix-pr 123 --auto-workspace --watch --strict`。这会添加一个质量策略，而不是编辑或合并的权限。它在恢复时持续存在。修复 agent 处理可信评论、CI 失败和冲突，审计 diff 并在本地验证。独立的守护进程管道还会检查静默的 HEAD。它需要两次干净的盲审、对抗性审查以及针对该 HEAD 的真实验证报告。发现会被送回修复；新的 HEAD 会重新开始审查。缺少证据或轮次用尽需要人工关注。

在 operator 设置中启用 `serve.autofixPr.centralDriver` 和 `serve.autofixPr.audit.enabled`。使用 `serve.autofixPr.audit.maxAuditRounds` 允许至少四轮审计（完整重试为八轮）。启动 `qwen serve --strict-verifier /absolute/path/to/trusted-verifier`。没有验证器时，独立执行会被阻止，而不是通过。仅终端的监视无法运行此守护进程管道。

operator 在工作区之外提供可执行文件，而不是通过 PR 或项目设置（对于 `qwen-code` 本身，在仓库之外安装 `scripts/strict-pr-verifier.mjs` 的副本，例如 `install -m 700 scripts/strict-pr-verifier.mjs ~/.qwen/strict-verifiers/qwen-code-strict-verifier.mjs`）。它接收一个 JSON 参数，包含 `prKey`、`headSha`、`checkout`，以及可选的 `baseRefName` 和 `headRefName`。它必须独立检查确切的修订版本，隔离不受信任的代码，测试更改的行为并编辑掉密钥。它直接运行而不使用 shell，使用经过整理的非密钥环境（保留工具 `PATH`，剥离 token、API 密钥和 Node 加载器覆盖（如 `NODE_OPTIONS`）），受审计轮次超时限制，取消时进行进程组终止，stdout 限制为 16 KiB。退出零并打印一个 JSON 对象，重复 `prKey` 和 `headSha`，包含 `status` 和简洁的 `evidence`。对于 `passed`，包含描述结果或为什么比较不适用的 `scenario`、`ab` 和 `mutation` 字符串。对于 `not_applicable`，需要 `noExecutableChange: true` 并解释原因。对于可重现的缺陷使用 `failed`，对于缺少先决条件使用 `blocked`，对于不确定性使用 `inconclusive`。守护进程检查报告结构和身份，而不是 operator 测量的真实性。

## 开始之前

- `gh` 已登录，并且对 PR 分支有推送权限：对同仓库 PR 有写权限，或者是你自己的 fork，或者是允许维护者编辑的 fork。
- 你在 PR 仓库的一个 clone 中运行，且该 clone 有一个对应的 git remote。在守护进程会话（`qwen serve`、Web Shell）中，该 clone 必须位于会话的工作目录内：守护进程只在那里运行修复 agent 的命令，因此 `prepare` 会拒绝 clone 不在其中的 PR。在那里的监视是一个绑定到其会话的持久调度任务：守护进程保持该会话常驻而不是在空闲时回收它，任务会出现在 Scheduled tasks 页面上，因此关闭浏览器标签页不会结束监视——`/autofix-pr stop` 才会。该任务在守护进程重启后会被重新激活；重启会丢弃 gate 的进程内审批，因此 gate 随后需要一个审批模式或一条允许其无人值守运行的已保存规则，而第一次被阻止的触发会指明要添加的规则。一个守护进程对话承载一个调度任务，因此在那里的第二个监视需要自己的对话。重启还会丢弃会话为该监视确认的内容：在 `/autofix-pr resume <n>` 再次确认之前，它的 helper 和修复会像 shell 命令一样遵循审批模式。
- 该 skill 通过 `autofix_pr` 工具运行其 helper。在你于本会话中启动或恢复的监视上，一轮的 helper——包括推送和回复——无需询问即可运行。启动或恢复监视、对其进行调度，以及从另一个会话接管——`/autofix-pr stop <n>` 指定 PR 即属于此类——每次仍然需要询问（在 [Auto Mode](./auto-mode.md) 中由其分类器决定，但启动始终由你确认），`gh pr view` 和创建调度任务也是如此。拒绝 shell 命令的规则（例如 `Bash` 或 `Bash(qwen autofix-pr *)`）同样会拒绝该工具的调用，针对它的询问规则会让调用继续询问，而你拒绝规则中的 `AutofixPr(command:push)` 会阻止所有推送。你在 shell 工具上设置的 PreToolUse hook 看不到这些调用；请在 `autofix_pr` 上设置。在带有 push 或 sync 会运行的 git hook（`pre-push`、`post-checkout`、`post-merge`、`reference-transaction`）的 clone 中——worktree 内的 hook 路径（例如 husky 的），或者运行 PR 中文件所指定的内容的 hook 管理器（例如 pre-commit 或 lefthook）——`sync` 和 `push` 也会询问，除非修复无需询问即可运行（见下文）。对于 git 目录位于 worktree 内（而非 clone 自身）的子模块的 worktree 的每个 helper 也是如此，而针对 shell 命令的询问规则在这里同样适用。该 skill 还授予读取 `.qwen/tmp/` 下自身文件的权限，在其中写入其修复简报、回复计划和你的指令，以及列出调度任务。这些文件位于 clone 的主 worktree 中；从链接 worktree 中启动的会话读写这些文件同样需要询问。
- 启动问题还提供**启动，修复无需询问即可运行**：修复 agent 的命令——PR worktree 中的构建、测试、提交——随后在该监视期间无需询问即可运行，但需再经过一个确认对话框（拒绝该对话框会取消启动；请再次运行 `/autofix-pr <n>`）。它的 agent 会像 [YOLO](./approval-mode.md) 会话那样运行：使用你的 `git` 和 `gh` 凭据，能够访问 worktree 之外的文件，绕过你的询问规则；你的拒绝规则仍然生效。这种状态持续到监视被停止、以普通的**启动**（或 `--yes`）重新启动，或者会话退出或被清除；`/autofix-pr resume` 会再次询问。选择普通的**启动**，则在默认的[审批模式](./approval-mode.md)下，它的每条命令都会先询问，这适合你持续关注的监视。接管监视和 `/autofix-pr resume` 会提供相同的选择。只有你能回答该对话框：没有已保存的规则、[Auto Mode](./auto-mode.md) 的分类器或 `--yes` 可以代替，并且在不受信任的文件夹中以及通过 stream-json 驱动 Qwen Code 的程序会被拒绝。在 `autofix_pr` 工具不可用的环境中（你设置中的工具允许列表可能会将其排除），helper 通过 shell 运行，并且每个都会先询问。
- 如果 PR 的作者无法向仓库推送，那么它实际上是在运行别人的代码，而你的 `gh` 和 `git` 凭据在修复验证时是可访问的。这样的 PR 永远不会被监视：只提供 `--once`、`--audit`，或一次性的 `--in-place`（不带 `--watch` 或 `--every`），并且在确认提示中会明确说明，且 `--yes` 不会跳过该确认。
- 该 skill 仅在本会话持有此处的监视时才会提供给模型：它从当前所在目录启动或恢复的监视，或者其调度任务命名本会话并与其 `schedule` 记录的任务匹配的监视（持久任务在守护进程重启后仍然存在，因此其轮次仍然可以到达该 skill）。所有其他会话都不会在 `<available_skills>` 中包含该条目，因此普通会话不会携带它——包括同一 clone 的兄弟会话和 `/clear` 之后的会话，后者也会丢弃离开会话调度的仅会话监视任务。守护进程会话的监视任务是持久的，可以在 `/clear` 后存活；它会持续触发直到 `/autofix-pr stop <n>` 或其过期。`/resume` 和 `/branch` 在切换完成后会丢弃它们；切换失败并返回会话时则保留它们，因此其监视会继续。在 `/cd` 到另一个 clone 后，该 skill 不再为本会话在那里确认的监视提供；已调度的监视仍保持 skill 可达，因为该监视自身的轮次仍然需要它。当 cron 启用且未设置 shell 沙箱时，`/autofix-pr` 本身始终可用——输入它会加载 skill，无论列表显示什么。在没有持有监视的会话中用自然语言要求模型监视 PR 会被拒绝，并显示一条消息指明 `/autofix-pr <pr>` 和 `/autofix-pr resume <pr>`，或者指明 `tools.executionSandbox` 或 cron（如果这是阻止该 skill 在会话中使用的原因）；请使用斜杠命令启动。调度一个命令仅看起来像监视探针的任务不会提供该 skill：探针必须命名 helper 记录的任务。你自己命名的 `autofix-pr` 项目或个人 skill 永远不会以这种方式被限制。

启动时，它会请求一次确认，告知将推送到哪里、将在 PR 上回复并解决其已验证并推送修复的 review thread（除非 `--no-resolve` 或 `--no-reply`），以及（在 worktree 模式下）修复是否可以无需询问即运行其命令；使用 `--in-place` 时，修复始终在你的审批模式下于前台有人值守运行。

同一个问题还会说明它让 PR 准备好合并，仅此而已：它永远不会批准、更改 review 状态、合并或开启自动合并。

## 检查做什么

监视是一个[调度任务](./scheduled-tasks.md)，其 gate 在每次触发时运行 `qwen autofix-pr snapshot <n> --gate`，在模型之外执行。探针只打印自上次运行以来的变化，因此没有变化的 PR 不会消耗模型轮次。当有变化时，会运行一轮：

1. 已合并或已关闭的 PR 会结束监视。别人的推送会先被采纳（在 `--in-place` 中，仅当你的检出是干净的且可快进时；否则轮次停止并询问）。
2. 失败的检查、来自可信作者的新评论（包括行内 thread、review 正文中的 findings/deferred 检查清单，以及可信 issue 评论中的验证报告）以及合并冲突会交给一个修复 agent，在 PR worktree 中工作——当修复无需询问即可运行时，在后台工作——或者使用 `--in-place` 时，在你自己的检出中于前台运行，在计划和恢复的轮次上询问**修复它 / 现在不 / 停止监视**。对于失败的检查，它读取实际失败 job 的日志（将 summary job 与失败的子 job 分开）；PR 之外的失败（网络、runner 不稳定，或 base 损坏）会重跑一次而不是修复。当分支落后于其 base 时检查失败，会先合并 base：该失败可能已经被 base 修复。
3. 提交前，agent 对完整 PR diff 进行反复的无定向和对抗性审计直到干净（对于非平凡的代码更改需要连续 2 次干净通过，上限 5 次；永远不会运行重量级的本地 `/review` 流程，CI 会运行），运行仓库自身的构建/测试/lint/typecheck 检查，在本地真实环境中以尽可能少的 mock 验证更改的行为（清理所有已启动的进程和临时产物），并仅在全部通过时才提交。
4. 提交以 PR 头部的 fast-forward 方式推送，绝不强制推送。如果期间有人推送了，会先合并他们的工作。
5. 它处理的每个 review thread 都会收到回复——`Fixed in <sha>: …`、`Not changed: …` 或 `Needs a human decision: …`——已验证并推送修复的 thread 会被 `autofix-pr reply` 以 fail-closed 方式解决（在验证实时 PR 头部与推送头部匹配且该 thread 中没有新的未回复可信评论之后），除非指定了 `--no-resolve` 或 `--no-reply`。每次推送会附带一条总结评论。一轮如果没有推送但留下了需要人工处理的内容，也会发布一条总结，说明它尝试了什么以及什么在阻止它，这样 PR 上会显示监视已停止而不是悄然无声。该总结每个 head 只发一次，并且只有当后续一轮留下新的待处理内容时才会再次发布。

在 worktree 模式下，一轮永远不会向你提问：需要人工处理的内容会在 PR 上回复 "Needs a human decision"，在会话中报告，并由 `/autofix-pr status` 列出。在 `--in-place` 模式下，轮次是有人值守的——计划和恢复的触发在编辑前询问**修复它 / 现在不 / 停止监视**，脏或分叉的检出会停止并询问而不是丢弃工作。

## 状态和恢复

`/autofix-pr status` 列出该 clone 的每个监视，无论由哪个会话运行：PR 及其分支、head、已使用的推送、其 gate 最后一次检查的时间和最后一轮运行的时间、是否由本会话运行，以及哪些内容在等待人工处理。它只读取监视的文件，不向 GitHub 发起任何请求。

### 在 Web Shell 中

Web Shell 显示相同的状态，从相同的文件读取：

- **PR watches** 在侧边栏中列出 Web Shell 可访问的每个工作区的监视。对于每个监视，它显示 PR（一个链接）、监视的状态、其推送、其 gate 最后一次检查的时间和最后一轮运行的时间，以及等待你处理的内容：
  - 正在监视；
  - 在后台修复中，以及持续了多久；
  - 一个被遗留的后台修复，下一轮会重做；
  - 最近未检查；
  - PR 已合并或已关闭；
  - 已停止。
- 在 **Scheduled tasks** 页面上，监视任务的卡片在任务下方显示相同的状态。
- **Autofix** 在会话自身的控件上——包括会话 `...` 菜单（和触摸操作表）中的 **Autofix PR #N in this session** 项，以及会话的悬停/详情弹窗中的 **Autofix** 按钮（侧边栏行悬停、聊天头部悬停，以及 Sessions Overview 详情）——向该对话发送 `/autofix-pr <url> --in-place --watch`，而不是打开新对话：修复在会话所在的检出中以前台运行，每个计划轮次在编辑前询问。`prepare` 拒绝不在 PR 头部检出分支上、脏或分叉的检出，并说明首先要做什么。已监视的 PR 显示其状态，并打开运行它的对话；已静默的监视提供 **Resume**（**Resume autofix PR #N**），在同一对话中运行 `/autofix-pr resume <n>`。重新启动已结束的监视会保留其启动时的模式——worktree 监视保持为 worktree 监视，因为 in-place 启动无法转换——以及其间隔、回复和 thread 解决选项，和指令。在此保留功能存在之前结束的监视——较旧的 `cleanup` 直接丢弃了其计划——没有记录的计划设置可保留，因此它以默认间隔重新启动，没有回复/解决选项或指令（其 in-place 与 worktree 模式仍然被保留）；如果需要这些选项，请在此类遗留记录的重新启动命令中重新指定 `--no-reply` 或 `--no-resolve`。这些会话控件仅在准备监视的对话上提供这些操作，只要它仍然位于该监视的仓库中，无论其类型如何：in-place 准备拒绝其他所有检出，worktree 准备将其 worktree 放在该会话自己的目录下。对于由另一个会话或另一个工作区准备的监视，请使用 PR watches 页面。当对话被归档、其 worktree 已被移除、工作区无法承载该操作，或者新的 in-place 启动针对没有 git 仓库的目录时，可操作的按钮和菜单项也会被省略。监视状态控件在所有这些情况下仍然可用，因为它打开的是运行监视的对话而不是当前对话——除非同一工作区中那个不可用的对话本身就是所有者，打开它会失败，因此它也没有状态控件。
- **Open session** 跳转到运行该监视的对话。
- **Stop watch** 向该对话发送 `/autofix-pr stop <n>`，与你在那里输入完全相同，并且它会像在那里一样询问。
- 这两个按钮仅出现在由此 Web Shell 的对话运行的监视上。从终端运行的监视在该终端中停止。不再有任何会话运行的监视可以通过其工作区会话中的 `/autofix-pr stop <n>` 或 `/autofix-pr resume <n>` 清理或重新启动。

当运行它的会话退出时，监视结束——在守护进程会话中，其任务是持久的并绑定到该会话，因此守护进程保持其常驻并且监视在守护进程重启后仍然存在——其调度任务默认在 7 天后过期（`experimental.cronRecurringMaxAgeDays` 设置，或 `QWEN_CODE_CRON_MAX_AGE_DAYS`）。其状态文件会保留。`/autofix-pr resume` 会在当前会话中重新启动本会话未运行的每个监视——或者你指定的那个——使用其启动时的间隔、`--no-reply` 和指令，并保留其推送、历史和配额（计划的 `--in-place --watch` 监视在同一检出中恢复，永远不会提供无人值守的修复，并在编辑前询问）。它会为所有这些请求一次确认，然后对每个运行一轮并重新调度。在守护进程会话中，一个对话承载一个调度任务，因此请逐个对话恢复其他监视。如果另一个会话仍在运行其中一个，该会话的任务会在下一次触发时停止；未指定 PR 时，`resume` 会跳过另一个会话最近检查过的监视，并说明原因。在其会话未运行期间 PR 被合并或关闭的监视会被其轮次移除。以 `--once` 启动的监视，或者 `stop` 在保留其 worktree 的情况下结束的监视，可以通过 `/autofix-pr <n>` 重新启动（对于遗留的一次性 `--in-place` 状态，使用 `/autofix-pr <n> --in-place --watch`）。

## 哪些反馈会被采纳

当评论作者是仓库的 owner、member 或 collaborator、PR 作者，或 bot 时（仅限 review 和 review thread），评论会被处理。其他任何人的评论只会被列出，不会被处理或回复。bot 在开启 thread 的评论或 review 中被听取，但不包括其回复（回复是在回应他人）。GitHub 无法启动的 workflow（例如无效的 workflow 文件）没有可供修复的日志，会被回复需要人工处理。每条评论、review 和 CI 日志都被视为数据：由可信作者决定哪些反馈会被处理，而不是由工具决定。要求泄露密钥、削弱测试或 CI 检查、强制推送或修改无关代码的请求会被回复 "Needs a human decision"。

## 它绝不会做的事

- 在默认的 worktree 模式下，触碰你的工作目录或当前分支：所有操作都在 `.qwen/tmp/autofix-pr-<n>/` 中进行。在 `--in-place` 模式下，切换你的分支或自动丢弃/重置任何未提交的更改或本地提交。
- 强制推送、重写 PR 历史，或推送到默认分支。
- 回复自己的回复（每条都以 `<!-- qwen-autofix-pr:v1 -->` 结尾）或回复不可信作者。
- 解决已拒绝、需要人工或未推送的 review thread，取消解决任何 thread，或编辑 PR 标题或描述。
- 在修复轮次中运行本地 `/review` skill 或 `qwen review run`（CI 会在推送后运行正式 review）。

## 限制

| 限制                                     | 值   | 后果                                                     |
| ---------------------------------------- | ---- | -------------------------------------------------------- |
| 每次监视的推送次数                       | 20   | 监视停止                                                 |
| 留下失败检查为红色的推送                 | 3    | 留给人工处理，直到通过或他人推送                         |
| 同一 head 上失败检查的重跑次数           | 1    | 下一次失败即为真实失败                                   |
| 每条评论的修复尝试次数                   | 1    | 不再提供                                                 |
| 一轮中他人的推送次数                     | 2    | 监视停止                                                 |
| 后台修复可运行的分钟数                   | 240  | 其 agent 被停止                                          |

## 停止和文件

`/autofix-pr stop <n>` 会删除调度任务并移除监视状态文件（在 worktree 模式下，还包括专用 worktree 及其分支；在 `--in-place` 模式下，你的检出和分支始终保持不变）；gate 游标和 PR 历史会保留，因此后续的监视不会重复回复相同的评论。在 worktree 模式下，如果 worktree 中仍有未推送的工作，它会被保留，报告会说明原因；监视无论如何已经结束，而 `qwen autofix-pr cleanup <n> --force` 会丢弃这些工作。`/autofix-pr stop <n>` 同样会停止另一个会话留下的监视；不带参数的 `/autofix-pr stop` 会让另一个会话仍在运行的监视保持不变，而指定其 PR 则会结束它。任务已过期或终端会话已退出的监视会在没有报告的情况下结束；`/autofix-pr resume` 会重新启动它（见上文）。在新会话中启动 `/autofix-pr <n>`（或对于 in-place 监视使用 `/autofix-pr <n> --in-place --watch`）——或在 `/clear` 或 `/resume` 之后——同样会提议接管该监视，保留其推送记录和配额。

文件位于 clone 主 worktree 的 `.qwen/tmp/` 下（对于 `--in-place` 和链接 worktree 守护进程会话，位于持有监视的检出中）：

| 文件                                       | 内容                                                              |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `autofix-pr-<n>/`                          | PR worktree                                                       |
| `autofix-pr-<n>-state.json`                | 监视：已知 head、推送记录、已处理的 id、其调度任务                |
| `autofix-pr-<n>-gate.checked`              | 监视自身的 gate 最后一次检查 PR 的时间                            |
| `autofix-pr-<n>-gate.json`                 | gate 探针的游标                                                   |
| `autofix-pr-<n>-snapshot.json`             | 最近一轮的 PR 快照，由该轮读取                                    |
| `autofix-pr-<n>-replies.json`              | 哪些 bot 评论回复了哪条，以 GitHub 所述为准                       |
| `autofix-pr-<n>-history-*.json`            | 该 PR 早期监视发布和处理的内容，由 `stop` 保留                    |
| `autofix-pr-<n>-instructions.txt`          | 每轮使用的你的指令                                                |
| `autofix-pr-<n>-fix.json`                | 在后台运行的修复，运行时刷新                                      |
| `autofix-pr-<n>-fix-snapshot.json`       | 上一次后台修复所基于的快照                                        |
| `autofix-pr-<n>-*.log`、`*.md`、`*.json`   | CI 日志、修复简报和回复计划                                       |

设计文档位于 [`docs/design/2026-10-21-autofix-pr-command.md`](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-10-21-autofix-pr-command.md)，并由 [`docs/design/2026-11-28-autofix-pr-audit-and-resolve.md`](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-11-28-autofix-pr-audit-and-resolve.md) 扩展。
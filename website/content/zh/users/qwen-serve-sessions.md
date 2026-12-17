# 会话与工作区


[守护进程](./qwen-serve.md) 如何承载多个会话和工作区、客户端如何加载和恢复已持久化的会话、崩溃或重启后会保留哪些状态，以及如何在远程守护进程上登录模型提供商。

## 子会话深度

默认情况下，只有顶级会话可以调用 `create_sub_session`。要让子会话在同一项目工作区中创建孙会话，请在 `~/.qwen/settings.json` 中设置 `"serve": { "maxSubSessionDepth": 2 }` 并重启 `qwen serve`。根会话为第 0 层。值必须为 1 到 100 之间的整数。项目设置无法更改此限制。如果守护进程无法在本地验证父链，它将拒绝进一步委派。现有的并发限制仍然适用。实时对话和独立对话仍然限制为一层。

## 多会话与多工作区部署

多次传递 `--workspace` 可在一个 `qwen serve` 进程中注册多个不重叠的工作区。第一个路径为主工作区。每个注册的工作区拥有独立的运行时边界，而守护进程级别的监听器、认证策略和总会话限制则是共享的。生产环境会尝试预热主 ACP 子进程以保证兼容性，并在失败后于首次使用时重试；受信任的次级工作区按需启动自己的子进程，不受信任的次级工作区不启动 ACP。请求可以通过规范化的 `cwd` 选择已注册的工作区；省略 `cwd` 的请求使用主工作区。每个用户或安全主体使用一个守护进程；工作区信任是执行闸门，而非 ACL。

不受信任的次级工作区在 Web Shell 中显示为 `untrusted` 和 `read-only`。可以展开查看已持久化的会话目录，但尚不能在 Web Shell 中选择或打开、恢复、用于创建会话或完整导出。REST API 遵循现有的有界文件系统读取策略，并暴露其已持久化的会话组目录，以及在 `workspace_persisted_transcript` 被通告时通过有界的工作区限定分页器暴露其活动的已持久化转录。正向和游标读取不会启动 ACP 子进程；实时会话的反向首页仅 drain 已活跃的 recorder 以刷出已持久化的尾部。完整的工作区限定导出需要受信任的工作区和单独的 `workspace_session_export` 能力。在使用执行、变更或导出功能之前，请先信任工作区并重启守护进程。不受信任的主工作区在 Web Shell 中仍然处于禁用状态。

一个会话可以将工作交给另一个已注册的工作区。将目标的绝对路径或工作区 ID 传递给 `create_sub_session`。指定调用者当前工作区与省略选择器遵循相同的权限流程。显式指定的工作区在 Plan 模式下仍然被阻止。对于其他工作区，`default` 和 `auto-edit` 需要一次性人工审批；确认界面会显示已解析的工作区路径和完整提示。即使旧版允许规则匹配，`auto` 仍使用其分类器，而 `yolo` 自动批准该调用，但需通过现有的豁免检查。显式请求规则和权限 hook 仍可要求确认。自动确认会记录其实时模式。AUTO 决策可以在审批流程中被升级为 `yolo`，然后以 `requiresYolo` 转发；否则记录的 AUTO 决策需要 `auto`。在调度时，记录的模式仍必须有效。失去该模式或切换到 `default` 或 `auto-edit` 需要在新模式下做出新决策。如果目标运行时在启动前发生变化，需要重新请求审批。当省略工作区时，现有的永久授权仍然适用。拒绝规则适用于提供的选择器、注册路径和工作区 ID。子会话使用目标工作区的目录、`QWEN.md`、skill 和设置。其父会话为调用会话。使用 `completion: "first-turn"` 时，调用者等待第一轮次的文本。使用 `completion: "sent"` 时，工具在 bridge 分发提示后报告成功。此模式下的跨工作区调用需要启用聊天录制，并在任务通知中返回结果，如果目标运行时先停止则返回取消。会话链接会在目标工作区中打开子会话。

两个工作区都必须是受信任的。未知或不受信任的选择器会返回可被命名的工作区列表。守护进程从两个实时会话中读取审批模式，并对子会话应用兼容模式。以 `auto` 启动的目标接受 `auto` 或 `yolo` 的调用者。`auto` 调用者可以委派给以 `default` 或 `yolo` 启动的目标。`auto-edit` 目标拒绝该组合。如果任一会话的模式在启动期间发生变化，调用者可以在新模式下重试。跨工作区和链接守护进程的委派及工具跟进仅限于顶级调用者。启动计入目标工作区的 `serve.maxConcurrentSubSessionsPerCaller` 和 `serve.maxConcurrentSubSessionsTotal`。目标在轮次完成时释放执行槽位。调用者的工作区使用其自身的 `serve.maxConcurrentSubSessionsTotal` 来限制未完成的远程 `sent` 完成。

要向现有会话发送提示而不是启动新会话，将其 ID 作为 `sessionId` 传递，如果它位于另一个工作区中则同时传递 `workspace`。在同一守护进程上，除调用会话外的任何活动会话都可以被指定，包括辅助任务、定时任务运行和在其他地方启动的会话。它保留自己的父会话和来源。如果守护进程已经关闭了该会话，它会被恢复，保留之前的上下文和名称，并在当前轮次运行完毕后接收提示。指定工作区的跟进需要与新启动相同的审批和模式检查。在调用者自己的工作区中，目标的当前模式必须已经兼容并保持有效。使用 `consensus` 的工作区拒绝工具跟进。每个以 `completion: "sent"` 发送的跟进在提示入队后立即返回，在完成时报告回来（如果在轮次到来时检查被拒绝则报告失败），并且需要调用者启用聊天录制。`model` 和 `name` 不能与 `sessionId` 组合使用。

对于链接的守护进程，将 `create_sub_session` 的 `daemon` 链接名和远程 `workspace` 与原始启动的完整 `sessionId` 一起传递。目标会检查链接授权和调用者会话 ID 与子会话保存的父会话的匹配。它验证授权的认证并依赖发送守护进程来识别调用者。每次跟进都有自己的任务 ID。两个守护进程都必须支持跟进。较旧的目标仍然可以启动新会话，但被拒绝的跟进永远不会启动替代会话。如果失去联系，请在再次发送之前检查远程会话。

打开已关闭的 worktree 会话时，请等待其工作目录恢复后再进行跟进。如果在跟进排队期间 worktree 发生变化，跟进可能会失败并可以重试。如果 `first-turn` 跟进超时，其提示可能仍在排队或运行中。超时结果包含任何部分输出。

在 Web Shell 中，`first-turn` 启动会显示在调用者编辑器上方的芯片中。芯片可能在工具停止等待后仍然存在。它在轮次完成或 30 分钟观察限制到期时消失，目标可以在此限制之后继续运行。观察时钟在目标等待输入时暂停。点击芯片可在侧面板中打开目标。仅当目标工作区的权限策略允许该客户端投票时，才能在那里审批或回答。使用 `designated` 时，与发起提示的客户端绑定的请求只能由该客户端回答或审批。使用 `local-only` 时，审批和回答请求必须通过回环连接到达守护进程。在 `consensus` 下，在请求发出后加入的面板客户端无法审批该请求或回答问题。

在 Web Shell 中，使用 `/send [--workspace <name>] [--session-id <id>] <message>` 向此守护进程上的另一个会话发送消息。不指定 `--workspace` 则发送到当前工作区。不指定 `--session-id` 则启动新会话。编辑器会建议受信任的工作区及其会话。选择工作区即批准本地发送，目标保留自己的审批模式，你也可以从子会话页面发送。编辑器上方的芯片会在侧面板中打开本地会话，并显示会话何时需要回答或审批。

要向链接的守护进程发送，请指定链接名和该守护进程上的工作区路径或 ID。要继续对话，请使用链接守护进程返回的完整会话 ID。

```text
/send --daemon devbox --workspace "/work/my project" Summarize the failing tests
/send --daemon devbox --workspace "/work/my project" --session-id <id> Explain the first failure
```

远程守护进程应用与链接工具调用相同的权限。只有在同一授权和调用者会话下创建的子会话才能接收跟进。任务通过到远程守护进程的现有连接打开。编辑器不会为远程目标建议本地工作区或会话。在使用 `--daemon` 之前，请升级 Web Shell 和发送守护进程。较旧的 Web Shell 可能会将该选项视为消息文本并在本地发送。

对于两种发送方式，打开的会话都需要启用聊天录制。它会显示发出的消息并在目标完成时报告回复。

只读面板显示已保存的 MCP 卡片输出或摘要。如果目标工作区使用 `consensus` 权限策略，请打开目标会话并在那里发送消息。

启用 Agent Collaboration 后，同一芯片还会统计托管 Host 上排队和活动的运行。选择运行可在当前对话中聚焦其卡片。卡片显示进度并允许你回答待审批项。运行完成后会从芯片中消失。

当你需要更小的故障或安全边界、独立的 bearer token、配额、审计边界、操作系统隔离或独立的资源监督时，请使用独立的守护进程。多工作区模式旨在供一个运营者托管多个仓库；它不是多租户隔离边界。单个守护进程 token 授权守护进程暴露的每个 bearer 门控 API 路由，包括所有注册工作区的允许只读目录。

> **在 attach 时发布 `modelServiceId` 之前先订阅。** 当客户端 `POST /session` 携带 `modelServiceId` 且工作区已有一个运行不同模型的会话时，守护进程会发出内部 `setSessionModel` 调用——失败**不会**作为 HTTP 错误传播（会话在其当前模型上保持运行）。可见的失败信号是会话 SSE 流上的 `model_switch_failed` 事件。如果你调用 `POST /session` 然后**才**打开 `GET /session/:id/events`，你会错过失败事件并静默地与错误的模型对话。先打开 SSE 流，或在订阅时传递 `Last-Event-ID: 0` 以重放 ring 中最旧的可用事件。

要处理多个**用户或安全主体**（每个都有独立的 token、配额、审计日志、沙箱或进程故障边界）或扩展到超出单个进程的范围（冷启动预算、FD 数量、RSS），请在外部编排器后面为每个主体生成一个守护进程。每个这样的守护进程仍然可以为该主体托管多个工作区。编排器（多租户 / OIDC / Quota / Audit / k8s）**不在** qwen-code 项目的**范围内**——请参阅 issue [#3803](https://github.com/QwenLM/qwen-code/issues/3803) "External Reference Architecture" 获取设计指引。

## 加载和恢复已持久化的会话

守护进程通过 HTTP 暴露 ACP 的 `session/load` 和恢复流程，以及一个单独的只读转录分页器：

| 路由                                                    | 使用场景                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /session/:id/load`                                | 客户端**没有**有用的本地历史记录已渲染（冷重连、选择器后打开）。对于实时会话，守护进程返回并注入当前的有界重放快照窗口；如果较早的重放已被丢弃，快照以 `history_truncated` 开始。能力标签：`session_load`。                                                                                                                                                                           |
| `POST /session/:id/resume`                              | 客户端已经在屏幕上显示了轮次，只需要取回守护进程端的句柄。模型上下文在代理端恢复，无需 UI 重放——SSE 流保持干净。能力标签：`session_resume`（`unstable_session_resume` 仍然是旧版客户端的已弃用别名）。                                                                                                                                                                             |
| `GET /session/:id/transcript`                           | 客户端需要完整的活动已持久化转录。它以游标分页返回无 ID 的重放帧，不会调用 `/load`、附加客户端、播种活动 EventBus、创建实时会话或更改实时重放窗口。能力标签：`session_transcript`。                                                                                                                                                                                                 |
| `GET /workspaces/:workspace/session/:id/transcript`     | 客户端需要从选定工作区获取活动已持久化转录。读取器保持在守护进程本地；实时会话的反向首页通过已活跃的 recorder 刷出已持久化的尾部，无需启动 ACP 或加载工作区设置。已注册的不受信任次级工作区可以使用此只读路径。能力标签：`workspace_persisted_transcript`。                                                                                                                          |
| `GET /workspaces/:workspace/session/:id/export`         | 客户端需要从选定的受信任工作区获取完整的 `html`、`md`、`json` 或 `jsonl` 附件。它读取活动持久化存储，无需启动 ACP 或回退到主工作区。能力标签：`workspace_session_export`。                                                                                                                                                                                                          |
| `GET /workspaces/:workspace/session/:id/archive/export` | 客户端需要从选定受信任工作区的已归档持久化存储中获取相同的附件格式。它不会取消归档、启动 ACP 或回退到活动或主会话。能力标签：`workspace_archived_session_export`。                                                                                                                                                                                                                  |

对于 load 和 resume，TypeScript SDK 在
`DaemonSessionClient` 上暴露静态工厂方法：

```ts
import { DaemonClient, DaemonSessionClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl: 'http://127.0.0.1:4170' });

// 冷重连——守护进程将通过 SSE 重放有界的快照窗口。
const session = await DaemonSessionClient.load(client, 'persisted-id');

// 或者，如果你的 UI 已经有历史记录，跳过重放：
// const session = await DaemonSessionClient.resume(client, 'persisted-id');

for await (const event of session.events()) {
  // 首先是重放的 `session_update` 帧（仅 load），
  // 然后是实时事件。
}
```

在调用匹配路由之前，先预检 `caps.features.session_load`、`caps.features.session_resume` 或 `caps.features.session_transcript`——较旧的守护进程返回 `404`。`unstable_session_resume` 仍然作为已弃用的兼容性别名被通告。同一 ID 的并发相同操作请求会合并；跨操作竞争（`load` 与 `resume` 竞争）以及调用者提供 ID 的生成与恢复竞争会返回 `409 restore_in_progress` 和 `Retry-After: 5`。超过 `limits.sessionRestoreTimeoutMs` 的恢复会返回可重试的 `504 session_restore_timeout` 和基于预算的 `Retry-After`（限制在 5-120 秒）；仍在运行的子请求保持被隔离直到清理完成，在该窗口期间的同 ID 重试会返回 `409 restore_in_progress` 和 `reason: awaiting_abandoned_cleanup` 以及基于预算的 `Retry-After`（限制在 5-120 秒），而不是固定的 5 秒延迟。如果清理状态不确定，或者被放弃的恢复在其截止时间后仍未完成完整恢复预算的结算，新的会话工作会临时返回 `503 acp_channel_unavailable` 和 `reason: restore_cleanup_failed` 或 `restore_settlement_overdue`。超时尚未及时结算的会话初始化类似地可以在清理延迟不确定时返回 `reason: new_session_cleanup_failed`，或在子请求在另一个初始化预算内仍未完成时返回 `new_session_settlement_overdue`。已经活跃的会话在所有四种原因下仍然可用。完整错误信封请参阅[协议参考](../developers/qwen-serve-protocol.md)。

对于完整的已持久化重放，使用 `DaemonClient.getSessionTranscriptPage(sessionId, { cursor, limit })` 分页或原始 REST 路由：

```bash
curl "http://127.0.0.1:4170/session/$SESSION_ID/transcript?limit=100"
```

对于已注册的工作区，使用 `client.workspaceById(workspaceId).getSessionTranscriptPage(sessionId, { cursor, limit })` 或 `/workspaces/:workspace/session/:id/transcript`。工作区限定方法始终使用原生 REST，即使 SDK 客户端有可替换的 ACP 传输。其游标仅在守护进程生命周期内有效，守护进程重启后必须从第一页重新开始。实时会话的反向首页在读取之前通过已活跃子进程的 recorder 刷出已持久化的尾部（不启动子进程或加载设置）。

对于来自受信任已注册工作区的完整附件，预检 `workspace_session_export` 并调用 `client.workspaceById(workspaceId).exportSession(sessionId, { format: 'html' })` 或原始 `/workspaces/:workspace/session/:id/export` 路由。不要从 `session_export` 或 `workspace_qualified_rest_core` 推断支持：较旧的守护进程可以同时通告两者但仍保留仅主工作区导出。当前 Web Shell 的导出操作仍然仅限主工作区；对其他工作区请使用 SDK 或 REST 路由。

对于已归档的附件，预检 `workspace_archived_session_export` 并调用 `client.workspaceById(workspaceId).exportArchivedSession(sessionId, { format: 'html' })` 或 `/workspaces/:workspace/session/:id/archive/export`。此路径就地读取已归档存储，对仅活动的 ID 返回 `409 session_not_archived`；它不会取消归档会话。Web Shell 在受信任的主工作区和次级工作区中为已归档行暴露相同的导出（当能力存在时）。

`limit` 是目标活动聊天记录数，而非发出的重放帧数；一条记录可以产生多个 `session_update` 事件。反向页面最多扩展到 `3 * limit` 条记录以保持轮次和工具调用/结果边界。第一个响应冻结 JSONL 快照大小并在 `hasMore` 为 true 时返回 `nextCursor`。后续页面忽略第 1 页之后的追加，但如果文件被删除、截断、替换、归档或以其他方式与冻结的游标冲突，则返回 `409`。非常大的快照在索引之前返回 `413 transcript_too_large`，以避免守护进程在请求路径上扫描无界的转录文件。

单数路由（`GET /session/:id/transcript`）及其 `GET /session/:id/turn-index` 兄弟路由现在读取守护进程本地的数据，与 workspace 限定路由共享守护进程的进程内转录索引缓存。该缓存在 ACP 子进程退出后仍然存活（会话切换、空闲 TTL、子进程重启），因此重复分页不再每页重新生成子进程或重建索引，`--channel-idle-timeout-ms` 也不再影响转录分页成本。缓存是内存中的 Map，因此守护进程重启后重建一次。只有实时会话的反向首页会跨越实时刷出屏障，它会 drain 已活跃的 recorder 而不启动子进程。由于守护进程本地的重放不传递完整的 `Config`，重放的工具调用会回退到已持久化的工具名称并带有 `kind: "other"` 和空的 `locations`（已解析的工具图标和文件链接在此路径上不可用）。

注意：实时会话历史重放被双重限制：通过 SSE ring 的计数和字节限制（用于 `Last-Event-ID` 重连）以及通过 `--compacted-replay-max-bytes`（用于 `POST /session/:id/load` 返回的快照）。具有大量对话的长历史可能超过任一限制。守护进程通过 `history_truncated` 显示快照截断；当你需要完整的活动已持久化历史时使用 `/transcript`。

## 持久性模型

**实时会话会被守护进程重启中断，但已持久化的会话保留在磁盘上并可以重新加载：**

- 子进程崩溃会发布 `session_died` 并从守护进程的 map 中移除实时会话。如果可以生成新的代理子进程，磁盘上已持久化的会话**可以**通过 `POST /session/:id/load` 重新加载。
- 守护进程重启会丢失所有进行中的实时会话。已持久化的会话保留在磁盘上，可以针对新的守护进程进程加载，遵循相同的工作区绑定规则。
- 长时间的客户端断开（在频繁对话的轮次中 >5 分钟）可能超过 SSE 重放 ring（默认 8000 帧）——`Last-Event-ID` 重连触发 `state_resync_required`。对于移动设备/不稳定网络客户端，计划在长时间断开时重新打开 SSE 或调用 `POST /session/:id/load` 来恢复当前的有界重放快照；不要假设该路由返回完整的转录。
- 文件操作（`writeTextFile`）在崩溃时是原子的（先写后重命名）；它们在守护进程重启时不是原子的——文件写入要么成功要么没有。

如果你的集成需要超出 `session/load` 覆盖范围的服务端跨重启持久性（例如服务端管理的重试队列），你仍然需要应用级别的状态恢复。不要在守护进程的会话中保存长时间运行的、对重启敏感的状态。

## 已知限制

### 一个工作区中的会话共享一个 `qwen --acp` 子进程

同一受信任工作区上的多个会话**共享该运行时的 `qwen --acp` 子进程**，通过代理的原生多会话支持。bridge 为每个会话调用 `connection.newSession({cwd, mcpServers})`——代理将它们存储在其会话 map 中并按调用 demultiplex sessionId。生产环境可以拥有最多一个主子进程（默认尝试预热）加上每个受信任次级工作区一个按需子进程；不受信任的次级工作区不拥有任何子进程。

同一工作区 N=5 个会话的具体成本：

| 资源                                 | 每会话                                              | N=5 时                                                             |
| ------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------ |
| 守护进程 Node 进程                   | 一个                                                | **30–50 MB**（一个守护进程）                                       |
| `qwen --acp` 子进程                  | 共享                                                | **60–100 MB**（一个子进程）                                        |
| MCP 服务器子进程                     | 通告时使用工作区池；否则按会话                       | 由匹配的池条目共享，或在旧版回退中最多 3×N                         |
| `FileReadCache`（子进程堆内）         | 共享                                                | 解析一次                                                           |
| `CLAUDE.md` / 层级记忆解析            | 共享                                                | 解析一次                                                           |
| OAuth 刷新 token 状态                | 共享                                                | **一条刷新路径**                                                   |
| 自动记忆学习到的事实                 | 共享                                                | 每个子进程一个知识库                                               |
| 冷启动                               | 仅首次                                              | 首个会话后 <200 ms                                                 |

每个活动的工作区运行时保持**一个 bridge 边界**。生产环境尝试预热主 channel 并在失败后于首次使用时重试；受信任的次级工作区按需打开其 channel 和子进程，而不受信任的次级工作区从不打开。当至少有一个会话活跃时，channel 保持活跃。在最后一次 `killSession` 之后，运行时默认立即终止其子进程或在配置的 channel 空闲宽限期后终止；channel 级别的崩溃也会终止它而不选择其他运行时。

**MCP 服务器子进程**在 `mcp_workspace_pool` 被通告时使用工作区范围的传输池：匹配的 `(workspace runtime, server name, config fingerprint)` 条目在会话之间进行引用计数。如果该能力不存在，旧版的按会话管理器独立生成它们。

### 提示正文上限为 10 MB

请参阅[访问与安全](./qwen-serve-security.md#default-deployment-threat-model)了解限制及其解决方法。

## 登录远程守护进程

当守护进程运行在远程 pod 上（与你没有共享显示器）时，客户端可以通过 HTTP 触发 OAuth 设备流程。守护进程自己轮询 IdP；你的工作只是在有浏览器的设备上打开一个 URL。

对于新设置，请使用 [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 并订阅 Plus 或 Pro 计划。订阅和浏览器授权使用同一个 Qwen 账户。

1. 使用 `POST /auth/subscription/flows?paywallScene=cli` 开始登录。保留响应中的 `id`。
2. 轮询 `GET /auth/subscription/flows/:id`。当 `authorizationUrl` 出现时打开它并在浏览器中完成登录。
3. 当流程到达 `ready` 时，为将使用该订阅的工作区调用 `POST /workspaces/:workspace/auth/subscription`。

> [!note]
>
> Qwen OAuth 免费层已于 2026-04-15 停止服务。以下 `qwen-oauth` 示例作为旧版设备流程协议的参考。

```bash
# 1. 启动流程。守护进程联系 IdP，返回 code + URL。
curl -X POST http://127.0.0.1:4170/workspace/auth/device-flow \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"providerId":"qwen-oauth"}'
# → 201 {
#     "deviceFlowId": "fa07c61b-…",
#     "userCode": "USER-1",
#     "verificationUri": "https://chat.qwen.ai/api/v1/oauth2/device?entry=qwen_code&paywallScene=cli",
#     "verificationUriComplete": "https://chat.qwen.ai/...?user_code=USER-1&entry=qwen_code&paywallScene=cli",
#     "expiresAt": 1700000600000,
#     "intervalMs": 5000,
#     "attached": false
#   }

# 2. 在手机/笔记本电脑上访问 URL，输入用户代码。
# 3. 轮询等待完成（或订阅 SSE 获取 auth_device_flow_authorized 事件）：
curl http://127.0.0.1:4170/workspace/auth/device-flow/fa07c61b-… \
  -H "Authorization: Bearer $TOKEN"
# → 状态转换：pending → authorized
```

TypeScript SDK 将两个步骤封装为一个辅助方法：

```ts
import { DaemonClient } from ' @qwen-code/sdk';

const client = new DaemonClient({ baseUrl, token });
const flow = await client.auth.start({ providerId: 'qwen-oauth' });
console.log(`Open ${flow.verificationUri}\nCode: ${flow.userCode}`);
const result = await flow.awaitCompletion({ signal: abortCtrl.signal });
// result.status === 'authorized'
```

**守护进程永远不会代替你打开浏览器。** 即使在本地运行时，守护进程也保持被动——它返回 URL 并让 SDK/用户选择在哪里打开。这是有意为之：在无头 pod 上调用 `xdg-open` 的守护进程会静默失败，掩盖实际的认证界面。在客户端中模仿 `gh auth login` 的"按 Enter 打开浏览器"体验。

**`--require-auth` 和开发便利性。** 设备流程路由使用严格的变更闸门。无 token 的受信任回环默认值可以直接启动和管理流程；没有凭据的非受信任嵌入返回 `401 token_required`。在共享主机、CI 运行器、远程开发机器或本地进程不互相信任的任何地方，设置托管的 `QWEN_SERVER_TOKEN` 并传递 `--require-auth`。

**跨守护进程限制。** `oauth_creds.json` 是守护进程共享的（`~/.qwen/oauth_creds.json`），因此在守护进程 A 中成功登录后，守护进程 B 的下一次 token 刷新会自动获取——但守护进程 B 的 SDK 客户端不会收到 `auth_device_flow_authorized` 事件（事件是按守护进程隔离的）。

**跨客户端接管。** 同一守护进程上的两个 SDK 客户端如果对同一提供商都 `POST /workspace/auth/device-flow`，会获得每提供商的单例：第一次调用启动新的 IdP 请求并返回 `attached: false`；第二次调用返回**已有的**进行中的条目并带有 `attached: true`。接管会记录在审计跟踪中（在第二个客户端的 `X-Qwen-Client-Id` 下），但**不会**发出单独的事件——两个客户端最终都会观察到**相同的** `auth_device_flow_authorized`（一旦用户完成 IdP 页面）。如果你的 UI 需要区分"我发起的"和"我加入的别人的流程"，请根据 `start()` 返回的 `attached` 字段进行分支。
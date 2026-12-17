# 守护进程下的 Channels


[Daemon mode](./qwen-serve.md) 可以将你配置好的消息 channels 作为守护进程管理的 worker 进程运行，这样它们的生命周期跟随守护进程，并且你可以在不重启的情况下更改选择。关于 channel 本身的设置，请参阅 [Channels](./features/channels/overview.md)。

## 启动和控制 channels

```bash
# Start one configured channel under qwen serve
qwen serve --channel telegram

# Start several configured channels under daemon-owned workspace workers
qwen serve --channel telegram --channel feishu

# Start all configured channels
qwen serve --channel all

# Or start a token-protected daemon with no channel worker
QWEN_SERVER_TOKEN=secret qwen serve

# Enable or replace its runtime selection later
qwen channel set telegram --token secret
qwen channel set telegram feishu --token secret
qwen channel set all --token secret

# Inspect or stop daemon-managed channels
qwen channel status --daemon-url http://127.0.0.1:4170 --token secret
qwen channel stop --daemon-url http://127.0.0.1:4170 --token secret
```

此模式为实验性功能，由守护进程管理。它不会替代独立的 `qwen channel start` 命令：在没有 `--daemon-url` 的情况下，现有的 `qwen channel start`、`stop` 和 `status` 行为仍为独立模式。使用 `qwen serve --channel` 时，显式选择优先生效，守护进程在监听之前预留 channel-service 租约，如果初始 worker 无法就绪则启动失败。在无 flag 启动时，守护进程从所有已注册的 trusted workspace 恢复 `serve.channels`，因此配置了自动启动的 non-primary workspace 的 channel 会随守护进程一起恢复，而无需运行时 API 调用。如果两个来源都未选择 channels，则重量级 channel 运行时保持未加载状态，并且不会预留 channel-service 租约，直到第一次运行时 PUT，或者直到配置了自身 `serve.channels` 的 workspace 注册。在守护进程启动后注册的 trusted workspace 也会恢复其自身的 `serve.channels`，每次守护进程运行仅一次：之后再次注册它——无论是移除后重新注册，还是重新配置信任之后——都不会重复恢复，因此在此期间你停止的 channel 将保持停止。使用显式 `--channel` 启动守护进程会完全跳过此流程，使用 `qwen channel stop`（`DELETE /workspace/channel`）停止 channels 也是如此，直到 `qwen channel set` 重新启用它们：注册 workspace 并不是请求重新开启托管。如果启动时因另一个实例持有 channel-service 租约而拒绝了设置恢复，则整个运行期间也会跳过自动延迟恢复，即使持有者的记录已消失；一次成功的 `qwen channel set` 提交会在后续注册时重新启用自动恢复，重启会重新评估租约。独立启动单个 channel（`POST /workspace/channels/<name>/start`）会获取租约并运行该 worker，但不会重新启用自动恢复。瞬态的 "already starting" 启动竞争不会以这种方式被锁存——运行时租约重新检查会处理它。每次跳过的恢复都会记录在注册 workspace 的日志中，并重申启动拒绝原因。与启动恢复（跳过无法托管的名称而保留其余部分）不同，延迟注册的 workspace 如果其列表包含此类名称，则其所有 channels 都不会恢复，守护进程日志会记录原因。注册 workspace 不会等待其 channels 启动完成。如果 workspace 无法托管某个列出的 channel 名称，则跳过该名称并记录日志，其余 workspace 的 channels 继续运行；`all` 仍然仅适用于 primary workspace。如果就绪的 worker 随后崩溃，守护进程继续运行，在有限的重启策略下重新启动它，并在 `GET /daemon/status` 中报告其状态（包括 `channel_worker_exited` 警告）。

自动恢复会跳过无效的启动字段或 worker 启动前的验证或租约错误，记录其 `serve.channels` 来源，并保持不相关的设置生效。在 worker 启动失败后，守护进程仅在清理成功后才继续。设置驱动的恢复在后台运行：守护进程无需等待适配器连接即可就绪，`GET /daemon/status` 显示 channel worker 从 `starting` 进展到 `running`，全局运行时启动超时不再适用于它——每个 worker 保持自己的启动超时。未确认的 worker 停止保留正常的启动失败行为，并且在 worker 终止未确认期间服务租约仍然持有。显式 `--channel` 选择仍然同步启动，并且仍然受全局运行时启动超时约束。检查守护进程日志以了解跳过或失败的恢复。

存储的启动名称必须非空，没有前导或尾随空白，且不包含不安全的控制字符或不可见字符。无效条目会逐个跳过并按数组索引记录日志。启动过程不会将它们修剪为不同的实例名称，也不会重写设置。channel 启动开关反映持久化配置，而运行时状态报告 channel 是否正在运行。

运行时控制通过 `GET`、`PUT` 和 `DELETE /workspace/channel` 暴露；SDK 辅助方法为 `getChannelWorkerControl()`、`setChannelWorkerSelection()` 和 `stopChannelWorker()`。PUT/DELETE/reload 使用严格变更门控：trusted-loopback primary 调用者无需 token 即可使用，而其他部署需要操作员凭据。运行时选择故意是临时的：PUT 不会编辑设置或启动选项，重启后回到显式 `qwen serve --channel` 选择，否则回到 trusted primary workspace 的 `serve.channels`，如果两者都不存在则禁用。显式 CLI 和运行时命名选择会按首次出现顺序修剪和去重；顺序会被保留，因为第一个 channel 可能影响共享模型选择。

守护进程支持的 `qwen channel set` 和 `qwen channel reload`，以及带 `--daemon-url` 的 `status` 和 `stop`，无法发现由 `--open-with-auth` 生成的 token。使用 `QWEN_SERVER_TOKEN` 并通过 `--token` 将相同值传递给这些客户端，或者省略认证打开模式。

守护进程在每个 channel 的 worker 启动时读取其设置（token、`proxy`、每个 channel 的 `model`）。要在不更改已提交选择的情况下重新读取设置，调用 `POST /workspace/channel/reload`（SDK `client.reloadChannelWorker()`，或 `qwen channel reload`）。Reload 会重新解析 workspace 所有权，并通过相同的回滚安全调和路径重启选定的 workers。只要运行时控制已连接，`channel_control` 能力就存在；`channel_reload` 仅在管理器启用时存在。持久化线程会从磁盘恢复。

每个选定 channel 的 `cwd` 必须解析为已注册的 workspace，channels 按该所属 workspace 分组：单 workspace 守护进程运行一个 worker（与之前相同）；多 workspace 守护进程（`--workspace` 重复）为每个拥有选定 channel 的 workspace 运行一个 worker，每个 worker 绑定到该 workspace 的 cwd、`QWEN_DAEMON_WORKSPACE` 和环境变量覆盖。要在 non-primary workspace 中托管 channel，在该 workspace 自身的 `.qwen/settings.json` 中定义它（无需 `cwd`）或设置显式 `cwd` 等于 workspace 路径。仅在 user/system 作用域中定义且没有 `cwd` 的 channel 在多个 workspace 间存在歧义：显式 `--channel` 选择会导致启动失败，而自动恢复会记录所有权错误并在 worker 启动前跳过该选择。`--channel all` 仍然仅限 primary（它托管 primary workspace 的 channels），不能与命名 channels 组合。

替换选择会在停止任何东西之前预检配置、所有权和信任。它会保留有序选择未变的 workspace workers。如果变更的 worker 无法启动，守护进程会停止新 workers 并恢复旧选择。如果守护进程无法确认旧子进程即使经过 SIGKILL 也已退出，它会保留 PID 租约并拒绝创建重复 worker。当至少一个请求的适配器连接时，worker 仍被视为就绪；PUT 随后返回 `partial: true`，`/daemon/status` 为缺失的适配器报告 `channel_worker_partial_connect`。守护进程无法启动的 `serve.channels` 名称——worker 启动失败的配置选择、启动无法归因的名称、或延迟注册恢复后仍处于停止状态的名称——在 `/daemon/status` 上报告为 `channel_restore_failed`，并在该 workspace 自身的设置定义它时，显示为该 workspace channel 列表中带有 `lastError` 的 `error`。名称保持未托管的其他原因仅在守护进程日志中。

当适配器拒绝 `connect()` 时，当前 worker 快照可能包含 `startupFailures` 条目，其中有 channel、`phase: "connect"`、可选的适配器代码和经过凭据删除的消息。`qwen channel set`、`qwen channel reload` 和远程 `qwen channel status --daemon-url …` 会打印这些原因。如果在动态 set 或 reload 期间所有适配器都失败，命令会收到 `502 channel_worker_start_failed`；响应原因描述该次尝试，其 `state` 描述回滚后的结果。后续状态请求不会保留失败的尝试。每个 worker 启动最多保留 64 个原因，适配器代码应视为诊断信息而非稳定类别。初始 `qwen serve --channel …` 启动在没有适配器连接时仍然会退出。
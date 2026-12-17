# 运行和管理守护进程


这些命令用于查找、检查和控制在当前机器上运行的[守护进程](./qwen-serve.md)。如需服务管理器监管和重启后自动启动，请使用[本地启动模板](./qwen-serve-deploy-local.md)。

## 检查和控制本地守护进程

`qwen serve` 会为每个活跃的监听器发布一条本地发现记录，因此第二个终端无需解析 stdout 或搜索 `ps`：

```bash
qwen daemon start --port 4170      # detached；等待发现记录
qwen daemon status                 # 端口、PID、工作区和健康状态
qwen daemon status --json          # 每个守护进程一个 JSON 对象
qwen daemon status --detail        # 版本、运行时间、会话和问题
qwen daemon logs --port 4170 -f    # 跟踪记录的日志文件
qwen daemon stop --port 4170       # 向记录的进程发送 SIGTERM
qwen daemon restart --port 4170    # 停止，然后使用记录的设置启动
qwen daemon cleanup --dry-run      # 预览后台清理将回收的内容
qwen daemon cleanup                # 立即执行一次清理
```

记录存放在运行时目录（`$QWEN_RUNTIME_DIR`、`$QWEN_HOME` 或 `~/.qwen`）下的 `daemon/daemon-<port>.json` 中。它们在 POSIX 上权限为 `0600`，且不包含 bearer token。崩溃的守护进程留下的记录会被报告为 `stale`；`status --prune` 或 `stop` 可将其移除。`stop` 仅在监听器响应 `/health` 或其 PID 仍然存活时才发送 `SIGTERM`；`--force` 会在优雅超时后追加 `SIGKILL`。当注册了多个守护进程时，需传递 `--port`；`stop` 也接受 `--all`。

`qwen daemon cleanup` 立即执行一次守护进程的后台磁盘回收（过期的工具结果载荷、未引用的托管 npm 更新版本和过时的临时代理 worktree），无需等待预定的时间间隔。`--dry-run` 报告计数和可回收字节数而不删除任何内容；`--category tool-results,updates` 限制清理范围；`--json` 输出完整报告。它使用与 `status --detail` 相同的发现、监听器身份验证和 token 规则，当报告包含错误或每个请求的类别都被跳过时以退出码 `1` 退出——跳过的类别意味着回收未运行，因此永远不会被报告为已完成的清理。预定的节奏和保留策略由 [`serve.cleanup.*`](./configuration/settings.md) 配置；会话级别的清理属于由 `general.cleanupPeriodDays` 驱动的 housekeeping 引擎。

`status --detail` 向守护进程查询其自身状态：版本、运行时间、活跃会话和问题计数。它仅在记录表明守护进程使用 bearer、记录的进程存活、可寻址且启动时间与记录一致时才发送 `QWEN_SERVER_TOKEN`；如果该进程在此记录的 PID 命名空间中不可寻址，则永远不会发送 bearer。没有 token 时，需要 bearer 的守护进程会报告需要认证。

使用 `status --detail --json` 时，每个守护进程的 `detail` 还会保留来自 `/daemon/status` 的可用 `runtime.process`、`runtime.memory` 和 `limits.memory` 诊断信息。值保留原始单位和 null；旧版守护进程上不可用的字段会被省略。`runtime.process` 描述的是守护进程本身，而非其进程树。子进程 RSS 是采样求和：需检查 `children.sampled` 和 `oldestReadingAgeMs`，因为采样需要活跃的 SSE/WS watcher，零样本不代表子进程内存使用为零。

`qwen daemon start` 以分离方式启动 `qwen serve`，等待其发现记录，然后输出绑定的 URL、PID、日志路径和停止命令。它会丢弃启动会话的标识符和私有能力绑定，使子进程成为一个全新的守护进程，保留操作员的模型/认证环境，并传递 `--no-token-qr` 以确保启动日志中不包含 token。工作区会被规范化，相对运行时目录在启动前固定到启动目录，Windows 驱动器相对根目录会相对于启动驱动器解析。非回环绑定需要 `QWEN_SERVER_TOKEN`；如需临时 token，请直接使用 `qwen serve`。启动日志权限为 `0600`，成功启动后会被删除。不使用 `--wait` 时，已发布的记录会在短暂宽限期内重新探测：如果守护进程退出或报告运行时启动错误，命令会输出启动日志尾部并以非零状态退出；宽限期结束时运行时仍在启动中则报告为已启动。`--wait` 会等待直到运行时正在服务（无 `daemon_runtime_starting` 问题且不为 `error`）；超时会保留启动日志并以非零状态退出。

对于需要可重用本地凭证的已认证后台守护进程，通过环境变量提供稳定的 token 并启用 token sidecar：

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen daemon start --require-auth --save-token --wait
qwen daemon token --port 4170          # 打印已保存的 bearer；将输出视为机密
qwen daemon token --port 4170 --remove # 仅删除本地 sidecar
```

优先使用 `QWEN_SERVER_TOKEN` 而非 `--token`，后者在 shell 进程列表中可见。`--save-token` 需要显式提供的 token，没有 token 则拒绝启动。sidecar 位于与发现记录相同的运行时目录下的 `daemon/daemon-<port>-<pid>.token`；在 POSIX 上权限为 `0600`，且永远不会包含在发现记录或守护进程日志中。`qwen daemon stop` 会移除它，而 `qwen daemon restart` 会将其传递给替换实例。`qwen daemon token --remove` 删除本地副本但不会更改或撤销运行中守护进程的凭证；需使用新 token 停止并启动守护进程来轮换。普通的 `qwen serve`，包括 `--open-with-auth`，不会写入此 sidecar。

`qwen daemon restart` 通过 `daemon stop` 停止一个已注册的守护进程，然后通过 `daemon start --wait` 在其记录的端口和主机名上重新启动，使用其记录的启动工作区、Conversations 工作目录根、Web Shell 模式和 `--require-auth` 设置；`--web`/`--no-web` 和 `--require-auth`/`--no-require-auth` 可覆盖记录的值。持久化的工作区注册由新守护进程自身恢复，不会作为 `--workspace` 重放。其他所有 `qwen serve` 选项（例如 `--profile`、`--channel`、`--allow-origin` 或速率限制）都会重置为默认值，因此使用这些选项配置的守护进程需通过 `qwen serve` 重新启动。在停止任何内容之前，restart 会拒绝 HTTPS 守护进程、不再存在的启动工作区、从守护进程托管的 shell（例如其 Web Shell 终端）内运行，以及没有 `--token` 或 `QWEN_SERVER_TOKEN` 的 bearer 守护进程；运行中的 bearer 守护进程必须接受该 token，因此 restart 永远不会轮换凭证。仅保存在工作区 `.env` 或设置文件中的 token 不会被 `qwen daemon` 读取。`--force` 仅在你传递时才会转发给 `daemon stop`。如果记录的端口被占用，守护进程会在下一个可用端口启动，restart 以非零状态退出。

当前守护进程记录的 Conversations 根目录会被 `daemon restart` 保留，即使重启 shell 中的 `QWEN_CONVERSATIONS_DIR` 已更改。没有此字段的旧发现记录会再次使用启动环境或默认值；它们无法保证之前的选择。要选择不同的根目录，请停止守护进程并使用新值启动。有关持久化和恢复要求，请参见 [Conversations 工作目录](./qwen-serve-config.md#conversations-working-directory)。

## 守护进程日志文件

`qwen serve` 在稳定的活动路径上跨正常重启追加诊断记录：

```
${QWEN_RUNTIME_DIR or ~/.qwen}/debug/daemon/daemon.log
```

每个文件记录包含一个随机的每次启动 `runId` 和守护进程 PID，监听器启动后还包含实际的 `port=`。每个 stderr 记录的头部以 `pid=` 开头，监听后还有 `port=`（错误的堆栈帧作为缩进续行跟在该头部下），因此共享一个日志接收器的守护进程在按 PID 过滤时每条记录仍可归属。成功的稳定所有者还会在支持符号链接的平台上将 `debug/daemon/latest` 更新为指向 `daemon.log`。在 macOS/Linux 上，可通过以下方式跟踪轮转：

```bash
tail -F ~/.qwen/debug/daemon/daemon.log
```

在其他平台上，需配置查看器在路径名被替换后重新打开。仅保留旧文件句柄的查看器在轮转后会停留在归档上。

日志会捕获生命周期消息、路由错误（附带 `route=` 和 `sessionId=` 上下文）、ACP 子进程 stderr，以及——当设置了 `QWEN_SERVE_DEBUG=1` 时——额外的桥接面包屑。通过 `info` / `warn` / `error` 记录的生命周期消息、警告和错误仍然输出到 stderr；对它们而言，文件日志是**补充**，而非替代。启动记录仅存在于文件中。ACP 子进程 stderr 则不然：桥接器在收到每行子进程输出时写入 stderr（前缀为子进程的 pid 和工作区），同时记录到文件中。活跃的子进程仍然会增长外部捕获，此变更对此无影响。

例外情况是常规的每请求访问记录（`INFO ... request completed`）和下面描述的聚合 `access polls aggregated` 摘要；两者使用相同的 opt-in。当稳定的文件日志健康时，该记录仅写入文件，因此稳态 UI 轮询不会增长没有自身轮转机制的外部捕获（`launchd`、`systemd` 或 shell 重定向）。使用 `tail -F ~/.qwen/debug/daemon/daemon.log` 读取这些记录。状态 400 及以上的访问记录为 WARN 并仍然到达 stderr，文件日志降级、此守护进程写入回退家族或使用 `QWEN_DAEMON_LOG_FILE=0` 禁用文件日志时也是如此。当守护进程运行时文件副本被拒绝或丢失——队列压力、写入失败、轮转失败——记录也会到达 stderr。进程退出时仍在队列中的记录可能像任何缓冲文件写入一样丢失，因此 kill 前的最后请求可能在两个目的地都缺失；stderr 写入本身失败时也是如此，例如当捕获设备的存储空间已满。一旦报告了任何日志问题，此守护进程会在其剩余运行时间内再次将访问记录镜像到 stderr。

稳态的 `304 Not Modified` 轮询会被聚合而非按请求记录。每个重新验证按路由计数，大约每分钟日志会为每个跟踪路由生成一行 `INFO ... access polls aggregated`，携带 `polls=` 和 `windowMs=`（从该窗口中计数的第一个 `304` 开始测量）。每个窗口最多跟踪 32 个不同路由；超过此限制后，轮询最少的路由计数会被折叠到单个 `route=(other routes)` 行中，不再单独可见。只有 `304` 重新验证会被聚合；访问日志记录的每个其他状态仍然按请求写入，除了 `GET /health`、`POST */heartbeat` 和成功的 `GET */events` 排除项以及访问日志的 60 条记录/每秒 2 条限制（将多余行合并为 `access logs suppressed` 警告）。待处理窗口也会在优雅关闭期间写入。

失败的独立会话创建会添加 `Standalone session creation failed.` 以及验证后的目标 `sessionId`、失败的 `phase`、安全的 `reason`、`dispatchState` 和 `cleanupOutcome`。子会话创建保留子 ID 并单独记录验证后的父会话为 `relatedSessionId`。通过 session ID 关联 `source_persistence_failed` 行以获取私有源确认或传输详情；`write_not_confirmed` 不标识文件系统原因。已完成的隔离不同于回滚，`unknown` 不表示清理成功。公共错误代码和重试行为保持不变。这些诊断省略原始原因、提示和源载荷。

活动文件在超过 10 MiB 之前轮转。每个家族在 `archive/` 下保留四个归档，每个文件记录上限为 256 KiB。内存队列最多接受 4 MiB 未结算的文件载荷。因此队列压力、轮转失败或文件系统失败可能导致文件副本丢失；`GET /daemon/status?detail=full` 可暴露记录器健康状况、问题和丢弃的记录/字节计数器。

在日志命名空间中只有一个守护进程可以拥有稳定家族。并发守护进程写入 `debug/daemon/runs/run-<runId>/daemon.log`；启动横幅和完整状态包含权威路径。`runs/recent-fallback` 是最近回退家族的尽力定位器，可能指向仍然活跃的那个。健康的命名空间收敛到大约 100 MiB：稳定家族约 50 MiB 加一个非活动回退家族。活跃或尚未过时的回退家族会被保留，因此并发守护进程或崩溃/重启风暴可能暂时使用更多空间。

一个运行时目录是一个所有权和保留命名空间。当守护进程需要独立历史时，使用不同的 `QWEN_RUNTIME_DIR` 值。新的守护进程日志目录对用户是私有的（`0700`），新文件在 POSIX 上使用 `0600`。没有基于年龄的过期机制。

### 禁用

设置 `QWEN_DAEMON_LOG_FILE=0`（或 `false`/`off`/`no`）以完全跳过文件日志。之前到达 stderr 的每条记录仍然到达那里，常规访问记录也会返回到 stderr，因为没有文件来容纳它们。因此，此设置不会减少外部捕获的增长；反而会增加。

### 与会话调试日志的关系

会话范围的调试日志（`~/.qwen/debug/<sessionId>.txt` 和 `~/.qwen/debug/latest` 符号链接）是独立的。守护进程日志位于相邻的 `daemon/` 子目录中；每会话调试语义不受此功能影响。

### 外部轮转

不要将外部 logrotate 规则指向活动的 `daemon.log`。守护进程是唯一受支持的写入者和轮转者；外部重命名、删除或截断会使它的大小模型失效。复制或传输记录而不改变家族是安全的。旧的 `serve-<pid>.log` 和 `serve-<pid>-<workspaceHash>.log` 文件保持不动，不被新的保留策略计数。
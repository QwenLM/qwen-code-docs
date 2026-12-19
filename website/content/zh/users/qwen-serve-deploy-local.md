# `qwen serve` 的本地启动模板

用于在开发者工作站上将 `qwen serve` 作为长期后台进程运行的参考模板。对于普通的本地后台使用，请从[守护进程管理指南](./qwen-serve-manage.md#inspect-and-control-a-local-daemon)中内置的 `qwen daemon start` 生命周期命令开始。当你需要服务管理器监督、重启后自动启动或自定义日志设置时，使用这些模板。在将监听器暴露到回环地址之外之前，请查阅[部署和安全说明](./qwen-serve.md#before-you-expose-it)。

> **目标读者**：希望守护进程在重启后仍能运行、日志持久保存、并且有清晰的“失败自动重启”机制的开发者。如果你只需要守护进程存在于单个 shell 会话期间，直接用 `qwen serve`（前台运行，Ctrl-C 停止）即可；如果你只需要一个分离的本地进程，`qwen daemon start` 更简单。

手机访问，请先在前台测试[本地控制和 HTTPS](./qwen-serve-mobile.md)。下面的模板未启用本地控制。

## 生成 bearer token（一次性操作）

```bash
openssl rand -hex 32 > ~/.qwen-serve-token  # 用户自行管理，非内置路径
chmod 600 ~/.qwen-serve-token
export QWEN_SERVER_TOKEN="$(cat ~/.qwen-serve-token)"
```

上述路径和文件名是这些服务管理器模板的示例，并非 Qwen Code 自动发现的内置位置。通过 `qwen daemon start` 启动的守护进程可以选择使用内置的 `--save-token` sidecar 和 `qwen daemon token` 命令；参见 [Inspect and control a local daemon](./qwen-serve-manage.md#inspect-and-control-a-local-daemon)。下面的 systemd 和 launchd 模板仍然显式传递 token，因为它们直接调用 `qwen serve`。token 选择规则参见[身份验证](./qwen-serve-security.md#authentication)。

> **将 `export` 限制在当前 shell 会话内。** 不要将其添加到 `~/.bashrc` / `~/.zshrc` —— 在 profile 级别导出会将 bearer token 暴露给从该 shell 启动的每个进程（IDE 子进程、浏览器调试器、来自不相关项目的 `npm` 脚本）。对于长期运行的环境，请使用下面的 systemd `EnvironmentFile=` / launchd `EnvironmentVariables` 机制 —— 两者都将 token 范围限定在守护进程本身。

守护进程通过 CLI 的 `--token <value>` 或环境变量 `QWEN_SERVER_TOKEN`（两者均会去除空白字符）读取 bearer token。TypeScript SDK 的 `DaemonClient` 构造函数在未传入 `token` 选项时会回退到 `QWEN_SERVER_TOKEN`（PR 27 回退 —— 设置了该环境变量的客户端永远无需在脚本中传递 token 值）。

一个 shell 级别的 `export` 即可同时覆盖服务器启动和 SDK 客户端构造（只需按照上述说明将其限制在当前会话内即可）。

## 工作区生命周期与进程边界

一个守护进程可以在同一个监听器下托管多个隔离的工作区运行时。
重复使用 `--workspace` 并指定绝对目录来创建显式的启动
运行时；第一个为主要运行时。主要运行时和其他显式启动/静态
运行时在不重启进程的情况下无法移除。

额外的工作区也可以在守护进程运行时通过 `POST /workspaces` 注册。传递 `persist: true` 可以将动态次要运行时保留在用户级注册存储中，以便在下次启动时恢复。不受信任的注册对诊断、有界文件读取和声明的持久读取仍然可见，但无法启动 ACP。动态和持久恢复的次要运行时是可移除的：正常移除在运行时繁忙时会拒绝，而强制移除会请求终止活跃资源并在相同 cwd 可以重新添加之前提交逻辑移除。清理是有界的且在持久化提交点之后尽力而为；失败会被记录而不是恢复已移除的运行时。

运行时隔离涵盖 cwd、环境覆盖、文件系统/信任边界、工作区服务、bridge、Voice 租约状态、channel worker 和 ACP/MCP 资源边界。生产环境会尝试预热受信任的主要 ACP 子进程以保证兼容性；受信任的次要运行时在其首个运行时支持的命令或 Session 时启动，不受信任的次要运行时不启动 ACP。旧版主要路由保留其现有的兼容性行为。身份验证、HTTP 速率限制、监听器和 Voice 准入上限、总会话准入、指标、关闭和进程故障半径仍然为守护进程全局。当这些进程级边界必须独立时，请运行单独的守护进程。

## Linux：systemd 用户单元

> **首先找到你的 `qwen` 二进制文件和受信任的工具目录。** 单元文件的 `ExecStart=` 必须包含**绝对路径**，其显式 `PATH` 必须包含守护进程会话所需工具的受信任目录，例如 `gh`、`git`、`npm` 以及基于脚本的 `qwen` 启动器所使用的 `node` 解释器。服务管理器不会读取你的 shell profile。在正常 shell 中运行 `which qwen gh git npm node`，然后在下方模板中显示 `/PATH/TO/qwen` 和 `/PATH/TO/USER/BIN` 的所有位置替换为实际的可执行文件和目录。

`~/.config/systemd/user/qwen-serve.service`:

```ini
[Unit]
Description=Qwen Code 守护进程（回环 HTTP + SSE）
After=network.target

[Service]
Type=simple
# 替换为你的项目；在用户单元下，%h 展开为 $HOME。
WorkingDirectory=%h/project-a
# 运行 `which qwen` 找到绝对路径。systemd 不会读取 $PATH。
ExecStart=/PATH/TO/qwen serve --hostname 127.0.0.1 --port 4170 --workspace %h/project-a --workspace %h/project-b
# 将第一个条目替换为包含 qwen 解释器和用户安装工具的受信任目录。systemd 不会读取 shell profile。
Environment=PATH=/PATH/TO/USER/BIN:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
# 从 chmod 600 的文件中读取 bearer token，而不是将其内联到单元中。
# `Environment=` 会将 token 暴露在单元文件中（通常权限为 644 = 世界可读）。
# EnvironmentFile 将 token 保留在你已创建的 `chmod 600` 用户私有文件中。
EnvironmentFile=%h/.qwen-serve-token-env
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
```

一次性创建环境文件（设置步骤中的 token 文件保存原始值；此处将其包装为 `KEY=value` 形式，以便 systemd 将其作为环境变量赋值读取）：

```bash
echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
chmod 600 ~/.qwen-serve-token-env
```

管理：

```bash
systemctl --user daemon-reload
systemctl --user enable --now qwen-serve.service
loginctl enable-linger "$(whoami)"               # 保持用户管理器在注销后/重启后运行
journalctl --user -u qwen-serve -f               # 查看日志尾部
systemctl --user restart qwen-serve.service     # token 轮换后
systemctl --user disable --now qwen-serve.service
```

如果不执行 `loginctl enable-linger`，用户级别的 systemd 实例会在用户注销时关闭，并仅在下次登录时重新启动 —— 在无头开发机上，守护进程将无法在 SSH 会话结束后存活。`enable-linger` 是实现“重启后仍运行”的关键。

**系统级替代方案**（共享开发主机，较少见）：将单元文件放在 `/etc/systemd/system/qwen-serve@.service` 中，并设置 `User=%i`，通过 `sudo systemctl enable --now qwen-serve@<username>.service` 管理。其他 `[Service]` 内容相同。非敏感的 `PATH` 可以保留在 `Environment=` 中，但绝对不要将 bearer token 放在那里：使用 `EnvironmentFile=` 指向用户的 `chmod 600` 文件。对于单用户工作站，优先选择用户级 + linger。

## macOS：launchd 用户代理

> **首先找到你的 `qwen` 二进制文件和受信任的工具目录。** 与 systemd 相同的约束：`ProgramArguments` 必须包含**绝对路径**，而 `EnvironmentVariables.PATH` 必须包含守护进程会话所需工具的受信任目录。在正常 shell 中运行 `which qwen gh git npm node`。macOS 上的常见位置包括 `/opt/homebrew/bin`（Apple Silicon 上的 Homebrew）、`/usr/local/bin`（Intel 上的 Homebrew 和手动安装）、`~/.nvm/versions/node/vX.Y.Z/bin`（nvm）和 `~/.volta/bin`（Volta）。在下方替换为实际的绝对路径；launchd 不会展开 `~` 或 shell 变量。

`~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.qwenlm.qwen-serve</string>
  <key>ProgramArguments</key>
  <array>
    <!-- 运行 `which qwen` 找到绝对路径；launchd 不会读取 $PATH。 -->
    <string>/PATH/TO/qwen</string>
    <string>serve</string>
    <string>--hostname</string>
    <string>127.0.0.1</string>
    <string>--port</string>
    <string>4170</string>
    <string>--workspace</string>
    <string>/Users/YOUR-USERNAME/project-a</string>
    <string>--workspace</string>
    <string>/Users/YOUR-USERNAME/project-b</string>
  </array>
  <!-- launchd 不会展开 `~` 或 `$HOME` —— 使用绝对路径。 -->
  <key>WorkingDirectory</key>
  <string>/Users/YOUR-USERNAME/project-a</string>
  <key>EnvironmentVariables</key>
  <dict>
    <!-- launchd 不会读取 shell profile。将第一个条目替换为包含 qwen 解释器和用户工具的受信任目录。 -->
    <key>PATH</key>
    <string>/PATH/TO/USER/BIN:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <!-- 不要将包含真实 token 的此文件提交到版本控制。同时将 plist 设置为 chmod 600，
         以免内联的 token 被世界可读。 -->
    <key>QWEN_SERVER_TOKEN</key>
    <string>在此粘贴你的 token</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <!-- 仅在非零退出时重启（与 systemd 的 Restart=on-failure 匹配）。
       使用裸的 `<true/>` 会在干净的 SIGTERM 后也重新启动，使得 `kill <pid>`
       无法用作停止信号 —— 操作者必须执行 `launchctl unload`。
       SuccessfulExit=false 解决了这个问题。 -->
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <!-- 限制持续失败时的重启风暴（与 systemd 的 RestartSec=5 对应；
       launchd 的默认行为是每不到 1 秒重新启动一次）。 -->
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <!-- 日志写入用户的 Library 目录，而不是 /tmp。/tmp 是全世界可写的
       （在共享工作站上存在符号链接攻击风险），并且会被 periodic-daily 在 3 天后清理；
       `~/Library/Logs/qwen-serve/` 是用户作用域的且持久保存。
       launchd 在每次 `load` 时截断这些文件，因此 unload→load 的 token 轮换周期会擦除之前的
       诊断日志 —— 如果需要事后检查，请备份这些日志。 -->
  <key>StandardOutPath</key>
  <string>/Users/YOUR-USERNAME/Library/Logs/qwen-serve/out.log</string>
  <key>StandardErrorPath</key>
  <string>/Users/YOUR-USERNAME/Library/Logs/qwen-serve/err.log</string>
</dict>
</plist>
```

管理：

```bash
mkdir -p ~/Library/Logs/qwen-serve                                       # 仅首次
chmod 600 ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist             # plist 包含内联 token
launchctl load   ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist
launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist      # 停止
tail -f ~/Library/Logs/qwen-serve/out.log ~/Library/Logs/qwen-serve/err.log
```

编辑 plist 后（例如轮换 token），你必须先 `unload` 再 `load` —— launchd 不会像 systemd 的 `daemon-reload` 那样自动重新加载 plist。注意：每次 `load` 会截断日志文件，因此如果你在轮换前正在调查某个事件，请先保存它们。

启动或重启任一服务后，打开一个新的守护进程会话，并验证其所需的工具可以在不修改命令内 `PATH` 的情况下正确解析，例如 `command -v gh`。如果某个工具缺失，请将其受信任的绝对所在目录添加到服务级的 `PATH` 中并重新加载服务；不要依赖 `~/.zshrc`、`~/.bashrc` 或其他交互式 shell profile。

## tmux 会话（交互式监督）

假设 `QWEN_SERVER_TOKEN` 已在你的 shell 中导出（见上面的设置章节）：

```bash
tmux new -d -s qwen-serve "qwen serve --hostname 127.0.0.1 --workspace /absolute/path/project-a --workspace /absolute/path/project-b"
tmux attach -t qwen-serve   # 查看实时日志；Ctrl-b d 分离
tmux kill-session -t qwen-serve
```

`tmux new -d` 继承父 shell 的环境，因此 `QWEN_SERVER_TOKEN` 会自动传递。最适合当你希望偶尔查看守护进程的标准输出（认证警告、MCP 发现进度、慢客户端警告）又不想提交给服务单元时使用。终端关闭后仍可存活，但主机重启后不会保留。

## nohup 单行命令（快速且简陋）

假设 `QWEN_SERVER_TOKEN` 已在你的 shell 中导出：

```bash
nohup qwen serve --hostname 127.0.0.1 \
  --workspace /absolute/path/project-a \
  --workspace /absolute/path/project-b \
  > qwen-serve.log 2>&1 &
echo $!  # 守护进程 PID；如果后续想干净地 `kill`，请记下它
```

显式的绝对 `--workspace` 值使守护进程独立于 shell 的当前目录。客户端应选择已通告的 `capabilities.workspaces[]` 条目之一，并在创建会话时传递其 cwd。

适用于一次性“让我在后台运行一下，同时调试 API”的工作流。**不推荐**用于任何超出单个会话的场景 —— 没有崩溃重启机制，日志文件无限增长，如果忘记 PID 则无法干净地找到守护进程。对于交互式监督，优先使用 tmux；对于需要跨重启运行的任何东西，优先使用 systemd 或 launchd。

## 验证守护进程是否已启动

```bash
curl http://127.0.0.1:4170/health                                   # → {"status":"ok"}
curl -H "Authorization: Bearer $QWEN_SERVER_TOKEN" \
  http://127.0.0.1:4170/capabilities | jq .protocolVersions         # 守护进程的功能集
```

当配置了认证（`--token` 或 `QWEN_SERVER_TOKEN`）时，普通回环绑定上的每个常规 API 路由（`/health` 除外）都需要 `Authorization: Bearer <token>`；channel webhook 入口始终使用其配置的 `x-qwen-webhook-secret`，而 Web Shell 的文档和资产路由仍为预认证。`--require-auth=true` 在启动时要求提供 token，并额外将回环 `/health` 移到 bearer 门控之后，但不更改 webhook 认证。如果你在没有 token 的情况下使用回环默认值启动守护进程（`qwen serve` 零配置路径），则两个调用都不需要请求头，并且任何能够到达主监听器的本地进程都会获得完整的操作员 API 权限，包括以守护进程用户身份执行代码。上面的模板都配置了 token，因此实践中需要 `Authorization` 请求头。如果 `/capabilities` 返回 `401`，说明单元 / plist 中的 token 与你的 `curl` 使用的环境导出的 token 不匹配。

## Token 轮换

1. 生成新 token 并写入单元引用的环境文件：
   ```bash
   openssl rand -hex 32 > ~/.qwen-serve-token
   chmod 600 ~/.qwen-serve-token
   echo "QWEN_SERVER_TOKEN=$(cat ~/.qwen-serve-token)" > ~/.qwen-serve-token-env
   chmod 600 ~/.qwen-serve-token-env
   ```
   （对于 launchd / nohup / tmux 模板：编辑 plist 中的 `<string>` 值或重新执行 `export QWEN_SERVER_TOKEN`。如果重新生成 plist，别忘了 `chmod 600`。）
2. 重启守护进程：
   - **systemd**：`systemctl --user restart qwen-serve.service`
   - **launchd**：`launchctl unload ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist && launchctl load ~/Library/LaunchAgents/com.qwenlm.qwen-serve.plist`
   - **tmux / nohup**：`kill <pid>` 然后使用环境中的新 token 重新运行
3. 更新所有客户端 SDK / 脚本。TypeScript SDK 的 `DaemonClient` 会自动读取 `QWEN_SERVER_TOKEN`（PR 27 回退）—— 在任何客户端 shell 中重新 `export` 新值并重建客户端。

## 重启与崩溃行为

不同模板的服务管理器重启语义不同：

- **systemd `Restart=on-failure`** —— 仅在非零退出/信号时重启。干净的 SIGTERM（`systemctl stop`）**不会**触发重启循环。
- **launchd 的 `KeepAlive` 配合 `SuccessfulExit=false`**（上面的模板）—— 与 systemd 行为一致。裸的 `<true/>` 会在干净退出后也重新启动。`ThrottleInterval=10` 限制了持续失败时的重启风暴速率，与 systemd 的 `RestartSec=5` 对应。
- **tmux / nohup** —— 无自动重启。守护进程崩溃后 PID 变为无效，直到你重新运行。

在**单个守护进程生命周期内**，客户端断开连接可以通过 SSE `Last-Event-ID` 恢复，具体见用户指南中的[持久性模型](./qwen-serve-sessions.md#durability-model)章节 —— 重放环位于内存中。

守护进程**重启**会中断所有正在进行的实时会话并清除内存中的重放环。持久化的会话内容仍保留在磁盘上，可以针对新的守护进程进程加载，遵循相同的工作区绑定规则。可用的恢复路径参见[加载和恢复持久化会话](./qwen-serve-sessions.md#loading-and-resuming-a-persisted-session)。

## 范围及相关部署指南

- **容器和反向代理** —— 本页仅提供本地服务管理器模板。有关监听器、浏览器来源和证书要求，参见[绑定到网络接口](./qwen-serve-security.md#bind-to-a-network-interface)和 [HTTPS / TLS](./qwen-serve-security.md#https--tls)。多租户部署需要外部编排器，为独立的安全主体运行单独的守护进程。
- **跨主机联邦 / 多守护进程协调** —— 一个守护进程可以托管多个已注册的工作区运行时，但守护进程之间不会协调会话状态。
- **Windows 原生服务**（`nssm`、服务控制管理器包装器）—— 目前请使用 [WSL2](https://learn.microsoft.com/en-us/windows/wsl/) 并参考上面的 systemd 章节。

参见[部署和安全说明](./qwen-serve.md#before-you-expose-it)和[身份验证](./qwen-serve-security.md#authentication)，了解当前的安全模型和 token 选项。
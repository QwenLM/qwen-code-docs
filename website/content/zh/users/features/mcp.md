# 通过 MCP 将 Qwen Code 连接到工具

Qwen Code 可以通过 [Model Context Protocol (MCP)](https://modelcontextprotocol.io/introduction) 连接到外部工具和数据源。MCP 服务器使 Qwen Code 能够访问你的工具、数据库和 API。

## 使用 MCP 可以做什么

连接 MCP 服务器后，你可以要求 Qwen Code：

- 处理文件和仓库（读取/搜索/写入，具体取决于你启用的工具）
- 查询数据库（检查 schema、执行查询、生成报告）
- 集成内部服务（将你的 API 封装为 MCP 工具）
- 自动化工作流（将可重复的任务暴露为工具/prompt）

> [!tip]
>
> 如果你在寻找“一键开始”的命令，请直接跳转到[快速开始](#quick-start)。

## 快速开始

Qwen Code 从 `settings.json` 中的 `mcpServers` 加载 MCP 服务器。你可以通过以下两种方式配置服务器：

- 直接编辑 `settings.json`
- 使用 `qwen mcp` 命令（参见 [CLI 参考](#manage-mcp-servers-with-qwen-mcp)）

### 添加你的第一个服务器

1. 添加服务器（示例：远程 HTTP MCP 服务器）：

```bash
qwen mcp add --transport http my-server http://localhost:3000/mcp
```

2. 启动 Qwen Code 并打开 MCP 管理对话框以查看和管理服务器：

```bash
qwen
```

然后输入：

```text
/mcp
```

3. `/mcp` 显示服务器已连接后，要求模型使用其工具。
   从 `settings.json` 加载服务器的交互会话无需重启即可获取 `mcpServers` 更改（热重载）。如果你编辑了项目的 `.mcp.json`，请在同一项目中重启 Qwen Code 以加载更改。

### 服务器审批与会话限制

- 在[不受信任的文件夹](../configuration/trusted-folders.md)中，会话会跳过 MCP 连接，包括在 user 作用域配置的服务器。
- 如果来自项目 `.mcp.json` 或 `.qwen/settings.json` 的服务器在交互会话中待审批，请使用审批提示来连接它。要从 shell 中审批，请在该项目中运行 `qwen mcp approve <name>` 并启动新的交互会话，或使用 `qwen mcp reject <name>` 拒绝它。
- 使用 `--bare` 或 `--safe-mode` 时，Qwen Code 会忽略来自 `settings.json` 和项目 `.mcp.json` 的服务器。在启动时使用 `--mcp-config` 传递服务器。
- [Linux 工具执行沙箱](./sandbox.md#linux-tool-execution-sandbox)在会话配置包含 MCP 服务器时会拒绝启动。要在此沙箱中启动，请从会话使用的设置和项目配置中删除服务器条目，并省略 `--mcp-config`。如果已配置，还需取消设置 `mcp.serverCommand` 并删除注册捆绑 Mem0 服务器的 `memory.mem0`。

如果会话支持基于设置的服务器，并且在更改设置后符合条件的服务器仍未出现在 `/mcp` 中，请在同一项目中重启 Qwen Code。

## 配置存储位置（作用域）

大多数用户只需要以下两个作用域：

- **User 作用域（默认）**：机器上所有项目的 `~/.qwen/settings.json`
- **Project 作用域**：项目根目录下的 `.qwen/settings.json`

写入 user 作用域：

```bash
qwen mcp add --scope user --transport http my-server http://localhost:3000/mcp
```

> [!tip]
>
> 有关高级配置层（系统默认值/系统设置和优先级规则），请参见[设置](../configuration/settings)。

## 配置服务器

### 选择传输方式

| 传输方式 | 使用场景                                                       | JSON 字段                               |
| --------- | ----------------------------------------------------------------- | ------------------------------------------- |
| `http`    | 推荐用于远程服务；非常适合云端 MCP 服务器 | `httpUrl`（+ 可选 `headers`）            |
| `sse`     | 仅支持 Server-Sent Events 的旧版/已弃用服务器    | `url`（+ 可选 `headers`）                |
| `stdio`   | 你机器上的本地进程（脚本、CLI、Docker）             | `command`、`args`（+ 可选 `cwd`、`env`） |

> [!note]
>
> 如果服务器同时支持两者，请优先选择 **HTTP** 而不是 **SSE**。

### 通过 `settings.json` 还是 `qwen mcp add` 进行配置

这两种方法都会在 `settings.json` 中生成相同的 `mcpServers` 条目——使用你偏好的任何一种即可。

#### Stdio 服务器（本地进程）

JSON（`.qwen/settings.json`）：

```json
{
  "mcpServers": {
    "pythonTools": {
      "command": "python",
      "args": ["-m", "my_mcp_server", "--port", "8080"],
      "cwd": "./mcp-servers/python",
      "env": {
        "DATABASE_URL": "$DB_CONNECTION_STRING",
        "API_KEY": "${EXTERNAL_API_KEY}"
      },
      "timeout": 15000
    }
  }
}
```

CLI（默认写入 user 作用域）：

```bash
qwen mcp add pythonTools -e DATABASE_URL=$DB_CONNECTION_STRING -e API_KEY=$EXTERNAL_API_KEY \
  --timeout 15000 python -m my_mcp_server --port 8080
```

#### HTTP 服务器（远程可流式 HTTP）

JSON：

```json
{
  "mcpServers": {
    "httpServerWithAuth": {
      "httpUrl": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer your-api-token"
      },
      "timeout": 5000
    }
  }
}
```

CLI：

```bash
qwen mcp add --transport http httpServerWithAuth http://localhost:3000/mcp \
  --header "Authorization: Bearer your-api-token" --timeout 5000
```

#### SSE 服务器（远程 Server-Sent Events）

JSON：

```json
{
  "mcpServers": {
    "sseServer": {
      "url": "http://localhost:8080/sse",
      "timeout": 30000
    }
  }
}
```

CLI：

```bash
qwen mcp add --transport sse sseServer http://localhost:8080/sse --timeout 30000
```

## 使用 MCP prompt 和 resource

除了工具，Qwen Code 还会发现并展示另外两种 MCP 原语。

### Prompt（斜杠命令）

服务器通过 `prompts/list` 广播的任何 prompt 都会变成可执行的**斜杠命令**。发现后，输入 `/`，你会看到列出的 prompt（标记为 `MCP: <server>`）；像运行其他命令一样运行它：

```text
/my_prompt --arg1="value" --arg2="value"
# 位置参数形式同样有效：
/my_prompt "value" "value"
# 显示 prompt 的参数：
/my_prompt help
```

prompt 的消息会被发送给模型，然后模型会对其采取行动。

> 发现机制对声明的 `prompts` 能力非常宽容：有些服务器实现了 `prompts/list`，但在其 `initialize` 能力中省略了 `prompts`。Qwen Code 无论如何都会尝试调用 `prompts/list`，因此这些 prompt 仍然会出现。如果服务器确实没有 prompt，它只会返回 `Method not found`，这会被忽略。

### Resource

服务器通过 `resources/list` 广播的 resource 会按服务器进行发现。使用 `/mcp` 打开管理对话框并选择一个服务器，即可在其工具和 prompt 旁边看到其 **Resource** 数量。选择 **View resources** 浏览该服务器的 resource URI；选择一个 resource 会显示其描述和 MIME 类型，以及要粘贴到消息中的确切 `@server:uri` 引用。与 prompt 一样，不需要声明 `resources` 能力。

使用 `@server:uri` 语法将 resource 的内容注入到你的消息中——输入 `@`，然后是服务器名称、冒号和 resource URI：

```text
summarize @myserver:file:///docs/spec.md and list the open questions
```

输入 `@myserver:` 会显示该服务器 resource 的自动补全列表；继续输入进行过滤，不区分大小写地匹配 resource URI 或其友好名称/标题。你不必记住 URI——在输入冒号之前，输入部分服务器名称也会建议暴露 resource 的匹配服务器，因此你可以选择一个并直接深入其 resource 列表。提交时，会读取引用的 resource 并将其内容追加到你的消息中（文本内联，二进制 blob 作为附件）；`@server:uri` 引用会保留在 prompt 中，以便模型知道它正在查看什么。`server` 前缀必须匹配已配置的 MCP 服务器——否则该 token 将被视为普通文件路径，因此现有的 `@path/to/file` 引用不受影响。在不受信任的文件夹中，resource 读取会被禁用。

## MCP 服务器事件（实验性功能）

MCP 服务器可以提供**事件**：当某些事情发生变化时（例如新 issue 或构建完成）发送的消息。借助此功能，模型可以订阅事件类型，后续事件会唤醒会话以便其做出响应，而无需轮询。

此功能默认关闭，仅适用于交互终端 UI。要启用它，请设置 `experimental.mcpEvents` 并重启 Qwen Code：

```json
{
  "experimental": { "mcpEvents": true },
  "mcpServers": {
    "tracker": {
      "httpUrl": "https://tracker.example.com/mcp",
      "versionNegotiation": "auto"
    }
  }
}
```

事件需要服务器支持 `io.modelcontextprotocol/events` 扩展，并使用 2026-07-28 协议连接。对于 Stdio 和 `httpUrl` 服务器，这意味着需要 `"versionNegotiation": "auto"`（参见[自动协议协商](#自动协议协商)）。

工作原理：

- 用自然语言描述你的需求，例如"当出现带有 bug 标签的新 issue 时告诉我"。模型会使用 `mcp_events` 工具查找服务器的事件类型，并通过 `subscribe_mcp_event` 进行订阅。
- **每个订阅都需要你的审批。** 对话框会显示服务器、事件类型、参数和用途。没有权限规则或审批模式可以跳过它，也没有"始终允许"选项。在 YOLO 模式和 plan 模式下订阅会被拒绝，切换到 YOLO 模式会停止所有正在运行的订阅，因为事件会在无人审核的情况下启动轮次。
- 当事件到达时，会话会收到一条包含未读事件数量的简短通知。通知本身不包含来自服务器的数据。然后模型使用 `mcp_events` 读取事件，其中事件被标记为不受信任的数据，并在当前审批模式的权限下进行处理。
- 订阅是一个后台任务。它会与其他后台任务一起列出，标记为 `[mcp events]`，你或模型可以在那里停止它（模型使用 `task_stop`）。它也会在可选超时时间到期后、达到 100 条通知后、或会话结束时停止。恢复会话时不会恢复订阅。
- 当与服务器的连接断开时，订阅会等待并在服务器重新连接后从上次位置继续。如果服务器无法重放错过的事件，下一条通知会说明可能错过了事件。

限制：每个会话最多 8 个订阅，每个订阅最多 200 条未读事件或 256 KiB。当该缓冲区已满时，Qwen Code 会停止从服务器接收事件，直到模型读取。一次读取最多返回 50 条事件或 32 KiB。

子代理无法订阅或读取事件。

## 渐进式可用性与发现超时

在 UI 已经可交互之后，Qwen Code 会在后台发现 MCP 服务器。即使你的某个 MCP 服务器需要几秒钟（或永远不响应），你也会在几百毫秒内看到 CLI 的第一个提示，并且模型的 tool 列表会在每个服务器完成发现握手后的大约一帧（~16 毫秒）内更新。

- **交互模式**：UI 立即出现；右下角的 MCP 状态指示器在发现过程中显示 `N/M MCP servers ready`。在 MCP 完成之前发送 prompt 仅意味着模型看到的是*当时*已就绪的工具；随着服务器上线，后续的 prompt 会看到更多工具。
- **非交互模式**（`--prompt`、stream-json、ACP）：CLI 仍然会等待 MCP 发现稳定后再发送第一个 prompt，因此脚本化/管道调用会看到与旧版同步行为产生的相同完整工具集。

### 每个服务器的 `discoveryTimeoutMs`

每个 MCP 服务器都有一个仅用于发现的超时时间，它限制了初始握手（`connect` + `tools/list` + `prompts/list` + `resources/list`）允许花费的最长时间。默认值：

- **stdio 服务器**：30 秒
- **远程 HTTP / SSE 服务器**：5 秒（网络风险较高）

必要时可针对每个服务器进行覆盖：

```jsonc
{
  "mcpServers": {
    "slow-stdio": {
      "command": "node",
      "args": ["./slow-server.js"],
      "discoveryTimeoutMs": 60000,
    },
    "flaky-remote": {
      "httpUrl": "https://example.com/mcp",
      "discoveryTimeoutMs": 10000,
    },
  },
}
```

现有的 `timeout` 字段是 **tool-call** 超时（用于每个 `tools/call` 请求，默认 10 分钟），不受 `discoveryTimeoutMs` 影响——长时间运行的工具调用不是启动问题。

### 自动协议协商

Stdio 和 HTTP（`httpUrl`）服务器默认使用旧版初始化流程。要连接到仅支持 2026-07-28 协议的服务器，或通过该协议接收其工具变更，请启用自动协议协商：

```jsonc
{
  "mcpServers": {
    "modern-server": {
      "command": "node",
      "args": ["./server.js"],
      "versionNegotiation": "auto",
    },
  },
}
```

对于 stdio 服务器，自动协商会在启动会话进程之前运行一个短期存在的已配置服务器副本，最多可占用五秒的发现预算。对于具有非幂等启动副作用、单所有者锁或 PID 文件、或初始化握手缓慢的 stdio 服务器，请保留默认的旧版策略。

对于 HTTP 服务器，Qwen Code 首先询问服务器使用哪种协议。如果服务器返回错误页面、中断请求或响应时间超过发现预算的一半（默认 2.5 秒，上限五秒），Qwen Code 会回退到旧版握手。如果在 2026-07-28 探测期间 SDK 拒绝混合版本列表（`-32022`），重试需要双方都支持的旧版本。HTTP 401 和 403 不会触发回退。SSE（`url`）使用旧版握手。如果同时设置了 `httpUrl` 和 `url`，Qwen Code 会使用 `httpUrl` 并可以进行协商。

在 2026-07-28 连接上，Qwen Code 会在变更流结束时尝试重新打开。如果服务器明确拒绝，Qwen Code 会记录警告并保持服务器连接。在重新打开流时连续三次传输失败后，Qwen Code 会将服务器标记为已断开连接。

### 当服务器更改其工具时

服务器可以在运行过程中添加或移除工具，例如在你通过其某个工具完成登录后。当它发送 `notifications/tools/list_changed` 时，Qwen Code 会重新列出其工具并无需重新连接即可更新；服务器的 `trust` 和工具过滤器的应用方式与启动时相同。模型可以在同一轮次中通过工具搜索找到新工具，在交互 UI 中，下一个 prompt 也会告知模型哪些 MCP 工具被添加或移除了。如果重新列出工具失败，之前的工具将保持不变。

### 回退渐进式 MCP

如果你需要旧的同步行为（CLI 在显示任何 UI 之前等待每个 MCP 服务器），请在你的环境中设置 `QWEN_CODE_LEGACY_MCP_BLOCKING=1`。这至少会作为一个逃生舱保留一个版本。

## 安全与控制

### 信任（跳过确认）

- **服务器信任**（`trust: true`）：在受信任的工作区中仅绕过该服务器的确认提示（请谨慎使用）。在 [Auto Mode](./auto-mode.md) 中，其调用仍会经过分类器，因为该信任也涵盖服务器后续添加的工具。

### 连接断开重放

仅当服务器设置了 `trust: true`、工作区受信任，且工具显式声明了 `idempotentHint: true` 或一致的只读注解时，Qwen Code 才会重新连接并重放当前的 MCP 工具调用。只读注解与 `destructiveHint: true` 或 `idempotentHint: false` 冲突，不会被重放。

缺少注解、注解冲突、服务器不受信任或工作区不受信任的调用在连接失败后不会被重放。Qwen Code 会报告结果可能未知，因为服务器可能在响应丢失之前已完成操作。请在重试前验证结果。这种保守行为可能与早期版本不同，早期版本会透明地重试未注解的工具。

注解是服务器提供的行为提示，而非权限或授权边界。仅为你控制且已验证其注解的服务器配置 `trust: true`。

### OAuth 身份验证

Qwen Code 支持 MCP 服务器的 OAuth 2.0 身份验证。这在访问需要身份验证的远程服务器时非常有用。

#### 基本用法

当你添加带有 OAuth 凭据的 MCP 服务器时，Qwen Code 将自动处理身份验证流程：

```bash
qwen mcp add --transport sse oauth-server https://api.example.com/sse/ \
  --oauth-client-id your-client-id \
  --oauth-redirect-uri https://your-server.com/oauth/callback \
  --oauth-authorization-url https://provider.example.com/authorize \
  --oauth-token-url https://provider.example.com/token
```

#### 重要提示：Redirect URI 配置

OAuth 流程需要一个 redirect URI，授权提供者会将身份验证代码发送到该 URI。

- **本地开发**：默认情况下，Qwen Code 使用 `http://localhost:7777/oauth/callback`。这在本地机器上使用本地浏览器运行 Qwen Code 时有效。

- **远程/云端部署**：在远程服务器、云端 IDE 或 Web 终端上运行 Qwen Code 时，默认的 `localhost` 重定向**不起作用**。配置 `--oauth-redirect-uri` 为以 `/oauth/callback` 结尾的公开 URL，然后将该路径反向代理到运行 Qwen Code 的机器上的 `http://127.0.0.1:7777/oauth/callback`。Qwen Code 不终止 TLS；代理必须完成此操作。

远程服务器示例：

```bash
qwen mcp add --transport sse remote-server https://api.example.com/sse/ \
  --oauth-redirect-uri https://your-remote-server.example.com/oauth/callback
```

例如，反向代理可以仅将此回调路径转发到本地监听器：

```nginx
location = /oauth/callback {
  proxy_pass http://127.0.0.1:7777;
}
```

#### 通过 settings.json 手动配置

你也可以通过直接编辑 `settings.json` 来配置 OAuth：

```json
{
  "mcpServers": {
    "oauthServer": {
      "url": "https://api.example.com/sse/",
      "oauth": {
        "enabled": true,
        "clientId": "your-client-id",
        "clientSecret": "your-client-secret",
        "authorizationUrl": "https://provider.example.com/authorize",
        "tokenUrl": "https://provider.example.com/token",
        "redirectUri": "https://your-server.com/oauth/callback",
        "scopes": ["read", "write"]
      }
    }
  }
}
```

OAuth 配置属性：

| 属性           | 描述                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `enabled`          | 为此服务器启用 OAuth（布尔值）                                                                                |
| `clientId`         | OAuth 客户端标识符（字符串，动态注册时可选）                                                  |
| `clientSecret`     | OAuth 客户端密钥（字符串，公共客户端可选）                                                             |
| `authorizationUrl` | OAuth 授权端点（字符串，如果省略则自动发现）                                                     |
| `tokenUrl`         | OAuth 令牌端点（字符串，如果省略则自动发现）                                                             |
| `scopes`           | 必需的 OAuth 作用域（字符串数组）                                                                              |
| `redirectUri`      | 自定义 redirect URI（字符串）。**对远程部署至关重要**。默认为 `http://localhost:7777/oauth/callback` |
| `tokenParamName`   | SSE URL 中令牌的查询参数名称（字符串）                                                                  |
| `audiences`        | 令牌有效的受众（字符串数组）                                                                   |

#### 令牌管理

OAuth 令牌会自动：

- **存储**在 `~/.qwen/mcp-oauth-tokens.json`（明文，权限 0600）中（默认情况下）。如果设置了 `QWEN_CODE_FORCE_ENCRYPTED_FILE_STORAGE=true`，Qwen Code 会在可用的情况下使用钥匙串支持的存储，或者使用 AES-256-GCM 加密的 `~/.qwen/mcp-oauth-tokens-v2.json`。
- **刷新**：过期时（如果有 refresh token 可用）
- **验证**：在每次连接尝试之前

> [!WARNING]
> 默认情况下，OAuth 令牌以未加密形式存储在磁盘上。在共享或多用户机器上，请设置 `QWEN_CODE_FORCE_ENCRYPTED_FILE_STORAGE=true` 以保护凭据。

使用 Qwen Code 中的 `/mcp` 对话框检查 MCP 服务器并交互式管理身份验证。

### 工具过滤（允许/拒绝每个服务器的工具）

使用 `includeTools` / `excludeTools` 限制服务器暴露的工具（从 Qwen Code 的角度来看）。

示例：仅包含几个工具：

```json
{
  "mcpServers": {
    "filteredServer": {
      "command": "python",
      "args": ["-m", "my_mcp_server"],
      "includeTools": ["safe_tool", "file_reader", "data_processor"],
      "timeout": 30000
    }
  }
}
```

### 全局允许/拒绝列表

你的 `settings.json` 中的 `mcp` 对象定义了所有 MCP 服务器的全局规则：

- `mcp.allowed`：MCP 服务器名称的允许列表（`mcpServers` 中的键）
- `mcp.excluded`：MCP 服务器名称的拒绝列表

这两个列表都支持 glob 模式：`*` 匹配任意字符序列，`?` 匹配单个字符（例如，`"*puppeteer*"` 匹配名称中包含 `puppeteer` 的每个服务器）。没有 glob 字符的条目会进行精确匹配。当服务器同时匹配两个列表时，`mcp.excluded` 优先。

在 safe 和 bare 模式之外，内置的第一方 `channel_loop` 运行时服务器不受 `mcp.excluded` glob 通配符的限制。将确切的 `"channel_loop"` 条目添加到 `mcp.excluded` 以禁用它。Safe 和 bare 模式会跳过 settings 中的 `mcp.excluded`。在这些模式下使用 `--disable-mcp-server channel_loop`。`mcp.allowed` 列表仍然正常过滤已配置的服务器。

示例：

```json
{
  "mcp": {
    "allowed": ["my-trusted-server", "*-internal"],
    "excluded": ["experimental-server"]
  }
}
```

## 故障排除

- **服务器在 `qwen mcp list` 中显示“Disconnected”**：验证 URL 或命令。独立探测有固定的 10 秒连接截止时间，不受 `timeout` 或 `discoveryTimeoutMs` 影响。如果服务器启动时间更长，请预安装其依赖项或在运行中的会话中使用 `/mcp` 检查其状态。如果会话发现也超时，请增加[`discoveryTimeoutMs`](#per-server-discoverytimeoutms)。
- **Stdio 服务器无法启动**：使用绝对 `command` 路径，并仔细检查 `cwd`/`env`。
- **JSON 中的环境变量无法解析**：确保它们存在于 Qwen Code 运行的环境中（shell 与 GUI 应用程序环境可能不同）。

## 参考

### `settings.json` 结构

#### 服务器特定配置（`mcpServers`）

将 `mcpServers` 对象添加到你的 `settings.json` 文件中：

```json
// ... 文件包含其他配置对象
{
  "mcpServers": {
    "serverName": {
      "command": "path/to/server",
      "args": ["--arg1", "value1"],
      "env": {
        "API_KEY": "$MY_API_TOKEN"
      },
      "cwd": "./server-directory",
      "timeout": 30000,
      "trust": false
    }
  }
}
```

配置属性：

必需（以下之一）：

| 属性  | 描述                                            |
| --------- | ------------------------------------------------------ |
| `command` | Stdio 传输的可执行文件路径             |
| `url`     | SSE 端点 URL（例如，`"http://localhost:8080/sse"`） |
| `httpUrl` | HTTP 流式端点 URL                            |

可选：

| 属性               | 类型/默认值                 | 描述                                                                                                                                                                                                                                                       |
| ---------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `args`                 | array                        | Stdio 传输的命令行参数                                                                                                                                                                                                                        |
| `headers`              | object                       | 使用 `url` 或 `httpUrl` 时的自定义 HTTP 标头                                                                                                                                                                                                                 |
| `env`                  | object                       | 服务器进程的环境变量。值可以使用 `$VAR_NAME` 或 `${VAR_NAME}` 语法引用环境变量                                                                                                                                |
| `cwd`                  | string                       | Stdio 传输的工作目录                                                                                                                                                                                                                             |
| `timeout`              | number<br>(default: 600,000) | 请求超时时间（毫秒）（默认值：600,000 毫秒 = 10 分钟）                                                                                                                                                                                                 |
| `versionNegotiation`   | `"auto" \| "legacy"`<br>(default: `"legacy"`) | `"auto"` 在连接前会对一次性的 stdio 进程或 Streamable HTTP 服务器（`httpUrl`）进行探测。SSE（`url`）使用旧版握手。`httpUrl` 优先于 `url`。默认值 `"legacy"` 跳过协商。 |
| `trust`                | boolean<br>(default: false)  | 当为 `true` 时，在受信任的工作区中绕过该服务器的工具调用确认（默认值：`false`）                                                                                                                                                           |
| `includeTools`         | array                        | 从此 MCP 服务器包含的工具名称列表。指定后，仅此处的工具将从该服务器可用（白名单行为）。如果未指定，默认启用服务器的所有工具。                                       |
| `excludeTools`         | array                        | 从此 MCP 服务器排除的工具名称列表。此处列出的工具将对模型不可用，即使它们由服务器暴露。<br>注意：`excludeTools` 优先于 `includeTools` - 如果工具同时存在于两个列表中，它将被排除。 |
| `targetAudience`       | string                       | 在你尝试访问的受 IAP 保护的应用程序上允许列表的 OAuth Client ID。与 `authProviderType: 'service_account_impersonation'` 一起使用。                                                                                                         |
| `targetServiceAccount` | string                       | 要模拟的 Google Cloud Service Account 的电子邮件地址。与 `authProviderType: 'service_account_impersonation'` 一起使用。                                                                                                                              |

### MCP App 资源限制

MCP App 返回的打包 HTML 可能超过默认的 1 MiB，或加载时间超过默认的 10 秒。仅在 `settings.json` 中为需要更多空间的服务器进行配置：

```json
{
  "mcpServers": {
    "amplitude": {
      "httpUrl": "https://mcp.amplitude.com/mcp",
      "appResourceMaxBytes": 4194304,
      "appResourceTimeoutMs": 120000
    }
  }
}
```

Amplitude 仍然需要 OAuth 身份验证。这些设置不会启用额外的 App bridge 功能，也不保证每个 App 都兼容。

- `appResourceMaxBytes`：UTF-8 字节数表示的最大解码 HTML 大小。默认为 1,048,576（1 MiB）；限制在 1–4,194,304 字节（4 MiB）之间。
- `appResourceTimeoutMs`：资源读取截止时间，显式设置时独立于工具执行；限制在 100–120,000 毫秒之间。未覆盖时，截止时间仍为通用 `timeout` 和 10,000 毫秒中的较小值。
- 有限值会向下取整并限制范围。非数字或非有限值会回退到默认值。在任何配置的限制下，取消仍然有效。

限制失败会保留成功的工具结果，并显示带有适用配置键的警告。较大的 HTML 仍保留在模型上下文之外，同时增加保留的转录和重放大小。大小检查发生在 SDK 读取响应**之后**；它不会限制网络传输或峰值内存。这两个限制设置不会改变沙箱或 CSP。

App HTML 仅在守护进程支持的 WebShell 会话和录制转录的重放中挂载。终端和无头会话会渲染回退文本，因此在这些会话中，这些键仅改变警告文本、获取成本和延迟，以及保留的转录大小。

在声明服务器的同一来源中设置这些键。配置来源按优先级替换整个服务器对象，而不是合并字段，因此在另一个文件中添加的同名条目会覆盖原始服务器，而不是调整其限制。

<a id="qwen-mcp-cli"></a>

### 使用 `qwen mcp` 管理 MCP 服务器

你始终可以通过手动编辑 `settings.json` 来配置 MCP 服务器，但 CLI 通常更快。

#### 添加服务器（`qwen mcp add`）

```bash
qwen mcp add [options] <name> <commandOrUrl> [args...]
```

| 参数/选项             | 描述                                                         | 默认值                                | 示例                                                            |
| --------------------------- | ------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------ |
| `<name>`                    | 服务器的唯一名称。                                       | —                                      | `example-server`                                                   |
| `<commandOrUrl>`            | 要执行的命令（对于 `stdio`）或 URL（对于 `http`/`sse`）。 | —                                      | `/usr/bin/python` 或 `http://localhost:8`                          |
| `[args...]`                 | `stdio` 命令的可选参数。                           | —                                      | `--port 5000`                                                      |
| `-s`, `--scope`             | 配置作用域（user 或 project）。                              | `user`                                 | `-s user`                                                          |
| `-t`, `--transport`         | 传输类型（`stdio`、`sse`、`http`）。                            | `stdio`                                | `-t sse`                                                           |
| `-e`, `--env`               | 设置环境变量。                                          | —                                      | `-e KEY=value`                                                     |
| `-H`, `--header`            | 为 SSE 和 HTTP 传输设置 HTTP 标头。                       | —                                      | `-H "X-Api-Key: abc123"`                                           |
| `--timeout`                 | 设置连接超时时间（毫秒）。                             | —                                      | `--timeout 30000`                                                  |
| `--trust`                   | 信任服务器；在受信任的工作区中跳过确认。         | — (`false`)                            | `--trust`                                                          |
| `--description`             | 设置服务器的描述。                                 | —                                      | `--description "Local tools"`                                      |
| `--include-tools`           | 要包含的工具的逗号分隔列表。                         | all tools included                     | `--include-tools mytool,othertool`                                 |
| `--exclude-tools`           | 要排除的工具的逗号分隔列表。                         | none                                   | `--exclude-tools mytool`                                           |
| `--oauth-client-id`         | 用于 MCP 服务器身份验证的 OAuth client ID。                      | —                                      | `--oauth-client-id your-client-id`                                 |
| `--oauth-client-secret`     | 用于 MCP 服务器身份验证的 OAuth client secret。                  | —                                      | `--oauth-client-secret your-client-secret`                         |
| `--oauth-redirect-uri`      | 用于身份验证回调的 OAuth redirect URI。                     | `http://localhost:7777/oauth/callback` | `--oauth-redirect-uri https://your-server.com/oauth/callback`      |
| `--oauth-authorization-url` | OAuth authorization URL。                                            | —                                      | `--oauth-authorization-url https://provider.example.com/authorize` |
| `--oauth-token-url`         | OAuth token URL。                                                    | —                                      | `--oauth-token-url https://provider.example.com/token`             |
| `--oauth-scopes`            | OAuth scopes（逗号分隔）。                                     | —                                      | `--oauth-scopes scope1,scope2`                                     |
> `--oauth-*` 参数仅适用于 `--transport sse` 和 `--transport http`。将其与 `--transport stdio` 组合使用将被拒绝。

#### 移除服务器 (`qwen mcp remove`)

```bash
qwen mcp remove <name>
```
# Qwen Live（实时语音）

Qwen Live 是 Web Shell 中的一项实验性实时语音对话功能。你说话，Realtime（语音到语音）模型（例如 `qwen3.5-omni-plus-realtime`）会语音回复——无需按键说话，无需打字。当请求需要工具或更深入的工作时，Realtime 模型会将任务交给 Qwen Code 代理，代理的进度会流式传回到仍然活跃的通话中。你可以继续说话来引导或中断工作。

Qwen Live 不是听写：Realtime 模型掌控对话，并决定何时进行后端执行。如需语音转文字的提示输入，请参见[语音输入](./voice-input.md)。

## 前提条件

- 启用了 Web Shell 的守护进程（`qwen serve` 不带 `--no-web`），且启用了 ACP HTTP 接口（默认开启；`QWEN_SERVE_ACP_HTTP=0` 或 `hosted-harness` 配置文件会禁用它）。
- 通过 `https` 或 `localhost` 打开 Web Shell——浏览器标签页充当麦克风和扬声器，而浏览器仅在[安全上下文](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)中授予麦克风访问权限。对于局域网或远程访问，请配置 [TLS](../qwen-serve-security.md#https--tls)。
- DashScope Realtime API 密钥，或已配置的 [`realtimeOnly` 模型路由](../configuration/model-providers.md#live-voice-routes)，其 `envKey` 提供该密钥。
- 受信任的主工作区。

浏览器端点适用于所有平台。原生 macOS [Qwen Live Host](#native-macos-host-optional) 应用是可选的附加功能。

## 设置

打开 Web Shell 侧边栏中的 **Live** 部分。其设置页面显示 **Qwen Live** 卡片（标记为实验性）：

1. 开启 **启用 Qwen Live**。
2. **Realtime 端点** — 你的密钥所在区域或专用域名的 OpenAI 兼容基础 URL，例如 `https://dashscope-intl.aliyuncs.com/compatible-mode/v1`。留空时，Live 使用北京（`https://dashscope.aliyuncs.com/compatible-mode/v1`）；来自其他区域的密钥会被拒绝并返回 `401`。当选择 `realtimeOnly` 路由作为 Realtime 模型时，此字段改为跟随路由的 `baseUrl`。
3. **DashScope Realtime API 密钥** — 粘贴一个密钥，或者在步骤 4 中选择已配置的 `realtimeOnly` 路由作为 **Realtime 模型** 来跳过此字段；此时路由同时提供端点（派生自其 `baseUrl`）和密钥（读取自其 `envKey`），该行会显示密钥来自所选模型。此处粘贴的密钥以明文保存在你的用户设置文件中。若要避免密钥出现在设置中，请在守护进程的环境中导出该变量，并选择一个 `realtimeOnly` 路由（其 `envKey` 指向该变量）作为 Realtime 模型：路由优先读取守护进程环境，然后回退到 `settings.json` 的明文 `env` 块，因此该块中留下的密钥仍会存储在设置中。
4. **Realtime 模型** — 选择一个已配置的 `realtimeOnly` 路由，或选择 **其他模型 id…** 输入任意 Realtime 模型 id。默认为 `qwen3.5-omni-plus-realtime`。
5. **语音** — 所选模型的输出语音名称（默认 `Tina`）。Live 开启时会向提供方校验该值。
6. **保存**。模型和语音的更改在下次调用时生效。

基于路由的配置只能在用户级或系统级设置中声明——项目的 `.qwen/settings.json` 无法添加或重定向 Live 路由。参见 [Live Voice 路由](../configuration/model-providers.md#live-voice-routes) 了解 `modelProviders` 结构和 `experimental.liveVoice.*` 键。

## 开始通话

点击编辑器工具栏中的 Live 按钮，选择 **在此浏览器中对话**，然后允许麦克风访问。通话面板显示：

- 连接状态 — _Listening_、_Thinking_、_Speaking_；
- 麦克风电平表，以及麦克风和扬声器的静音控件；
- 用于显示对话文本的 **字幕** 开关。

使用耳机效果最佳：可避免回复被麦克风拾取。

### 共享屏幕

在通话面板中使用 **共享屏幕** 将屏幕或窗口流式传输给模型，然后询问其显示的内容。Qwen 也可以在通话中请求查看你的屏幕（"Qwen 请求查看你的屏幕"）——共享一个窗口让它查看。屏幕共享期间请保持页面和通话处于打开状态。

### 任务交接

独立的问题由 Realtime 模型直接回答。当你请求需要执行的操作时——读取文件、运行命令、编辑代码——Live 会将任务作为持久 Live 会话中的普通轮次交给代理，使用常规的工具界面和权限提示。在 Web Shell 中照常回答权限请求；代理工作时语音对话保持活跃，新的语音可以引导或中断同一轮次。

### 同一时间只能有一个麦克风

只有一个端点可以持有 Live 通话。如果另一个 Web Shell 标签页已连接，面板会提供 **在此标签页中接管**。原生 Host 始终优先于浏览器标签页，浏览器标签页无法取代原生 Host。

## 原生 macOS Host（可选） [#native-macos-host-optional]

默认情况下，Live 完全在浏览器中运行。在 macOS 上，你可以选择启用原生 **Qwen Live Host** 应用，它会添加系统级全局快捷键（默认 `Command+E`）和 Appshot 屏幕捕获：

1. 使用 `QWEN_SERVE_LIVE_NATIVE_HOST=1` 启动守护进程。
2. 在 Live 部分启用 Qwen Live；卡片会下载、验证并安装签名的 Host 应用。
3. 授予其请求的 macOS 权限：麦克风、辅助功能和屏幕录制。在所有权限就绪之前，Live 保持不可用。

未设置该环境变量时，已安装的 Host 应用无法连接。部署详情请参见守护进程指南中的 [Qwen Live（实验性）](../qwen-serve.md#qwen-live-experimental)。

## 故障排除

- **启动时出现 `401`** — API 密钥所属区域与端点不匹配；请将端点设置为你的密钥所在区域或专用域名。
- **"Live Voice is turned off, or this workspace is not trusted"** — 在 Live 部分启用 Qwen Live，并使用受信任的主工作区。
- **无法打开麦克风** — 检查浏览器的站点权限和操作系统麦克风权限；使用 `https` 或 `localhost`。
- **没有 Live 按钮** — 守护进程必须提供 Web Shell（不带 `--no-web`），且启用 ACP HTTP 接口（`QWEN_SERVE_ACP_HTTP=0` 和 `hosted-harness` 配置文件会禁用它），并通告 Live 支持；较旧的守护进程可能缺少浏览器端点。

## 相关

- [语音输入](./voice-input.md) — 语音转文字听写。
- [模型提供方 — Live Voice 路由](../configuration/model-providers.md#live-voice-routes)
- [守护进程模式 — Qwen Live](../qwen-serve.md#qwen-live-experimental)

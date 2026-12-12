# 语音输入

Qwen Code 可以将你的语音转录为提示文本。在 Web Shell 中，输入框中的麦克风按钮会录制你的语音，通过 ASR 模型进行转录，并将转录文本插入输入框供你审阅后再发送。交互式终端也支持使用 `Space` 键进行听写（参见[键盘快捷键](../reference/keyboard-shortcuts.md)），但有一个区别：终端点按模式会在录音停止时自动提交提示（参见[听写提示](#dictate-a-prompt)）。

语音输入是听写功能，而非对话：它为当前提示生成文本。如需与 agent 进行实时语音对话，请参见 [Qwen Live](./qwen-live.md)。

## 前提条件

- 已启用 Web Shell 的守护进程（`qwen serve`，不加 `--no-web`）。
- 在 [`voiceModel`](../configuration/settings.md#voicemodel) 中选择了转录模型。
  按传输方式支持的 ASR 模型 id：
  - `qwen3-asr-flash`（含可选的带日期快照）— 通过 OpenAI 兼容的 Chat Completions 端点（如 DashScope）进行批量转录。
  - `qwen3-asr-flash-realtime`、`fun-asr-*realtime` 系列和 `paraformer-realtime-*` 系列（例如 `fun-asr-realtime`、`paraformer-realtime-v2`）— 通过 DashScope 风格的 WebSocket 进行流式转录，WebSocket 地址由路由的 `baseUrl` 派生（`/api-ws/v1/realtime` 或 `/api-ws/v1/inference`）。端点必须提供这些 WebSocket 路径；通用 OpenAI 兼容 HTTP 网关无法提供。音频以 16 kHz 采样率捕获，因此仅支持 8 kHz 的模型（如 `fun-asr-flash-8k-realtime`）无法匹配捕获速率。
- 已通过 `general.voice.enabled: true` 启用语音听写。
- [安全上下文](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)：通过 `localhost` / `127.0.0.1` 或 HTTPS 打开 Web Shell。浏览器会阻止通过 LAN IP 的纯 HTTP 访问麦克风 — 参见 [HTTPS / TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access)。
- 浏览器中已为该站点授予麦克风权限（以及操作系统隐私设置中已为该浏览器授予麦克风权限）。

上述守护进程、安全上下文和浏览器权限要求适用于 Web Shell。交互式终端在本地运行听写功能，无需守护进程，但仍需要选择语音模型并启用 `general.voice.enabled`。

## 设置

### 1. 添加并选择语音模型

如果你还没有支持语音的路由，请通过 **Settings → Models → + Add Model → Custom Provider** 添加一个，将 **Model purpose** 设为 **Voice transcription**（Model purpose 字段仅存在于 Custom Provider 预设中）：输入提供商的 OpenAI 兼容 base URL 和 API key，然后输入 ASR 模型 id。这会注册一个仅用于语音的路由，并保留你当前的对话模型；此操作**不会**选择转录模型。此处输入的 API key 以明文形式存储在设置 `env` 块中。

然后通过以下任一方式选择转录模型：

- 在输入框中输入 `/model --voice` 打开语音模型选择器，或输入 `/model --voice <model-id>` 直接设置。
- 设置中的 **Voice Model** 行会打开相同的选择器。
- 在 `settings.json` 中设置 `voiceModel`（参见[设置参考](../configuration/settings.md#voicemodel)）。

对于 DashScope，语音路由的 `baseUrl` 是 OpenAI 兼容根地址 `https://dashscope.aliyuncs.com/compatible-mode/v1`：批量模型在此调用 Chat Completions，流式模型从同一主机派生其 WebSocket。图像生成 API 根地址（`.../api/v1`，[图像生成](./image-generation.md)指南中介绍）**不是**语音 base URL，会导致两种传输方式都无法工作。

路由的 `baseUrl` 必须为 HTTPS。回环端点（`http://localhost`、`http://127.0.0.1`、`http://[::1]`）是允许的，受信任的托管 HTTP 或私有网络端点可以通过在 `security.allowedInsecureVoiceBaseUrls` 中列出其完整精确 URL 来豁免（仅从 user、system 或 system-defaults 作用域生效；参见[设置参考](../configuration/settings.md)）。元数据地址、链路本地地址和过渡范围地址，以及解析为回环地址的主机名，即使被列出也仍然被阻止。

### 2. 启用听写

在用户或工作区 `settings.json` 中将 `general.voice.enabled` 设为 `true`：

```json
{
  "general": {
    "voice": {
      "enabled": true,
      "mode": "hold"
    }
  }
}
```

终端的 [`/voice`](./commands.md) 命令管理相同的设置（`/voice hold`、`/voice tap`、`/voice off`、`/voice status`）。

启用后，麦克风按钮会出现在输入框工具栏中。在多工作区守护进程中，每个受信任的工作区解析自己的语音模型和设置；不受信任的次级工作区不提供语音输入。

## 听写提示 [#dictate-a-prompt]

- **按住模式**（默认）：按住麦克风按钮，说话，然后松开以停止。
- **点按模式**（`general.voice.mode: "tap"`）：点击一次开始录音，再次点击停止。

录音时，按钮显示实时波形和已用时间；使用流式 ASR 模型时，中间转录文本也会显示在旁边。停止后，最终转录文本会插入输入框 — 如需要可编辑，然后照常发送。如果未识别到任何内容，会显示"No speech detected"提示并提供重试选项；传输和权限错误会内联显示并提供重试操作。

在交互式终端中，按住模式同样只插入转录文本而不发送。点按模式行为不同：它会停止并**提交**提示 — 在第二次按下 `Space` 键时，或在音频后端支持静音检测时自动在持续静音后提交（原生录音器和 SoX 支持；`arecord` 回退不支持，因此在其中点按模式会持续录音直到你再次按下 `Space`）— 这样工具执行和权限提示可以立即开始。

## 调优转录

所有设置位于 `general.voice` 下（默认值参见[设置参考](../configuration/settings.md)）：

| 设置 | 效果 |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `general.voice.mode` | `"hold"`（按住说话）或 `"tap"`（点按开始，再次点按停止）。 |
| `general.voice.language` | 首选口语语言，例如 `"english"` 或 `"chinese"`。留空则自动检测。 |
| `general.voice.keytermsFile` | 关键术语文件路径（每行一个术语，`#` 注释），将领域术语添加到识别偏置列表。仅 user/system 作用域；内容会发送给 ASR 提供商。 |
| `general.voice.refineTranscript` | 在插入前使用快速模型清理转录文本（默认开启）。仅交互式终端；Web Shell 原样插入 ASR 转录文本。 |

每次 `qwen3-asr-*` 听写时，内置开发者词汇表（如 `Qwen`、`MCP`、`grep`、`TypeScript` 等术语）会发送给 ASR 提供商以偏置识别；你的关键术语文件在此基础上添加术语。文件默认为 `.qwen/voice-keyterms.txt`（如存在），仅在受信任的工作区中读取，且仅适用于 Qwen ASR 模型。`keytermsFile` 设置仅从 user/system 设置生效（工作区值会被忽略），文件内容会与内置列表一起发送给提供商。

在交互式终端中，转录文本优化会移除填充词并修正识别错误，同时保留语义。失败时会回退到原始转录文本，未配置快速模型时会跳过优化。Web Shell 不优化转录文本。

## 故障排除

- **没有麦克风按钮** — `general.voice.enabled` 未开启，或守护进程未广播语音功能（例如 ACP HTTP 表面已通过 `QWEN_SERVE_ACP_HTTP=0` 禁用）。
- **"Microphone needs a secure context"** — 通过 `localhost`/`127.0.0.1` 打开 Web Shell，或配置 [TLS](../qwen-serve.md#https--tls-for-mobile--cross-device-access)。
- **"Microphone blocked"** — 在站点（地址栏摄像头/锁图标）和操作系统隐私设置中的浏览器中允许使用麦克风。
- **"No voice model is configured for this workspace"** — 使用 `/model --voice` 或设置选择器选择模型。
- **"must use an https baseUrl" / "must not use a private-network baseUrl"** — 语音路由端点为明文 HTTP 或位于私有网络。使用 HTTPS 或回环地址，或将端点的完整精确 URL 添加到 `security.allowedInsecureVoiceBaseUrls`（仅限 user、system 或 system-defaults 作用域）。元数据地址、链路本地地址和过渡范围地址，以及解析为回环地址的主机名，即使被列出也仍然被阻止。
- **"Streaming voice transcription requires native audio capture"**（终端）— 流式 ASR 模型需要原生录音器。安装/重新构建 `@qwen-code/audio-capture`，或将 `voiceModel` 切换为 `qwen3-asr-flash` 以使用批量转录。
- **远程部署** — 语音 WebSocket 在某些代理配置中需要显式 `--allow-origin` 条目；参见 [Daemon 模式](../qwen-serve.md)。

## 相关

- [Qwen Live](./qwen-live.md) — 实时语音对话。
- [Model Providers](../configuration/model-providers.md) — 提供商路由和凭据。
- [Settings reference](../configuration/settings.md) — `voiceModel` 和 `general.voice.*`。

# 图像生成

Qwen Code 内置了 `image_gen` 工具，可以根据文本提示使用配置的图像模型生成 PNG 图片。在对话中请求生成图片——例如「为我们的发布会画一张海报」——代理会调用该工具，将结果保存到工作区并展示给你。在 Web Shell 中，生成的图片会作为 artifact 显示在 Artifacts 面板中。

该工具需要选择一个图像模型；在 `--bare` 或 `--safe-mode` 会话中以及配置了 `tools.executionSandbox` 时不可用。

## 设置

### 1. 配置支持图像的路由

图像生成使用带有 `supportsImageGeneration: true`（或旧式 `imageOnly: true`）标记的 [`modelProviders`](../configuration/model-providers.md) 路由。路由必须声明一个明确的 HTTPS `baseUrl`（不含凭据、查询参数或片段），以及一个非空的 `envKey`；API 密钥从该环境变量中读取。支持 DashScope 兼容的图像端点和 MiniMax（`api.minimax.io` / `api.minimaxi.com`）。

工具会自动追加生成路径，因此 `baseUrl` 应填写 API 根地址：DashScope 使用 `https://dashscope.aliyuncs.com/api/v1`——`compatible-mode/v1` 聊天端点**不是**图像基础 URL，会返回 HTTP 404。MiniMax 使用 `https://api.minimax.io/v1`（或 `https://api.minimaxi.com/v1`）。

在 Web Shell 中最简单的方式是 **Settings → Models → + Add Model → Custom Provider**，将 **Model purpose** 设为 **Image generation**：输入端点和 API 密钥，再输入模型 id。Model purpose 字段仅存在于 Custom Provider 预设中；Alibaba/DashScope 预设不提供该字段，而 MiniMax 预设已直接附带图像路由。添加图像模型不会改变你当前的对话模型。

### 2. 选择图像模型

以下任一方式均可设置 [`imageModel`](../configuration/settings.md#imagemodel)：

- Settings 中的 **Image Model** 行会打开一个支持图像的路由选择器（包含 **Disabled** 选项）。
- 在终端中执行 `/model --image <model-id>`。
- 在 `settings.json` 中设置 `imageModel`。

Web Shell 编辑器未实现 `/model --image`；请在 Settings 选择器中进行操作。

一个路由可以同时承担两种角色：设置 `supportsImageGeneration: true` 且不设置 `imageOnly` 时，它既可以作为对话模型选择，也可以作为图像模型。`imageOnly: true` 将路由保留给图像生成，并将其从普通模型选择器中隐藏。完整配置结构请参见[图像生成路由](../configuration/model-providers.md#image-generation-routes)。

## 生成图像

使用自然语言提问；代理会编写提示词并调用 `image_gen`。该工具默认会请求许可，与其他执行工具相同。

你可以请求特定的宽高比——工具接受可选的 `width*height` 格式尺寸，例如 `1536*864`。总像素数必须在 `512*512` 到 `2048*2048` 之间。

每张生成的图片会：

- 保存到工作区内的 `.qwen/generated-images/<session>/<uuid>.png`；
- 注册为工作区 artifact（"Generated image"），可在 Web Shell 的 Artifacts 面板中查看；
- 在对话模型接受图像输入时反馈给该模型，以便代理检查自身输出并根据请求进行迭代。

## 故障排除

- **`image_gen` 未提供 / 代理无法生成图像** —— `imageModel` 必须恰好解析到一个支持图像的路由（`fastOnly` 或 `voiceOnly` 路由不符合条件），且该路由具有非空的 `envKey` 和纯 HTTPS 的 `baseUrl`——不含凭据、查询参数或片段。空或无法解析的选择器、零个或多个匹配路由、或任何缺失或无效的字段都会导致工具未注册，且不会显示错误信息。整工具拒绝规则（包括 `tools.disabled`）也会在注册前移除该工具。如果模型在会话开始时有效但之后失效，工具调用会失败并提示 "Image generation is not configured with a valid endpoint"。
- **"Image generation requires the … environment variable"** —— 路由的 `envKey` 未在守护进程环境中设置（也未在 `settings.json` 的 `env` 块中设置）。
- **"Image generation failed with HTTP 404"** —— 路由的 `baseUrl` 不是工具期望的 API 根地址。DashScope 应使用 `https://dashscope.aliyuncs.com/api/v1`，而非 `compatible-mode/v1` 聊天端点。
- **"Image generation returned an image URL that is not a safe public HTTPS URL"** —— 生成请求成功，但端点返回的下载 URL 被拒绝：必须是 HTTPS、不含凭据，且解析为公共地址（localhost 和私有网络主机被拒绝）。此检查是无条件的；自托管或 VPC 内部网关必须返回公共 HTTPS 图像 URL。
- **模型在选择器中缺失** —— 路由需要 `supportsImageGeneration: true`（或 `imageOnly: true`）；仅支持图像输入（`capabilities.vision`）不足以使路由符合条件。选择器还仅列出在可写设置作用域（用户级，或受信任时的工作区级）中认证类型/id/base-URL 组合唯一的路由，因此 System 作用域或重复的路由即使支持图像也不会出现。在终端中，`/model --image <model-id>` 会从注册表中解析唯一的路由（包括 System 作用域的）；重复的 id 同样会被拒绝——请不带参数运行 `/model --image` 并选择确切的端点。

## 相关

- [Model Providers — 图像生成路由](../configuration/model-providers.md#image-generation-routes)
- [Settings 参考 — imageModel](../configuration/settings.md#imagemodel)
- [Commands — /model](./commands.md)
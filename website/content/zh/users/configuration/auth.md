# 身份验证

Qwen Code 首次运行时的 `/auth` 菜单包含五个顶级选项。请选择符合您 CLI 使用方式的选项：

- [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli)：通过 **Qwen OAuth** 登录您的 Qwen 账户，以使用来自 [**chat.qwen.ai**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 的 **Plus 或 Pro 订阅**访问 **Qwen Code and Agent**。如果您尚未订阅，请访问 [**chat.qwen.ai**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 订阅 Plus 或 Pro，然后返回 Qwen Code 并选择 [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli)。
- **QwenCloud**：官方推荐设置。打开子菜单，可选择 **Token Plan**（带有每月 Credit 配额的订阅 · 专用端点，个人版和团队版）或 **Standard API Key**（按量付费）。随后需明确选择平台 — **China — 千问AI平台** 或 **International — QwenCloud** — 因此界面语言不会决定您的端点。这两种访问方式也无需额外设置即可启用内置的 [`web_search` tool](https://qwenlm.github.io/qwen-code-docs/en/developers/tools/web-search/)。
- **Alibaba ModelStudio**：打开子菜单，可选择 **Coding Plan**（面向个人开发者 · 包含每周配额）、**Token Plan**（面向团队和企业 · 基于用量的计费及专用端点）或 **Standard API Key**（使用现有的 ModelStudio API key 连接）。Token Plan 和 Standard API Key 也无需额外设置即可启用内置的 [`web_search` tool](https://qwenlm.github.io/qwen-code-docs/en/developers/tools/web-search/)。已保存的 ModelStudio 凭证、端点和模型保持不变且继续有效。
- **Third-party Providers**：选择内置的 provider 并使用 API key 进行连接（DeepSeek、Grok、MiniMax、Z.AI、Kimi、Idealab、ModelScope、OpenRouter、Requesty）。
- **Custom Provider**：手动连接本地服务器、代理或不支持的 provider —— 支持 OpenAI、Anthropic、Gemini 及其他兼容的 endpoint。

对于自定义的 OpenAI 兼容（Chat Completions 或 Responses）或 Anthropic
连接，CLI 会在你输入 base URL 和 API key 后获取可用的模型 ID。该认证请求在保存之前发生，超时时间为五秒。模型步骤支持搜索、用 Space 切换候选项，以及用 Tab 或方向键在手动输入、搜索和列表之间移动。Enter 确认你的选择；配置仅在最终审查后才保存。Esc 取消加载或返回上一步。重新进入该步骤会获取新的列表。

如果端点无法列出模型，则像以前一样手动输入 ID。Gemini 保留手动输入。发现功能不会添加后台轮询，也不会推断模型能力：使用高级配置来设置明确的限制或模态。自定义发现不会使用你的 API key 跟随重定向。

此工作流程在 Ink 和 OpenTUI 中均可用。要尝试本地 OpenTUI
构建，请使用 Bun 运行 bundle 并明确选择渲染器：

```bash
QWEN_TUI_RENDERER=opentui QWEN_TUI_RENDERER_STRICT=1 bun dist/cli.js
```

然后使用 `/auth` → **Custom Provider**。严格的渲染器选择会报告启动失败，而不是静默回退到 Ink。

## **选项 1：Qwen OAuth —** [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli)

Qwen OAuth 允许您使用 Qwen 账户登录，并利用来自 [**chat.qwen.ai**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 的 **Plus 或 Pro 订阅**访问 **Qwen Code and Agent**。在首次运行菜单或 `/auth` 对话框中，选择 [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 开始使用。

- **工作原理**：选择 [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli)，并按照浏览器登录流程授权 Qwen Code 使用您的 Qwen 账户。
- **要求**：拥有来自 [**chat.qwen.ai**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 的有效 **Plus 或 Pro 订阅**的 Qwen 账户以及互联网连接。
- **优势**：通过 Qwen 订阅访问 **Qwen Code and Agent**，无需手动配置 API key。
- **费用与配额**：使用情况受限于您的订阅计划。请访问 [**chat.qwen.ai**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 查看 Plus 和 Pro 计划详情。

### **交互式设置**

1. 如果您尚未订阅，请访问 [**chat.qwen.ai**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) 并订阅 **Plus 或 Pro**。如果您已有有效订阅，请继续下一步。
2. 在终端中启动 Qwen Code：

   ```bash
   qwen
   ```

3. 在首次运行菜单中，选择 [**Qwen Account with Subscription**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli)。如果 Qwen Code 已在运行，请输入 `/auth` 打开认证菜单并选择相同的选项。
4. 完成浏览器登录和授权流程，使用您在 [**chat.qwen.ai**](https://chat.qwen.ai/?memberPlan=qwen_code&entry=qwen_code&paywallScene=cli) **订阅时使用的同一个 Qwen 账户**。
5. 返回 Qwen Code 并开始使用您的订阅进行工作。

对于无法完成浏览器登录流程的非交互式环境（如 CI 或无人值守容器），请使用基于 API key 的身份验证方法。

## ☁️ 选项 2：QwenCloud

官方平台入口。当您的 API key 来自 千问AI平台 (中国) 或 QwenCloud (国际) 时选择此项。

- **工作原理**：选择一种访问方式，然后明确选择平台 — 界面语言不会决定您的端点。输入该平台颁发的 key，Qwen Code 将配置匹配的端点。
- **访问方式**：**Token Plan**（在专用端点上带有每月 Credit 配额的订阅；个人版和团队版）或 **Standard API Key**（按量付费）。此处 _不_ 提供 Coding Plan — 它是 Alibaba ModelStudio 的产品，请参阅选项 3。
- **要求**：从 Token Plan 控制台生成的 Token Plan key（前缀为 `sk-sp-`），或从平台 API key 页面获取的按量付费 key（前缀为 `sk-` 或 `sk-ws-`）。
- **优势**：两种访问方式均无需额外设置即可启用内置的 [`web_search` tool](../../developers/tools/web-search.md)。

| 平台                      | 访问方式         | 端点                                                          | API 密钥                                                                                 |
| ------------------------- | ---------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 中国 — 千问AI平台 | 标准 API 密钥 | `https://maas.qianwenaiapi.com/compatible-mode/v1` | [API 密钥](https://platform.qianwenai.com/docs/developer-guides/administration/api-keys) |
| 中国 — 千问AI平台 | Token Plan | `https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1` | [Token Plan](https://platform.qianwenai.com/docs/token-plan/overview) |
| 国际 — QwenCloud | 标准 API 密钥 | `https://maas.qwencloudapi.com/compatible-mode/v1` | [API 密钥](https://docs.qwencloud.com/developer-guides/administration/api-keys) |
| 国际 — QwenCloud | Token Plan | `https://token-plan.maas.qwencloudapi.com/compatible-mode/v1` | [Token Plan](https://docs.qwencloud.com/token-plan/overview) |

### 交互式配置

在终端中输入 `qwen` 以启动 Qwen Code，然后运行 `/auth` 命令，选择 **QwenCloud**，并从子菜单中选择 **Token Plan** 或 **标准 API 密钥**。选择平台（**中国 — 千问AI平台** 或 **国际 — QwenCloud**），然后输入您的 API 密钥。

Qwen Code 会在启动时使用您存储的密钥检查端点的模型列表；请参阅[内置提供商更新](#built-in-provider-updates)。

### 无头或脚本化配置

对于 CI、容器或脚本，请使用环境变量配置平台，而不是交互式 `/auth` 流程。

```bash
# Pay-as-you-go (Standard API Key), International
export QWENCLOUD_API_KEY="sk-your-api-key"
export OPENAI_BASE_URL="https://maas.qwencloudapi.com/compatible-mode/v1"
export OPENAI_MODEL="qwen3.8-max"
```

```bash
# Token Plan, China
export QWENCLOUD_TOKEN_PLAN_API_KEY="sk-sp-your-api-key"
export OPENAI_BASE_URL="https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1"
export OPENAI_MODEL="qwen3.8-max"
```

### 替代方案：通过 `settings.json` 配置

如果你希望跳过交互式 `/auth` 流程，请将以下内容添加到 `~/.qwen/settings.json` 中：

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "qwen3.8-max",
        "name": "qwen3.8-max (QwenCloud)",
        "baseUrl": "https://maas.qwencloudapi.com/compatible-mode/v1",
        "description": "qwen3.8-max from QwenCloud Standard API Key",
        "envKey": "QWENCLOUD_API_KEY"
      }
    ]
  },
  "env": {
    "QWENCLOUD_API_KEY": "sk-your-api-key"
  },
  "security": {
    "auth": {
      "selectedType": "openai"
    }
  },
  "model": {
    "name": "qwen3.8-max"
  }
}
```

> [!note]
>
> `capabilities` 是唯一一个从不根据模型名称推断的提供商标记，因此手动编写的条目无需推理声明即可解析。`/effort` 随后回退到内置的每模型表：被覆盖的模型（如 `qwen3.8-max`）仍会使用精心策划的 `low` / `medium` / `xhigh` 层级，而未被覆盖的模型则使用通用层级列表。如果你希望应用其声明的能力，请使用 `/auth` 安装该提供商。

与其他特定于提供商的密钥一样，`QWENCLOUD_API_KEY` 和 `QWENCLOUD_TOKEN_PLAN_API_KEY` 仅在 `settings.json` 提供商条目将其声明为 `envKey` 时生效；若仅通过环境变量选择 OpenAI 兼容身份验证，请导出 `OPENAI_API_KEY`。

> [!note]
>
> QwenCloud 和 Alibaba ModelStudio 是独立的条目，拥有独立的环境变量密钥和端点。选择 QwenCloud 不会重写或删除已保存的 ModelStudio 凭据、端点或模型选择。

## 💳 选项 3：Alibaba Cloud Coding Plan

如果你希望成本可预测，同时拥有丰富的模型选项和更高的使用配额，请使用此选项。

- **工作原理**：以固定月费订阅 Coding Plan，然后配置 Qwen Code 使用专属 endpoint 和你的订阅 API key。
- **要求**：根据你账号所在的区域，从 [Alibaba Cloud ModelStudio(Beijing)](https://bailian.console.aliyun.com/cn-beijing?tab=coding-plan#/efm/coding-plan-index) 或 [Alibaba Cloud ModelStudio(intl)](https://modelstudio.console.alibabacloud.com/?tab=coding-plan#/efm/coding-plan-index) 获取有效的 Coding Plan 订阅。
- **优势**：丰富的模型选项、更高的使用配额、可预测的月度成本，以及访问广泛的模型（Qwen、GLM、Kimi、Minimax 等）。
- **费用与配额**：查看阿里云 ModelStudio Coding Plan 文档 [Beijing](https://bailian.console.aliyun.com/cn-beijing/?tab=doc#/doc/?type=model&url=3005961) [intl](https://modelstudio.console.alibabacloud.com/?tab=doc#/doc/?type=model&url=2840914)。

Alibaba Cloud Coding Plan 在两个区域可用：

| 区域 | 控制台 URL |
| ---------------------------- | ---------------------------------------------------------------------------- |
| Aliyun ModelStudio (Beijing) | [bailian.console.aliyun.com](https://bailian.console.aliyun.com) |
| Alibaba Cloud (intl) | [bailian.console.alibabacloud.com](https://bailian.console.alibabacloud.com) |

### 交互式配置

在终端中输入 `qwen` 启动 Qwen Code，然后运行 `/auth` 命令，选择 **Alibaba ModelStudio**，并在子菜单中选择 **Coding Plan**。选择你的区域，然后输入你的 `sk-sp-xxxxxxxxx` key。

Qwen Code 会在启动时使用您存储的密钥检查端点的模型列表；请参阅[内置提供商更新](#built-in-provider-updates)。

身份验证完成后，使用 `/model` 命令在所有 Alibaba Cloud Coding Plan 支持的模型之间切换（包括 qwen3.5-plus、qwen3.6-plus、qwen3.7-plus、qwen3-coder-plus、qwen3-coder-next、qwen3-max-2026-01-23、glm-5、glm-4.7、kimi-k2.5 和 MiniMax-M2.5）。

### 无头或脚本化配置

对于 CI、容器或脚本，请使用环境变量或 `settings.json` 来配置 Coding Plan，而不是使用已移除的 `qwen auth coding-plan` 命令。

```bash
export BAILIAN_CODING_PLAN_API_KEY="sk-sp-xxxxxxxxx"
export OPENAI_BASE_URL="https://coding.dashscope.aliyuncs.com/v1"
export OPENAI_MODEL="qwen3-coder-plus"
```

中国（北京）endpoint 使用 `https://coding.dashscope.aliyuncs.com/v1`，国际 endpoint 使用 `https://coding-intl.dashscope.aliyuncs.com/v1`。

### 替代方案：通过 `settings.json` 配置

如果你希望跳过交互式 `/auth` 流程，请将以下内容添加到 `~/.qwen/settings.json` 中：

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "qwen3-coder-plus",
        "name": "qwen3-coder-plus (Coding Plan)",
        "baseUrl": "https://coding.dashscope.aliyuncs.com/v1",
        "description": "qwen3-coder-plus from Alibaba Cloud Coding Plan",
        "envKey": "BAILIAN_CODING_PLAN_API_KEY"
      }
    ]
  },
  "env": {
    "BAILIAN_CODING_PLAN_API_KEY": "sk-sp-xxxxxxxxx"
  },
  "security": {
    "auth": {
      "selectedType": "openai"
    }
  },
  "model": {
    "name": "qwen3-coder-plus"
  }
}
```

> [!note]
>
> Coding Plan 使用专属 endpoint（`https://coding.dashscope.aliyuncs.com/v1`），这与标准的 Dashscope endpoint 不同。请确保使用正确的 `baseUrl`。

## 🪙 选项 4：Alibaba Cloud Token Plan

如果你的团队或企业更倾向于在专属的 ModelStudio endpoint 上按量计费，请使用此选项。

- **工作原理**：在 Alibaba Cloud ModelStudio 中订阅 Token Plan，然后配置 Qwen Code 使用对应区域的 Token Plan endpoint 和你的 API key。你将按实际使用的 token 量计费，而不是固定月费。
- **要求**：根据你账号所在的区域，从 [Alibaba Cloud ModelStudio(Beijing)](https://bailian.console.aliyun.com/cn-beijing?tab=doc#/doc/?type=model&url=3028856) 或 [Alibaba Cloud ModelStudio(intl)](https://modelstudio.console.alibabacloud.com/ap-southeast-1?tab=doc#/doc/?type=model) 获取 Token Plan API key。
- **优势**：面向团队和企业的按量计费、专属的区域 endpoint、访问广泛的模型（Qwen、DeepSeek、GLM、Kimi、Minimax 等）。
- **费用与配额**：查看 Alibaba Cloud ModelStudio Token Plan 文档 [Beijing](https://bailian.console.aliyun.com/cn-beijing?tab=doc#/doc/?type=model&url=3028856) [intl](https://modelstudio.console.alibabacloud.com/ap-southeast-1?tab=doc#/doc/?type=model)。

Token Plan 在两个区域可用，每个区域都有其专属的 endpoint：

| 区域                      | 端点                                                                     | 控制台 URL                                                                                          |
| ------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| 中国（北京） | `https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1` | [bailian.console.aliyun.com](https://bailian.console.aliyun.com/cn-beijing) |
| 新加坡（国际） | `https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1` | [modelstudio.console.alibabacloud.com](https://modelstudio.console.alibabacloud.com/ap-southeast-1) |

### 交互式配置

在终端中输入 `qwen` 以启动 Qwen Code，然后运行 `/auth` 命令，选择 **Alibaba ModelStudio**，并从子菜单中选择 **Token Plan**。选择您的区域（**中国 (北京)** 或 **新加坡 (国际)**），然后输入您的 API 密钥。向导随后显示其最后一步（步骤 3/3 · 模型 ID），在此处您可以选择要配置的模型 ID：端点提供的模型会在此列出，并且仅当您明确选择它们时才会应用。与 Coding Plan 密钥（以 `sk-sp-` 开头）以及选项 2 中单独的 QwenCloud Token Plan 密钥（也以 `sk-sp-` 开头）不同，ModelStudio Token Plan API 密钥没有前缀要求。

身份验证完成后，使用 `/model` 命令浏览和切换为你的 Token Plan 配置的模型。模型阵容会随时间变化，因此这里有意不列出具体模型；来自 endpoint 的模型发现发生在上述 `/auth` 配置步骤中（endpoint 自己的列表会在此处提供，必须明确选择），然后 `/model` 会显示为你的计划配置的模型。

Qwen Code 还会在启动时使用您存储的 API 密钥检查端点的模型列表，如[内置提供商更新](#built-in-provider-updates)中所述。

### 无头或脚本化配置

对于 CI、容器或脚本，请使用环境变量或 `settings.json` 来配置 Token Plan，而不是交互式 `/auth` 流程。

```bash
export BAILIAN_TOKEN_PLAN_API_KEY="your-api-key"
export OPENAI_BASE_URL="https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"
export OPENAI_MODEL="qwen3.7-plus"
```

中国（北京）endpoint 使用 `https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`，国际（新加坡）endpoint 使用 `https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1`。将 `qwen3.7-plus` 替换为你的计划中包含的任何模型。

请注意，`BAILIAN_TOKEN_PLAN_API_KEY` 是 provider 特定的 key：一旦下一节中的 `settings.json` provider 条目存在，它就会生效，因为该条目将其声明为 `envKey`。要仅使用环境变量选择 OpenAI 兼容的身份验证，请改为导出 `OPENAI_API_KEY` —— provider 特定的 key 本身不会选择身份验证类型。

### 替代方案：通过 `settings.json` 配置

如果你希望跳过交互式 `/auth` 流程，请将以下内容添加到 `~/.qwen/settings.json` 中：

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "qwen3.7-plus",
        "name": "qwen3.7-plus (Token Plan)",
        "baseUrl": "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1",
        "description": "qwen3.7-plus from Alibaba Cloud Token Plan",
        "envKey": "BAILIAN_TOKEN_PLAN_API_KEY"
      }
    ]
  },
  "env": {
    "BAILIAN_TOKEN_PLAN_API_KEY": "your-api-key"
  },
  "security": {
    "auth": {
      "selectedType": "openai"
    }
  },
  "model": {
    "name": "qwen3.7-plus"
  }
}
```

> [!note]
>
> Token Plan 使用专属的区域 endpoint（`*.maas.aliyuncs.com`），这与标准的 DashScope endpoint 不同。请确保 `baseUrl` 与你订阅的区域匹配。

## 🚀 选项 5：API 密钥（灵活）

如果你希望连接到 OpenAI、Anthropic、Google、Azure OpenAI、OpenRouter、Requesty、ModelScope 等第三方 provider 或自托管 endpoint，请使用此选项。支持多种协议和 provider。

### 推荐：通过 `settings.json` 进行单文件配置

开始使用 API Key 身份验证的最简单方法是将所有配置放在单个 `~/.qwen/settings.json` 文件中。以下是一个完整且可直接使用的示例：

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "qwen3-coder-plus",
        "name": "qwen3-coder-plus",
        "baseUrl": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "description": "Qwen3-Coder via Dashscope",
        "envKey": "DASHSCOPE_API_KEY"
      }
    ]
  },
  "env": {
    "DASHSCOPE_API_KEY": "sk-xxxxxxxxxxxxx"
  },
  "security": {
    "auth": {
      "selectedType": "openai"
    }
  },
  "model": {
    "name": "qwen3-coder-plus"
  }
}
```

各字段的作用：

| 字段                         | 说明                                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `modelProviders` | 声明可用的模型及其连接方式。键（`openai`、`anthropic`、`gemini`）代表 API 协议。 |
| `env` | 将 API key 直接存储在 `settings.json` 中作为后备方案（优先级最低 —— shell `export` 和 `.env` 文件优先级更高）。 |
| `security.auth.selectedType` | 告诉 Qwen Code 在启动时使用哪种协议（例如 `openai`、`anthropic`、`gemini`）。如果没有此项，你需要交互式运行 `/auth`。 |
| `model.name` | Qwen Code 启动时激活的默认模型。必须与您 `modelProviders` 中的某个 `id` 值匹配。 |

保存文件后，直接运行 `qwen` 即可 —— 无需进行交互式 `/auth` 配置。

> [!tip]
>
> 以下部分将更详细地解释每个部分。如果上面的快速示例已经满足你的需求，可以直接跳到[安全注意事项](#security-notes)。

核心概念是 **Model Providers**（`modelProviders`）：Qwen Code 支持多种 API 协议，而不仅仅是 OpenAI。你可以通过编辑 `~/.qwen/settings.json` 来配置可用的 provider 和模型，然后在运行时使用 `/model` 命令在它们之间切换。

#### 支持的协议

| 协议          | `modelProviders` 密钥 | 环境变量                                                                                                                                          | 提供商                                                                                             |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| OpenAI 兼容 | `openai` | `OPENAI_API_KEY`、`OPENAI_BASE_URL`、`OPENAI_MODEL`（别名：`QWEN_MODEL`）；设置 `OPENAI_WIRE_API=responses` 以使用 OpenAI Responses API（对于 `api.openai.com`，`OPENAI_BASE_URL` 可省略） | OpenAI、Azure OpenAI、OpenRouter、Requesty、ModelScope、Alibaba Cloud、任何兼容 OpenAI 的 endpoint |
| Anthropic | `anthropic` | `ANTHROPIC_API_KEY`、`ANTHROPIC_BASE_URL`、`ANTHROPIC_MODEL` | Anthropic Claude |
| Google GenAI      | `gemini`             | `GEMINI_API_KEY`, `GEMINI_MODEL`                                                                                                                               | Google Gemini                                                                                         |
| Vertex AI | `vertex-ai` | `GOOGLE_API_KEY` + `GOOGLE_MODEL`（设置 `GOOGLE_GENAI_USE_VERTEXAI=true`）或 `GOOGLE_CLOUD_PROJECT` + `GOOGLE_MODEL`（无 key ADC）；使用 `gemini` 协议 | Google Vertex AI |

#### 步骤 1：在 `~/.qwen/settings.json` 中配置模型和 provider

定义每种协议下可用的模型。每个模型条目至少需要一个 `id`；`envKey`（保存 API 密钥的环境变量名）是可选但推荐的——如果省略，则回退到认证类型的默认环境变量键（例如 `openai` 对应 `OPENAI_API_KEY`）。

> [!important]
>
> 建议在用户级 `~/.qwen/settings.json` 中定义 `modelProviders`，以避免项目设置与用户设置之间的合并冲突。

编辑 `~/.qwen/settings.json`（如果不存在则创建）。你可以在单个文件中混合使用多种协议 —— 以下是一个多 provider 示例，仅展示 `modelProviders` 部分：

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "gpt-4o",
        "name": "GPT-4o",
        "envKey": "OPENAI_API_KEY",
        "baseUrl": "https://api.openai.com/v1"
      }
    ],
    "anthropic": [
      {
        "id": "claude-sonnet-4-20250514",
        "name": "Claude Sonnet 4",
        "envKey": "ANTHROPIC_API_KEY"
      }
    ],
    "gemini": [
      {
        "id": "gemini-2.5-pro",
        "name": "Gemini 2.5 Pro",
        "envKey": "GEMINI_API_KEY"
      }
    ]
  }
}
```

> [!tip]
>
> 别忘了在 `modelProviders` 旁边同时设置 `env`、`security.auth.selectedType` 和 `model.name` — 请参阅上面的 [完整示例](#recommended-one-file-setup-via-settingsjson) 作为参考。

**`ModelConfig` 字段（`modelProviders` 中的每个条目）：**

| 字段               | 是否必需 | 描述                                                                                                                                             |
| ------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id` | 是 | 发送给 API 的模型 ID（例如 `gpt-4o`、`claude-sonnet-4-20250514`） |
| `wireApi` | 否 | OpenAI 兼容的请求格式：`chat-completions` 或 `responses`。省略则继承 provider 协议。 |
| `name`             | 否       | `/model` 选择器中的显示名称（默认为 `id`）                                                                                                             |
| `envKey` | 否 | API key 的环境变量名（例如 `OPENAI_API_KEY`）；可选/推荐 —— 省略时默认为该身份验证类型的默认环境变量 |
| `baseUrl` | 否 | API endpoint 覆盖（适用于代理或自定义 endpoint） |
| `generationConfig` | 否 | 微调 `timeout`、`maxRetries`、`samplingParams` 等。 |

> [!note]
>
> 在 `settings.json` 中使用 `env` 字段时，凭据将以明文形式存储。为了更高的安全性，建议使用 `.env` 文件或 shell `export` — 请参阅 [步骤 2](#step-2-set-environment-variables)。

有关完整的 `modelProviders` schema 以及 `generationConfig`、`customHeaders` 和 `extra_body` 等高级选项，请参阅 [Model Providers Reference](./model-providers.md)。

#### 步骤 2：设置环境变量

Qwen Code 从环境变量（由模型配置中的 `envKey` 指定）读取 API key。有多种方式提供这些变量，以下按**优先级从高到低**列出：

**1. Shell 环境 / `export`（最高优先级）**

直接在 shell 配置文件（`~/.zshrc`、`~/.bashrc` 等）中设置，或在启动前内联设置：

```bash

# Alibaba Dashscope
export DASHSCOPE_API_KEY="sk-..."

# OpenAI / OpenAI-compatible
export OPENAI_API_KEY="sk-..."

# Anthropic
export ANTHROPIC_API_KEY="sk-ant-..."

# Google GenAI
export GEMINI_API_KEY="AIza..."
```

**2. `.env` 文件**

Qwen Code 会自动加载它找到的**第一个** `.env` 文件（变量**不会**在多个文件之间合并）。仅加载 `process.env` 中尚不存在的变量。

搜索顺序（从当前目录开始，向上查找至 `/`）：

1. `.qwen/.env`（推荐 —— 保持 Qwen Code 变量与其他工具隔离）
2. `.env`

如果未找到，则回退到你的**主目录**：

3. `~/.qwen/.env`
4. `~/.env`

> [!tip]
>
> 建议使用 `.qwen/.env` 而不是 `.env`，以避免与其他工具冲突。某些变量（如 `DEBUG` 和 `DEBUG_MODE`）被排除在项目级 `.env` 文件之外，以免干扰 Qwen Code 的行为。

**3. `settings.json` → `env` 字段（最低优先级）**

你也可以直接在 `~/.qwen/settings.json` 的 `env` 键下定义 API key。这些将作为**最低优先级的后备方案**加载 —— 仅在系统环境或 `.env` 文件未设置该变量时应用。

```json
{
  "env": {
    "DASHSCOPE_API_KEY": "sk-...",
    "OPENAI_API_KEY": "sk-...",
    "ANTHROPIC_API_KEY": "sk-ant-..."
  }
}
```

这就是上面[单文件配置示例](#recommended-one-file-setup-via-settingsjson)中使用的方法。将所有内容保存在一个地方很方便，但请注意 `settings.json` 可能会被共享或同步 —— 对于敏感密钥，建议使用 `.env` 文件。

**优先级总结：**

| 优先级    | 来源                         | 覆盖行为                                     |
| ----------- | ------------------------------ | -------------------------------------------- |
| 1（最高） | CLI 参数（`--openai-api-key`） | 始终生效 |
| 2 | 系统环境变量（`export`、内联） | 覆盖 `.env` 和 `settings.json` → `env` |
| 3 | `.env` 文件 | 仅在系统环境变量中未设置时生效 |
| 4（最低） | `settings.json` → `env` | 仅在系统环境变量或 `.env` 中未设置时生效 |

#### 步骤 3：使用 `/model` 切换模型

启动 Qwen Code 后，使用 `/model` 命令在所有已配置的模型之间切换。模型按协议分组：

```
/model
```

选择器将显示 `modelProviders` 配置中的所有模型，并按协议（例如 `openai`、`anthropic`、`gemini`）分组。你的选择会在各个会话之间持久化。

你也可以通过命令行参数直接切换模型，这在多个终端间工作时非常方便。

```bash
# In one terminal

qwen --model "qwen3-coder-plus"

# In another terminal

qwen --model "qwen3.5-plus"
```

## 内置提供商更新

安装了内置模型列表的提供商，当发布较新的预设时，可能会提供 **内置提供商更新**。

QwenCloud（Token Plan 和标准 API Key）以及 Alibaba ModelStudio（Coding Plan、Token Plan 和标准 API Key）也会在启动时检查 `/models`。此检查使用由 `/auth` 保存的特定于提供商的 API 密钥变量（例如 `BAILIAN_TOKEN_PLAN_API_KEY`），包括来自 `settings.env` 的值。仅通过 CLI 标志、`OPENAI_API_KEY` 或通用认证设置提供的密钥不会启用此检查；通用密钥不会转发到其他提供商的端点。

成功的发现会将更新限制为你的密钥所服务的内置模型，同时保留用户添加的模型。当服务集合在没有预设发布的情况下发生变化时（例如切换套餐后），它也可以提供更新。仅发现操作会保留选定的模型；一旦你切换离开，后续启动检查可能会提议将其移除。如果过滤后没有可安装的内置模型，则保留现有的提供商配置而不进行提示。当仅服务集合发生变化时，更新只会添加新近被服务的模型，因此你在 `/auth` 期间排除的模型不会被重新添加。如果没有发生任何变化，则记录检查但不进行提示。

如果发现不可用、失败或未匹配任何内置模型，预设更新将使用完整的内置列表；已经最新的安装保持不变。不支持发现的提供商继续使用内置列表。

**稍后** 会在询问同一版本或服务集合之前等待 24 小时；不同的更改仍可能触发提示。更新、跳过或静默记录较新的决定会清除之前的推迟。**跳过** 会保留你的配置，包括保留的模型：跳过的预设版本在新版本发布前不会再次提供，跳过的服务集合在其发生变化前不会再次提供。

## 已移除的 `qwen auth` CLI 命令

独立的 `qwen auth` CLI 命令已被移除。请使用以下替代方案：

| 以前的用例                       | 替代方案                                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| 交互式身份验证配置 | 运行 `qwen`，然后使用 `/auth` |
| Coding Plan 配置 | 使用 `/auth`，或设置 `BAILIAN_CODING_PLAN_API_KEY` 及 Coding Plan base URL |
| Token Plan 配置 | 使用 `/auth`，或设置 `BAILIAN_TOKEN_PLAN_API_KEY` 及对应区域的 Token Plan base URL |
| OpenRouter 配置 | 使用 `/auth`，或设置 `OPENROUTER_API_KEY` 和 `OPENAI_BASE_URL=https://openrouter.ai/api/v1` |
| Requesty 配置 | 使用 `/auth`，或设置 `REQUESTY_API_KEY` 和 `OPENAI_BASE_URL=https://router.requesty.ai/v1` |
| API key 或自定义 provider 配置 | 配置 `~/.qwen/settings.json`、`.env` 或 provider 特定的环境变量 |
| 检查当前身份验证 | 在 Qwen Code 中运行 `/doctor` |
| OAuth 浏览器流程 | 交互式运行 `qwen` 并使用 `/auth`；OAuth 无法仅通过环境变量配置 |

像 `qwen auth status` 这样的旧版调用现在会打印移除通知及这些迁移路径，其中包括包含两个区域 base URL 的 Token Plan 条目。

## 安全注意事项

- 不要将 API key 提交到版本控制中。
- 优先使用 `.qwen/.env` 存储项目本地密钥（并将其排除在 git 之外）。
- 如果终端输出打印了用于验证的凭据，请将其视为敏感信息。

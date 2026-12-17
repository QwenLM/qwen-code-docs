# Agent Plugins v1

Qwen Code 原生加载可移植的 [Agent Plugins v1](https://agent-plugins.org/)
包。包保留其标准的 `plugin.json`、`mcp.json` 和 `SKILL.md` 文件：安装不会生成 `qwen-extension.json`，
也不会重写可移植文件。

使用现有的扩展命令，支持本地目录、链接、归档、
Git 仓库、归档 URL 或 npm 包：

```bash
qwen extensions install ./my-agent-plugin
qwen extensions link ./my-agent-plugin
qwen extensions install owner/my-agent-plugin
```

根清单通过 `$schema` 选择格式。包自身的 `version` 是独立的。此示例针对已发布的 1.0.0 格式。

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "my-agent-plugin",
  "version": "1.0.0"
}
```

## 支持的能力

| 能力                                       | 支持情况                               |
| ------------------------------------------ | -------------------------------------- |
| 直接子级 `skills/*/SKILL.md`               | 是                                     |
| stdio MCP 服务器                           | 是                                     |
| Streamable HTTP MCP 服务器                 | 是                                     |
| 旧版 HTTP+SSE MCP 服务器                   | 否；该条目会被跳过                     |
| 根级 `hooks.json`                          | 仅 1.1.0 工作草案                       |
| Commands、agents 和 hook 目录              | 忽略                                    |
| Workflows                                  | 否；该目录会被忽略                     |
| Qwen context、settings、channels 和 apps   | 否                                     |
| `extensions.*` 客户端命名空间              | 否；未实现的命名空间会被忽略           |

Skills 遵循 [Agent Skills 规范](https://agentskills.io/specification)。
无效的 skill 会被跳过，但不会影响有效的同级 skills。实验性的 `allowed-tools` 字段会被识别为字符串，但不会授予预批准的 Qwen tools。

对于 stdio MCP 服务器，Qwen Code 在 `args`、环境变量和 `cwd` 中对 `${PLUGIN_ROOT}` 和 `${PLUGIN_DATA}` 进行一次展开。`PLUGIN_DATA` 是一个可写的每个安装独立的目录，其内容在更新和重新安装后持久保留。远程 MCP 端点必须使用 HTTPS，环回 HTTP 端点除外。

## 1.1.0 草案中的可移植 hooks

要选用[工作草案](https://github.com/agentplugins/agent-plugins-spec/blob/01193ad39587f071ecb811f0b472c8a22c0fb840/spec/1.1.0.md#73-hooks)，
将根 `plugin.json` 的 schema 设为
`https://agent-plugins.org/schemas/1.1.0/plugin.schema.json`。如果包
包含 `mcp.json`，也在那里使用 `https://agent-plugins.org/schemas/1.1.0/mcp.schema.json`。
将 `hooks.json` 放在 `plugin.json` 旁边。1.0.0 包会忽略
此文件。客户端特定文件（如 `hooks/hooks.json`）在两个版本中都保持未激活。

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.1.0/hooks.schema.json",
  "hooks": {
    "UserPromptSubmit": [{ "command": "node", "args": ["check.mjs"] }]
  }
}
```

例如，将此保存为插件根目录中的 `check.mjs`。

```js
import { readFileSync } from 'node:fs';

const { prompt } = JSON.parse(readFileSync(0, 'utf8'));
if (prompt.startsWith('private:')) {
  console.log(JSON.stringify({ decision: 'deny', reason: 'Private prompt' }));
}
```

仅安装你信任的 hooks。每个 handler 作为新的本地进程在
插件根目录中运行，使用直接参数且无隐式 shell。它在环境中接收
`PLUGIN_ROOT` 和 `PLUGIN_DATA`。Qwen Code 在参数中
对 `${PLUGIN_ROOT}` 和 `${PLUGIN_DATA}` 进行一次展开。

每个进程从 stdin 读取一个 JSON 事件。成功退出且 stdout 为空
表示无意见，或者写入以下 JSON 结果之一。

| 事件               | 示例结果                                                            |
| ------------------ | ------------------------------------------------------------------- |
| `SessionStart`     | `{"additional_context":"Read the project guide."}`                  |
| `UserPromptSubmit` | `{"decision":"deny","reason":"Private prompt"}` 或附加上下文        |
| `PreToolUse`       | `{"decision":"allow"}` 或 `{"decision":"deny","reason":"Read only"}`|
| `PostToolUse`      | `{"additional_context":"Check the result."}`                        |
| `Stop`             | `{"decision":"continue","reason":"Verify the change."}`             |

拒绝优先于批准。批准仅覆盖当前 tool
输入，不能覆盖显式策略或所需的用户交互。
Tool 事件携带 Qwen Code 的原生数据并省略可选的 `tool_profile`。
无效输出、超时和非零退出码不产生任何决策。
无头模式 CLI 在 stderr 上报告被阻止 prompt 的原因。

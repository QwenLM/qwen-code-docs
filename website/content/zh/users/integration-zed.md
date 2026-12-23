# Zed 中的 Qwen Code

通过 Agent Client Protocol (ACP) 在 [Zed](https://zed.dev/) 中使用 Qwen Code 作为外部代理。你可以在 Agent Panel 中使用 `@` 提及文件，并在 Threads Sidebar 中返回到之前的对话。

![Zed 编辑器概览](https://img.alicdn.com/imgextra/i1/O1CN01aAhU311GwEoNh27FP_!!6000000000686-2-tps-3024-1898.png)

## 从 ACP Registry 安装（推荐）

Zed 会为你管理 Qwen Code 包。你可以跳过全局 CLI 安装。

1. 打开 Zed 的命令面板并运行 `zed: acp registry`。你也可以打开 **Agent Settings** → **External Agents** → **Add Agent** → **Install from Registry**。
2. 找到 **Qwen Code** 并点击 **Install**。

   ![ACP Registry](https://img.alicdn.com/imgextra/i4/O1CN0186ybL61EeG35fHFjy_!!6000000000376-2-tps-3056-1705.png)

3. 在 Agent Panel 中，使用 **Qwen Code** 开始一个新线程。如果提示则登录，然后发送消息确认你能收到回复。

   ![Qwen Code ACP Installed](https://img.alicdn.com/imgextra/i1/O1CN01OXHhoR1J8irAvjs8F_!!6000000000984-2-tps-1247-703.png)

## 从旧版 Zed 扩展迁移

[Zed 在 v1.5.0 中弃用了 agent server 扩展](https://zed.dev/docs/extensions/agent-servers)。旧的 Qwen Code 扩展即使你更新了全局 CLI，也仍然运行 CLI `0.10.0`。

如果你从 Extensions 面板安装了 Qwen Code，请检查它是否已作为已安装项出现在 ACP Registry 中。如果需要，使用上述步骤安装。在从 Extensions 面板中删除旧扩展之前，请确认 registry 代理在新线程中能够回复。

## 使用本地 CLI 作为自定义代理

如果你想自己管理 CLI 版本，请选择此选项。安装 [Node.js 22 或更高版本](https://nodejs.org/) 并在终端中运行以下命令。

```bash
npm install -g @qwen-code/qwen-code
qwen --version
```

在 Zed 中，打开 **Agent Settings** → **External Agents** → **Add Agent** → **Add Custom Agent**。将以下条目添加到你的设置中。如果你已经有 `agent_servers` 对象，只需在其中添加 `Qwen Code (local)` 条目。

```json
{
  "agent_servers": {
    "Qwen Code (local)": {
      "type": "custom",
      "command": "qwen",
      "args": ["--acp"]
    }
  }
}
```

在 Agent Panel 中使用 **Qwen Code (local)** 开始一个新线程。

![Qwen Code 集成](https://img.alicdn.com/imgextra/i1/O1CN013s61L91dSE1J7MTgO_!!6000000003734-2-tps-2592-1234.png)

## 故障排除

- 如果缺少 registry 代理，运行 `zed: acp registry` 并检查 **Qwen Code** 是否已安装。
- 如果 Zed 无法找到你的本地 CLI，请将 `command` 设置为 `qwen` 可执行文件的完整路径。
- 如果代理无响应，从命令面板运行 `dev: open acp logs`。在[报告问题](https://github.com/QwenLM/qwen-code/issues)时，请包含你的 Zed 版本、安装方法以及删除敏感信息后的相关日志消息。
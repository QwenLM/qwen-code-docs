# 通用 Webhook 发送

将任务结果和显式通知发送到你控制的接收端。每个名为 `generic-webhook` 的 Channel 将固定的 JSON 消息发送到单个 URL。当你的服务可以实现接收契约时使用此方式；对于钉钉、飞书或企业微信群 Webhook，请使用平台适配器。

## 配置 Channel

将命名实例添加到工作区的 `settings.json`：

```json
{
  "channels": {
    "build-reports": {
      "type": "generic-webhook",
      "webhookUrl": "$REPORT_WEBHOOK_URL",
      "bearerToken": "$REPORT_WEBHOOK_TOKEN"
    }
  }
}
```

在启动 Qwen Code 的环境中设置这些环境变量。`bearerToken` 是可选的：当接收端不需要 Bearer 认证时省略它。两个字段都是密钥；配置读取时会隐藏其值。请勿将凭据放入任务提示和传递目标中。

在工作区中启动守护进程：

```bash
qwen serve --channel build-reports
```

启动会使 Channel 在本地就绪。它不会联系接收端或验证凭据。停止会取消进行中的请求。重启或重新加载 Channel 以应用配置更改。

## 使用 Web Shell

在 Channels 中，选择目标工作区并选择 **Generic Webhook**。为实例命名，输入 Webhook URL，并可选择输入 Bearer token。对于有意的本地或私有接收端，展开 **Advanced settings** 并启用 **Allow local and private endpoints**。保存并启动 Channel。

URL 和 token 使用现有的密钥控制，包括环境引用以及可选 token 的显式替换或清除。接收、配对和代理会话设置不适用于此集成。

创建定时任务时，使用持久化任务会话并选择命名的 Channel 作为其传递目标。Web Shell 会自动填充配置的端点；无需观察到的联系人或手动输入的聊天 ID。现有的手动触发和每次运行会话限制仍然适用。任务卡片显示 Channel 名称和目标 ID；编辑器将 Generic 目标描述为端点，并为平台适配器保留 IM 群组措辞。

这些控制与使用 `WebShellWithProviders` 的宿主共享，前提是宿主启用了 Channels 和 Scheduled Tasks 并提供了守护进程工作区。仅包含后端的构建不会在 Channels 中显示 Generic Webhook；请使用上述 `settings.json` 和 `qwen serve --channel` 步骤，直到升级。

## 接收契约

Qwen Code 发送一个 HTTP `POST`，`Content-Type: application/json`：

```json
{
  "version": 1,
  "text": "# Build report\n\nAll checks passed."
}
```

如果已配置，请求还会包含 `Authorization: Bearer <token>`。适配器保留接收到的文本，包括 Markdown。你的接收端选择如何渲染、存储或转发它。Version 1 接收端应要求 `version: 1`，接受字符串 `text`，并容忍未知字段以便未来兼容扩展。

返回**任何 2xx 状态码**，包括空的 `204`，以确认接受。响应体被忽略。接受并不意味着下游通知已被阅读或送达。不跟随重定向。

没有自定义负载模板、任意标头、附件、事件元数据、HMAC 签名或自动重试。重复的手动提交可能产生重复消息；不提供精确一次或幂等性保证。

## 目标和任务传递

使用现有的工作区 Notify API，请求体如下：

```json
{
  "text": "# Build report\n\nAll checks passed.",
  "delivery": {
    "kind": "channel",
    "target": {
      "channelName": "build-reports",
      "type": "chat",
      "id": "default"
    }
  }
}
```

`chat/default` 是配置端点的逻辑目标，不是 IM 平台上的聊天。其他 ID、用户目标和线程会被拒绝。一个 Channel 实例代表一个端点；为另一个接收端创建另一个实例。

持久化定时任务可以存储相同的目标。传递使用现有的尽力送达最终成功结果行为。现有的每次运行会话和手动触发限制仍然适用。此集成不添加入站 Webhook 任务、失败/取消事件或代理对话。

## 网络访问

默认情况下，URL 必须使用 **HTTPS** 且仅解析为公共地址。不支持 URL 中的用户信息、片段和重定向中的凭据。

URL 使用标准 URL 解析，包括主机名大小写、默认端口和国际化域名规范化。验证和传递使用相同的解析器；解析后的主机名在连接前会被解析和检查。

要访问你自己的本地或私有网络接收端，请显式设置每个 Channel 的 `allowPrivateNetwork` 选项：

```json
{
  "channels": {
    "local-reports": {
      "type": "generic-webhook",
      "webhookUrl": "http://127.0.0.1:8787/reports",
      "allowPrivateNetwork": true
    }
  }
}
```

这允许通过 HTTP 或 HTTPS 访问环回、RFC 1918 IPv4 和 IPv6 唯一本地目标。公共 HTTP 仍然被拒绝。链路本地、多播、保留和已知的云元数据地址仍然被阻止。每次发送时都会检查主机名；所有返回的地址必须满足策略。检查后的地址会固定到连接上，包括使用代理时，而 HTTPS 保留原始主机名用于证书验证。

传输遵循已解析的工作区代理和现有的 `NO_PROXY` 行为。不支持仅在远程代理网络内可解析的端点：Qwen Code 必须能够在本地解析和验证它。

## 限制和故障

每次尝试最多发送一个请求，超时时间为 15 秒，包括 DNS 查找。适配器将序列化的 JSON 负载限制为 **640 KiB**。共享传递层的 **100,000 UTF-16 单元**文本限制优先适用，可能在到达适配器之前缩短更长的输入。适配器拒绝超过其字节限制的负载，不会进一步截断或拆分文本。

HTTP 408、425、429 和 5xx 响应报告为临时传递失败；其他非 2xx 响应为永久失败。两种分类都不会添加自动重试。超时和取消可能导致远程接受状态未知。诊断信息会省略接收端 URL、token、负载和原始响应文本。

## 最小本地接收端

将其保存为 `receiver.mjs` 并运行 `node receiver.mjs`。它仅监听环回地址，演示上述未认证的本地契约：

```js
import { createServer } from 'node:http';

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/reports') {
    response.writeHead(404).end();
    return;
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 640 * 1024) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const message = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (message.version !== 1 || typeof message.text !== 'string') {
      response.writeHead(400).end();
      return;
    }
    console.log(message.text);
    response.writeHead(204).end();
  } catch {
    response.writeHead(400).end();
  }
}).listen(8787, '127.0.0.1');
```

对于此仅 IPv4 的示例，在 Webhook URL 中保留 `127.0.0.1`：`localhost` 可能首先解析为 IPv6 `::1`，而此接收端不监听该地址。

对于托管接收端，请使用 HTTPS 并在处理负载之前验证可选的 Bearer token。仅在你的应用程序接受消息后才返回 2xx。
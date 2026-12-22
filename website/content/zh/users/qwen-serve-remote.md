# 在户外通过手机使用 Qwen Code


你的 [Wi-Fi 配对链接](./qwen-serve-mobile.md) 不会为手机提供通过蜂窝数据访问家庭网络的路由。将两台设备连接到彼此可达的**私有 VPN**。在 VPN 内使用 HTTPS。如果只有一部手机，可直接连接。如果已经运行了私有反向代理，请改用域名并通过 OAuth 登录。

> 已授权的浏览器可以在你的计算机上执行命令。不要转发路由器端口、启用公共隧道或绑定到 `0.0.0.0`。仅靠域名和 HTTPS 无法限制访问。

## 通过 VPN 直接连接

1. 在 VPN 客户端中找到计算机的 VPN 地址。替换下面的 `10.8.0.12`。在 VPN 策略和主机防火墙中将 TCP 端口 `4170` 限制为仅允许你的手机访问。保持计算机不休眠。
2. 获取手机信任的**该 VPN 地址**证书。你可以按照 [设置 HTTPS](./qwen-serve-mobile.md#set-up-https) 操作，将 Wi-Fi IP 替换为 VPN IP。将私钥保留在计算机上。在 Local Control 重启步骤之前停止。
3. 等待所有活动任务完成后，使用 `Ctrl+C` 停止旧的前台守护进程。在项目目录中运行：

   ```sh
   qwen serve --hostname 10.8.0.12 --port 4170 --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem" --allow-origin https://10.8.0.12:4170
   ```

4. 在手机上打开 `https://10.8.0.12:4170/`。在输入守护进程 token 之前，检查地址和证书。如果未指定 `--token` 或 `QWEN_SERVER_TOKEN`，此监听器会在启动时打印一个新 token。妥善保管 token 和二维码，不要泄露。不要使用模型 API 密钥或旧的 Local Control token。

关闭手机 Wi-Fi，保持 VPN 连接，然后发送 **Reply with OK. Do not use tools.** 检查回复。你现在可以[将此地址添加到主屏幕](./qwen-serve-mobile.md#add-qwen-code-to-your-home-screen)。

## 备选方案：私有域名、反向代理和 OAuth

使用专用名称，例如 `qwen.example.com`，并在全文中替换。将私有 DNS 指向计算机的 VPN 地址。在该计算机上，配置代理仅在 VPN 接口上接受 HTTPS，并使用该名称的受信任证书。将端口 `443` 限制为仅允许你的手机访问。保持守护进程在 loopback 上运行。

- 将 `/` 及所有路径代理到 `http://127.0.0.1:4170`。将上游 `Host` 设置为 `127.0.0.1:4170`。保留浏览器的 `Origin`、cookie 和查询字符串。不要记录 cookie 或 OAuth 回调参数。
- 转发 WebSocket 升级请求，并禁用 Server-Sent Events (SSE) 的响应缓冲。不要缓存响应。将浏览器原始 origin 精确用于 `--allow-origin`，不包含路径或尾部斜杠。

注册一个 GitHub OAuth 应用，回调地址为 `https://qwen.example.com/auth/oauth/callback/github`。将以下内容保存为项目目录之外的 `$HOME/qwen-oauth.json`。替换 client ID 和**你的 GitHub 数字用户 ID**。关于 OIDC 或 DingTalk，请参阅[内置 OAuth](./qwen-serve-security.md#built-in-third-party-oauth-login-github--oidc--dingtalk)。

```json
{
  "enabled": true,
  "publicOrigin": "https://qwen.example.com",
  "allowBearer": false,
  "persistSessions": false,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "clientId": "YOUR_CLIENT_ID",
      "clientSecretEnv": "QWEN_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["YOUR_NUMERIC_USER_ID"]
    }
  ]
}
```

通过密钥管理器提供 `QWEN_GITHUB_CLIENT_SECRET`。只有在 bearer 登录保持启用（`allowBearer: true`）时才需要 `QWEN_SERVER_TOKEN`；当 `allowBearer: false` 时，浏览器完全通过 OAuth 登录。即使 `--allow-origin` 未重复列出，守护进程也会将 `publicOrigin` 视为 OAuth HTTP 请求和 WebSocket 升级的浏览器 origin；在 `--allow-origin` 中列出精确的浏览器 origin 可使配置的浏览器访问面保持明确。如果主机通过 HTTP 代理访问 GitHub 或你的 OIDC 提供商，请在守护进程的环境中设置 `HTTPS_PROXY` 或 `HTTP_PROXY`（以及用于排除的 `NO_PROXY`）；OAuth 发现、token、JWKS 和 userinfo 请求会遵循这些设置。在启动此守护进程之前，先停止直连守护进程：

```sh
qwen serve --hostname 127.0.0.1 --port 4170 --require-auth --allow-origin https://qwen.example.com --oauth-config "$HOME/qwen-oauth.json"
```

仅在启动报告 `allowBearer=false` 后才启用代理路由。在停止守护进程之前禁用该路由。否则，代理可能会暴露之后在同一端口上启动的未认证服务。

在手机上打开 `https://qwen.example.com/` 并使用 GitHub 登录，而非配对二维码。重复上述蜂窝数据测试。

## 撤销访问

如果手机丢失，在 VPN 中撤销该设备并停止守护进程。重启会轮换自动生成的 token。手动配置的 token 需要自行更换。使用上述 `persistSessions: false` 时，重启会终止此守护进程运行期间签发的所有 OAuth 会话。在重新允许访问之前，先确保身份提供商账户的安全。移除主屏幕图标或断开 Local Control 不会关闭这些主监听器。

## 故障排除

- **超时：** 检查两端的 VPN 连接、计算机当前地址、私有 DNS 以及所选端口的防火墙规则。
- **证书警告：** 停止操作。检查手机信任设置以及证书是否覆盖你打开的确切 IP 或名称。
- **403 或登录失败：** 如果出现 `Invalid Host header`，检查上游 `Host` 和端口。如果出现 origin 错误，将浏览器 origin 与 `--allow-origin` 和 `publicOrigin` 进行比较。如果 GitHub 重定向回来但访问失败，检查回调地址和账户 ID。
- **聊天更新同时到达或语音失败：** 检查 SSE 缓冲、WebSocket 升级、允许的 origin 和麦克风权限。
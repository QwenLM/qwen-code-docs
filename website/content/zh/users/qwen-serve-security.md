# 访问与安全


[守护模式](./qwen-serve.md)默认在 `127.0.0.1:4170` 上监听，无需身份验证。本页涵盖所有影响谁能访问守护进程的设置：通过 Web Shell 共享、绑定到网络接口、bearer token、HTTPS、OAuth 登录，以及守护进程在每种模式下执行的规则。

## 允许来自 Web Shell 的远程连接

要从另一台机器连接到正在运行的本地守护进程，打开其 Web Shell 并进入 **Settings → Connections → Allow remote connections**。远程访问默认关闭。开启它，在提示时选择网络接口，并将显示的地址和 bearer token 复制到另一台 Web Shell 的连接表单中。无需额外的终端命令或重启守护进程。

远程监听器提供与本地监听器相同的工作区和会话。它首先使用所选接口上的相同数字端口。如果该地址已被占用，在高级设置中选择一个不同的端口；Qwen 不会静默更改端口或停止其他服务。任何端口上 `localhost` 和 `127.0.0.1` 的 HTTP 页面均被允许。高级设置接受额外的精确浏览器来源，包括 HTTPS 页面。

关闭访问或重置 token 会撤销现有的远程连接；本地客户端和守护进程拥有的运行中任务继续运行。重新启用会生成新的 token。该设置不会在守护进程重启后保留。token 仅对授权的本地操作者可用。已经通过显式启动/代理配置暴露的主监听器会被单独标记，不会由此开关关闭。

该地址必须通过网络和防火墙可达。HTTP 不会加密 token；请使用受信任的网络或配置 HTTPS。HTTPS 页面无法连接到远程 HTTP 端点。UI 会区分身份验证、策略和混合内容错误；通用的浏览器网络错误无法可靠地区分 CORS、证书和连接故障。

## 绑定到网络接口

```bash
qwen serve --hostname 0.0.0.0
```

当既未提供 `--token` 也未提供 `QWEN_SERVER_TOKEN` 时，非回环监听器会生成一个 128 位的临时 bearer（22 个 URL 安全字符），并在启动时打印一次。显式标志值优先于环境变量；在非回环绑定上，显式空值仍然 fail closed 并拒绝启动，而在回环绑定上它会覆盖 `QWEN_SERVER_TOKEN` 并使绑定保持在 `--require-auth` 下描述的受信任无 token 模式。默认回环行为不变。

在通配符绑定上，启动时会列出实际接口上的无 token 本地/网络 URL，以及——对于生成的 token，或在交互式终端上对于你自己的 token——一个**包含密钥的 QR 码**，对应一个标记为私有 LAN 的地址。通配符枚举仅列出与 Local Control 自动公布的相同私有/链路本地 LAN 地址集（RFC 1918 / RFC 3927 IPv4，加上双栈绑定上的 fc00::/7 ULA IPv6）；`--local-control-address` 可以让 Local Control 选择该集合之外的地址，但此枚举永远不会打印该地址；用于排除 VPN 适配器和容器桥接的软件接口过滤器是一个**名称启发式**（[#9158](https://github.com/QwenLM/qwen-code/issues/9158)），而非保证，因此 k8s overlay 名称（`cbr0`、`cali*`、`vxlan.*`）可能会漏过。显式非回环绑定则只打印和生成 QR 码给你选择的地址——包括可路由的地址。在容器内部，枚举的地址是容器自身的接口，因此访问已发布的端口意味着替换为主机地址；分配了 pty 的容器算作交互式终端，因此其日志仍然包含密钥。扫描 QR 码以在 URL fragment 中携带 bearer 打开内置 Web Shell。浏览器会从 URL 中移除凭据并将其保存在每标签页的 `sessionStorage` 中。或者，打开打印的 URL 并输入 token；缺失或过期的凭据会显示重试表单。生成的 token 在重启时轮换。`--no-web` 省略 QR 码，而管道/重定向的 stdout 永远不会在 QR 码中重新发布稳定的操作者 token——这种情况下打印一个抑制提示，指明 `--token-qr` 以及一个仅包含地址的 QR 码（Web Shell 到达时会要求输入 token）；传递 `--token-qr` 或在用户、系统或系统默认设置中设置 `serve.tokenQr` 以无论如何打印完整的带 token QR 码；`--no-token-qr` 在该次运行的每个快速启动路径上（包括交互式终端和生成的 token，后者仍然作为其自己的纯文本行打印）抑制启动快速启动 token QR 码；它不管控 Local Control 配对 QR 码，后者是 `--local-control` 按设计打印的。在无法打印 QR 码的地方请求 QR 码——`--no-web`、未解析的 Web Shell 资源或回环绑定——会在 stderr 上说明，而不是静默无操作。地址不暗示防火墙或 NAT 可达性；不会自动发现公网 IP。

内置 Web Shell 的同源 **HTTP** 请求无需 `--allow-origin` 即可工作；其他浏览器来源仍需要该允许列表，且 `Origin: null` 仍然被拒绝。WebSocket 支持的功能（终端、语音）和通过 TLS 终止反向代理访问守护进程的浏览器仍然需要显式的 `--allow-origin <origin>` 条目——转发的头部永远不被信任以建立同源。任何改写 `Host` 头部的纯 HTTP 中间层也是如此：nginx 默认的 `proxy_set_header Host $proxy_host` 和 k8s Ingress 都会使守护进程看到一个不再匹配浏览器 `Origin` 的 `Host`。传递 `--allow-origin <origin>` 指定你的浏览器实际看到的来源，或配置代理逐字转发 `Host`。在**非回环**绑定上，仅端口转换（`docker -p 8080:4170`）不需要任何配置——同源检查将 `Origin` 与转发的 `Host` 进行比较，从不查询监听端口。在默认的**回环**绑定上则不然：DNS 重绑定 Host 允许列表仅接受守护进程自身的端口，因此端口转换隧道（`ssh -L 8080:localhost:4170`）会被每个请求（包括 shell 文档）以 `403 Invalid Host header` 拒绝，且 `--allow-origin` 无法覆盖它——请转发相同端口（`ssh -L 4170:localhost:4170`）或绑定非回环。**Mobile access** 配对 QR 码由请求它的请求的 scheme 和 `Host` 构建——永远不来自转发的头部——因此在 TLS 终止代理后面它保留守护进程自身的 `http` scheme，而交换会拒绝手机的 `https` 页面，因为邀请绑定到其发出的来源。在浏览守护进程直接地址时进行配对，或在手机上输入 token。启用 OAuth 且 `allowBearer: false` 时，Mobile access 配对 QR 码故意不可用——在手机浏览器中打开守护进程的 `publicOrigin` 并使用 OAuth 登录。bearer 授予完整的守护进程 API 权限，包括代码执行。将终端 token 和 QR 码截图视为密钥。HTTP 是未加密的；现有的 `--tls-cert` 和 `--tls-key` 选项提供使用你自己证书的 HTTPS。

## 从你的 Web Shell 连接到远程守护进程

要从你自己机器上的 Web Shell 使用远程守护进程，在连接屏幕或 **Daemon Status** 中输入远程守护进程的来源（例如 `https://dev-box.example:4170`）及其 bearer token。远程守护进程必须允许你本地页面的来源。固定端口上的浏览器标签页可以列出该来源，例如 `qwen serve --hostname 0.0.0.0 --allow-origin http://localhost:4170`；终端的 WebSocket 也需要该条目。**桌面客户端**不同：它从 `http://127.0.0.1:<OS-assigned port>` 加载自己的 shell，因此其页面来源在每次启动时都会变化，没有固定条目可以匹配。使用 `--allow-origin http://127.0.0.1:*` 显式纳入该来源类，它允许该回环主机上的任何端口同时用于 REST API 和终端/语音 WebSocket。优先于 `*`：`*` 允许每个浏览器来源且仅覆盖 REST，不覆盖 WebSocket 网关。token 按标签页和按守护进程来源保存，永远不会被另一个守护进程重用。侧边栏一次列出来自选定守护进程的工作区；切换守护进程会重新加载页面，不会合并本地和远程项目列表。使用现有的 **Add workspace** 表单在选定的守护进程上注册绝对路径。`?daemon=` 命名此浏览器之前未连接过的来源的链接，在你于连接屏幕上确认之前不会被联系。跨域连接在独立或嵌入式 Web Shell 中都不提供浏览器本地文件桥接。HTTPS 页面无法连接到 HTTP 守护进程，因此在受信任网络之外请同时使用 HTTPS 提供服务。

## 身份验证

对于回环以外的任何访问，每个 API 请求都需要 bearer token。为可重用客户端提供稳定的 token，或者不提供 token 而使用守护进程生成并打印的临时 token：

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --hostname 0.0.0.0 --port 4170
# → uses QWEN_SERVER_TOKEN; generates an ephemeral token if neither token source is supplied
```

然后客户端在普通 API 请求上发送 `Authorization: Bearer <token>`——当你导出了 `$QWEN_SERVER_TOKEN` 时使用它，或在守护进程生成时使用启动时打印的 bearer（该路径永远不会设置环境变量，因此请从启动输出中复制该值）。`/health` **仅在普通回环绑定上**豁免，这样 pod 内的 k8s/Compose 存活探针不需要凭据。在非回环绑定上（`--hostname 0.0.0.0` 等），`/health` 与其他普通 API 路由一样需要 token——否则攻击者可以探测任意地址以确认守护进程的存在。Channel webhook 入口在每种模式下都是独立的，使用其配置的 `x-qwen-webhook-secret` 而非守护进程 bearer。使用 `/capabilities` 验证你配置的 token 是否端到端正确：

> **加固回环（`--require-auth`）。** 默认的无 token 回环行为对于单用户笔记本是可以的，但在共享开发主机、CI 运行器或多租户工作站上是不安全的，因为任何本地用户都可以 `curl 127.0.0.1:4170`。传递 `--require-auth` 使 bearer token 在每个普通 API 路由上都是强制的——包括 `/health` 和 `/capabilities`——即使绑定到 `127.0.0.1`。Channel webhook 入口仍然通过 `x-qwen-webhook-secret` 独立认证。Web Shell 文档和资源路由保持预认证；使用 `--no-web` 移除它们。当没有 token 来源可解析时启动失败，在回环上这意味着 `--token`、`QWEN_SERVER_TOKEN` 或 `--open-with-auth`——后者在启动前安装自己生成的 token，因此 `--require-auth --open-with-auth` 可以启动。关于 `--hostname` 拼写的生成密钥：回环拼写（`127.0.0.0/8`、`localhost`、`::1`、`[::1]`）永远不会生成，而其他任何拼写——包括碰巧解析为回环的 DNS 名称——都会生成满足 `--require-auth` 的临时 bearer 并在启动时打印（当 socket 绑定到回环时仅打印 token），每次重启时轮换，因此为可重用客户端固定 `--token` 或 `QWEN_SERVER_TOKEN`。启用该标志后，**未认证**客户端无法读取 `/capabilities` 来发现需要认证；发现面就是 401 响应体本身。认证成功后，`caps.features.require_auth` 标签是部署已加固的认证后确认（对审计/合规 UI 有用）：
>
> ```bash
> qwen serve --require-auth --token "$(openssl rand -hex 32)"
> # → /health, /capabilities, /session, … all require Authorization: Bearer …
> curl http://127.0.0.1:4170/health
> # → 401
> curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4170/capabilities | jq '.features | index("require_auth")'
> # → 13   (or whatever index — non-null after authenticating means the tag is present)
> ```

```bash
# Paste the bearer the daemon printed at startup, or your own QWEN_SERVER_TOKEN.
TOKEN='<printed bearer>'
curl -H "Authorization: Bearer $TOKEN" http://your-host:4170/capabilities
# → {"v":1,"mode":"http-bridge","features":[...],"modelServices":[],"workspaceCwd":"/path/to/your-project"}
# Wrong token → 401
```

token 比较是恒定时间的（SHA-256 + `crypto.timingSafeEqual`）；401 响应在"缺少头部"、"错误 scheme"和"错误 token"之间是统一的，因此侧信道无法区分。

### 认证 Web Shell 启动

对于无需手动创建 token 的认证单用户启动，请显式选择：

```bash
qwen serve --open-with-auth
```

此仅限回环的模式在既未提供 `--token` 也未提供 `QWEN_SERVER_TOKEN` 时生成 256 位 bearer token，然后将其作为 `#token=` URL fragment 提供给打开的 Web Shell。shell 移除 fragment 并将凭据保存在该标签页的 `sessionStorage` 中；刷新有效，但关闭标签页或重启守护进程会丢失凭据。在 CI、SSH 或自动打开不可用的其他环境中，守护进程启动并打印 fragment URL 以供手动打开。打印的 URL 包含密钥。

该标志默认关闭，包含打开浏览器的行为，并且需要 Web Shell、已构建的 Web Shell 资源和回环绑定。裸 `qwen serve --open` 在回环上仍然无 token。在认证打开模式下，普通 API 路由拒绝没有 bearer 的其他本地客户端；静态 Web Shell 资源和回环 `/health` 保持其现有的预认证行为，除非同时设置了 `--require-auth`。对于多个客户端或可重新打开的 Web Shell，请使用稳定的共享 token：

```bash
export QWEN_SERVER_TOKEN="$(openssl rand -hex 32)"
qwen serve --open
```

`--open-with-auth` 是 CLI 拥有的便利功能，不是另一个守护进程 token 来源：当该选项已定义时（即使为空）它选择 `--token`，否则选择 `QWEN_SERVER_TOKEN`，然后修剪所选值并仅在结果为空时生成。守护进程不持久化生成的值也不将其导出为 `QWEN_SERVER_TOKEN`；现有的内部认证子进程交接保持不变。Web Shell 仅将浏览器副本存储在接收标签页的 `sessionStorage` 中；此模式不添加跨标签页或外部客户端凭据发现机制。token 不可独立撤销也不绑定到客户端身份。持有者获得与其他 bearer token 相同的守护进程权限。请参阅[认证 Web Shell 启动设计](https://github.com/QwenLM/qwen-code/blob/main/docs/design/2026-08-22-serve-open-with-auth.md)和 [#4514](https://github.com/QwenLM/qwen-code/issues/4514) 中的相关未来工作。

## HTTPS / TLS

默认情况下守护进程提供纯 HTTP。这在 `localhost` 上没问题，但通过 `http://` 访问 LAN IP（`https://192.168.x.x:4170`）的手机或平板**不是**[安全上下文](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)——因此浏览器会阻止 `getUserMedia`（语音输入）、WebRTC 和其他仅限安全上下文的 API。传递 `--tls-cert` + `--tls-key` 通过 HTTPS 提供 Web Shell 并解锁它们：

```bash
# 1. Install a local CA and trust it (one-time). The mobile device must
#    also trust this CA — mkcert prints where the root cert lives.
mkcert -install

# 2. Generate a cert for your machine's LAN IP. Add localhost / 127.0.0.1 to
#    the SANs too: with `--open`, the daemon rewrites the browser URL to
#    127.0.0.1, so a cert scoped to only the LAN IP would be rejected with
#    ERR_CERT_COMMON_NAME_INVALID. (mkcert names the output after all hosts.)
mkcert 192.168.1.100 localhost 127.0.0.1

# 3. Start the daemon over HTTPS. Non-loopback binds still require a token,
#    and the browser Origin must be allowed through CORS.
qwen serve \
  --hostname 0.0.0.0 \
  --token "$(openssl rand -hex 32)" \
  --tls-cert "./192.168.1.100+2.pem" \
  --tls-key "./192.168.1.100+2-key.pem" \
  --allow-origin "https://192.168.1.100:4170"
# → qwen serve listening on https://0.0.0.0:4170
```

注意事项：

- **两个标志都要或都不要**——只提供一个时启动失败（没有密钥的证书无法启动 HTTPS 监听器）。
- **TLS 与认证正交**——HTTPS 加密传输；当配置了 bearer token 时，它在普通回环绑定上对普通 API 路由（`/health` 除外）进行门控。传递 `--require-auth` 也对回环 `/health` 进行门控。Channel webhook 入口始终使用自己的共享密钥。非回环绑定始终携带 token，无论是否有 TLS——你传递的 token 或守护进程在启动时生成并打印的临时 token。
- **范围仅限 TLS 终止**——没有自动生成，没有 ACME / Let's Encrypt。这是 LAN / 开发便利功能；对于面向互联网的部署，请在反向代理处终止 TLS（参见下面的[威胁模型](#default-deployment-threat-model)）。
- **Channel worker 通过 `https://` 回拨守护进程**——因此它们也需要信任服务证书。自签名证书（或携带自身根的完整链）不需要额外配置：守护进程将其注入每个 worker 的 `NODE_EXTRA_CA_CERTS`。上面的 mkcert 流程是 **CA 签发的**，因此仅叶子证书无法锚定链——在启动 `--channel` 之前，在守护进程的启动环境中导出 `NODE_EXTRA_CA_CERTS="$(mkcert -CAROOT)/rootCA.pem"`。操作者设置的值会与守护进程证书**合并**，而非替换。没有它守护进程启动正常，而每个 channel worker 在 `UNABLE_TO_VERIFY_LEAF_SIGNATURE` 上重启循环；守护进程日志在启动时指出这个缺口。
- **IPv6 通配符绑定通过此主机实际分配的回环地址回拨**——`--hostname ::`（或 `[::]`）绑定 IPv6 socket。（空的 `--hostname` 永远不会到达监听器：启动在绑定前将其作为操作者错误拒绝，因此带有未设置 `HOSTNAME` 的 compose 文件会大声失败而不是静默通配符化。）该 socket 是双栈的（Node 在其上固定 `IPV6_V6ONLY=0`，因此 `net.ipv6.bindv6only` sysctl 不会改变这一点），两个回环通常都能到达它——但完全没有 IPv4 的主机只有 `::1`，而绑定了 `::` 但其回环上没有 `::1` 的主机（例如 `net.ipv6.conf.lo.disable_ipv6=1`）只有 `127.0.0.1`。当此主机分配了 `::1` 时 worker 被发送到 `[::1]`，否则发送到 `127.0.0.1`。IPv6 通配符绑定的服务证书应在其 SAN 中包含两个回环（`mkcert localhost 127.0.0.1 ::1` 即可覆盖）；启动信任诊断会检查 worker 将回拨的确切 URL 并指出缺口。`--hostname 0.0.0.0` 不变，仍然需要 `127.0.0.1`。
- **原地轮换 `--tls-cert` 需要重启守护进程**——守护进程提供启动时读取的字节，因此在重启之前，重新生成的 worker 可能加载比守护进程呈现的更新的内容，导致握手失败。

## 内置第三方 OAuth 登录（GitHub / OIDC）

要用短期、可撤销的 `HttpOnly` 会话 cookie（HTTPS 上的 `__Host-qwen_session`）替换远程浏览器中的长期静态 bearer token，请为 **GitHub** 和/或任何支持 Authorization Code + PKCE 和非对称 JWKS ID token 的标准 **OpenID Connect (OIDC)** 身份提供者配置内置 OAuth。

在操作者拥有的设置中配置（`~/.qwen/settings.json`，在 `serve.oauth` 下——出于安全考虑忽略工作区设置）或通过传递给 `--oauth-config <path>`（或 `QWEN_SERVE_OAUTH_CONFIG`）的独立 JSON 文件配置：

```json
{
  "enabled": true,
  "publicOrigin": "https://daemon.example.com",
  "allowBearer": true,
  "sessionTtlSeconds": 86400,
  "sessionIdleTtlSeconds": 28800,
  "providers": [
    {
      "id": "github",
      "type": "github",
      "label": "GitHub",
      "clientId": "Ov23li...",
      "clientSecretEnv": "QWEN_SERVE_GITHUB_CLIENT_SECRET",
      "allowedSubjects": ["123456"]
    },
    {
      "id": "corp",
      "type": "oidc",
      "label": "Company SSO",
      "issuer": "https://idp.example.com",
      "clientId": "qwen-daemon",
      "clientSecretEnv": "QWEN_SERVE_OIDC_CLIENT_SECRET",
      "allowedSubjects": ["user-sub-1"],
      "allowedEmails": ["alice @example.com"]
    }
  ]
}
```

将提供者回调 URL 注册为 `<publicOrigin>/auth/oauth/callback/<provider-id>`（例如 `https://daemon.example.com/auth/oauth/callback/github`），导出密钥环境变量，然后启动：

```bash
export QWEN_SERVE_GITHUB_CLIENT_SECRET="..."
qwen serve --hostname 0.0.0.0 --oauth-config /etc/qwen/oauth.json
```

安全态势和选项：

- **Fail-closed 授权允许列表**——OAuth 认证证明身份，而非主机权限。每个提供者必须在 `allowedSubjects`（首选：不可变的 GitHub 数字用户 ID 或 OIDC `sub`）、`allowedLogins`（GitHub）或 `allowedEmails`（OIDC，严格要求 `email_verified: true`）中列出至少一个条目。允许列表为空时启动失败。
- **远程来源需要 HTTPS**——非回环 `publicOrigin` 和 OIDC `issuer` 值必须使用 `https://`。重定向 URI 始终从 `publicOrigin` 构建，从不从转发的请求头部构建。
- **同源 `HttpOnly` 会话 + CSRF/CSWSH 保护**——浏览器会话使用 `HttpOnly; SameSite=Lax` cookie（HTTPS 上为 `Secure`）。cookie 认证的变更需要精确的同源 `Origin` / `Sec-Fetch-Site: same-origin`，cookie 认证的 WebSocket 升级需要验证的同源 `Origin`。仅持久化 SHA-256 会话哈希（`0600`）到 `$RUNTIME_DIR/daemon/oauth-sessions.json`；当 `publicOrigin` 或提供者允许列表/客户端配置更改时，持久化的会话被忽略。
- **与 bearer token 共存**——`allowBearer` 默认为 `true`，因此 CLI、SDK 和 channel worker 继续使用 `QWEN_SERVER_TOKEN`，而浏览器通过 OAuth 登录（登录屏幕上有一个可折叠的 bearer 回退）。设置 `allowBearer: false` 以在主监听器上禁用 bearer 认证；Web Shell 配对 QR 码/邀请和交换端点在该模式下故意不可用，因此 **Mobile access** 配对无法生成设备 token——请在手机上使用 OAuth 登录。
- **会话管理**——在 Web Shell 中打开 **Daemon Status** 以查看活动浏览器会话、撤销丢失的设备或注销。

## 默认部署威胁模型

- **仅回环**——`127.0.0.0/8`、`localhost` 或 `::1`；无需认证。
- **`localhost` 解析一次、固定并在监听后验证**——如果其实际监听地址不在 `127.0.0.0/8` 或 `::1` 范围内，无 token 启动会关闭监听器并失败。
- **`--hostname 0.0.0.0` 需要 token**——当没有 token 来源时生成一个；显式空来源仍然 fail closed。
- **`LOOPBACK_BINDS` 包括 IPv6**——`::1` 和 `[::1]` 在无 token 规则中算作回环。
- **Host 头部允许列表**——在**回环**绑定上，守护进程检查 `Host:` 是否匹配 `localhost:port` / `127.0.0.1:port` / `[::1]:port` / `host.docker.internal:port` 或精确绑定的回环地址和端口（按 RFC 7230 §5.4 不区分大小写）以防御 DNS 重绑定。当监听端口 80 或 443 时，也接受相应的无端口形式，因为浏览器省略 scheme 默认端口。这支持完整的 IPv4 回环范围（`127.0.0.0/8`），而不接受不相关的 Host。**非回环绑定（`--hostname 0.0.0.0`）故意绕过 Host 允许列表**——操作者已选择了暴露面，因此 bearer token 门控是普通 API 路由的唯一认证层；反向代理 / SNI / 客户端证书固定是操作者的责任，而非守护进程的责任。如果你需要在非回环绑定上进行基于 Host 的隔离，请在前端代理处终止 TLS 并检查 Host。
- **CORS 默认拒绝任何浏览器 Origin**——返回 `403` JSON。传递 **`--allow-origin <pattern>`**（可重复）以选择特定的浏览器来源。每个值要么是字面量 `*`（任何来源——在**回环**绑定上，如果未配置 bearer token 则启动拒绝，而非回环绑定可以启动因为 token 生成会提供一个；回环上建议使用 `--require-auth` 进行全面加固，因为 `/health` 在回环上默认保持预认证——注意 Web Shell 静态资源（`/`、`/assets/*`、`/manifest.webmanifest`、`/sw.js`、`/session/:id`、`/plugins`、`/channels`、`/channel-events`、`/live`、`/scheduled-tasks`、`/pr-watches`、`/goals`、`/artifacts` 和 `/settings` 文档导航）在每种模式下都在 bearer 之前挂载，即使在 `--require-auth` 下也保持预认证，因此当残余浏览器面很重要时使用 `--no-web`）或规范 URL 来源（`<scheme>://<host>[:<port>]`，无尾部斜杠/路径/用户信息）。回环主机可以改用端口通配符（`<scheme>://<loopback-host>:*`）；它需要配置的 bearer token（没有则启动拒绝），精确匹配 scheme 和主机（`127.0.0.1`、`localhost` 和 `[::1]` 是不同的条目），并且是除仅 REST 的 `*` 之外唯一的通配符形式。在没有 token 的**回环**绑定上，HTTP(S) 条目必须使用回环主机；非回环绑定始终携带 token——提供的或生成的——正是因为远程托管的浏览器来源可以通过操作者 API 以守护进程用户身份执行代码。显式的浏览器扩展来源保留其无 token 的本地自动化路径。匹配的来源接收正确的 CORS 响应头（`Access-Control-Allow-Origin: <echoed>`、`Vary: Origin`，加上标准方法/头部/max-age 和暴露的 `Retry-After`）；不匹配的来源仍然获得 403 和与默认墙相同的信封。`caps.features.allow_origin` 有条件地公布，以便 SDK / webui 客户端可以在发出跨域请求之前预检守护进程是否允许。示例：`qwen serve --allow-origin http://localhost:3000 --allow-origin http://localhost:5173`。回环自身来源命中（例如 Web Shell UI）不受影响——一个单独的 Origin 剥离 shim 处理它们，与 `--allow-origin` 无关。内置远程 Web Shell 的同源 **HTTP** 请求也无需 `--allow-origin` 即可工作：在非回环主监听器上，等于直接 socket scheme 加上规范化 `Host` 权限的 `Origin` 经过 bearer 认证后在 CORS 墙之前被剥离，而其现有的公共静态路由保持未认证。两个排除仍然需要 `--allow-origin`——转发的头部永远不建立同源信任，因此 TLS 终止反向代理的 `https` 浏览器来源不是同源的（改写 `Host` 头部的纯 HTTP 中间层也不是，例如 nginx 默认的 `proxy_set_header Host $proxy_host` 或 k8s Ingress；解决方案是为你的浏览器看到的来源传递 `--allow-origin <origin>`，或逐字转发 `Host` 的代理——仅端口转换不需要任何配置，因为只比较转发的 `Host`，仅剥离 scheme 默认的 `:80`/`:443`），以及 WebSocket 升级路由（终端、语音）保持单独的 CSWSH 门控，仅允许同端口回环来源、显式允许列表的来源（包括回环端口通配符）和 Local Control 监听器自身的来源；`*` 字面量不适用于那里。
- **Chrome 扩展浏览器自动化与 framing 分开。** `qwen serve --allow-origin chrome-extension://<id>` 允许扩展 framing Web Shell 并连接到守护进程。控制台/网络/截图/点击工具需要外部 CDP MCP 适配器命令：`QWEN_CDP_MCP_COMMAND=/path/to/cdp-mcp-adapter qwen serve --allow-origin chrome-extension://<id>`。主 CLI 包不捆绑浏览器自动化适配器；客户端可以在呈现这些工具为可用之前检查 `caps.features.includes('browser_automation_mcp')`。
- **生成的 `qwen --acp` 子进程接收其拥有运行时的有效环境。** 守护进程冻结进程环境基础，将该工作区的设置/env 文件叠加层应用到运行时本地快照，并且永远不将叠加层写回 `process.env`；另一个运行时中的同名键不会交叉。`QWEN_SERVER_TOKEN` 在生成前被清除，因为代理不需要守护进程 bearer。影响加载器的变量（`NODE_OPTIONS`、`npm_config_node_options` 和 npm 的配置文件重定向、`NODE_PATH`、`OPENSSL_CONF`、`NODE_REPL_EXTERNAL_MODULE`、`npm_config_node_gyp`、`npm_config_init_module`、`LD_PRELOAD`、`LD_AUDIT`、`DYLD_INSERT_LIBRARIES`、`BASH_ENV`、`ZDOTDIR`、导出的 bash 函数定义 `BASH_FUNC_*`）同样永远不传递给会话子进程——守护进程从自己的 `process.env` 和会话托管子进程生成的冻结基础环境中清除它们（基础环境仅在 `DEV=true` 工具下保留它们，其 `.ts` 条目仍然需要 tsx 加载器），并且 `.env` / `settings.json` `env` 来源拒绝它们（参见[设置](./configuration/settings.md)）；这适用于守护进程托管的每个会话。基本凭据如 `OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`QWEN_*` 和 `DASHSCOPE_API_KEY` 在其他情况下传递，除非运行时叠加层更改它们。**这是有意的，不是沙箱。** 代理以相同的 UID 运行并具有 shell 工具访问权限，因此 `~/.bashrc`、`~/.aws/credentials` 或 `~/.npmrc` 中的任何内容都可以通过提示注入到达。运行时之间的环境隔离不是操作系统安全边界；不要以拥有你不信任代理的凭据的身份运行 `qwen serve`。
- **代理文本读取是子进程本地的，遵循常规 CLI 权限规则，而非工作区文件系统边界。** 直接 `read_file` 可以到达每个注册工作区之外的主机文本路径：外部路径默认需要确认，允许规则或审批模式可能会自动批准它们。批准的读取使用可配置的 CLI 输出限制，而非工作区文件系统的返回输出、完整快照和大文本扫描上限。这适用于每个共享文本读取消费者，因此写入、编辑、notebook、sed 和 artifact 操作执行的预读取会连同工作区文件系统的读取审计、符号链接拒绝和读取侧 TOCTOU 保护一起失去这些上限——参见[读取设计](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-local-text-reads.md)获取确切列表。因为确认有效负载是通过读取文件构建的，工作区外的 diff 在任何人在批准之前被扇出到**每个**附加的 SSE 订阅者——在交互式 CLI 中，该内容仅由终端前的人看到。将认证的守护进程客户端视为相同的安全主体。HTTP 文件系统路由仍然限于工作区范围，代理发现工具行为不变。
- **来自内置文本工具的已批准最终写入具有狭窄的同主机路由。** `write_file`、`edit`、`notebook_edit` 和 shell 工具的模拟 sed 编辑器仅在现有权限策略允许执行后才附加内部来源。它们的最终 ACP 文本写入因此可以针对拥有工作区之外的绝对路径而无需二次确认；允许规则、AUTO/AUTO_EDIT 和 YOLO 的行为与 CLI 相同，而拒绝、Plan、Hook/Guard 拒绝和执行前取消不发送最终写入。工具已经进入不可取消的文件系统操作后的取消保持该工具的现有行为。工作区目标仍然使用 WFS。外部目标使用具有相同信任快照的守护进程主机写入器，5 MiB 编码限制、叶子符号链接拒绝、规范路径锁、原子重命名、模式保留、默认 `0600` 新文件模式（可配置——参见[代理文本写入的新文件模式](./qwen-serve-config.md#new-file-mode-for-agent-text-writes)）、generation guard 和文件系统审计。HTTP 写入、通用或未标记的 ACP 写入、注入的桥接/工作区注册表/工厂集成和任意 shell 重定向不获得此例外。参见[外部写入设计](https://github.com/QwenLM/qwen-code/blob/main/docs/design/daemon-external-tool-text-writes.md)。
- **每订阅者有界 SSE 队列**——溢出队列的慢客户端会收到 `client_evicted` 终端帧并被关闭；一个卡住的消费者无法拖住守护进程。
- **每会话提示准入上限**——默认每个会话 5 个已接受但未解决的提示。有缺陷的客户端无法为一个会话排入无限制的提示 promise 或临时 SSE 等待。
- **优雅关闭**——SIGINT/SIGTERM 在关闭监听器之前 drain 代理子进程（每个子进程 10 秒期限）。

> ⚠️ **权限投票是会话范围的——加上一个常驻的共享 bearer 警告。** 优先使用 `POST /session/:id/permission/:requestId`：它路由到拥有命名实时会话的运行时，永远不会回退到主桥接——新的多工作区集成应始终使用此路由（预检 `caps.features.session_permission_vote`）。传统的进程全局 `POST /permission/:requestId` 保留给旧的单工作区客户端：它是主绑定的，对于由另一个注册运行时拥有的会话返回 `404`——与默认 `first-responder` 策略下丢失的投票相同的主体——因此那里的 `404` 本身并不意味着请求已被回答。路由表：[守护进程 REST API 参考](../developers/daemon-rest-api-reference.md#permissions)。常驻警告：持有 bearer token 的每个客户端都是相同的安全主体——不要在与不受信任方共享的 bearer 后面运行 `qwen serve`。
>
> ⚠️ **已知限制——`POST /session/:id/prompt` 主体上限为 10 MB。** 包含超过 10 MB 的图片 / PDF / 音频的多模态提示将在路由逻辑运行之前在主体解析时失败（无流式传输，无中途上传中止）。解决方法：在客户端缩小内容，或传递路径引用并让代理通过 `readTextFile` 读取文件。
>
> **NAT 后面的幽灵 SSE 连接——默认有界。** 消失时没有 TCP RST（例如 NAT 盒子静默丢弃空闲流）或只是停止读取的客户端在内核级别保持其 socket "存活"。三个默认开启的层限制损害：
>
> 1. **写入停滞收割器**——在 REST 会话事件流（`GET /session/:id/events`）上，15 秒心跳持续尝试写入；一旦内核发送缓冲区填满，写入在 `drain` 上停滞，停滞超过预算（默认 60 秒，[`--writer-idle-timeout-ms <n>`](./qwen-serve-config.md#deadlines-and-writer-idle-timeout) 可覆盖）的流会收到终端 `client_evicted` 帧，`reason: 'writer_idle_timeout'`，并被强制关闭（RST，因此即使对零窗口对等方也释放监听器槽位）。心跳持续刷新的健康空闲流永远不会被驱逐，在任何预算下都是如此。
> 2. **TCP keepalive**——主、local-control 和 remote-access 监听器上的每个已接受 socket 都启用 keepalive，空闲延迟 30 秒，让内核在 socket 空闲时收割对等方消失的半开连接。
> 3. **SSE 准入上限**——`--max-sse-connections`（默认监听器上限的 80%）在溢出流可以占用每个 `server.maxConnections` 槽位之前以 `503` + `Retry-After` 拒绝它们，因此即使在饱和状态下 `/health` 和 Web Shell 仍然可达。该上限覆盖每个长生命周期的流面：REST 会话事件流、代理会话事件、会话/工作区 generation、artifact 库和侧问流、托管工具事件处理器，以及 ACP SSE/WebSocket 传输。每个配对监听器（local-control / remote-access）还限制在其自身 64 socket 预算的 80%（51 个流），因此 LAN 集群也无法拖垮配对面。
>
> 范围：写入停滞收割器（第 1 层）仅覆盖 REST 会话事件流；其他面以其自身的生命周期结束（generator 完成、ACP idle-TTL 收割、心跳持续刷新），同时受共享上限约束。停止读取的对等方在这些面上停滞写入，没有收割器来回收槽位：流保持其在上限中的份额，直到其生命周期结束或关闭强制关闭它，因此停滞的非 REST 集群可以消耗收割器在 REST 上会回收的余量；共享上限限制可以同时存在多少个这样的槽位。占用率报告两次：`restSseActive` 仅关注 REST 事件面，而 `runtime.transport.streamOccupancy`（总计、按面、按监听器）和深度健康的 `connectedClients` 覆盖每个面，对应相同的上限（`limits.maxSseConnections`、`limits.maxSseConnectionsPerListener`、`connectedClientsMax`）。每会话 EventBus 订阅者上限（64）和每挂载 ACP 连接上限作为额外的协议级约束保留。
>
> 在吞没 RST 的网络上的操作者可以收紧收割器预算（例如 `30000`）；当设置了显式标志值时公布能力标签 `writer_idle_timeout`。
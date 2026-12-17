# 在手机或平板上使用 Qwen Code


在电脑上启动 Qwen Code，然后在手机上继续操作。在浏览器中发送任务、查看进度并审批变更。你的电脑负责运行工具并保管项目文件。

## 开始之前

1. 将两台设备连接到同一个受信任的私有 Wi-Fi 网络。
2. 在电脑上[安装 Qwen Code](./quickstart.md)。在项目目录中运行 `qwen`，确认模型能够回复，然后退出交互式会话。配对过程不会配置模型。
3. 从下面选择**一种**方案。如果你的手机已经能在没有警告的情况下通过 HTTPS 打开 Web Shell，请[将其添加到主屏幕](#add-qwen-code-to-your-home-screen)。

| 使用 Wi-Fi       | [尝试 HTTP](#try-http) | [设置 HTTPS](#set-up-https) |
| -------------- | --------------------- | ----------------------------- |
| QR 配对     | 是                   | 是                           |
| 加密     | 否                    | 是                           |
| 麦克风     | 被阻止               | 需授权                       |
| Service worker | 被阻止               | 支持                     |
| 证书    | 无                  | 手机信任              |

> 请妥善保管 QR 码和配对链接。任何拥有它们的人都可以对你的电脑执行命令。不要分享包含它们的截图或日志。不要将该端口转发到互联网。

## 尝试 HTTP

HTTP 会以明文方式发送 token 和你的数据。在受信任的网络上进行短暂测试时，在项目目录中运行：

```sh
qwen serve --local-control
```

如果提示选择网络，请运行 `qwen serve --local-control --local-control-address 192.168.1.42`，并将地址替换为你电脑的 Wi-Fi IPv4 地址。不要添加 `--hostname 0.0.0.0`。Local Control 会自行开启监听。

[扫码并检查连接](#scan-and-check-the-connection)。如需日常使用，请切换到 HTTPS。

## 设置 HTTPS

你可以直接从这里开始，无需先运行 HTTP。Web Shell 包含一个渐进式 Web 应用（PWA）。你不需要单独的服务器。

### 在电脑上创建证书

在 macOS 的网络详情中、Windows 上使用 `ipconfig`、Linux 上使用 `ip -4 addr` 查找你的 Wi-Fi IPv4 地址。避免使用 VPN 地址。如果可能，请在路由器中为该地址设置保留。

[安装 mkcert](https://github.com/FiloSottile/mkcert#installation)。在 macOS 上使用 Homebrew 时，运行 `brew install mkcert`。在项目目录中打开终端。使用以下**其中一条**命令将 `LAN_IP` 设置为你的地址：

- Bash 或 Zsh：`LAN_IP=192.168.1.42`
- PowerShell：`$LAN_IP = '192.168.1.42'`

在同一个终端中完成后续设置。将密钥保存在项目目录之外。

```sh
mkdir "$HOME/qwen-mobile"
mkcert -install
mkcert -cert-file "$HOME/qwen-mobile/serve.pem" -key-file "$HOME/qwen-mobile/serve-key.pem" localhost 127.0.0.1 "$LAN_IP"
mkcert -CAROOT
```

`mkcert -install` 会在电脑上请求信任一个本地证书颁发机构（CA）。这可能需要管理员授权。最后一条命令会输出 CA 目录路径。

### 在手机上信任证书

手机需要单独设置信任。受信任的 CA 也可以为其他站点签发证书。请只安装你控制的 CA。仅通过受信任的渠道（如 USB 数据线或 AirDrop）传输 **`rootCA.pem`**。切勿分享 `rootCA-key.pem` 或 `serve-key.pem`。

- **iPhone 或 iPad：** 打开证书并允许下载描述文件。进入 **设置 → 通用 → VPN 与设备管理**，选择已下载的描述文件并安装。然后前往 **设置 → 通用 → 关于本机 → 证书信任设置**。为该根证书启用完全信任。
- **Android：** 在设置中搜索**安装证书**。选择 **CA 证书**，验证身份，然后选择文件。如果文件选择器隐藏了 `.pem` 文件，请将副本重命名为 `rootCA.crt`。菜单名称因设备而异。

如果你的组织阻止安装 CA，请向管理员申请一个受信任的 HTTPS 端点。不要绕过证书警告。

### 启动 HTTPS

如果你运行过 HTTP 测试，请等待任务完成并在该测试终端中按 `Ctrl+C`。在设置 `LAN_IP` 的终端中运行：

```sh
qwen serve --local-control --local-control-address "$LAN_IP" --tls-cert "$HOME/qwen-mobile/serve.pem" --tls-key "$HOME/qwen-mobile/serve-key.pem"
```

## 扫码并检查连接

1. 保持终端打开。用手机相机扫描终端中当前的 **Local Control** QR 码。在 Safari 或 Chrome 中打开链接。使用显示的实际地址和端口，而非 `localhost`（手机本身无法解析）。
2. **对于 HTTPS**，检查地址以 `https://` 开头且浏览器没有显示证书警告。
3. **检查连接：** 确认消息框中显示的是正确的项目。
4. **检查模型：** 发送 **Reply with OK. Do not use tools.** 在消息下方查看回复。

![在模拟手机视口中测试模型回复 OK](../assets/qwen-serve-mobile/phone.png)

## 将 Qwen Code 添加到主屏幕

请使用受信任的 HTTPS 页面。如果你尝试过 HTTP，请先[设置 HTTPS](#set-up-https)。

- **iPhone 或 iPad：** 在 Safari 中，点击 **分享 → 添加到主屏幕**。如果显示该选项，请开启 **以 Web App 打开**。点击 **添加**。
- **Android：** 在 Chrome 中，点击 **⋮ → 添加到主屏幕 → 安装** 或 **安装应用**，具体取决于版本。

从主屏幕打开 **Qwen Code**。应用从 `/` 启动，而非从配对链接启动。如果提示输入 Local Control token，请输入当前终端链接中 `#token=` 后面的值。不要输入你的模型 API key。

**检查应用：** 从侧边栏打开一个会话。如果你发送过测试消息，请查看回复。否则，现在发送一条消息并确认收到回复。

## 继续工作和断开连接

选择一个会话或选择 **New session** 并检查工作区。展开工具摘要查看运行了什么。如果请求审批，请先检查命令和目标文件。其他已连接的客户端可能会先进行响应。

![在模拟手机视口中展开的 WriteFile 条目，使用本地测试模型](../assets/qwen-serve-mobile/task.png)

要在不停止 daemon 的情况下撤销访问，请打开电脑的本地 Web Shell。进入 **Settings → Daemon → Local Control → Disconnect phone access**。确认卡片显示 **Off**。

![桌面 Web Shell 中访问已关闭的 Local Control 卡片](../assets/qwen-serve-mobile/control.png)

这会断开使用该监听器的所有客户端。删除图标不会撤销访问。如果你停用 CA，请同时从手机上移除其描述文件或证书。

## 关于已安装的应用

任何受支持的浏览器都可以安装 Web Shell，包括桌面端：使用浏览器的 **Install app** 或 **Add to Home screen** 操作。已安装的应用会在独立窗口中打开同一服务器，使用 Qwen Code 的名称和图标。可用性取决于浏览器和设备。

手机或其他远程设备请使用受信任的 HTTPS 连接；`localhost` 或回环地址上的 HTTP 仅用于本地开发。LAN IP 上的纯 HTTP 不会启用 service worker，安装也不会绕过证书或身份验证检查。

安装始终从服务器根路径启动。当前地址中的 token、会话链接或工作区不会被包含在应用的启动 URL 中。你可能需要在已安装的应用中重新输入 token：它使用现有的 Web Shell 身份验证流程，不会添加持久化的凭据存储。

服务器必须保持运行且可达。service worker 仅缓存带有内容哈希的构建资源；API 请求、事件流和需要身份验证的请求始终走网络。缓存中不会保存对话、文件、API 响应或凭据。一旦 worker 接管页面，在连接失败时打开根路径或会话链接会显示重试页面。应用在关闭状态下不提供离线工作、Web Push 或通知功能。新 worker 会在不强制页面重载的情况下替换已打开标签页中的旧 worker。

安装元数据使用内置的 Qwen Code 标识；运行时自定义品牌仍然在 Web Shell 内部生效。嵌入式库消费者不会注册 worker。要移除安装，请使用浏览器或操作系统的应用管理；要移除其 service worker 和已存储的站点数据，请使用浏览器的站点设置。

## 故障排除

- **锁定手机会怎样？** 锁定手机或关闭页面不会停止 daemon。只要电脑保持唤醒，任务可以继续。重新打开会话以检查待审批项。
- **可以关闭电脑吗？** 不可以。应用会缓存静态资源，但无法离线运行任务。重启后的启动方式请参见[本地启动模板](./qwen-serve-deploy-local.md)。它们默认不会启用手机访问。请保护包含配对链接的日志。
- **可以切换到蜂窝数据吗？** 仅靠当前设置不行。你的手机需要有到电脑的网络路由。
- **QR 链接超时：** 检查当前端口、电脑睡眠状态、防火墙规则以及访客 Wi-Fi 隔离。不要禁用防火墙。
- **证书警告再次出现：** 检查手机信任设置。如果 IP 已变更，请重新设置 `LAN_IP`，再次运行 `mkcert -cert-file` 命令，重启 HTTPS，重新扫码并替换旧图标。
- **没有安装选项：** 在完整浏览器中打开受信任的 HTTPS 页面，而非扫码预览。是否提供安装由浏览器决定。仅添加快捷方式不能证明 service worker 处于活动状态。
- **重启后应用要求输入 token：** 使用最新的配对链接。如果地址已变更，请从新地址重新安装。
- **聊天正常但语音不可用：** 检查 HTTPS 和麦克风权限。如果使用其他监听器或代理，请检查[浏览器源要求](./qwen-serve-security.md#bind-to-a-network-interface)。
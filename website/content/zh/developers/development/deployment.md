# Qwen Code 执行与部署

本文档介绍如何运行 Qwen Code，并说明 Qwen Code 使用的部署架构。

## 运行 Qwen Code

有几种方式可以运行 Qwen Code。你选择的方式取决于你打算如何使用它。

---

### 1. 标准安装（推荐给典型用户）

这是最终用户安装 Qwen Code 的推荐方式。它涉及从 NPM 注册表下载 Qwen Code 包。

- **全局安装：**

  ```bash
  npm install -g @qwen-code/qwen-code
  ```

  然后，从任何位置运行 CLI：

  ```bash
  qwen
  ```

- **NPX 执行：**

  ```bash
  # 从 NPM 执行最新版本，无需全局安装
  npx @qwen-code/qwen-code
  ```

---

### 2. 在沙箱中运行（Docker/Podman）

为了安全性和隔离性，Qwen Code 可以在容器内运行。这是 CLI 执行可能产生副作用的工具的默认方式。

- **直接从注册表运行：**
  你可以直接运行已发布的沙箱镜像。这适用于只有 Docker 且想运行 CLI 的环境。
  ```bash
  # 运行已发布的沙箱镜像
  docker run --rm -it ghcr.io/qwenlm/qwen-code:0.0.11
  ```
- **使用 `--sandbox` 标志：**
  如果你已在本地安装了 Qwen Code（使用上述标准安装方式），可以指示它在沙箱容器内运行。
  ```bash
  qwen --sandbox -y -p "your prompt here"
  ```

---

### 3. 从源码运行（推荐给 Qwen Code 贡献者）

项目的贡献者可能希望直接从源代码运行 CLI。

- **开发模式：**
  此方法提供热重载，适合活跃开发。
  ```bash
  # 在仓库根目录下
  npm run start
  ```
- **生产模式（链接包）：**
  此方法通过链接本地包来模拟全局安装。适用于在生产工作流中测试本地构建。

  ```bash
  # 将本地 cli 包链接到全局 node_modules
  npm link packages/cli

  # 现在你可以使用 `qwen` 命令运行本地版本
  qwen
  ```

---

### 4. 从 GitHub 运行最新的 Qwen Code 提交

你可以直接从 GitHub 仓库运行最新提交的 Qwen Code 版本。这对于测试仍在开发中的功能很有用。

```bash
# 直接从 GitHub 的 main 分支执行 CLI
npx https://github.com/QwenLM/qwen-code
```

## 部署架构

上述执行方法得益于以下架构组件和流程：

**NPM 包**

Qwen Code 项目是一个 monorepo，它将核心包发布到 NPM 注册表：

- `@qwen-code/qwen-code-core`：后端，处理逻辑和工具执行。
- `@qwen-code/qwen-code`：面向用户的前端。

这些包在执行标准安装以及从源码运行 Qwen Code 时使用。

**构建和打包流程**

根据分发渠道，使用了两种不同的构建流程：

- **NPM 发布：** 为了发布到 NPM 注册表，`@qwen-code/qwen-code-core` 和 `@qwen-code/qwen-code` 中的 TypeScript 源代码会使用 TypeScript 编译器 (`tsc`) 转译为标准 JavaScript。生成的 `dist/` 目录会被发布到 NPM 包中。这是 TypeScript 库的标准做法。

- **GitHub `npx` 执行：** 当直接从 GitHub 运行最新版本的 Qwen Code 时，`package.json` 中的 `prepare` 脚本会触发不同的流程。该脚本使用 `esbuild` 将整个应用及其依赖打包到一个独立的 JavaScript 文件中。这个包会在用户机器上实时创建，不会检入到仓库中。

**Docker 沙箱镜像**

基于 Docker 的执行方法由 `qwen-code-sandbox` 容器镜像支持。该镜像发布到容器注册表，并包含预安装的全局版本 Qwen Code。

## 发布流程

发布流程通过 GitHub Actions 自动化。发布工作流程执行以下操作：

1.  使用 `tsc` 构建 NPM 包。
2.  将 NPM 包发布到制品注册表。
3.  创建包含打包资源的 GitHub 发布版本。

**OpenTUI 预览风味**

独立归档默认以经典 Node.js 风味发布。将 `OPENTUI_PREVIEW_RELEASE_ENABLED` 仓库变量设置为 `true` 会额外构建 bun/OpenTUI 预览风味，其归档带有 `-opentui-preview` 后缀，启动器将 `QWEN_TUI_RENDERER` 默认设置为 `opentui`。不设置该变量则保持该风味关闭。

该变量仅决定新发布的构建内容。将发布镜像到阿里云 OSS 的工作流程不会读取该变量：该工作流可以对任意标签重新触发，而在该风味存在之前创建的标签没有预览归档可供验证，因此它从发布实际包含的归档中推导出风味。

**Bun AOT 预览风味（可选加入）**

Bun AOT 预览是一个独立的可选加入评估通道（`qwen-code-<target>-bun-aot-preview.tar.gz`）。维护者通过手动 `.github/workflows/bun-aot-preview-release.yml` 工作流发布 Linux x64 归档（该工作流默认为 `dry_run: true`，否则创建隔离的 `bun-aot-preview-v<version>` GitHub **草稿**预发布版本，`--latest=false`；只有当该确切归档通过 #21268 资格检查后才将草稿提升为公开版本），因此该风味永远不会触发或替换默认的 npm 包、经典 Node.js 独立归档、OpenTUI 预览构建或阿里云 OSS 镜像。使用 `scripts/installation/install-bun-aot-preview.sh` 并排安装归档（默认安装到 `~/.qwen-aot-preview`，不修改 `PATH` 或 shell 配置文件）。

- **支持的平台与限制**：Linux x64（需要 glibc；musl/非 glibc 会被拒绝）是主要预览目标；macOS arm64 用于本地资格验证，直到签名和公证通过验证；Windows 在 Bun PTY 支持启用之前继续使用 Node.js。强制的 ACP V8 堆内存限制需要 Node.js CLI。

**更新与回滚**

AOT 安装会跳过自动 npm 更新发现。使用同一工具进行更新和回滚预览。两种工具分别保存独立的备份，因此切换工具可能恢复更早的构建或找不到备份。在同一目录中一次只能运行一个操作。

- **安装脚本** — 运行 `scripts/installation/install-bun-aot-preview.sh --tag <tag> --dir <dir>`（例如 `--tag bun-aot-preview-v0.30.8`）或 `--archive <file> --sha256 <digest> --dir <dir>` 进行升级。要恢复 `<dir>/qwen-code.previous`，运行 `scripts/installation/install-bun-aot-preview.sh --rollback --dir <dir>`。
- **CLI** — 当有匹配的预览版本可用时，运行 `<dir>/qwen-code/bin/qwen update --target-version <version>`。要恢复 `<dir>/qwen-code.old`，以交互方式启动 `<dir>/qwen-code/bin/qwen` 并运行 `/doctor rollback`。

要退出预览，返回使用你现有的 `qwen` 命令。如果移除预览，只需删除其安装目录和备份。仅当你将 `<dir>` 专用于预览时，才删除整个 `<dir>`。